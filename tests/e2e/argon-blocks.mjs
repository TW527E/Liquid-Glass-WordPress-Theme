#!/usr/bin/env node
// Argon's blocks in old posts: tinted with the colour picked in the editor, collapse blocks
// and tab panels work (click and keyboard), and GitHub cards render as the theme's card.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { launchBrowser, openPage, BASE_URL, waitForTheme } from "./lib/playwright.mjs";

const wp = (...args) =>
  execFileSync("docker", ["compose", "--profile", "cli", "run", "--rm", "-T", "wpcli", ...args], { stdio: ["ignore", "pipe", "ignore"] })
    .toString()
    .trim();
const id = wp("post", "create", "wp-content/themes/liquid-glass/tests/e2e/fixtures/argon-blocks.html", "--post_title=Argon blocks (e2e)", "--post_status=publish", "--porcelain")
  .split("\n")
  .pop();
assert.match(id, /^\d+$/, "could not create the test post");

const browser = await launchBrowser();
try {
  const { page } = await openPage(browser, { viewport: { width: 1100, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE_URL}/?p=${id}`, { waitUntil: "load" });
  await waitForTheme(page);

  const tones = await page.evaluate(() =>
    [...document.querySelectorAll(".wp-block-argon-alert, .wp-block-argon-admonition, .wp-block-argon-collapse")].map((e) => ({
      style: e.getAttribute("style"),
      bg: getComputedStyle(e).backgroundColor,
    })),
  );
  assert.deepEqual(tones.map((t) => t.style), ["--sc-tone:#f75676", "--sc-tone:#4fd69c", "--sc-tone:#7889e8", "--sc-tone:#fc7c5f", null, null]);
  // The alert used to be painted solid #7889e8 (rgb 120 137 232) with white text.
  assert.notEqual(tones[2].bg, "rgb(120, 137, 232)", "the alert should be tinted, not solid");

  const collapse = () =>
    page.evaluate(() => {
      const c = document.querySelector(".wp-block-argon-collapse");
      return {
        collapsed: c.classList.contains("collapsed"),
        shown: getComputedStyle(c.querySelector(".collapse-block-body")).display !== "none",
        expanded: c.querySelector(".collapse-block-title").getAttribute("aria-expanded"),
      };
    });
  assert.deepEqual(await collapse(), { collapsed: true, shown: false, expanded: "false" });
  await page.click(".wp-block-argon-collapse .collapse-block-title");
  assert.deepEqual(await collapse(), { collapsed: false, shown: true, expanded: "true" });
  await page.focus(".wp-block-argon-collapse .collapse-block-title");
  await page.keyboard.press("Enter");
  assert.deepEqual(await collapse(), { collapsed: true, shown: false, expanded: "false" });

  // A title holding a link: the chevron is the button (named by the title), the link stays a link.
  const linked = () =>
    page.evaluate(() => {
      const c = [...document.querySelectorAll(".wp-block-argon-collapse")].find((b) => b.querySelector(".collapse-block-title a"));
      const icon = c.querySelector(".collapse-icon");
      const title = c.querySelector(".collapse-block-title");
      return {
        titleRole: title.getAttribute("role"),
        iconRole: icon.getAttribute("role"),
        name: document.getElementById(icon.getAttribute("aria-labelledby") ?? "")?.textContent,
        expanded: icon.getAttribute("aria-expanded"),
        shown: getComputedStyle(c.querySelector(".collapse-block-body")).display !== "none",
      };
    });
  assert.deepEqual(await linked(), { titleRole: null, iconRole: "button", name: "標題裡有連結", expanded: "false", shown: false });
  await page.focus(".collapse-block-title:has(a) .collapse-icon");
  await page.keyboard.press(" ");
  assert.deepEqual(await linked(), { titleRole: null, iconRole: "button", name: "標題裡有連結", expanded: "true", shown: true });
  await page.click(".collapse-block-title:has(a) .collapse-block-title-inner", { position: { x: 4, y: 8 } });
  assert.equal((await linked()).expanded, "false", "clicking the title text still toggles");

  const second = await page.$(".argon-tabpanel .nav-link:not(.active)");
  await second.scrollIntoViewIfNeeded();
  const before = { url: page.url(), y: await page.evaluate(() => scrollY) };
  await second.click();
  const tabs = await page.evaluate(() => ({
    shown: [...document.querySelectorAll(".argon-tabpanel .tab-pane")].filter((p) => getComputedStyle(p).display !== "none").map((p) => p.id),
    selected: [...document.querySelectorAll(".argon-tabpanel .nav-link")].map((l) => l.getAttribute("aria-selected")),
    y: scrollY,
  }));
  assert.deepEqual(tabs.shown, ["tp1-1"]);
  // Arrow keys move focus and the shown pane along the tablist (wrapping), Home goes first.
  await page.keyboard.press("ArrowRight");
  const afterArrow = await page.evaluate(() => ({ focus: document.activeElement?.id, shown: document.querySelector(".argon-tabpanel .tab-pane.active")?.id }));
  assert.deepEqual(afterArrow, { focus: "tp1-0-tab", shown: "tp1-0" });
  await page.keyboard.press("End");
  assert.equal(await page.evaluate(() => document.querySelector(".argon-tabpanel .tab-pane.active")?.id), "tp1-1");
  assert.deepEqual(tabs.selected, ["false", "true"]);
  assert.equal(page.url(), before.url, "a tab should not change the URL");
  assert.ok(Math.abs(tabs.y - before.y) < 2, "a tab should not scroll the page");

  // A block saved without the editor's wp-block-argon-* class still gets it (and its styles).
  const unclassed = await page.evaluate(() => {
    const c = [...document.querySelectorAll(".collapse-block")].find((b) => b.textContent.includes("展開的折疊區塊"));
    return { cls: c.classList.contains("wp-block-argon-collapse"), radius: getComputedStyle(c).borderTopLeftRadius };
  });
  assert.deepEqual(unclassed, { cls: true, radius: "16px" });

  const github = await page.evaluate(() => ({
    card: document.querySelector(".lg-prose .lg-sc-github")?.getAttribute("href"),
    old: !!document.querySelector(".github-info-card"),
  }));
  assert.deepEqual(github, { card: "https://github.com/TW527E/liquid-glass", old: false });
  assert.deepEqual(errors, []);
  console.log("argon-blocks: ok");
} finally {
  await browser.close();
  wp("post", "delete", id, "--force");
}
