import "@tw527e/liquid-glass/style.css";
import "@tw527e/liquid-glass/components.css";
import "./theme.css";
import { createLiquidGlass, type LiquidGlass } from "@tw527e/liquid-glass";
import { initBackground } from "./background";
import { initRouter } from "./router";
import { initFun, launchDrop, type FunConfig } from "./fun";
import {
  initCodeCopy,
  initLegacyBlocks,
  initDialogs,
  initEmoji,
  initCommentCounter,
  initFoldable,
  initLightbox,
  initReadingProgress,
  initSubtitle,
  initToc,
  initHeadingAnchors,
  initCardLinks,
  type FeatureI18n,
  type SubtitleConfig,
} from "./features";
import { initMasonry } from "./masonry";

interface ThemeConfig {
  ajaxUrl?: string;
  upvoteNonce?: string;
  likeNonce?: string;
  cursorMode?: "overlay" | "ipados" | "off";
  defaultTone?: "system" | "false" | "alwayson";
  subtitle?: SubtitleConfig;
  fun?: FunConfig;
  i18n?: FeatureI18n & {
    schemeAuto?: string;
    schemeLight?: string;
    schemeDark?: string;
    commentAs?: string;
    change?: string;
    anchor?: string;
    linkCopied?: string;
  };
}

declare global {
  interface Window {
    __liquidGlass?: LiquidGlass;
    LiquidGlassTheme?: ThemeConfig;
    turnstile?: { reset(widget: HTMLElement): void };
  }
}

type ThemeMode = "auto" | "light" | "dark";

const THEME_STORAGE_KEY = "lg-theme";
const LITE_STORAGE_KEY = "lg-lite";
const THEME_CYCLE: readonly ThemeMode[] = ["auto", "light", "dark"];

let listeners: AbortController | null = null;

function readSavedTheme(): ThemeMode {
  try {
    const v = localStorage.getItem(THEME_STORAGE_KEY);
    if (v === "light" || v === "dark") return v;
  } catch {
    // ignore storage failures (private browsing)
  }
  return "auto";
}

function applyThemeMode(mode: ThemeMode, cfg: ThemeConfig): void {
  const defaultTone = cfg.defaultTone;
  const html = document.documentElement;
  if (mode === "light" || mode === "dark") {
    html.dataset.theme = mode;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  } else {
    try {
      localStorage.removeItem(THEME_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (defaultTone === "alwayson") {
      html.dataset.theme = "dark";
    } else if (defaultTone === "false") {
      html.dataset.theme = "light";
    } else {
      delete html.dataset.theme;
    }
  }

  document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]").forEach((btn) => {
    btn.dataset.themeMode = mode;
    const t = cfg.i18n ?? {};
    const label =
      mode === "auto"
        ? (t.schemeAuto ?? "Color scheme: Auto")
        : mode === "light"
          ? (t.schemeLight ?? "Color scheme: Light")
          : (t.schemeDark ?? "Color scheme: Dark");
    btn.setAttribute("aria-label", label);
  });
}

