#!/usr/bin/env node
// A stream with fewer posts than columns uses fewer columns: a lone archive or search result
// spans the full width (no half-empty row), and a text-only card shows no stand-in picture.
import { launchBrowser, openPage, BASE_URL, waitForTheme } from "./lib/playwright.mjs";

async function loneCard(page) {
  return page.evaluate(() => {
    const stream = document.querySelector(".lg-stream");
    const cards = stream ? [...stream.querySelectorAll(":scope > .lg-post-card")] : [];
    if (cards.length !== 1) return { count: cards.length };
    const card = cards[0];
    const art = card.querySelector(".lg-post-card__art");
    return {
      count: 1,
      widthRatio: card.getBoundingClientRect().width / stream.getBoundingClientRect().width,
      artDisplay: art ? getComputedStyle(art).display : "none",
    };
  });
}

const browser = await launchBrowser();
try {
  const { page } = await openPage(browser, { viewport: { width: 1440, height: 900 } });
  const results = {};
  for (const path of ["/?cat=1", "/?s=liquid"]) {
    await page.goto(`${BASE_URL}${path}`, { waitUntil: "networkidle" });
    await waitForTheme(page);
    const row = await loneCard(page);
    results[path] = row;
    if (row.count !== 1) continue;
    if (row.widthRatio < 0.98) throw new Error(`${path}: lone card should span the stream, got ${row.widthRatio.toFixed(2)} of its width`);
    if (row.artDisplay !== "none") throw new Error(`${path}: lone card should hide generated art, got display: ${row.artDisplay}`);
  }
  console.log("archive-single-span: OK", JSON.stringify(results));
} finally {
  await browser.close();
}
