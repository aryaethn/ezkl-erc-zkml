import { expect, test, type Page } from "@playwright/test";
import {
  ALL,
  exampleFile,
  expectAllChips,
  field,
  issuesStatus,
  REQUIRED,
  verifyProof,
  verifyStatus,
} from "./helpers";

// The "Your proof" region (a <section> named by its heading), then its list.
const checklist = (page: Page) =>
  page.getByRole("region", { name: "Your proof" }).getByRole("listitem");
const loadButton = (page: Page) =>
  page.getByRole("button", { name: "Load into the Workbench" });
const chooseFiles = (page: Page, files: ReturnType<typeof exampleFile>[]) =>
  page.getByLabel("Choose files").setInputFiles(files);

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

test("empty Home lists what is missing", async ({ page }) => {
  await expect(checklist(page).locator("[data-status]")).toHaveText([
    "MISSING",
    "MISSING",
    "MISSING",
    "MISSING",
    "OPTIONAL",
    "OPTIONAL",
    "OPTIONAL", // verifier.bin (step E)
  ]);
  await expect(loadButton(page)).toBeDisabled();
});

test("drag and drop all six files, load, and verify", async ({ page }) => {
  const files = ALL.map((name) => ({
    name,
    b64: exampleFile(name).buffer.toString("base64"),
  }));
  const dataTransfer = await page.evaluateHandle((entries) => {
    const dt = new DataTransfer();
    for (const { name, b64 } of entries)
      dt.items.add(
        new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name),
      );
    return dt;
  }, files);
  await page
    .getByText("Drop your EZKL files here")
    .locator("..")
    .dispatchEvent("drop", { dataTransfer });

  await expect(checklist(page).locator("[data-status]")).toHaveText([
    "OK",
    "OK",
    "OK",
    "OK",
    "OK",
    "OK",
    "OPTIONAL", // no verifier.bin dropped: the EVM check is skipped
  ]);
  await loadButton(page).click();
  await expect(page).toHaveURL("/workbench");
  await expect(page.getByText(/^Your files: proof\.json/)).toBeVisible();
  await expect(page.getByText(/^SHA-256 [0-9a-f]{16}…/)).toBeVisible();
  // A fresh nonce, not the example's.
  await expect(field(page, "nonce")).not.toHaveValue(/^0x1a5d9ebc/);
  await expectAllChips(page, "all checks pass");
  await verifyProof(page);
  await expect(verifyStatus(page)).toHaveText(/^Verified/);
});

test("without kzg.srs, loading is blocked and says why", async ({ page }) => {
  await chooseFiles(
    page,
    ["proof.json", "settings.json", "vk.key"].map((n) => exampleFile(n)),
  );
  await expect(loadButton(page)).toBeDisabled();
  await expect(page.getByText("Still needed: kzg.srs")).toBeVisible();
});

test("a file with another name is assigned by hand", async ({ page }) => {
  await chooseFiles(page, [
    exampleFile("proof.json", { as: "my-proof.json" }),
    ...REQUIRED.slice(1).map((n) => exampleFile(n)),
  ]);
  await expect(page.getByText("Still needed: proof.json")).toBeVisible();
  await page.getByRole("combobox").selectOption("proof");
  await expect(loadButton(page)).toBeEnabled();
});

test("without the model files, their hashes stay empty with a hint", async ({
  page,
}) => {
  await chooseFiles(
    page,
    REQUIRED.map((n) => exampleFile(n)),
  );
  await loadButton(page).click();
  await expect(field(page, "modelHash")).toHaveValue("");
  await expect(field(page, "modelHash")).toHaveAttribute(
    "placeholder",
    /Drop network\.onnx/,
  );
  await expect(issuesStatus(page)).toHaveText("2 invalid fields");
});

test("a proof whose input is private is refused with the reason", async ({
  page,
}) => {
  const privateInput = (text: string) => {
    const settings = JSON.parse(text);
    settings.run_args.input_visibility = "Private";
    return JSON.stringify(settings);
  };
  await chooseFiles(page, [
    exampleFile("settings.json", { edit: privateInput }),
    ...["proof.json", "vk.key", "kzg.srs"].map((n) => exampleFile(n)),
  ]);
  await loadButton(page).click();
  await expect(page.getByRole("alert")).toContainText(
    'Input must use "hashed" visibility',
  );
});

test("a tampered proof passes the bindings but the verifier rejects it", async ({
  page,
}) => {
  const tamperOutput = (text: string) => {
    const proof = JSON.parse(text);
    proof.instances[0][1] = "34" + proof.instances[0][1].slice(2);
    return JSON.stringify(proof);
  };
  await chooseFiles(page, [
    exampleFile("proof.json", { edit: tamperOutput }),
    ...ALL.slice(1).map((n) => exampleFile(n)),
  ]);
  await loadButton(page).click();
  await expectAllChips(page, "all checks pass"); // consistent, but fake
  await verifyProof(page);
  await expect(verifyStatus(page)).toHaveText(/^Rejected: /);
  await expectAllChips(page, "1 failing");
});
