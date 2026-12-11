import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { FrameSequence, DESKTOP, MOBILE, viewX, noseAt, WINDOW, BORDERS_GLASS_L, type SequenceSource } from "./hero/sequence";
import { buildChoreography, playIntro, ACT_REST, type Choreography } from "./hero/choreography";
import { initSite } from "./site";

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const hero = document.querySelector<HTMLElement>("#hero")!;
const canvas = hero.querySelector<HTMLCanvasElement>(".hero__canvas")!;
const loaderBar = hero.querySelector<HTMLElement>(".loader__bar span")!;

/* ── Capability gate ──────────────────────────────────────────────── */
type Nav = Navigator & {
  connection?: { saveData?: boolean; effectiveType?: string };
  deviceMemory?: number;
};

function staticReason(): string | null {
  const params = new URLSearchParams(location.search);
  if (params.has("static")) return "forced";
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return "reduced-motion";
  const nav = navigator as Nav;
  if (nav.connection?.saveData) return "save-data";
  if (nav.connection?.effectiveType && /(^|-)2g$/.test(nav.connection.effectiveType)) return "slow-network";
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory < 2) return "low-memory";
  const c = document.createElement("canvas");
  if (!c.getContext?.("2d")) return "no-canvas";
  return null;
}

/* ── Static mode: two composed stills, no pin, no scrub ───────────── */
function enterStatic(reason: string) {
  hero.dataset.mode = "static";
  hero.dataset.staticReason = reason;
  const panel = document.createElement("section");
  panel.className = "static-panel";
  panel.setAttribute("aria-label", "Our promise");
  panel.append(hero.querySelector(".act--promise")!);
  hero.after(panel);
  hero.querySelector(".nav__wash")?.remove();
  updateGeometry();
  initSite({ motion: false });
}

/* ── Cinematic mode ───────────────────────────────────────────────── */
const pickSource = (): SequenceSource => (window.innerWidth / window.innerHeight < 1 ? MOBILE : DESKTOP);

let seq: FrameSequence | null = null;
let chor: Choreography | null = null;

function mountSequence(src: SequenceSource) {
  seq?.destroy();
  const s = new FrameSequence(canvas, src);
  seq = s;
  s.onProgress((n, total) => {
    loaderBar.parentElement!.parentElement!.style.setProperty("--load", String(n / total));
    if (n === total) hero.dataset.loaded = "true";
  });
  return s;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** The poster is the film's first frame, already preloaded: resolve once it can paint. */
function posterReady(): Promise<void> {
  const bg = getComputedStyle(hero.querySelector(".hero__poster")!).backgroundImage;
  const url = /url\("?(.*?)"?\)/.exec(bg)?.[1];
  if (!url) return Promise.resolve();
  const img = new Image();
  img.src = url;
  return Promise.race([img.decode().catch(() => {}), wait(4000)]);
}

/** Fresh visit at the top of the page: the first act may enter before the film is ready. */
function freshAtTop() {
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return window.scrollY === 0 && !location.hash && (!nav || nav.type === "navigate");
}

/** Keep the page at the top until the film can follow the scroll. Returns the release. */
function holdScroll(): () => void {
  const block = (e: Event) => e.cancelable && e.preventDefault();
  const keys = new Set([" ", "PageDown", "PageUp", "End", "Home", "ArrowDown", "ArrowUp"]);
  const key = (e: KeyboardEvent) => {
    const t = e.target;
    // Only page-level scrolling keys: buttons, links and fields keep theirs.
    if (keys.has(e.key) && (t === document.body || t === document.documentElement)) e.preventDefault();
  };
  const pin = () => window.scrollY !== 0 && window.scrollTo(0, 0);
  window.addEventListener("wheel", block, { passive: false });
  window.addEventListener("touchmove", block, { passive: false });
  window.addEventListener("keydown", key);
  window.addEventListener("scroll", pin, { passive: true });
  return () => {
    window.removeEventListener("wheel", block);
    window.removeEventListener("touchmove", block);
    window.removeEventListener("keydown", key);
    window.removeEventListener("scroll", pin);
  };
}

/** If the coarse frames are not in by this time after the page opened, use the static hero. */
const FILM_DEADLINE_MS = 8000;

async function enterCinematic() {
  const early = freshAtTop();
  const release = early ? holdScroll() : () => {};
  let s: FrameSequence;
  try {
    s = mountSequence(pickSource());
  } catch (error) {
    release();
    throw error;
  }
  // First 17 frames of the coarse pass = the whole timeline at 1/16 density + both ends.
  const fonts = Promise.race([document.fonts.ready, wait(1500)]);

  // The headline enters over the poster as soon as the poster and fonts are in.
  let intro: gsap.core.Timeline | undefined;
  const settleIntro = () => { if (intro?.isActive()) intro.progress(1); };
  if (early) {
    void Promise.all([fonts, posterReady()]).then(() => {
      if (hero.dataset.mode !== "loading" || intro) return;
      hero.dataset.intro = "on";
      intro = playIntro(hero);
    });
  }

  const film = Promise.all([s.load(17), fonts]).then(() => "film" as const);
  const deadline = wait(Math.max(0, FILM_DEADLINE_MS - performance.now())).then(() => "late" as const);
  const outcome = await Promise.race([film, deadline]).finally(release);

  if (outcome === "late") {
    settleIntro();
    s.destroy();
    seq = null;
    delete hero.dataset.intro;
    enterStatic("slow-network");
    return;
  }

  chor = buildChoreography(hero, () => seq, settleIntro);
  chor.redraw(); // also correct if the page was restored mid-scroll
  hero.dataset.mode = "cinematic";
  delete hero.dataset.intro;

  if (!intro && chor.trigger.progress < 0.02) intro = playIntro(hero);
  initSite({ motion: true });

  // Keep canvas resolution and source aspect in step with the viewport.
  let lastSrc = s.src;
  let raf = 0;
  const onResize = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const next = pickSource();
      if (next !== lastSrc) {
        lastSrc = next;
        const ns = mountSequence(next);
        void ns.load(17).then(() => chor?.redraw());
      } else {
        seq?.resize();
      }
    });
  };
  window.addEventListener("resize", onResize);
}


