import { defineConfig } from "vite";

// EZKL's WASM build uses shared memory (SharedArrayBuffer) for threads.
// Browsers only allow SharedArrayBuffer on "cross-origin isolated" pages,
// which requires these two response headers on the HTML document.
const crossOriginIsolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  server: { headers: crossOriginIsolation },
  preview: { headers: crossOriginIsolation },
  // Vite pre-bundles dependencies by default. That rewrites the engine's
  // `new URL("ezkl_bg.wasm", import.meta.url)` and the .wasm file goes missing,
  // so we serve the package as-is.
  // But the engine imports json-bigint, a CommonJS package. Browsers only load
  // ES modules, so that one dependency must still be pre-bundled (converted).
  optimizeDeps: {
    exclude: ["@ezkljs/engine"],
    include: ["@ezkljs/engine > json-bigint"],
  },
});