function readSavedLite(): boolean {
  try {
    return localStorage.getItem(LITE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function syncLiteButtons(lite: boolean): void {
  document.querySelectorAll<HTMLButtonElement>("[data-lite-toggle]").forEach((btn) => {
    btn.setAttribute("aria-pressed", lite ? "true" : "false");
    btn.classList.toggle("is-active", lite);
  });
}

// The toolbar stays put in background view (its image button turns into "return"), so only
// the rest of the header is hidden with the page.
const BG_HIDDEN_REGIONS =
  ".lg-brand, .lg-nav, .lg-toolbar [data-search-focus], .lg-toolbar [data-drawer-open], .lg-hero, .lg-shell, .lg-footer, .lg-reading-progress";
let bgViewTrigger: HTMLElement | null = null;

function setBgView(active: boolean, trigger?: HTMLElement): void {
  const html = document.documentElement;
  const wasActive = html.classList.contains("is-bg-view");
  html.classList.toggle("is-bg-view", active);
  // Hidden page chrome must not stay in the tab order or the accessibility tree.
  document.querySelectorAll<HTMLElement>(BG_HIDDEN_REGIONS).forEach((el) => {
    el.inert = active;
  });
  document.querySelectorAll<HTMLButtonElement>("[data-bg-view]").forEach((btn) => {
    btn.setAttribute("aria-pressed", active ? "true" : "false");
    btn.classList.toggle("is-active", active);
    const label = active ? btn.dataset.labelOn : btn.dataset.labelOff;
    if (label) {
      btn.setAttribute("aria-label", label);
      btn.title = label;
    }
  });
  document.querySelectorAll<HTMLElement>("[data-bg-tools]").forEach((el) => {
    el.hidden = !active;
  });
  if (active && !wasActive) {
    const drawer = trigger?.closest("dialog");
    bgViewTrigger = drawer ? document.querySelector("[data-drawer-open]") : trigger ?? null;
    const focusReturn = () => {
      if (html.classList.contains("is-bg-view")) {
        document.querySelector<HTMLElement>(".lg-toolbar [data-bg-view]")?.focus({ preventScroll: true });
      }
    };
    if (drawer) drawer.addEventListener("close", focusReturn, { once: true });
    else focusReturn();
  } else if (!active && wasActive) {
    bgViewTrigger?.focus({ preventScroll: true });
    bgViewTrigger = null;
  }
}

let liveRegion: HTMLElement | null = null;

/** Polite screen-reader announcement shared by the page features. */
export function announce(text: string): void {
  if (!liveRegion || !liveRegion.isConnected) {
    liveRegion = document.createElement("div");
    liveRegion.className = "lg-sr-only";
    liveRegion.setAttribute("aria-live", "polite");
    liveRegion.setAttribute("role", "status");
    document.body.append(liveRegion);
  }
  liveRegion.textContent = "";
  window.setTimeout(() => {
    if (liveRegion) liveRegion.textContent = text;
  }, 60);
}

let pageListeners: AbortController | null = null;
let currentTheme: ThemeMode = "auto";
let shuffleBackground: (() => void) | null = null;

function syncFxMotion(lite: boolean): void {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  document.documentElement.classList.toggle("lg-fx-motion", coarse && !lite);
}

/** Once per document: the glass instance, the wallpaper, and listeners that outlive a page swap. */
function initTheme(): void {
  teardownTheme();

  const cfg = window.LiquidGlassTheme ?? {};
  const controller = new AbortController();
  const { signal } = controller;
  listeners = controller;

  currentTheme = readSavedTheme();
  applyThemeMode(currentTheme, cfg);

  try {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) document.documentElement.classList.add("lg-save-data");
  } catch {
    // ignore
  }

  const bgRoot = document.querySelector<HTMLElement>(".lg-bg");
  const maps = bgRoot?.dataset.maps || undefined;

  const cursorMode = cfg.cursorMode ?? "overlay";
  const cursorOption =
    cursorMode === "off"
      ? false
      : {
          hideNative: cursorMode === "ipados",
          ignore: "[data-lg-cursor='off'], #wpadminbar, #wpadminbar *",
        };

  const glass = createLiquidGlass({
    background: bgRoot ?? undefined,
    maps,
    cursor: cursorOption,
  });
  window.__liquidGlass = glass;

  shuffleBackground = initBackground(signal);

  if (readSavedLite()) glass.setLite(true);

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && document.documentElement.classList.contains("is-bg-view")) {
        setBgView(false);
      }
    },
    { signal },
  );

  initPage();
}

