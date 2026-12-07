import { expect, test, type Page } from "@playwright/test";
import { column, fillAndLeave } from "./helpers";

const summary = (page: Page) =>
  page.getByRole("region", { name: "Standards" }).getByRole("status").first();
const dryRunBadges = (page: Page) =>
  page.locator("article header [data-status]", { hasText: /^dry run/ });

async function dryRun(page: Page) {
  await page.getByRole("button", { name: "Dry-run in EVM" }).click();
  await expect(summary(page)).toHaveText(/behaved as predicted|differ|failed/, {
    timeout: 90_000,
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/workbench");
});

test("the example: every executed call behaves as predicted", async ({
  page,
}) => {
  await dryRun(page);
  await expect(summary(page)).toHaveText(
    /^All 12 executed calls behaved as predicted/,
  );
  await expect(dryRunBadges(page)).toHaveText([
    "dry run: all 2 as predicted",
    "dry run: all 2 as predicted",
    "dry run: all 3 as predicted",
    "dry run: all 5 as predicted",
  ]);
  // The settlement path ran through ERC-8274 and ERC-7992.
  await expect(
    column(page, "ERC-8183").getByText(
      "settle(uint256,bytes32,bytes32,bytes32,bytes)",
    ),
  ).toBeVisible();
});

test("a tampered output: the predicted OutputMismatch really happens", async ({
  page,
}) => {
  const output = await page.getByLabel("output", { exact: true }).inputValue();
  await fillAndLeave(page, "output", output.replace(/c333$/, "c334"));
  await dryRun(page);
  await expect(summary(page)).toHaveText(/behaved as predicted/);
  await expect(
    column(page, "ERC-7992").getByText("reverted", { exact: false }).first(),
  ).toBeVisible();
});

test("an edit hides the old dry run instead of letting it mislead", async ({
  page,
}) => {
  await dryRun(page);
  await expect(dryRunBadges(page)).toHaveCount(4);
  await fillAndLeave(page, "modelId", "2");
  await expect(dryRunBadges(page)).toHaveCount(0);
  await expect(summary(page)).toHaveText("");
});

test("a non-default mapping choice: ERC-8274 is not simulated (F6)", async ({
  page,
}) => {
  const issues = page.getByRole("region", { name: "Mapping issues" });
  await issues.locator("summary", { hasText: "Is ERC-8274 inputHash" }).click();
  await page.getByRole("radio", { name: /EZKL's own input hash/ }).check();
  await dryRun(page);
  await expect(
    column(page, "ERC-8274").getByText(
      /Not simulated: the reference contracts follow/,
    ),
  ).toBeVisible();
});
