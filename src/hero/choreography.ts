import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { bottomTone, headerLuma, type FrameSequence } from "./sequence";

gsap.registerPlugin(ScrollTrigger);

/**
 * Scroll map (timeline progress 0 → 1), set against the actual footage rather than the clock.
 * The source spends frames 0–82 on a fast cabin push-in and 82–239 on slow cloud/aircraft motion,
 * so the frame map is piecewise to even out perceived speed and to leave holds for the copy.
 *
 *  progress      frames     beat
 *  0.00 – 0.06   0          ANTICIPATION  Act 01 holds on the composed cabin
 *  0.06 – 0.40   0 → 82     DEPARTURE     push-in; Act 01 exits, "Beyond Borders" lives on the wall
 *  0.40 – 0.55   82 → 124   IMMERSION     clouds only — no copy, minimal chrome
 *  0.55 – 0.68   124 → 150  DISSOLVE      clouds part, aircraft slides in from the right
 *  0.68 – 0.86   150 → 239  ARRIVAL       aircraft settles; the promise assembles to its left
 *  0.86 – 1.00   239        HOLD          final frame is stable so the whole message can be read
 */
export const FRAME_MAP: [number, number, number][] = [
  // [progress start, duration, frame at end]
  [0.0, 0.06, 0],
  [0.06, 0.34, 82],
  [0.4, 0.15, 124],
  [0.55, 0.13, 150],
  [0.68, 0.18, 239],
  [0.86, 0.14, 239],
];

/** Progress at which the film reaches its last frame (the flight-path indicator lands here). */
export const FILM_END = 0.86;

/** Resting progress for each act (keyboard focus and tests). */
export const ACT_REST = { origin: 0, borders: 0.26, promise: 0.96 } as const;

/** Progress windows in which each act is legible and interactive. */
export const ACT_WINDOW = { origin: [0, 0.06], borders: [0.22, 0.3], promise: [0.88, 1] } as const;

export interface Choreography {
  timeline: gsap.core.Timeline;
  trigger: ScrollTrigger;
  scrollToProgress: (p: number) => void;
  redraw: () => void;
  destroy: () => void;
}