/** Everything bound to the page's own elements; run again after a same-document navigation. */
function initPage(): void {
  pageListeners?.abort();
  const controller = new AbortController();
  const { signal } = controller;
  pageListeners = controller;

  const cfg = window.LiquidGlassTheme ?? {};
  const glass = window.__liquidGlass;
  if (!glass) return;
  applyThemeMode(currentTheme, cfg);

  const heroInner = document.querySelector<HTMLElement>(".lg-hero__inner");
  if (heroInner && !heroInner.classList.contains("lg-glass")) {
    heroInner.classList.add("lg-glass", "lg-glass--clear");
    heroInner.setAttribute("data-refract", "");
    glass.refresh();
  }

  document.querySelectorAll<HTMLButtonElement>("[data-bg-shuffle]").forEach((btn) => {
    btn.hidden = !shuffleBackground;
    btn.addEventListener("click", () => shuffleBackground?.(), { signal });
  });

  const syncLite = () => {
    const lite = glass.isLite();
    syncLiteButtons(lite);
    syncFxMotion(lite);
  };
  document.addEventListener("lg:lite", syncLite, { signal });
  document.addEventListener("lg:full", syncLite, { signal });
  syncLite();

  // Theme Auto / Light / Dark cycler
  document.querySelectorAll<HTMLButtonElement>("[data-theme-toggle]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        const nextIdx = (THEME_CYCLE.indexOf(currentTheme) + 1) % THEME_CYCLE.length;
        currentTheme = THEME_CYCLE[nextIdx];
        applyThemeMode(currentTheme, cfg);
        if (cfg.fun?.theme) btn.classList.add("has-orbit");
        glass.refresh();
      },
      { signal },
    );
  });

  // Lite mode toggle
  document.querySelectorAll<HTMLButtonElement>("[data-lite-toggle]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        const isLite = !glass.isLite();
        glass.setLite(isLite);
        try {
          if (isLite) localStorage.setItem(LITE_STORAGE_KEY, "1");
          else localStorage.removeItem(LITE_STORAGE_KEY);
        } catch {
          // ignore
        }
      },
      { signal },
    );
  });

  // Focus search input smoothly
  document.querySelectorAll<HTMLButtonElement>("[data-search-focus]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        const input = document.querySelector<HTMLInputElement>(".lg-search-form__input");
        if (!input) return;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        input.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
        input.focus({ preventScroll: true });
      },
      { signal },
    );
  });

  // View background mode
  document.querySelectorAll<HTMLButtonElement>("[data-bg-view]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        setBgView(!document.documentElement.classList.contains("is-bg-view"), btn);
      },
      { signal },
    );
  });

  // Back to top
  document.querySelectorAll<HTMLButtonElement>("[data-back-to-top]").forEach((btn) => {
    btn.addEventListener(
      "click",
      () => {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (cfg.fun?.launch) launchDrop(btn);
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      },
      { signal },
    );
  });

  // Page features
  const i18n = cfg.i18n ?? {};
  initDialogs(signal, i18n, () => glass.refresh());
  initLightbox(signal, i18n);
  initMasonry(signal, () => glass.refresh());
  initCodeCopy(signal, i18n);
  initLegacyBlocks(signal);
  initToc(signal, i18n);
  initHeadingAnchors(signal, i18n);
  initCardLinks(signal);
  initReadingProgress(signal, cfg.fun?.reading);
  initFoldable(signal, i18n);
  initEmoji(signal);
  initCommentCounter(signal);
  initSubtitle(signal, cfg.subtitle);
  if (cfg.fun) initFun(cfg.fun, signal);

  // Likes: status hearts and comment hearts, one per item per browser.
  bindVotes(signal, cfg, {
    selector: "[data-upvote-post]",
    idKey: "upvotePost",
    action: "lg_upvote_shuoshuo",
    nonce: cfg.upvoteNonce,
    field: "post_id",
    countSelector: ".lg-upvote-btn__count",
    doneClass: "is-upvoted",
    storageKey: VOTED_STORAGE_KEY,
  });
  bindVotes(signal, cfg, {
    selector: "[data-like-comment]",
    idKey: "likeComment",
    action: "lg_like_comment",
    nonce: cfg.likeNonce,
    field: "comment_id",
    countSelector: ".lg-comment__like-count",
    doneClass: "is-liked",
    storageKey: LIKED_STORAGE_KEY,
  });
  initCommentForm(signal, i18n);
}

const VOTED_STORAGE_KEY = "lg-upvoted";
const LIKED_STORAGE_KEY = "lg-comment-liked";

function readVoted(key: string): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveVoted(key: string, set: Set<string>): void {
  try {
    localStorage.setItem(key, JSON.stringify([...set].slice(-500)));
  } catch {
    // ignore
  }
}

/** A handful of small glass bubbles float out of a heart when it is tapped. */
function popGlassBubbles(host: HTMLElement): void {
  if (!host.classList.contains("lg-comment__like")) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < 7; i++) {
    const b = document.createElement("span");
    b.className = "lg-glass-pop";
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
    const dist = 28 + Math.random() * 26;
    b.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
    b.style.setProperty("--dy", `${Math.sin(angle) * dist - 6}px`);
    b.style.setProperty("--s", `${8 + Math.random() * 9}px`);
    b.style.setProperty("--h", String(Math.round(320 + Math.random() * 60)));
    b.style.animationDelay = `${Math.random() * 90}ms`;
    b.setAttribute("aria-hidden", "true");
    b.addEventListener("animationend", () => b.remove(), { once: true });
    host.append(b);
  }
}

