// Renders scripts/og-image.html to public/og.png (1200 x 630), the image
// chats and social sites show when someone shares the link.
import { chromium } from "@playwright/test";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(new URL("./og-image.html", import.meta.url).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({
  path: new URL("../public/og.png", import.meta.url).pathname,
});
await browser.close();
console.log("Wrote public/og.png");
