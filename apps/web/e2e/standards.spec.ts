import { expect, test } from "@playwright/test";
import {
  column,
  expectAllChips,
  field,
  fillAndLeave,
  issuesStatus,
  valueIn,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/workbench");
});

test("the example passes all four standards", async ({ page }) => {
  for (const erc of ["ERC-7992", "ERC-8274", "ERC-8004", "ERC-8183"])
    await expect(column(page, erc)).toBeVisible();
  await expectAllChips(page, "all checks pass");
  await expect(issuesStatus(page)).toHaveText("All four standards pass");
});

test("a tampered output fails all four standards", async ({ page }) => {
  const output = await field(page, "output").inputValue();
  await fillAndLeave(page, "output", output.replace(/c333$/, "c334"));
  await expectAllChips(page, "1 failing");
  await expect(issuesStatus(page)).toHaveText("4 failing checks");
  await expect(page.getByText(/OutputMismatch/).first()).toBeVisible();
});

test("changing jobId flows into ERC-8274 and the ERC-8183 reason", async ({
  page,
}) => {
  const before = await valueIn(column(page, "ERC-8274"), "verificationDigest");
  await page.getByText("Scenario", { exact: true }).click(); // open the <details>
  await fillAndLeave(page, "jobId (ERC-8183)", "8");

  expect(BigInt(await valueIn(column(page, "ERC-8274"), "taskId"))).toBe(8n);
  const digest = await valueIn(column(page, "ERC-8274"), "verificationDigest");
  expect(digest).not.toBe(before);
  expect(await valueIn(column(page, "ERC-8183"), "reason")).toBe(digest);
  expect(await valueIn(column(page, "ERC-8183"), "jobId")).toBe("8");
});

test("a deprecated model makes ERC-7992 refuse and ERC-8274 verify() revert", async ({
  page,
}) => {
  await page.getByText("Scenario", { exact: true }).click(); // open the <details>
  await page.getByLabel("model deprecated").check();

  await expect(
    column(page, "ERC-7992").getByText(/VerificationRefused_ModelDeprecated:/),
  ).toBeVisible();
  await expect(
    column(page, "ERC-8274").getByText(/verify\(\) reverts/),
  ).toBeVisible();
  // A reverted verification emits no digest, so the job gets no reason.
  await expect(
    column(page, "ERC-8274").locator("dt", { hasText: /^verificationDigest/ }),
  ).toHaveCount(0);
  await expect(
    column(page, "ERC-8183").getByText(/settle\(\) reverts/),
  ).toBeVisible();
});