interface VoteOptions {
  selector: string;
  idKey: string;
  action: string;
  nonce?: string;
  field: string;
  countSelector: string;
  doneClass: string;
  storageKey: string;
}

/**
 * The server counts one vote per browser. Make the browser's id here, before the first vote:
 * a cookie is shared by every tab, and the Web Locks API lets only one tab at a time check and
 * create it, so two fresh tabs voting together still send the same id. Without Web Locks, tabs
 * that start together each post a candidate to localStorage, wait, and all take the last one.
 */
async function ensureVoterId(): Promise<void> {
  const has = () => /(?:^|;\s*)lg_voter=[a-f0-9]{32}(?:;|$)/.test(document.cookie);
  const set = (id: string) => {
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `lg_voter=${id}; path=/; max-age=31536000; samesite=lax${secure}`;
  };
  const make = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  if (navigator.locks) {
    await navigator.locks.request("lg-voter", () => { if (!has()) set(make()); });
    return;
  }
  if (has()) return;
  const mine = make();
  try {
    localStorage.setItem("lg-voter-claim", mine);
  } catch {
    return set(mine);
  }
  await new Promise((resolve) => setTimeout(resolve, 60));
  if (has()) return;
  let winner = mine;
  try {
    winner = localStorage.getItem("lg-voter-claim") ?? mine;
  } catch {
    // Storage went away: keep our own id.
  }
  set(/^[a-f0-9]{32}$/.test(winner) ? winner : mine);
}

function bindVotes(signal: AbortSignal, cfg: ThemeConfig, o: VoteOptions): void {
  const voted = readVoted(o.storageKey);
  const label = (btn: HTMLButtonElement, count: number): void => {
    const tpl = btn.dataset.labelTemplate;
    if (tpl) btn.setAttribute("aria-label", tpl.replace("%d", String(count)));
  };
  document.querySelectorAll<HTMLButtonElement>(o.selector).forEach((btn) => {
    const id = btn.dataset[o.idKey];
    btn.setAttribute("aria-pressed", "false");
    if (id && voted.has(id)) {
      btn.classList.add(o.doneClass);
      btn.setAttribute("aria-pressed", "true");
    }
    btn.addEventListener(
      "click",
      async () => {
        if (!id || !cfg.ajaxUrl || !o.nonce || btn.classList.contains(o.doneClass)) return;
        btn.disabled = true;
        // Optimistic pop: the heart reacts on the tap, the count follows the server.
        btn.classList.add("is-popping");
        window.setTimeout(() => btn.classList.remove("is-popping"), 700);
        popGlassBubbles(btn);
        try {
          await ensureVoterId();
          const res = await fetch(cfg.ajaxUrl, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
            body: new URLSearchParams({ action: o.action, nonce: o.nonce, [o.field]: id }),
          });
          const json = res.ok ? ((await res.json()) as { success?: boolean; data?: { count?: number } }) : null;
          if (!json?.success || typeof json.data?.count !== "number") throw new Error("vote failed");
          const countEl = btn.querySelector<HTMLElement>(o.countSelector);
          if (countEl) countEl.textContent = String(json.data.count);
          btn.classList.remove("is-error");
          btn.classList.add(o.doneClass);
          btn.setAttribute("aria-pressed", "true");
          label(btn, json.data.count);
          announce(btn.getAttribute("aria-label") ?? String(json.data.count));
          voted.add(id);
          saveVoted(o.storageKey, voted);
        } catch {
          btn.classList.add("is-error");
          announce(btn.dataset.errorText ?? "Could not record your like. Please try again.");
          window.setTimeout(() => btn.classList.remove("is-error"), 2400);
        } finally {
          btn.disabled = false;
        }
      },
      { signal },
    );
  });
}

// On a direct load the plugin already binds a delegated reply handler at DOMContentLoaded.
const initialTurnstile = !!document.querySelector(".comment-form .cf-turnstile");

/**
 * The comment form starts small: just the message box. Name, email and website unfold once the
 * visitor starts writing, unless the browser already remembers them (then they stay folded
 * away). Without JavaScript every field is visible.
 */
