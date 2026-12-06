import { expect, test } from "@playwright/test";
import {
  column,
  expectAllChips,
  field,
  fillAndLeave,
  verifyProof,
  verifyStatus,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/workbench");
});

test("verifies in a Web Worker without freezing the page", async ({ page }) => {
  // Like GitHub Pages (no custom headers, decision P4): verification must
  // work WITHOUT cross-origin isolation.
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
  await expect(
    column(page, "ERC-7992").getByText(/Proof not verified yet/),
  ).toBeVisible();

  // Longest gap between animation frames while verifying.
  await page.evaluate(() => {
    const w = window as unknown as { gap: number; last: number; raf: number };
    w.gap = 0;
    w.last = performance.now();
    const tick = () => {
      const now = performance.now();
      w.gap = Math.max(w.gap, now - w.last);
      w.last = now;
      w.raf = requestAnimationFrame(tick);
    };
    w.raf = requestAnimationFrame(tick);
  });
  await verifyProof(page);
  const gap = await page.evaluate(
    () => (window as unknown as { gap: number }).gap,
  );

  await expect(verifyStatus(page)).toHaveText(/^Verified in \d+ ms/);
  await expect(
    column(page, "ERC-7992").getByText("The EZKL verifier accepted the proof"),
  ).toBeVisible();
  await expectAllChips(page, "all checks pass");
  // The spike froze the main thread for 230-380 ms; the worker must not.
  expect(gap).toBeLessThan(150);
});

test("editing a claim keeps the verdict; editing vkHash discards it", async ({
  page,
}) => {
  await verifyProof(page);
  const output = await field(page, "output").inputValue();
  await fillAndLeave(page, "output", output.replace(/c333$/, "c334"));
  await expect(verifyStatus(page)).toHaveText(/^Verified/);
  await expectAllChips(page, "1 failing");

  await page.getByRole("button", { name: "Reset to example" }).click();
  await fillAndLeave(page, "vkHash", `0x${"ab".repeat(32)}`);
  await expect(verifyStatus(page)).toHaveText("");
  await verifyProof(page);
  await expect(verifyStatus(page)).toHaveText("Key does not match vkHash");
  await expect(
    column(page, "ERC-7992").getByText(/ModelMismatch/),
  ).toBeVisible();
});

test("cancel stops verification; the next one starts a fresh worker", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Verify proof" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(verifyStatus(page)).toHaveText("");
  await verifyProof(page);
  await expect(verifyStatus(page)).toHaveText(/^Verified/);
});
