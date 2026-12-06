import { expect, test } from "@playwright/test";
import { field, fillAndLeave, issuesStatus } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/workbench");
});

test("hex fields: byte counter, errors after leaving, lenient input", async ({
  page,
}) => {
  await field(page, "vkHash").fill("0x1234");
  // While typing: the count is live, the message waits until you leave.
  await expect(issuesStatus(page)).toHaveText("1 invalid field");
  await expect(page.getByText("Must be exactly 32 bytes (got 2)")).toHaveCount(
    0,
  );
  await field(page, "vkHash").blur();
  await expect(
    page.getByText("Must be exactly 32 bytes (got 2)"),
  ).toBeVisible();
  await expect(field(page, "vkHash")).toHaveAttribute("aria-invalid", "true");

  await fillAndLeave(page, "vkHash", "0x12345");
  await expect(
    page.getByText("Odd number of hex digits: bytes need pairs of digits"),
  ).toBeVisible();

  // No 0x, uppercase: normalized by the UI, accepted by the schema.
  const vkHash = await field(page, "vkHash").inputValue();
  await page.getByRole("button", { name: "Reset to example" }).click();
  const original = await field(page, "vkHash").inputValue();
  await fillAndLeave(page, "vkHash", original.slice(2).toUpperCase());
  await expect(issuesStatus(page)).toHaveText("All four standards pass");
  expect(vkHash).not.toBe(original);
});

test("modelId and proofSystemId follow ERC-7992 types", async ({ page }) => {
  await fillAndLeave(page, "modelId", "1.5"); // used to crash the page
  await expect(
    page.getByText("Must be a whole decimal number, without leading zeros"),
  ).toBeVisible();
  await fillAndLeave(page, "modelId", "42");
  await fillAndLeave(page, "proofSystemId", "0x0550d13799");
  await expect(page.getByText("Must be exactly 4 bytes (got 5)")).toBeVisible();
});

test("Enter in a field does not reload the page", async ({ page }) => {
  await page.evaluate(
    () => ((window as unknown as { marker: string }).marker = "still here"),
  );
  await field(page, "modelHash").press("Enter");
  expect(
    await page.evaluate(
      () => (window as unknown as { marker?: string }).marker,
    ),
  ).toBe("still here");
});
