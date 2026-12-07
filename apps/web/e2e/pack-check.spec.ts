import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

type Pack = {
  pins: Record<string, { commit: string; url: string }>;
  cases: {
    envelope: { model: { vkHash: string } };
    expected: Record<string, { records: { name: string; value: string }[] }>;
  }[];
};
const committedText = readFileSync(
  new URL("../../../vectors/tiny-linear.vectors.json", import.meta.url),
  "utf8",
);
const committed = () => JSON.parse(committedText) as Pack;

const section = (page: Page) =>
  page.getByRole("region", { name: "Check a pack" });
const drop = (page: Page, name: string, text: string) =>
  section(page)
    .getByLabel("Choose a pack")
    .setInputFiles({
      name,
      mimeType: "application/json",
      buffer: Buffer.from(text),
    });

test.beforeEach(async ({ page }) => {
  await page.goto("/vectors");
});

test("the committed pack matches the kit: all 8 cases", async ({ page }) => {
  await drop(page, "tiny-linear.vectors.json", committedText);
  await expect(section(page).getByRole("status")).toContainText(
    "All 8 cases match",
  );
  await expect(section(page).locator("tbody tr")).toHaveCount(8);
  await expect(section(page).getByText(/not re-verified/)).toBeVisible();
});

test("a changed value is shown, down to the byte", async ({ page }) => {
  const pack = committed();
  const digest = pack.cases[0]!.expected.erc8274!.records.find(
    (r) => r.name === "verificationDigest",
  )!;
  const lastByte = digest.value.slice(-2);
  digest.value = digest.value.slice(0, -2) + (lastByte === "00" ? "01" : "00");
  await drop(page, "edited.json", JSON.stringify(pack));

  await expect(section(page).getByRole("status")).toContainText(
    "1 of 8 cases differ",
  );
  const differences = section(page).getByRole("region", {
    name: "Differences",
  });
  await expect(differences).toContainText("record verificationDigest");
  await expect(differences).toContainText("byte 31 differ");
  // Exactly the changed byte is highlighted, in both rows.
  await expect(differences.locator("mark")).toHaveText([
    digest.value.slice(-2),
    lastByte,
  ]);
});

test("a broken file says what is wrong, and where", async ({ page }) => {
  await drop(page, "notes.txt", "hello");
  await expect(section(page).getByRole("alert")).toContainText(
    "notes.txt: This file is not JSON.",
  );

  const pack = committed();
  pack.cases[3]!.envelope.model.vkHash = "0x1234";
  await drop(page, "broken.json", JSON.stringify(pack));
  await expect(section(page).getByRole("alert")).toContainText(
    "cases.3.envelope.model.vkHash",
  );
});

test("a pack from another spec revision gets a note (A5)", async ({ page }) => {
  const pack = committed();
  pack.pins.erc8274!.commit = "a1b2c3d4e5f6";
  await drop(page, "old.json", JSON.stringify(pack));
  await expect(section(page)).toContainText(
    "This pack expects ERC-8274 at a1b2c3d4",
  );
});

test("a pack claiming another mapping choice: differences counted exactly", async ({
  page,
}) => {
  // The pack says inputHash = EZKL's input hash, but its values were made
  // with the kit's default, so ERC-8274 and everything downstream differ.
  const pack = JSON.parse(committedText) as Pack & {
    mappingChoices: Record<string, string>;
  };
  pack.mappingChoices.inputHash = "ezklInputHash";
  await drop(page, "other-choice.json", JSON.stringify(pack));

  const differences = section(page).getByRole("region", {
    name: "Differences",
  });
  const responseHash = differences
    .locator("li", { hasText: /^record responseHash/ })
    .first();
  // One byte of the two hashes happens to be equal: "all 32" would be wrong.
  await expect(responseHash).toContainText("31 of 32 bytes differ");
});
