import { expect, test, type Page } from "@playwright/test";
import { ALL, exampleFile } from "./helpers";

const card = (page: Page, name: RegExp) => page.getByRole("region", { name });
const wasmCard = (page: Page) => card(page, /WebAssembly/);
const evmCard = (page: Page) => card(page, /Solidity verifier/);
const agreement = (page: Page) =>
  page.getByRole("status").filter({ hasText: /agree|DISAGREE|Only/ });

function flipLastHexDigit(text: string) {
  const proof = JSON.parse(text) as { hex_proof: string };
  const last = proof.hex_proof.at(-1) === "0" ? "1" : "0";
  proof.hex_proof = proof.hex_proof.slice(0, -1) + last;
  return JSON.stringify(proof);
}

/** Loads files on Home (proof.json optionally tampered), then opens Verify. */
async function loadOwnFiles(
  page: Page,
  { tamper = false, verifier }: { tamper?: boolean; verifier?: string },
) {
  await page.goto("/");
  // All six: without the model files, modelHash and circuitHash stay empty
  // (K4), the envelope is invalid, and Verify rightly offers no button.
  const files = ALL.map((name) =>
    exampleFile(
      name,
      name === "proof.json" && tamper ? { edit: flipLastHexDigit } : {},
    ),
  );
  if (verifier)
    files.push({
      name: "verifier.bin",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(verifier),
    });
  await page.getByLabel("Choose files").setInputFiles(files);
  await page.getByRole("button", { name: "Load into the Workbench" }).click();
  await expect(page).toHaveURL("/workbench");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Verify" })
    .click();
}

test("the example: both verifiers accept, with gas and contract size", async ({
  page,
}) => {
  await page.goto("/verify");
  await page.getByRole("button", { name: "Verify with both" }).click();
  await expect(agreement(page)).toHaveText("Both verifiers agree: accepted", {
    timeout: 60_000,
  });
  await expect(wasmCard(page)).toContainText("Accepted");
  await expect(evmCard(page)).toContainText("Accepted");
  await expect(evmCard(page)).toContainText("572,515");
  await expect(evmCard(page)).toContainText("18,320 of 24,576 bytes");
  await expect(evmCard(page)).toContainText("deployable");
});

test("a tampered proof: both reject, and still agree", async ({ page }) => {
  await loadOwnFiles(page, {
    tamper: true,
    verifier: exampleFile("verifier.bin").buffer.toString(),
  });
  await page.getByRole("button", { name: "Verify with both" }).click();
  await expect(agreement(page)).toHaveText("Both verifiers agree: rejected", {
    timeout: 60_000,
  });
  await expect(evmCard(page)).toContainText("verifyProof reverted");
});

test("without a verifier file, only WASM runs and the EVM card says why", async ({
  page,
}) => {
  await loadOwnFiles(page, {});
  await page.getByRole("button", { name: "Verify with both" }).click();
  await expect(agreement(page)).toContainText("Only the WASM verifier ran", {
    timeout: 60_000,
  });
  await expect(evmCard(page)).toContainText("No compiled verifier");
  await expect(
    evmCard(page).getByRole("link", { name: "Add verifier.bin on Home" }),
  ).toBeVisible();
});

test("a disagreement is shown as a finding", async ({ page }) => {
  // A fake verifier whose verifyProof always returns true, with a tampered
  // proof: WASM rejects it, the fake accepts it.
  await loadOwnFiles(page, {
    tamper: true,
    verifier: "0x600a600c600039600a6000f3600160005260206000f3",
  });
  await page.getByRole("button", { name: "Verify with both" }).click();
  await expect(agreement(page)).toHaveText(
    "The verifiers DISAGREE: this is a finding",
    { timeout: 60_000 },
  );
});