export function buildChoreography(hero: HTMLElement, seq: () => FrameSequence | null, settleIntro: () => void): Choreography {
  const q = gsap.utils.selector(hero);
  const play = { frame: 0 };
  let lastWash = -1;
  let lastTone = -1;
  let departed = false;
  const compact = matchMedia("(max-width: 899px), (max-aspect-ratio: 1/1)");

  gsap.set(hero, { "--progress": 0, "--fp-progress": 0 });

  const applyChrome = (frame: number) => {
    // Header wash: strength follows the measured luminance behind the header.
    const luma = headerLuma(frame);
    const wash = Math.round(Math.max(0, Math.min(1, (0.66 - luma) / 0.22)) * 0.85 * 50) / 50;
    if (wash !== lastWash) {
      lastWash = wash;
      hero.style.setProperty("--wash", String(wash));
    }
    const tone = bottomTone(frame);
    if (tone !== lastTone) {
      lastTone = tone;
      hero.dataset.fp = String(tone);
    }
  };

  const tl = gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: hero,
      start: "top top",
      end: () => `+=${Math.round(window.innerHeight * (compact.matches ? 3.65 : 4.35))}`,
      pin: true,
      pinSpacing: true,
      scrub: 0.48,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onUpdate: ({ progress }) => {
        if (departed || progress <= 0.022) return;
        departed = true;
        settleIntro();
      },
    },
  });

  // ── Film playhead ───────────────────────────────────────────────────
  for (const [at, dur, frame] of FRAME_MAP) tl.to(play, { frame, duration: dur }, at);
  const render = (force = false) => {
    const p = tl.progress();
    seq()?.draw(play.frame, force);
    applyChrome(play.frame);
    hero.style.setProperty("--progress", p.toFixed(4));
    hero.style.setProperty("--fp-progress", Math.min(1, p / FILM_END).toFixed(4));
    const w = ACT_WINDOW;
    const active = p < w.origin[1] ? "origin" : p > w.borders[0] && p < w.borders[1] ? "borders" : p > w.promise[0] ? "promise" : "none";
    if (hero.dataset.active !== active) hero.dataset.active = active;
  };
  tl.eventCallback("onUpdate", render);

  // ── DEPARTURE · Act 01 leaves as the camera starts to move ─────────
  tl.to(q(".scroll-cue"), { autoAlpha: 0, duration: 0.02 }, 0.004)
    .to(q(".act--origin .line__inner"), { yPercent: -115, stagger: 0.014, duration: 0.06, ease: "power2.in" }, 0.06)
    .to(q(".act--origin .eyebrow, .act--origin .arabic, .origin__foot"), { opacity: 0, y: -14, stagger: 0.01, duration: 0.04 }, 0.06)
    .to(q(".hero__veil--origin"), { opacity: 0, duration: 0.08 }, 0.07);

  // ── "Beyond Borders." lives on the cabin wall, left of the widening window ──
  tl.to(q(".hero__veil--borders"), { opacity: 1, duration: 0.05 }, 0.13)
    .fromTo(q(".act--borders .display .line__inner"), { yPercent: 115 }, { yPercent: 0, stagger: 0.02, duration: 0.055, ease: "power3.out", immediateRender: true }, 0.15)
    .fromTo(q(".route__line i"), { scaleY: 0 }, { scaleY: 1, duration: 0.08, ease: "power1.inOut", immediateRender: true }, 0.19)
    .fromTo(q(".stop__node"), { scale: 0 }, { scale: 1, stagger: 0.045, duration: 0.025, ease: "power3.out", immediateRender: true }, 0.19)
    .fromTo(q(".stop__value .line__inner"), { yPercent: 115 }, { yPercent: 0, stagger: 0.045, duration: 0.05, ease: "power3.out", immediateRender: true }, 0.195)
    .fromTo(q(".stop__label, .route__note"), { opacity: 0, y: 10 }, { opacity: 1, y: 0, stagger: 0.03, duration: 0.04, ease: "power2.out", immediateRender: true }, 0.21)
    // Hold while the window widens, then exit before its glass reaches the column
    // (glass left edge ≈ 0.28 W around frame 45–60, then sweeps across the wall).
    .to(q(".act--borders .line__inner"), { yPercent: -115, stagger: 0.012, duration: 0.04, ease: "power2.in" }, 0.3)
    .to(q(".route, .route__note"), { opacity: 0, y: -12, duration: 0.035 }, 0.3)
    .to(q(".hero__veil--borders"), { opacity: 0, duration: 0.05 }, 0.315);

  // ── IMMERSION · chrome steps back so the footage can breathe ───────
  // Dimmed, never gone: the navigation and enquiry CTA stay findable and clickable mid-film.
  tl.to(q(".nav__links, .nav__aside"), { opacity: 0.55, y: -4, duration: 0.03 }, 0.38)
    .to(q(".flightpath"), { opacity: 0.4, duration: 0.03 }, 0.38)
    .to(q(".nav__links, .nav__aside"), { opacity: 1, y: 0, duration: 0.04 }, 0.66)
    .to(q(".flightpath"), { opacity: 1, duration: 0.04 }, 0.66);

  // ── ARRIVAL · the promise assembles once the aircraft owns the right of frame ──
  tl.to(q(".hero__veil--promise"), { opacity: 1, duration: 0.08 }, 0.72)
    .fromTo(q(".act--promise .eyebrow"), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.03, immediateRender: true }, 0.755)
    .fromTo(q(".act--promise .line__inner"), { yPercent: 115 }, { yPercent: 0, stagger: 0.026, duration: 0.06, ease: "power3.out", immediateRender: true }, 0.765)
    .fromTo(q(".act--promise .lede"), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.04, ease: "power2.out", immediateRender: true }, 0.83)
    .fromTo(q(".promise__cta"), { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.04, ease: "power2.out", immediateRender: true }, 0.85)
    .fromTo(q(".credentials"), { opacity: 0 }, { opacity: 1, duration: 0.035, immediateRender: true }, 0.87);

  // Pad the timeline to exactly 1 so timeline progress === scroll progress.
  tl.set({}, {}, 1);

  const trigger = tl.scrollTrigger!;

  const scrollToProgress = (p: number) => {
    const y = trigger.start + (trigger.end - trigger.start) * p;
    window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
  };

  // Keyboard users: focusing inside an act scrolls the film to where that act is legible.
  const onFocus = (e: FocusEvent) => {
    const act = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!act) return;
    const key = act.dataset.act as keyof typeof ACT_REST;
    const rest = ACT_REST[key];
    if (rest === undefined) return;
    const [lo, hi] = ACT_WINDOW[key];
    if (trigger.progress < lo || trigger.progress > hi) scrollToProgress(rest);
  };
  hero.addEventListener("focusin", onFocus);

  return {
    timeline: tl,
    trigger,
    scrollToProgress,
    redraw: () => render(true),
    destroy() {
      hero.removeEventListener("focusin", onFocus);
      tl.scrollTrigger?.kill();
      tl.kill();
    },
  };
}

/** One-shot entrance for Act 01 (time-based; plays once when the page opens at the top). */
export function playIntro(hero: HTMLElement) {
  const q = gsap.utils.selector(hero);
  const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
  tl.from(q(".nav > *"), { y: -16, opacity: 0, duration: 1.1, stagger: 0.07 }, 0)
    .from(q(".act--origin .eyebrow"), { y: 12, opacity: 0, duration: 1 }, 0.15)
    .from(q(".act--origin .line__inner"), { y: (_i: number, el: HTMLElement) => el.offsetHeight * 1.16, duration: 1.08, stagger: 0.1 }, 0.16)
    .from(q(".act--origin .arabic"), { opacity: 0, y: 10, duration: 1 }, 0.65)
    .from(q(".origin__foot"), { opacity: 0, y: 18, duration: 1.1 }, 0.7)
    .from(q(".flightpath, .scroll-cue"), { opacity: 0, duration: 1.2 }, 0.9);
  return tl;
}
