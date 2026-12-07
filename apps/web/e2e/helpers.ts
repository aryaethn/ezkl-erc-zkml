import { readFileSync } from "node:fs";
import { expect, type Locator, type Page } from "@playwright/test";

const repo = new URL("../../../", import.meta.url);

/** An example artifact as a file payload, optionally renamed or edited. */
export function exampleFile(
  name: string,
  options: { as?: string; edit?: (text: string) => string } = {},
) {
  let buffer = readFileSync(
    new URL(`examples/tiny-linear/artifacts/${name}`, repo),
  );
  if (options.edit) buffer = Buffer.from(options.edit(buffer.toString("utf8")));
  return {
    name: options.as ?? name,
    mimeType: "application/octet-stream",
    buffer,
  };
}

export const REQUIRED = ["proof.json", "settings.json", "vk.key", "kzg.srs"];
export const ALL = [...REQUIRED, "network.onnx", "network.compiled"];

/** A form field by its visible label, as a user (or screen reader) finds it. */
export const field = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true });

/** Replace a field's value, then leave it (errors appear on leaving). */
export async function fillAndLeave(page: Page, label: string, value: string) {
  await field(page, label).fill(value);
  await field(page, label).blur();
}

/** One standard's column on the Workbench. */
export const column = (page: Page, erc: string) =>
  page.getByRole("article", { name: new RegExp(`^${erc}:`) });

/** The full value shown for a named argument or record inside a column. */
export async function valueIn(
  container: Locator,
  name: string,
): Promise<string> {
  const dd = container
    .locator("dt", { hasText: new RegExp(`^${name}\\b`) })
    .first()
    .locator("xpath=following-sibling::dd[1]");
  const full = dd.locator("pre");
  return (await full.count())
    ? (await full.textContent())!
    : (await dd.textContent())!;
}

export const issuesStatus = (page: Page) =>
  page.locator('section[aria-labelledby="issues-heading"]').getByRole("status");
export const verifyStatus = (page: Page) =>
  page.getByRole("form", { name: "Proof envelope" }).getByRole("status");

/** The four column status badges, e.g. ["all checks pass", ...]. */
const columnBadges = (page: Page) =>
  page.locator("article header [data-status]");

export async function chips(page: Page): Promise<string[]> {
  return columnBadges(page).allTextContents();
}

export async function expectAllChips(page: Page, text: string) {
  await expect(columnBadges(page)).toHaveText([text, text, text, text]);
}

export async function verifyProof(page: Page) {
  await page.getByRole("button", { name: /^Verify (proof|again)$/ }).click();
  await expect(verifyStatus(page)).not.toHaveText(/Verifying/, {
    timeout: 60_000,
  });
}
