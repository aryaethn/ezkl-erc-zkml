import { expect, test, type Page } from "@playwright/test";

// Layout guards (2026-12-07). Two bugs nothing else caught: sr-only text
// escaping a scrolling table widened the page on phones by 378 px, and three
// regions at 1024 px squeezed each standard to 144 px.

const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const width of [320, 1024]) {
  test(`no screen scrolls sideways at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const path of ["/", "/workbench", "/specs"]) {
      await page.goto(path);
      expect(await pageOverflow(page), path).toBe(0);
    }
    await page.goto("/vectors");
    await page.getByRole("button", { name: /^Generate/ }).click();
    await expect(page.locator("tbody tr")).toHaveCount(8, { timeout: 60_000 });
    expect(await pageOverflow(page), "/vectors with a pack").toBe(0);
  });
}

for (const width of [768, 1024, 1280, 1920]) {
  test(`each standard's column stays readable at ${width} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/workbench");
    const widths = await page
      .getByRole("article")
      .evaluateAll((columns) =>
        columns.map((c) => c.getBoundingClientRect().width),
      );
    expect(widths).toHaveLength(4);
    for (const w of widths) expect(w).toBeGreaterThanOrEqual(280);
  });
}
