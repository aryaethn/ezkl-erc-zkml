import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// EZKL's WASM build uses shared memory (SharedArrayBuffer). Browsers only allow
// that on "cross-origin isolated" pages, which needs these two headers
// (decision W5). Every file the page loads must then be same-origin or
// explicitly allow embedding (ours are: fonts are self-hosted).
const crossOriginIsolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

// Why a plugin instead of Vite's `server.headers` / `preview.headers` options:
// those headers are missing on "304 Not Modified" responses. WebKit checks the
// 304 itself, so re-loading the worker script (after Cancel) was blocked by
// Cross-Origin-Embedder-Policy. A middleware that runs first sets the headers
// on EVERY response, 304s included. (Found by the WebKit end-to-end test.)
function crossOriginIsolationHeaders(): Plugin {
  const middleware = (
    _req: unknown,
    res: { setHeader(name: string, value: string): void },
    next: () => void,
  ) => {
    for (const [name, value] of Object.entries(crossOriginIsolation))
      res.setHeader(name, value);
    next();
  };
  return {
    name: "cross-origin-isolation-headers",
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}

// https://vite.dev/config/
export default defineConfig({
  // tailwindcss() scans your source files for class names and generates
  // only the CSS for the classes you actually use.
  plugins: [react(), tailwindcss(), crossOriginIsolationHeaders()],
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
