// Spike: can EZKL's WASM verifier check a real proof inside a browser tab?
// Deliberately plain: no framework, everything on the main thread.

import init, { verify } from "@ezkljs/engine/web/ezkl.js";

const logEl = document.querySelector<HTMLPreElement>("#log")!;
const framesEl = document.querySelector<HTMLElement>("#frames")!;

function log(line: string): void {
  logEl.textContent += line + "\n";
}

// --- 1. A frame counter, to *see* main-thread blocking -----------------------
// requestAnimationFrame runs once per screen refresh, but only when the main
// thread is free. If verify() blocks the thread, this number stops moving.
let frames = 0;
let lastFrame = performance.now();
let longestGapMs = 0;
function tick(): void {
  // Use the real clock, not rAF's timestamp argument: that one is the frame's
  // *scheduled* start, which can hide how long the thread was actually stuck.
  const now = performance.now();
  longestGapMs = Math.max(longestGapMs, now - lastFrame);
  lastFrame = now;
  framesEl.textContent = String(++frames);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// --- 2. Load artifacts as raw bytes ------------------------------------------
async function fetchBytes(url: string): Promise<Uint8ClampedArray> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return new Uint8ClampedArray(await res.arrayBuffer());
}

// Flip one byte inside the proof's hex string, keeping it valid JSON.
// A sound verifier must reject this (return false or throw).
function tamper(proof: Uint8ClampedArray): Uint8ClampedArray {
  const json = JSON.parse(new TextDecoder().decode(proof));
  const hex: string = json.hex_proof ?? "";
  const i = 2 + 40; // skip "0x", then some way into the proof bytes
  const flipped = hex[i] === "0" ? "1" : "0";
  json.hex_proof = hex.slice(0, i) + flipped + hex.slice(i + 1);
  // EZKL also accepts the byte array form; keep both in sync.
  if (Array.isArray(json.proof)) {
    const byteIndex = (i - 2) >> 1;
    json.proof[byteIndex] = parseInt(json.hex_proof.slice(2 + byteIndex * 2, 4 + byteIndex * 2), 16);
  }
  return new Uint8ClampedArray(new TextEncoder().encode(JSON.stringify(json)));
}

// Keep the proof intact but change the claimed output (the public instance).
// This is the "tampered output" attack: same proof, different answer.
function tamperOutput(proof: Uint8ClampedArray): Uint8ClampedArray {
  const json = JSON.parse(new TextDecoder().decode(proof));
  const out: string = json.instances[0][0]; // field element, little-endian hex
  json.instances[0][0] = (out[0] === "3" ? "4" : "3") + out.slice(1);
  return new Uint8ClampedArray(new TextEncoder().encode(JSON.stringify(json)));
}

// --- 3. Verify, timing each call ---------------------------------------------
function timedVerify(
  label: string,
  proof: Uint8ClampedArray,
  vk: Uint8ClampedArray,
  settings: Uint8ClampedArray,
  srs: Uint8ClampedArray,
): void {
  const t0 = performance.now();
  let outcome: string;
  try {
    outcome = String(verify(proof, vk, settings, srs));
  } catch (err) {
    outcome = `threw: ${err instanceof Error ? err.message : String(err)}`;
  }
  const ms = (performance.now() - t0).toFixed(1);
  log(`${label.padEnd(16)} ${outcome.padEnd(8)} ${ms} ms`);
}

async function run(version: string): Promise<void> {
  const base = `/artifacts/${version}`;
  log(`\n--- ${version} ---`);
  try {
    const t0 = performance.now();
    const [proof, vk, settings, srs] = await Promise.all(
      ["proof.json", "vk.key", "settings.json", "kzg.srs"].map((f) => fetchBytes(`${base}/${f}`)),
    );
    longestGapMs = 0;
    log(`fetched artifacts in ${(performance.now() - t0).toFixed(0)} ms ` +
        `(proof ${proof.length} B, vk ${vk.length} B, srs ${srs.length} B)`);

    timedVerify("valid proof", proof, vk, settings, srs);
    timedVerify("tampered proof", tamper(proof), vk, settings, srs);
    timedVerify("tampered output", tamperOutput(proof), vk, settings, srs);

    // Give the browser one frame to measure the gap the verify calls caused.
    requestAnimationFrame(() => log(`longest frame gap: ${longestGapMs.toFixed(0)} ms`));
  } catch (err) {
    log(`error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// --- 4. Boot -----------------------------------------------------------------
logEl.textContent = "";
log(`crossOriginIsolated: ${self.crossOriginIsolated}`);
log(`SharedArrayBuffer available: ${typeof SharedArrayBuffer !== "undefined"}`);

const t0 = performance.now();
try {
  await init(); // downloads and compiles the 9.8 MB ezkl_bg.wasm
  log(`WASM init: ${(performance.now() - t0).toFixed(0)} ms`);
} catch (err) {
  log(`WASM init FAILED: ${err instanceof Error ? err.message : String(err)}`);
}

for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-version]")) {
  button.addEventListener("click", () => run(button.dataset.version!));
}

// ?autorun=v22,v23 runs without clicking (used for headless testing).
const autorun = new URLSearchParams(location.search).get("autorun");
if (autorun) {
  for (const version of autorun.split(",")) await run(version);
  await new Promise(requestAnimationFrame);
  log("DONE");
}
