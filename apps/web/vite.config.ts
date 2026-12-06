import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// "Cross-origin isolation" (decision W5): only EZKL's MULTI-threaded mode
// needs it (shared memory). We verify single-threaded, and tested on
// 2026-12-06 that verification works without these headers in all three
// browsers, which is why GitHub Pages (no custom headers) can host the app.
// They stay in the DEV server only (decision P4), so development still shows
// any isolation problem early; `vite preview` and the e2e tests run without
// them, like GitHub Pages.
const crossOriginIsolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

// Why a plugin instead of Vite's `server.headers` option:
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
  };
}

// https://vite.dev/config/
export default defineConfig({
  // Where the app lives on its host. "/" locally. GitHub Pages serves it from
  // a sub-folder, https://aryaethn.github.io/ezkl-erc-zkml/, so the deploy
  // job builds with BASE_PATH=/ezkl-erc-zkml/ and every file URL in the
  // build starts with it (decision P1).
  base: process.env.BASE_PATH ?? "/",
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
