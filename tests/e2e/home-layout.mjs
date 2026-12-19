#!/usr/bin/env node
// Home page: magazine front + balanced waterfall, whole-card clicks, Back during a page switch,
// and comment hearts.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { launchBrowser, openPage, BASE_URL, waitForTheme } from "./lib/playwright.mjs";

// The server remembers a heart per visitor for a day; forget test votes so the suite can rerun.
const wp = (php) => execFileSync("docker", ["compose", "--profile", "cli", "run", "--rm", "-T", "wpcli", "eval", php], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
const forgetVotes = () => wp(`global $wpdb; $wpdb->query("DELETE FROM {$wpdb->options} WHERE option_name LIKE '\\_transient\\_%lg\\_vote%'");`);

const browser = await launchBrowser();
try {
  // Wide screen: the waterfall columns end on the same line and nothing scrolls sideways.
  const { page } = await openPage(browser, { viewport: { width: 1440, height: 900 } });
  await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await waitForTheme(page);
  const wide = await page.evaluate(() => {
    const grid = document.querySelector("[data-lg-masonry]");
    const cards = grid ? [...grid.children] : [];
    const cols = new Map();
    for (const c of cards) {
      const r = c.getBoundingClientRect();
      const x = Math.round(r.left);
      cols.set(x, Math.max(cols.get(x) ?? 0, r.bottom));
    }
    return {
      lead: document.querySelectorAll(".lg-lead > .lg-post-card").length,
      featured: !!document.querySelector(".lg-lead > .lg-post-card--featured"),
      laid: grid?.classList.contains("is-laid") ?? false,
      count: cards.length,
      bottoms: [...cols.values()],
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  assert.ok(wide.lead >= 1 && wide.featured, "home page should open with a cover story");
  assert.equal(wide.overflow, false, "home page scrolls sideways");
  if (wide.count >= 2 && wide.laid) {
    const spread = Math.max(...wide.bottoms) - Math.min(...wide.bottoms);
    assert.ok(spread <= 6, `waterfall columns should end together, spread ${spread}px`);
  }

  // A click anywhere on a card opens its article; a tag link still goes to the tag.
  const card = page.locator(".lg-masonry .lg-post-card, .lg-lead .lg-post-card--side").first();
  const href = await card.locator(".lg-post-card__link").getAttribute("href");
  await card.locator(".lg-post-card__meta, .lg-meta").first().click();
  await page.waitForURL((u) => u.href === href);
  // Back pressed during the page switch must land on the home page, not show the article.
  await page.goBack();
  await page.waitForURL(`${BASE_URL}/`);
  await page.waitForFunction(() => !document.documentElement.classList.contains("lg-navigating"));
  await page.waitForTimeout(300);
  assert.ok(await page.locator(".lg-lead").count(), "Back during the switch left the article under the home address");

  // Phone: one column, no sideways scroll, and no card taller than the screen.
  const phone = await openPage(browser, { viewport: { width: 390, height: 844 } });
  await phone.page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
  await waitForTheme(phone.page);
  const narrow = await phone.page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > innerWidth,
    tallest: Math.max(0, ...[...document.querySelectorAll(".lg-masonry > .lg-post-card")].map((c) => c.getBoundingClientRect().height)),
  }));
  assert.equal(narrow.overflow, false, "phone home page scrolls sideways");
  assert.ok(narrow.tallest <= 844, `a waterfall card is taller than the phone screen (${Math.round(narrow.tallest)}px)`);

  // Comment hearts: the first heart on a post with comments counts once and is remembered.
  const withComments = await page.evaluate(async (base) => {
    for (const id of [73, 68, 70, 75, 76, 72]) {
      const html = await (await fetch(`${base}/?p=${id}`)).text();
      if (html.includes("data-like-comment")) return id;
    }
    return 0;
  }, BASE_URL);
  if (withComments) {
    // Article pages keep a CAPTCHA connection open, so wait for load rather than network idle.
    await page.goto(`${BASE_URL}/?p=${withComments}`, { waitUntil: "load" });
    await waitForTheme(page);
    await page.evaluate(() => localStorage.removeItem("lg-comment-liked"));
    await page.reload({ waitUntil: "load" });
    await waitForTheme(page);
    const heart = page.locator(".lg-comment__like").first();
    const commentId = Number(await heart.getAttribute("data-like-comment"));
    forgetVotes();
    const before = Number((await heart.locator(".lg-comment__like-count").textContent()) || 0);
    await heart.click();
    await page.waitForFunction(() => document.querySelector(".lg-comment__like")?.getAttribute("aria-pressed") === "true");
    const after = Number(await heart.locator(".lg-comment__like-count").textContent());
    assert.equal(after, before + 1, "heart count should go up by one");
    await heart.click();
    await page.waitForTimeout(400);
    assert.equal(Number(await heart.locator(".lg-comment__like-count").textContent()), after, "a second tap must not count again");
    wp(`update_comment_meta(${commentId}, 'lg_likes', ${before});`);
    forgetVotes();
  } else {
    console.log("home-layout: no post with comments, heart check skipped");
  }

  console.log("home-layout: OK", JSON.stringify({ wide, narrow, withComments }));
} finally {
  await browser.close();
}
