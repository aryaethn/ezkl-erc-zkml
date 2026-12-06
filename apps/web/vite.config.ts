import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// EZKL's WASM build uses shared memory (SharedArrayBuffer). Browsers only allow
// that on "cross-origin isolated" pages, which needs these two headers on the
// HTML document (decision W5). Every file the page loads must then be
// same-origin or explicitly allow embedding (ours are: fonts are self-hosted).
const crossOriginIsolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

// https://vite.dev/config/
export default defineConfig({
  // tailwindcss() scans your source files for class names and generates
  // only the CSS for the classes you actually use.
  plugins: [react(), tailwindcss()],
  server: { headers: crossOriginIsolation },
  preview: { headers: crossOriginIsolation },
  optimizeDeps: {
    // Pre-bundling would rewrite the engine's new URL("ezkl_bg.wasm",
    // import.meta.url) and lose the .wasm file (found in the spike)...
    exclude: ["@ezkljs/engine"],
    // ...but its CommonJS dependency must still be converted to ESM.
    include: ["@ezkljs/engine > json-bigint"],
  },
  // The worker imports ES modules (the engine), so bundle it as an ES module.
  worker: { format: "es" },
});
