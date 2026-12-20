/**
 * Same-document navigation between the theme's own pages.
 *
 * A full page load hands the viewport to the browser between the old and the new document,
 * and some Chromium browsers (Vivaldi) paint their own background there for a few frames.
 * Fetching the next page and swapping the page wrapper keeps the wallpaper, the glass and
 * the document alive, so there is nothing in between to flash.
 *
 * Anything this cannot handle safely falls back to a normal navigation.
 */

export interface RouterHooks {
  /** The old page is about to be removed. */
  beforeSwap(page: HTMLElement): void;
  /** The new page is in the document. */
  afterSwap(page: HTMLElement): void;
  /** Resolves when the new page's glass has painted (or a timeout passed). */
  ready(): Promise<void>;
}

const PAGE = "[data-lg-page]";
const SKIP_PATH = /^\/(?:wp-admin|wp-login\.php|wp-json|xmlrpc\.php|wp-content|wp-includes|feed)(?:[/?#]|$)|\/feed\/?$/i;
const FILE_EXT = /\.(?:jpe?g|png|gif|webp|avif|svg|ico|pdf|zip|gz|rar|7z|mp3|mp4|webm|mov|txt|xml|json|csv|docx?|xlsx?|pptx?)$/i;

interface NavState {
  lgRouter: true;
  scrollY: number;
}

let hooks: RouterHooks | null = null;
let inflight: AbortController | null = null;
/** The inflight navigation has already swapped the page; only a new navigation may stop it. */
let committed = false;
let homePath = "/";
/** The document URL (without hash) whose page is currently in the DOM. */
let rendered = "";

function pageKey(url: URL | Location): string {
  return url.origin + url.pathname + url.search;
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Whether the URL is one of this site's HTML pages that the router may load. */
function routable(url: URL): boolean {
  if (url.origin !== location.origin) return false;
  if (!url.pathname.startsWith(homePath)) return false;
  const path = "/" + url.pathname.slice(homePath.length);
  if (SKIP_PATH.test(path) || FILE_EXT.test(url.pathname)) return false;
  const action = url.searchParams.get("action");
  if (action || url.searchParams.has("preview") || url.searchParams.has("customize_changeset_uuid")) return false;
  if (url.searchParams.has("replytocom")) return false;
  return true;
}

function samePageHash(url: URL): boolean {
  return url.hash !== "" && url.pathname === location.pathname && url.search === location.search;
}

function linkFromEvent(e: MouseEvent): HTMLAnchorElement | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const target = e.target instanceof Element ? e.target : null;
  const link = target?.closest<HTMLAnchorElement>("a[href]");
  if (!link || link.closest("#wpadminbar, [data-lg-no-router]")) return null;
  if (link.target && link.target !== "_self") return null;
  if (link.hasAttribute("download")) return null;
  const rel = (link.getAttribute("rel") ?? "").split(/\s+/);
  if (rel.includes("external")) return null;
  return link;
}

/** Stylesheets and style blocks the new page needs that this document does not have yet. */
function mergeHead(next: Document): Promise<unknown> {
  const loads: Promise<unknown>[] = [];
  const have = new Set(
    [...document.head.querySelectorAll<HTMLLinkElement | HTMLStyleElement>("link[rel~='stylesheet'], style")].map(
      (el) => el.id || (el instanceof HTMLLinkElement ? el.href : el.textContent),
    ),
  );
  for (const el of next.head.querySelectorAll<HTMLLinkElement | HTMLStyleElement>("link[rel~='stylesheet'], style")) {
    const key = el.id || (el instanceof HTMLLinkElement ? el.href : el.textContent);
    if (have.has(key)) continue;
    const copy = document.importNode(el, true);
    if (copy instanceof HTMLLinkElement) {
      loads.push(
        new Promise((resolve) => {
          copy.addEventListener("load", resolve, { once: true });
          copy.addEventListener("error", resolve, { once: true });
        }),
      );
    }
    document.head.append(copy);
  }
  return Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 3000))]);
}

const PAGE_METADATA = [
  "link[rel~='canonical'], link[rel~='shortlink'], link[rel~='alternate'], link[rel~='prev'], link[rel~='next']",
  "meta[name='description'], meta[name='robots'], meta[property^='og:'], meta[property^='article:']",
  "meta[name^='twitter:'], script[type='application/ld+json']",
].join(", ");

function syncMetadata(next: Document): void {
  document.head.querySelectorAll(PAGE_METADATA).forEach((el) => el.remove());
  next.head.querySelectorAll(PAGE_METADATA).forEach((el) => document.head.append(document.importNode(el, true)));
}

// A second navigation may need a script the first one has appended but not finished loading.
const pendingScripts = new Map<string, Promise<void>>();
/** WordPress inline companions of a handle: wp_localize_script, wp_add_inline_script, i18n. */
const WP_INLINE = /-js-(?:extra|before|after|translations)$/;