/* ── Footage-driven layout ────────────────────────────────────────── */
/** Right edges (viewport px) that copy must stay left of, per act. Null in portrait. */
let geo: { originRight: number; bordersRight: number; promiseRight: number; stacked: boolean } | null = null;

function updateGeometry() {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const vars = ["--origin-w", "--borders-w", "--promise-w"];
  const panel = document.querySelector<HTMLElement>(".static-panel");
  const stack = (el: HTMLElement | null, on: boolean) => el && (el.dataset.layout = on ? "stacked" : "column");

  if (W / H < 1) {
    for (const v of vars) hero.style.removeProperty(v);
    geo = null;
    stack(hero, true);
    stack(panel, true);
    return;
  }
  const gutter = parseFloat(getComputedStyle(hero.querySelector(".nav")!).paddingLeft) || 40;
  const gap = Math.max(20, gutter * 0.5);
  const originRight = viewX(DESKTOP, W, H, 0, WINDOW.outerL) - gap;
  const bordersRight = viewX(DESKTOP, W, H, BORDERS_GLASS_L.frame, BORDERS_GLASS_L.sx) - gap;
  let nose = Infinity;
  for (let f = 176; f < 240; f++) {
    const n = noseAt(f);
    if (n !== null) nose = Math.min(nose, viewX(DESKTOP, W, H, f, n));
  }
  const promiseRight = nose - gap * 1.4;
  // Below these widths a side column cannot hold the copy at a dignified size: stack instead.
  const stacked = promiseRight - gutter < 300 || bordersRight - gutter < 240;
  geo = { originRight, bordersRight, promiseRight, stacked };
  stack(hero, stacked);
  hero.style.setProperty("--origin-w", `${Math.max(180, originRight - gutter)}px`);
  hero.style.setProperty("--borders-w", `${Math.max(160, bordersRight - gutter)}px`);
  hero.style.setProperty("--promise-w", `${Math.max(200, promiseRight - gutter)}px`);

  // Static (reduced-motion) panel: the still is centre-cropped, so measure the nose without focal drift.
  if (panel) {
    const still = { ...DESKTOP, focalX: () => 0.5 };
    const r = viewX(still, W, H, 239, noseAt(239)!) - gap * 1.4;
    const narrow = r - gutter < 300;
    stack(panel, narrow);
    panel.style.setProperty("--promise-w", `${Math.max(200, r - gutter)}px`);
    panel.dataset.promiseRight = String(Math.round(r));
  }
}

updateGeometry();
window.addEventListener("resize", updateGeometry);

const reason = staticReason();
if (reason) enterStatic(reason);
else
  enterCinematic().catch((err) => {
    console.error("[hero] cinematic mode failed, falling back to static", err);
    enterStatic("error");
  });

// Prototype controls: features waiting on client input say so plainly instead of faking a response.
const toast = document.querySelector<HTMLElement>(".toast")!;
let toastTimer = 0;
document.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-soon]");
  if (!el) return;
  e.preventDefault();
  const what = el.dataset.soon || "This";
  toast.textContent = `${what} — arriving in the next iteration`;
  toast.dataset.show = "true";
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toast.dataset.show = "false"), 2600);
});

// Debug / test hook (read-only state + seek), harmless in production.
(window as unknown as { __hero: unknown }).__hero = {
  get mode() {
    return hero.dataset.mode;
  },
  get loaded() {
    return seq?.loaded ?? 0;
  },
  get progress() {
    return chor?.trigger.progress ?? 0;
  },
  seek: (p: number) => chor?.scrollToProgress(p),
  acts: ACT_REST,
  get geo() {
    return geo;
  },
};
