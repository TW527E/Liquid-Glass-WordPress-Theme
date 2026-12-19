/**
 * Balanced waterfall for post streams ([data-lg-masonry]).
 *
 * - Each card goes into the column that is currently shortest, so the visual order stays close
 *   to newest → oldest. The DOM order is never changed: keyboard and screen-reader order match
 *   the page source.
 * - Photo shapes are clamped server-side (4:5 … 16:10), so no single card can tower over the
 *   others. Covers without a known size get their ratio once the image loads.
 * - When the columns end at different heights, the last photo of each shorter column grows to
 *   absorb the gap (object-fit: cover), so every column ends on the same line. If the gap is
 *   too large for that to look right, the gap is left alone instead of distorting the photo.
 * - CSS owns the column count (--lg-masonry-cols). With one column, or without JavaScript, the
 *   stream is an ordinary grid.
 */

const MIN_R = 0.8;
const MAX_R = 1.6;

function columnsFor(grid: HTMLElement, count: number): number {
  const css = parseInt(getComputedStyle(grid).getPropertyValue("--lg-masonry-cols"), 10);
  return Math.max(1, Math.min(Number.isFinite(css) ? css : 1, count));
}

function reset(grid: HTMLElement, items: HTMLElement[]): void {
  grid.classList.remove("is-laid");
  grid.style.removeProperty("--lg-masonry-h");
  grid.style.removeProperty("--lg-col-w");
  for (const el of items) {
    el.classList.remove("is-stretched");
    el.style.removeProperty("--lg-x");
    el.style.removeProperty("--lg-y");
    el.style.removeProperty("--lg-cover-h");
  }
}

function watchUnknownRatios(grid: HTMLElement, signal: AbortSignal): void {
  grid.querySelectorAll<HTMLImageElement>(".lg-post-card__cover").forEach((img) => {
    const card = img.closest<HTMLElement>(".lg-post-card");
    if (!card || card.style.getPropertyValue("--lg-cover-r")) return;
    const apply = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const r = Math.min(MAX_R, Math.max(MIN_R, img.naturalWidth / img.naturalHeight));
      card.style.setProperty("--lg-cover-r", r.toFixed(4));
    };
    if (img.complete) apply();
    else img.addEventListener("load", apply, { once: true, signal });
  });
}

function setup(grid: HTMLElement, signal: AbortSignal, onSettle?: () => void): void {
  let frame = 0;
  let settle = 0;
  /** Positions and sizes from the last layout: the glass only needs telling when they change. */
  let laidOut = "";

  const layout = () => {
    frame = 0;
    const items = [...grid.children].filter((el): el is HTMLElement => el instanceof HTMLElement);
    const cols = columnsFor(grid, items.length);
    if (cols <= 1) {
      if (grid.classList.contains("is-laid")) reset(grid, items);
      laidOut = "";
      return;
    }

    const style = getComputedStyle(grid);
    const gap = parseFloat(style.columnGap) || parseFloat(style.rowGap) || 20;
    const colW = (grid.clientWidth - gap * (cols - 1)) / cols;
    grid.style.setProperty("--lg-col-w", `${colW}px`);
    grid.classList.add("is-laid");

    // Measure natural heights in one pass (no stretch applied).
    for (const el of items) el.classList.remove("is-stretched");
    const heights = items.map((el) => el.offsetHeight);

    const colH: number[] = new Array(cols).fill(0);
    const last: (HTMLElement | null)[] = new Array(cols).fill(null);
    items.forEach((el, i) => {
      let c = 0;
      for (let k = 1; k < cols; k++) if (colH[k] < colH[c] - 1) c = k;
      el.style.setProperty("--lg-x", `${c * (colW + gap)}px`);
      el.style.setProperty("--lg-y", `${colH[c]}px`);
      colH[c] += heights[i] + gap;
      last[c] = el;
    });

    const bottom = Math.max(...colH) - gap;
    for (let c = 0; c < cols; c++) {
      const el = last[c];
      const diff = bottom - (colH[c] - gap);
      if (!el || diff < 2) continue;
      const cover = el.querySelector<HTMLElement>(":scope > .lg-post-card__cover-link:not(.lg-post-card__art)");
      if (!cover) continue;
      const h = cover.offsetHeight;
      if (h === 0 || diff > h * 0.9) continue;
      el.style.setProperty("--lg-cover-h", `${h + diff}px`);
      el.classList.add("is-stretched");
    }
    grid.style.setProperty("--lg-masonry-h", `${Math.max(0, bottom)}px`);

    const signature = `${colW}|${items.map((el) => `${el.style.getPropertyValue("--lg-x")},${el.style.getPropertyValue("--lg-y")},${el.style.getPropertyValue("--lg-cover-h")}`).join(";")}`;
    if (signature === laidOut) return;
    laidOut = signature;
    if (onSettle) {
      clearTimeout(settle);
      settle = window.setTimeout(onSettle, 160);
    }
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(layout);
  };

  const ro = new ResizeObserver(schedule);
  ro.observe(grid);
  for (const el of grid.children) ro.observe(el);

  watchUnknownRatios(grid, signal);
  layout();

  signal.addEventListener("abort", () => {
    ro.disconnect();
    cancelAnimationFrame(frame);
    clearTimeout(settle);
  });
}

export function initMasonry(signal: AbortSignal, onSettle?: () => void): void {
  document.querySelectorAll<HTMLElement>("[data-lg-masonry]").forEach((grid) => setup(grid, signal, onSettle));
}