// Imported scripts are inert. Replay page scripts in order, loading each shared WordPress
// dependency once and rerunning only changed inline companions (e.g. Turnstile's render queue).
async function loadScripts(next: Document, page: HTMLElement, signal: AbortSignal): Promise<void> {
  const have = new Set([...document.scripts].filter((s) => !page.contains(s)).map((s) => s.src));
  const scripts = [
    ...next.head.querySelectorAll<HTMLScriptElement>(":scope > script"),
    ...page.querySelectorAll<HTMLScriptElement>("script"),
    ...next.body.querySelectorAll<HTMLScriptElement>(":scope > script"),
  ];
  for (const old of scripts) {
    if (signal.aborted) return;
    const type = old.type.trim().toLowerCase();
    if (type && !/^(?:text\/javascript|application\/javascript|module)$/.test(type)) continue;
    const local = page.contains(old);
    if (!local && !old.src) {
      if (!WP_INLINE.test(old.id)) continue;
      const current = document.getElementById(old.id);
      if (current?.textContent === old.textContent) continue;
      current?.remove();
    }
    const src = old.src;
    if (src && (have.has(src) || pendingScripts.has(src))) {
      const pending = pendingScripts.get(src);
      if (pending) await pending;
      continue;
    }
    const s = document.createElement("script");
    for (const { name, value } of old.attributes) s.setAttribute(name, value);
    s.textContent = old.textContent;
    if (src) {
      have.add(src);
      s.async = false;
      pendingScripts.set(src, new Promise<void>((resolve) => {
        s.addEventListener("load", () => resolve(), { once: true });
        s.addEventListener("error", () => { s.remove(); resolve(); }, { once: true });
      }));
    }
    if (local) old.replaceWith(s);
    else document.body.append(s);
    if (src) {
      await pendingScripts.get(src);
      pendingScripts.delete(src);
    }
  }
}

/** Keep the admin bar's own menus (and their listeners); only refresh page-specific items. */
function syncAdminBar(next: Document): void {
  const nextRoot = next.getElementById("wp-admin-bar-root-default");
  const root = document.getElementById("wp-admin-bar-root-default");
  if (!nextRoot || !root) return;
  const current = new Map([...root.children].map((li) => [li.id, li]));
  let anchor: Element | null = null;
  for (const li of [...nextRoot.children]) {
    const old = li.id ? current.get(li.id) : undefined;
    const fresh = document.importNode(li, true);
    if (old) {
      current.delete(li.id);
      if (!old.classList.contains("menupop") && old.outerHTML !== li.outerHTML) old.replaceWith(fresh);
      anchor = old.isConnected ? old : fresh;
    } else {
      if (anchor) anchor.after(fresh);
      else root.prepend(fresh);
      anchor = fresh;
    }
  }
  for (const stale of current.values()) {
    if (!stale.classList.contains("menupop")) stale.remove();
  }
}

function scrollToTarget(url: URL, scrollY: number | null): void {
  if (scrollY !== null) {
    window.scrollTo({ top: scrollY, behavior: "instant" });
    return;
  }
  let id = url.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    // Malformed percent escapes can still be part of a literal ID.
  }
  const target = id ? document.getElementById(id) : null;
  if (target) target.scrollIntoView({ behavior: "instant", block: "start" });
  else window.scrollTo({ top: 0, behavior: "instant" });
}

function rememberScroll(): void {
  const state: NavState = { ...(history.state ?? {}), lgRouter: true, scrollY: window.scrollY };
  history.replaceState(state, "");
}

function cancelNavigation(): void {
  inflight?.abort();
  inflight = null;
  document.documentElement.classList.remove("lg-navigating", "lg-glass-wait");
}

