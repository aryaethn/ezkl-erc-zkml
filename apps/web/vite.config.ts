import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  // tailwindcss() scans your source files for class names and generates
  // only the CSS for the classes you actually use.
  plugins: [react(), tailwindcss()],
});
