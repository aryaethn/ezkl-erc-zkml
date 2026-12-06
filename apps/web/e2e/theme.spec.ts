import { expect, test } from "@playwright/test";

/**
 * Choose a theme the way a user does: click the visible label. (The radio
 * itself is visually hidden inside its label, so Playwright refuses to click
 * it directly: "label intercepts pointer events". Keyboard users reach the
 * radio itself; the toggle works for both.)
 */
async function chooseTheme(
  page: import("@playwright/test").Page,
  name: string,
) {
  const radio = page.getByRole("radio", { name });
  await page.locator("label").filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

const bodyBackground = (page: import("@playwright/test").Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test("theme follows the OS on System, and Light / Dark override it", async ({
  page,
}) => {
  await page.goto("/");
  await page.emulateMedia({ colorScheme: "light" });
  const light = await bodyBackground(page);
  await page.emulateMedia({ colorScheme: "dark" });
  const dark = await bodyBackground(page);
  expect(light).not.toBe(dark);

  for (const os of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: os });
    await chooseTheme(page, "System");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    expect(await bodyBackground(page)).toBe(os === "light" ? light : dark);

    await chooseTheme(page, "Light");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(await bodyBackground(page)).toBe(light);

    await chooseTheme(page, "Dark");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await bodyBackground(page)).toBe(dark);
  }
});

test("a chosen theme survives a reload (applied before first paint)", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await chooseTheme(page, "Dark");
  await page.reload();
  // The inline script in index.html sets the attribute before React starts.
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
});
