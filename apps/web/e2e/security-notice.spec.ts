import { expect, test } from "@playwright/test";

// The BN254 notice must be on every screen: "Accepted" appears on several.
for (const path of ["/", "/workbench", "/verify", "/vectors", "/specs"]) {
  test(`the BN254 notice is shown on ${path}`, async ({ page }) => {
    await page.goto(path);
    const notice = page.getByRole("complementary", { name: "Security notice" });
    await expect(notice).toContainText("BN254 warning");
    await expect(
      notice.getByRole("link", { name: "Ethereum Foundation" }),
    ).toHaveAttribute("href", /blog\.ethereum\.org\/2026\/12\/06\/bn254/);
  });
}