function initCommentForm(signal: AbortSignal, i18n: { commentAs?: string; change?: string } = {}): void {
  const form = document.querySelector<HTMLFormElement>(".lg-comment-form");
  const message = form?.querySelector<HTMLTextAreaElement>("#comment");
  if (!form || !message) return;
  const widget = form.querySelector<HTMLElement>(".cf-turnstile");
  if (widget && !initialTurnstile) {
    document.addEventListener("click", (event) => {
      if (event.target instanceof Element && event.target.closest(".comment-reply-link, #cancel-comment-reply-link")) {
        // Newer Simple Turnstile versions already reset moved widgets in a MutationObserver.
        if (!("cfturnstileMoved" in widget)) window.turnstile?.reset(widget);
      }
    }, { signal });
  }
  if (!form.querySelector(".lg-comment-form__field--id")) return;
  form.querySelector(".lg-comment-form__as")?.remove();
  form.classList.remove("is-compact", "is-known");
  if (form.hasAttribute("data-editing-identity")) return;
  const required = [...form.querySelectorAll<HTMLInputElement>(".lg-comment-form__field--id input[required]")];
  // A remembered commenter has nothing to fill in; keep the form compact for them.
  const name = form.querySelector<HTMLInputElement>("#author");
  if (name && required.length > 0 && required.every((i) => i.value.trim() !== "")) {
    form.classList.add("is-known");
    const as = document.createElement("p");
    as.className = "lg-comment-form__as";
    const [before, after = ""] = (i18n.commentAs ?? "Commenting as %s").split("%s");
    const strong = document.createElement("strong");
    strong.textContent = name.value.trim();
    const change = document.createElement("button");
    change.type = "button";
    change.textContent = i18n.change ?? "Change";
    change.addEventListener(
      "click",
      () => {
        form.setAttribute("data-editing-identity", "");
        form.classList.remove("is-known", "is-compact");
        as.remove();
        name.focus();
      },
      { signal },
    );
    as.append(before, strong, after, change);
    form.querySelector(".form-submit")?.before(as);
  }
  if (message.value.trim() !== "") return;
  form.classList.add("is-compact");
  const open = () => form.classList.remove("is-compact");
  message.addEventListener("focus", open, { signal, once: true });
  message.addEventListener("input", open, { signal, once: true });
  // A failed submit (empty required field) must show the field it complains about.
  form.addEventListener("invalid", open, { signal, capture: true });
}

/** Before a same-document navigation replaces the page. */
function teardownPage(): void {
  setBgView(false);
  pageListeners?.abort();
  pageListeners = null;
}

function teardownTheme(): void {
  teardownPage();
  listeners?.abort();
  listeners = null;
  window.__liquidGlass?.destroy();
  window.__liquidGlass = undefined;
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initTheme, { once: true });
} else {
  initTheme();
}

const GLASS_SELECTOR = ".lg-glass, [data-lg-refract], [data-refract]";

function glassIn(root: HTMLElement): HTMLElement[] {
  return [root, ...root.querySelectorAll<HTMLElement>(GLASS_SELECTOR)].filter((el) => el.matches(GLASS_SELECTOR));
}

/** Visible composite glass has its displacement map and wallpaper copies ready. */
function glassReady(): boolean {
  for (const layer of document.querySelectorAll<HTMLElement>(".lg-refract--composite")) {
    const card = layer.parentElement;
    if (!card) continue;
    const rect = card.getBoundingClientRect();
    if (!rect.height || rect.top >= innerHeight || rect.bottom <= 0) continue;
    if (!card.hasAttribute("data-refract-ready")) return false;
    for (const img of layer.querySelectorAll("img")) {
      if (!img.complete || !img.naturalWidth) return false;
    }
  }
  return true;
}

initRouter({
  beforeSwap(page) {
    teardownPage();
    const glass = window.__liquidGlass;
    if (glass) for (const el of glassIn(page)) glass.remove(el);
  },
  afterSwap(page) {
    const glass = window.__liquidGlass;
    if (glass) for (const el of glassIn(page)) glass.add(el);
    initPage();
    glass?.refresh();
    // "New image on every page": the document no longer reloads, so pick the next one here.
    if (window.LGBG?.config.rotate === "page") shuffleBackground?.();
  },
  ready() {
    const deadline = performance.now() + 650;
    return new Promise((resolve) => {
      const check = (): void => {
        if (performance.now() >= deadline || glassReady()) resolve();
        else requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
  },
});

window.addEventListener("pagehide", teardownTheme);
// Restored from the back/forward cache: listeners were aborted on pagehide, so bind everything again.
// Feature inits are idempotent: generated controls use delegated listeners and the TOC keeps its anchor.
window.addEventListener("pageshow", (e) => {
  if (e.persisted) initTheme();
});
