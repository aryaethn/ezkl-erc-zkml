import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Self-hosted fonts: Vite bundles the font files with the app (no Google request).
import "@fontsource-variable/ibm-plex-sans"; // variable font: every weight in one file
import "@fontsource/ibm-plex-mono/400.css"; // static font: one file per weight
import "@fontsource/ibm-plex-mono/600.css";
import "./index.css";
import { RouterProvider } from "@tanstack/react-router";
import { router } from "./app/routes.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
