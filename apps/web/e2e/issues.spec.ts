import { expect, test, type Page } from "@playwright/test";
import { column, valueIn } from "./helpers";

const panel = (page: Page) =>
  page.getByRole("region", { name: "Mapping issues" });
const openIssue = (page: Page, title: string) =>
  panel(page).locator("summary", { hasText: title }).click();
/** The row (dt + dd) of a named argument or record inside a column. */
const row = (page: Page, erc: string, name: string) =>
  column(page, erc)
    .locator("dl > div")
    .filter({ has: page.locator("dt", { hasText: new RegExp(`^${name}\\b`) }) })
    .first();

test.beforeEach(async ({ page }) => {
  await page.goto("/workbench");
});

test("lists every mapping issue with its kind", async ({ page }) => {
  await expect(panel(page).locator("summary")).toHaveCount(10);
  await expect(panel(page)).toContainText("3 conflicts, 3 gaps, 4 conventions");
});

test("a live choice recomputes every downstream standard, and Reset undoes it", async ({
  page,
}) => {
  const inputHash = await valueIn(column(page, "ERC-8274"), "inputHash");
  const digest = await valueIn(column(page, "ERC-8274"), "verificationDigest");

  await openIssue(page, "Is ERC-8274 inputHash the same");
  await page.getByRole("radio", { name: /EZKL's own input hash/ }).check();

  const newDigest = await valueIn(
    column(page, "ERC-8274"),
    "verificationDigest",
  );
  expect(await valueIn(column(page, "ERC-8274"), "inputHash")).not.toBe(
    inputHash,
  );
  expect(newDigest).not.toBe(digest);
  expect(await valueIn(column(page, "ERC-8183"), "reason")).toBe(newDigest);
  await expect(panel(page)).toContainText("1 changed from the kit's choice");

  await page.getByRole("button", { name: "Reset choices" }).click();
  expect(await valueIn(column(page, "ERC-8274"), "inputHash")).toBe(inputHash);
  await expect(
    page.getByRole("radio", { name: /Reuse the ERC-7992 inputCommitment/ }),
  ).toBeChecked();
});

test("requestHash = inferenceId links ERC-8004 to ERC-7992", async ({
  page,
}) => {
  await openIssue(page, "Should ERC-8004 requestHash be");
  await page.getByRole("radio", { name: /^requestHash = inferenceId/ }).check();
  expect(await valueIn(column(page, "ERC-8004"), "requestHash")).toBe(
    await valueIn(column(page, "ERC-7992"), "inferenceId"),
  );
});

test("Show in columns outlines the affected fields, and toggles off", async ({
  page,
}) => {
  await openIssue(page, "agentId is uint256");
  const show = panel(page).getByRole("button", { name: "Show in columns" });
  await show.first().click();
  await expect(show.first()).toHaveAttribute("aria-pressed", "true");

  await expect(row(page, "ERC-8274", "agentId")).toHaveCSS(
    "outline-style",
    "solid",
  );
  await expect(row(page, "ERC-8274", "inputHash")).toHaveCSS(
    "outline-style",
    "none",
  );
  // The scenario section is collapsed, so its summary says what's inside.
  await expect(page.locator("summary", { hasText: "Scenario" })).toContainText(
    "1 shown inside",
  );

  await show.first().click();
  await expect(row(page, "ERC-8274", "agentId")).toHaveCSS(
    "outline-style",
    "none",
  );
});

test("choices survive leaving the Workbench; the outline does not", async ({
  page,
}) => {
  await openIssue(page, "Should ERC-8004 requestHash be");
  await page.getByRole("radio", { name: /^requestHash = inferenceId/ }).check();
  await panel(page)
    .getByRole("button", { name: "Show in columns" })
    .first()
    .click();

  await page.getByRole("link", { name: "Home" }).click();
  await page.getByRole("link", { name: "Workbench" }).click();

  await expect(panel(page)).toContainText("1 changed from the kit's choice");
  await expect(row(page, "ERC-8004", "requestHash")).toHaveCSS(
    "outline-style",
    "none",
  );
});
