import { expect, test } from "@playwright/test";

test("Specs lists the four pinned revisions with their links", async ({
  page,
}) => {
  await page.goto("/specs");
  const cards = page.getByRole("article");
  await expect(cards).toHaveCount(4);

  const erc8274 = page.getByRole("article", {
    name: "AI Inference Proof Verification",
  });
  await expect(erc8274).toContainText("f18931ab");
  await expect(erc8274).toContainText("5 Dec 2026");
  // The calls come from the adapters themselves.
  await expect(erc8274).toContainText("verify");
  await expect(
    erc8274.getByRole("link", { name: /^Pinned revision/ }),
  ).toHaveAttribute(
    "href",
    "https://github.com/ethereum/ERCs/blob/f18931ab2bd4b8c2927b7454a9db20d4f0b4ea90/ERCS/erc-8274.md",
  );
  await expect(
    erc8274.getByRole("link", { name: /^Snapshot in this repo/ }),
  ).toHaveAttribute(
    "href",
    "https://github.com/aryaethn/ezkl-erc-zkml/blob/main/specs/erc-8274.md",
  );
});

test("the menu lists the five screens (Verify is back in step E)", async ({
  page,
}) => {
  await page.goto("/specs");
  await expect(
    page.getByRole("navigation", { name: "Main" }).getByRole("link"),
  ).toHaveText(["Home", "Workbench", "Verify", "Vectors", "Specs"]);
});