async function navigate(url: URL, mode: "push" | "pop", scrollY: number | null = null): Promise<void> {
  if (!hooks) return void location.assign(url.href);
  cancelNavigation();
  const controller = new AbortController();
  inflight = controller;
  committed = false;
  document.documentElement.classList.add("lg-navigating");

  let next: Document;
  let finalUrl: URL;
  try {
    const res = await fetch(url.href, {
      credentials: "same-origin",
      headers: { Accept: "text/html" },
      signal: controller.signal,
    });
    finalUrl = new URL(res.url || url.href);
    finalUrl.hash = url.hash;
    if (!(res.headers.get("content-type") ?? "").includes("text/html") || !routable(finalUrl)) {
      throw new Error("not a theme page");
    }
    const html = await res.text();
    if (controller.signal.aborted) return;
    next = new DOMParser().parseFromString(html, "text/html");
    if (!next.querySelector(PAGE)) throw new Error("no page wrapper");
    await mergeHead(next);
  } catch (error) {
    if (controller.signal.aborted) return;
    cancelNavigation();
    // Let the browser show whatever it is (a redirect to the login page, a file, an error).
    if (mode === "pop") location.reload();
    else location.assign(url.href);
    void error;
    return;
  }
  if (controller.signal.aborted) return;

  let scripts: Promise<void> | undefined;
  const swap = (): void => {
    // The transition callback can run after another click or Back. Commit URL and DOM together.
    if (controller.signal.aborted) return;
    if (mode === "push") {
      rememberScroll();
      history.pushState({ lgRouter: true, scrollY: 0 } satisfies NavState, "", finalUrl.href);
    } else if (finalUrl.href !== location.href) {
      history.replaceState(history.state, "", finalUrl.href);
    }
    rendered = pageKey(finalUrl);
    committed = true;
    const oldPage = document.querySelector<HTMLElement>(PAGE);
    const newPage = document.importNode(next.querySelector<HTMLElement>(PAGE)!, true);
    if (oldPage) {
      hooks!.beforeSwap(oldPage);
      oldPage.replaceWith(newPage);
    } else {
      document.body.prepend(newPage);
    }
    document.title = next.title;
    document.body.className = next.body.className;
    const lang = next.documentElement.getAttribute("lang");
    if (lang) document.documentElement.lang = lang;
    syncAdminBar(next);
    syncMetadata(next);
    scripts = loadScripts(next, newPage, controller.signal);
    if (controller.signal.aborted) return;
    hooks!.afterSwap(newPage);
    scrollToTarget(finalUrl, scrollY);
  };

  const vt = !reducedMotion() && typeof document.startViewTransition === "function"
    ? document.startViewTransition(swap)
    : null;
  if (vt) {
    // A transition skipped by a following navigation (a form post, a reload) rejects these.
    vt.finished.catch(() => {});
    const ready = vt.ready.catch(() => {});
    await vt.updateCallbackDone.catch(() => {});
    if (controller.signal.aborted) return;
    // Rendering is suppressed inside the update callback, so wait for the glass here instead:
    // hold the old snapshot (paused animation) until the new page's glass has painted.
    const html = document.documentElement;
    html.classList.add("lg-glass-wait");
    await ready;
    if (controller.signal.aborted) return;
    await hooks.ready();
    if (controller.signal.aborted) return;
    html.classList.remove("lg-glass-wait");
  } else {
    swap();
  }
  // A script that never answers must not leave the page marked as loading.
  await Promise.race([scripts, new Promise((r) => setTimeout(r, 5000))]);
  if (controller.signal.aborted) return;
  inflight = null;
  document.documentElement.classList.remove("lg-navigating");

  const main = document.getElementById("main");
  if (main && !finalUrl.hash) main.focus({ preventScroll: true });
  document.dispatchEvent(new CustomEvent("lg:navigate", { detail: { url: finalUrl.href } }));
}

export function initRouter(h: RouterHooks): void {
  if (hooks || !document.querySelector(PAGE)) return;
  hooks = h;
  rendered = pageKey(location);
  try {
    // The site may live in a subdirectory; the brand link points at its home.
    const home = document.querySelector<HTMLAnchorElement>("a[rel~='home'][href]")?.href ?? "/";
    homePath = new URL(home, location.href).pathname.replace(/[^/]*$/, "") || "/";
  } catch {
    homePath = "/";
  }

  // Our own history entries restore their scroll position after the swap.
  history.scrollRestoration = "manual";
  if (!history.state?.lgRouter) history.replaceState({ ...(history.state ?? {}), lgRouter: true, scrollY: window.scrollY }, "");
  // A full reload or leaving the site should restore scroll the browser's way.
  window.addEventListener("pagehide", () => {
    cancelNavigation();
    rememberScroll();
    history.scrollRestoration = "auto";
  });
  window.addEventListener("pageshow", () => {
    history.scrollRestoration = "manual";
  });
  // Back/forward changes the entry before popstate, so record the position as the reader goes.
  let saveTimer = 0;
  window.addEventListener(
    "scroll",
    () => {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        if (!inflight && pageKey(location) === rendered) rememberScroll();
      }, 150);
    },
    { passive: true },
  );

  document.addEventListener("click", (e) => {
    const link = linkFromEvent(e);
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (!routable(url)) return;
    if (pageKey(url) === rendered && (samePageHash(url) || url.href === location.href)) {
      if (inflight && !committed) cancelNavigation();
      if (samePageHash(url)) return;
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reducedMotion() ? "instant" : "smooth" });
      return;
    }
    e.preventDefault();
    void navigate(url, "push");
  });

  // GET forms such as search.
  document.addEventListener("submit", (e) => {
    const form = e.target instanceof HTMLFormElement ? e.target : null;
    if (!form || e.defaultPrevented || form.method.toLowerCase() !== "get") return;
    if (form.target && form.target !== "_self") return;
    if (form.closest("#wpadminbar, [data-lg-no-router]")) return;
    const url = new URL(form.action || location.href, location.href);
    if (!routable(url)) return;
    const submitter = (e as SubmitEvent).submitter;
    const data = new FormData(form, submitter instanceof HTMLElement ? submitter : undefined);
    url.search = new URLSearchParams([...data].filter((p): p is [string, string] => typeof p[1] === "string")).toString();
    e.preventDefault();
    void navigate(url, "push");
  });

  window.addEventListener("popstate", (e) => {
    const state = e.state as NavState | null;
    const url = new URL(location.href);
    // A fragment entry within the page that is already shown: the browser scrolls by itself.
    if (pageKey(url) === rendered) {
      if (inflight && !committed) cancelNavigation();
      return;
    }
    void navigate(url, "pop", state?.lgRouter ? state.scrollY : null);
  });
}
