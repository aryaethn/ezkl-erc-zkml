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

test("verifies in a Web Worker: the page itself never runs WASM", async ({
  page,
}) => {
  // Count every way the PAGE could start WebAssembly. A worker has its own
  // global scope, so the worker's engine is invisible to this counter: a
  // non-zero count would mean verification moved onto the page's thread.
  // Deterministic, unlike timing (decision 2026-12-07).
  await page.addInitScript(() => {
    const w = window as unknown as { wasmOnPage: number };
    w.wasmOnPage = 0;
    const api = WebAssembly as unknown as Record<string, unknown>;
    for (const name of [
      "instantiate",
      "instantiateStreaming",
      "compile",
      "compileStreaming",
    ]) {
      const original = api[name] as (...args: unknown[]) => unknown;
      api[name] = (...args: unknown[]) => {
        w.wasmOnPage += 1;
        return original.apply(WebAssembly, args);
      };
    }
    // The engine's synchronous start-up (initSync) uses the constructors.
    for (const name of ["Module", "Instance"]) {
      const Original = api[name] as new (...args: never[]) => object;
      api[name] = class extends Original {
        constructor(...args: never[]) {
          super(...args);
          w.wasmOnPage += 1;
        }
      };
    }
  });
  await page.reload();
  const wasmOnPage = () =>
    page.evaluate(
      () => (window as unknown as { wasmOnPage: number }).wasmOnPage,
    );

  // Like GitHub Pages (no custom headers, decision P4): verification must
  // work WITHOUT cross-origin isolation.
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
  await expect(
    column(page, "ERC-7992").getByText(/Proof not verified yet/),
  ).toBeVisible();

  await verifyProof(page);
  await expect(verifyStatus(page)).toHaveText(/^Verified in \d+ ms/);
  await expect(
    column(page, "ERC-7992").getByText("The EZKL verifier accepted the proof"),
  ).toBeVisible();
  await expectAllChips(page, "all checks pass");
  expect(await wasmOnPage()).toBe(0);

  // The detector itself works: WASM started on the page IS counted, by both
  // the async route and the synchronous one (Module + Instance).
  await page.evaluate(async () => {
    const empty = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);
    await WebAssembly.instantiate(empty);
    new WebAssembly.Instance(new WebAssembly.Module(empty));
  });
  expect(await wasmOnPage()).toBe(3);
});

test("the page keeps drawing frames while verifying (timing, local only)", async ({
  page,
}) => {
  // Frame gaps measure how busy the MACHINE is as much as our code: on a
  // shared CI runner they reached 180-228 ms with the worker doing all the
  // work (and 372-1497 ms on an overloaded Mac). So this runs locally only;
  // CI relies on the deterministic test above.
  test.skip(Boolean(process.env.CI), "timing is unreliable on shared CI");

  await verifyProof(page); // warm up: worker start + WASM compile, once
  await expect(verifyStatus(page)).toHaveText(/WASM start-up/);

  // Longest gap between animation frames during one warm verification.
  await page.evaluate(() => {
    const w = window as unknown as { gap: number; last: number };
    w.gap = 0;
    w.last = performance.now();
    const tick = () => {
      const now = performance.now();
      w.gap = Math.max(w.gap, now - w.last);
      w.last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.getByRole("button", { name: "Verify again" }).click();
  // A warm run reports no start-up time: that is how we know it finished.
  await expect(verifyStatus(page)).toHaveText(/^Verified in \d+ ms$/);
  const gap = await page.evaluate(
    () => (window as unknown as { gap: number }).gap,
  );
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
