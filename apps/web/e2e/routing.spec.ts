import { expect, test } from "@playwright/test";

const nav = (page: import("@playwright/test").Page) =>
  page.getByRole("navigation", { name: "Main" });
const h1 = (page: import("@playwright/test").Page) =>
  page.getByRole("heading", { level: 1 });

test("nav links change URL, title, active link, and focus the new heading", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Home · ezkl-erc-zkml");

  for (const [name, path] of [
    ["Workbench", "/workbench"],
    ["Verify", "/verify"],
    ["Vectors", "/vectors"],
    ["Specs", "/specs"],
  ]) {
    await nav(page).getByRole("link", { name }).click();
    await expect(page).toHaveURL(path!);
    await expect(page).toHaveTitle(`${name} · ezkl-erc-zkml`);
    await expect(h1(page)).toHaveText(name!);
    await expect(h1(page)).toBeFocused();
    await expect(nav(page).getByRole("link", { name })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
  // Home matches exactly: it is not "active" on every page.
  await expect(
    nav(page).getByRole("link", { name: "Home" }),
  ).not.toHaveAttribute("aria-current");
});

test("reload, Back and Forward keep the right screen", async ({ page }) => {
  await page.goto("/");
  await nav(page).getByRole("link", { name: "Workbench" }).click();
  await nav(page).getByRole("link", { name: "Vectors" }).click();
  await page.reload();
  await expect(h1(page)).toHaveText("Vectors");
  await page.goBack();
  await expect(h1(page)).toHaveText("Workbench");
  await page.goBack();
  await expect(h1(page)).toHaveText("Check one zkML proof against four ERCs");
  await page.goForward();
  await expect(h1(page)).toHaveText("Workbench");
});

test("an unknown path shows the not-found screen", async ({ page }) => {
  await page.goto("/workbnech");
  await expect(h1(page)).toHaveText("Page not found");
  await expect(page).toHaveTitle("Not found · ezkl-erc-zkml");
});
