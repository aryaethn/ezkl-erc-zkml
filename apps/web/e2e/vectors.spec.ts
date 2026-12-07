import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { column, fillAndLeave } from "./helpers";

const committedPack = readFileSync(
  new URL("../../../vectors/tiny-linear.vectors.json", import.meta.url),
  "utf8",
);
const rows = (page: Page) => page.locator("tbody tr");
const status = (page: Page) =>
  page.getByRole("region", { name: "Generate" }).getByRole("status");

async function generate(page: Page) {
  await page.getByRole("button", { name: /^Generate/ }).click();
  await expect(rows(page)).toHaveCount(8, { timeout: 60_000 });
}

test("the browser builds the same bytes as the committed pack", async ({
  page,
}) => {
  await page.goto("/vectors");
  await generate(page);
  await expect(status(page)).toHaveText("");

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /^Download pack/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("tiny-linear.vectors.json");
  const text = readFileSync(await download.path(), "utf8");
  // Browser (worker + WASM) and Node (engine) agree byte for byte.
  expect(text).toBe(committedPack);
});

test("each case fails for its own reason", async ({ page }) => {
  await page.goto("/vectors");
  await generate(page);
  const row = (title: string) =>
    rows(page).filter({ has: page.getByRole("rowheader", { name: title }) });
  await expect(row("Valid inference")).not.toContainText("fail");
  await expect(row("Tampered output")).toContainText("OutputMismatch()");
  await expect(row("Deprecated model")).toContainText(
    "VerificationRefused_ModelDeprecated(1)",
  );
});

test("Open in Workbench loads the case; the pack is kept but marked out of date", async ({
  page,
}) => {
  await page.goto("/vectors");
  await generate(page);
  await page
    .getByRole("button", { name: /^Open in Workbench\s*\(Tampered output\)$/ })
    .click();

  await expect(page).toHaveURL(/\/workbench$/);
  await expect(
    column(page, "ERC-7992").getByText(/OutputMismatch:/),
  ).toBeVisible();

  await page.getByRole("link", { name: "Vectors" }).click();
  await expect(rows(page)).toHaveCount(8);
  await expect(page.getByText(/The Workbench has changed/)).toBeVisible();
});

test("Cancel stops generating, and generating again works", async ({
  page,
}) => {
  await page.goto("/vectors");
  await page.getByRole("button", { name: "Generate pack" }).click();
  await expect(status(page)).toHaveText(/Verifying case \d of 8/);
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(status(page)).toHaveText("");
  await expect(rows(page)).toHaveCount(0);

  await generate(page);
});

test("invalid Workbench fields block generating", async ({ page }) => {
  await page.goto("/workbench");
  await fillAndLeave(page, "modelId", "not a number");
  await page.getByRole("link", { name: "Vectors" }).click();
  await expect(
    page.getByText(/The Workbench has invalid fields/),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Generate/ })).toHaveCount(0);
});
