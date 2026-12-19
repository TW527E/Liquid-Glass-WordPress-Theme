#!/usr/bin/env node
// Turnstile (Simple CAPTCHA with Cloudflare Turnstile) on the comment form must render whether
// the post was opened directly or reached through the same-document router: the plugin's
// render queue lives in footer inline scripts outside the swapped wrapper.
// Skips when the plugin is not active with comment protection on.
import assert from "node:assert/strict";
import { launchBrowser, openPage, BASE_URL, waitForTheme } from "./lib/playwright.mjs";

const token = (page) => page.waitForFunction(
  () => document.querySelector('#respond [name="cf-turnstile-response"]')?.value,
  null,
  { timeout: 20000 },
).then(() => true, () => false);

const browser = await launchBrowser();
try {
  const { page } = await openPage(browser);
  await page.goto(BASE_URL, { waitUntil: "load" });
  await waitForTheme(page);
  const href = await page.locator(".lg-post-card a[href]").first().getAttribute("href");

  const direct = await browser.newPage();
  await direct.goto(href, { waitUntil: "load" });
  const enabled = await direct.locator("#respond .cf-turnstile").count();
  await direct.close();
  if (!enabled) {
    console.log("turnstile: plugin not active on comments, skipped");
  } else {
    await page.evaluate(() => { window.__sameDocument = true; });
    await page.locator(`a[href="${href}"]`).first().click();
    await page.waitForURL(href);
    assert.ok(await token(page), "Turnstile did not render after a same-document navigation");
    assert.ok(await page.evaluate(() => window.__sameDocument), "The document was reloaded");

    // A second swap between posts renders the new page's widget too.
    const other = await page.evaluate((cur) => [...document.querySelectorAll("a[href]")]
      .map((a) => a.href).find((h) => /[?&]p=\d+$/.test(h) && h !== cur), href);
    if (other) {
      await page.evaluate((h) => {
        const a = document.createElement("a");
        a.href = h;
        a.id = "lg-e2e-jump";
        a.textContent = "next";
        document.querySelector("main").prepend(a);
      }, other);
      await page.click("#lg-e2e-jump");
      await page.waitForURL(other);
      assert.ok(await token(page), "Turnstile did not render after a second swap");
    }
    console.log("turnstile: widget renders after direct load and router swaps");
  }
} finally {
  await browser.close();
}
