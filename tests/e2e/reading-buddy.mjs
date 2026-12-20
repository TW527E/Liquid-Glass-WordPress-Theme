#!/usr/bin/env node
// The reading buddy on the progress bar: the glass drop by default, the site's own picture
// (an animated GIF here) when set, at the chosen size; a broken picture falls back to the drop;
// an empty message keeps the buddy without the thank-you bubble; switched off, nothing shows.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { launchBrowser, openPage, BASE_URL, waitForTheme } from "./lib/playwright.mjs";

const wp = (...args) =>
  execFileSync("docker", ["compose", "--profile", "cli", "run", "--rm", "-T", "wpcli", ...args], { stdio: ["ignore", "pipe", "ignore"] })
    .toString()
    .trim();
const OPTS = ["fun_reading", "fun_reading_text", "fun_reading_image", "fun_reading_size"].map((k) => `liquid_glass_${k}`);
const saved = Object.fromEntries(OPTS.map((k) => { try { return [k, wp("option", "get", k)]; } catch { return [k, null]; } }));
const set = (k, v) => wp("option", "update", `liquid_glass_${k}`, v);
const body = Array.from({ length: 60 }, (_, i) => `<!-- wp:paragraph --><p>Paragraph ${i + 1} of a long post, so the page can scroll to its end.</p><!-- /wp:paragraph -->`).join("\n");
const id = wp("post", "create", `--post_content=${body}`, "--post_title=Reading buddy (e2e)", "--post_status=publish", "--porcelain").split("\n").pop();
assert.match(id, /^\d+$/, "could not create the test post");
const gif = `${BASE_URL}/wp-content/themes/liquid-glass/tests/e2e/fixtures/reading-buddy.gif`;

const browser = await launchBrowser();
const errors = [];
async function visit() {
  const { page } = await openPage(browser, { viewport: { width: 1200, height: 800 } });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(`${BASE_URL}/?p=${id}`, { waitUntil: "load" });
  await waitForTheme(page);
  await page.waitForTimeout(400);
  const read = () => page.evaluate(() => {
    const b = document.querySelector(".lg-reading-progress .lg-reader");
    if (!b) return null;
    const m = /translateX\(([\d.]+)px\)/.exec(b.style.transform);
    return { image: b.tagName === "IMG", drop: b.classList.contains("lg-drop"), h: b.offsetHeight, w: b.offsetWidth, x: m ? +m[1] : 0, track: b.parentElement.clientWidth,
      bubble: document.querySelector(".lg-reading-progress .lg-bubble")?.textContent ?? null };
  });
  const top = await read();
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(600);
  const end = await read();
  await page.close();
  return { top, end };
}

try {
  // Default: the drop, 22 px, thanks at the end
  for (const k of OPTS) try { wp("option", "delete", k); } catch {}
  let r = await visit();
  assert.ok(r.top?.drop && r.top.h === 22, `default drop: ${JSON.stringify(r.top)}`);
  assert.ok(r.end.x > r.end.track - r.end.w - 10, "the drop reaches the end of the bar");
  assert.ok(r.end.bubble, "the thank-you bubble shows at the end");

  // A GIF at 32 px, keeping its shape
  set("fun_reading_image", gif);
  set("fun_reading_size", "32");
  r = await visit();
  assert.ok(r.top?.image && r.top.h === 32 && r.top.w > 32, `GIF buddy: ${JSON.stringify(r.top)}`);
  assert.ok(r.end.x > r.end.track - r.end.w - 10, "the picture reaches the end of the bar");

  // Empty message: buddy stays, no bubble
  set("fun_reading_text", "");
  r = await visit();
  assert.ok(r.top?.image, "the buddy stays without a message");
  assert.equal(r.end.bubble, null, "no bubble with an empty message");

  // Broken picture: back to the drop
  set("fun_reading_image", `${BASE_URL}/no-such-buddy.gif`);
  r = await visit();
  assert.ok(r.top?.drop && r.top.h === 32, `broken picture falls back to the drop: ${JSON.stringify(r.top)}`);

  // Off: nothing
  set("fun_reading", "false");
  r = await visit();
  assert.equal(r.top, null, "no buddy when switched off");

  assert.deepEqual(errors, [], "page errors");
  console.log("reading-buddy: drop, GIF, size, empty message, broken picture and off OK");
} finally {
  await browser.close();
  wp("post", "delete", id, "--force");
  for (const k of OPTS) {
    try {
      if (saved[k] === null) wp("option", "delete", k);
      else wp("option", "update", k, saved[k]);
    } catch {}
  }
}
