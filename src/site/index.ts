import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createBoard } from "./board";
import { initEnquiry, type Enquiry } from "./enquiry";
import { initCursor } from "./cursor";
import { headlineReveals, arrivalFigures, printTilt, wordmark } from "./finish";
import { boardingPass } from "./pass";
import { chartStamps } from "./stamp";
import { M } from "./motion";
import { createScrollNavigation } from "./scroll";

gsap.registerPlugin(ScrollTrigger);

export interface SiteOptions {
  /** Full motion (pins, scrubs, sky blend). False in the hero's static mode. */
  motion: boolean;
}

const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector<T>(s)!;
const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];

const SKY: Record<string, string> = {
  cream: "#efe9db",
  haze: "#d5e1e6",
  apricot: "#f1d6b9",
  night: "#0c1d42",
  dawn: "#f3ede2",
};

let started = false;

/** Wide landscape screens get the pinned horizontal sequences; everything else scrolls natively. */
const PIN_QUERY = "(min-width: 900px) and (min-aspect-ratio: 101/100)";

export function initSite({ motion }: SiteOptions) {
  if (started) return;
  started = true;
  const root = document.documentElement;
  root.classList.toggle("motion-on", motion);
  const isRTL = () => root.dir === "rtl";
  const menu = initNavigationMenu();

  const scrollToEl = createScrollNavigation(motion, PIN_QUERY);

  // In-page links (nav, footer, hero CTAs) go through the same scroller and move focus for keyboard users.
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href")!.slice(1);
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
    if (menu.contains(a)) menu.close();
    history.replaceState(null, "", `#${id}`);
    scrollToEl(target, () => {
      const focusable = target.matches("[tabindex], a, button, input") ? target : target.querySelector<HTMLElement>("h1, h2");
      if (focusable && !focusable.hasAttribute("tabindex") && !focusable.matches("a, button, input")) focusable.setAttribute("tabindex", "-1");
      focusable?.focus({ preventScroll: true });
    });
  });

  const enquiry = initEnquiry(scrollToEl);
  bindPlanButtons(enquiry);

  arrival(motion);
  holidays(motion, isRTL);
  care(motion);
  archive(motion, isRTL);
  companies(motion);
  chartStamps();
  artReady();
  sitebar(motion);
  boardingPass(motion);
  wordmark(motion);
  if (motion) {
    sky();
    headlineReveals();
    arrivalFigures();
    printTilt();
    initCursor(PIN_QUERY);
  }

  ScrollTrigger.sort();
  ScrollTrigger.refresh();
  // The browser resolves a deep link before the film pin inserts its scroll space.
  // Resolve it again once the full page has its final scroll coordinates.
  const hash = location.hash;
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const linkedSection = hash && (!nav || nav.type === "navigate") ? document.getElementById(hash.slice(1)) : null;
  if (linkedSection?.closest("main")) {
    requestAnimationFrame(() => {
      if (location.hash === hash) linkedSection.scrollIntoView({ behavior: "instant", block: "start" });
    });
  }
  // Late-loading images change layout heights; keep trigger positions honest. Lazy images keep arriving
  // after the load event, so every image that finishes loading schedules one (debounced) refresh.
  window.addEventListener("load", () => ScrollTrigger.refresh(), { once: true });
  let refreshTimer = 0;
  let lastHeight = root.scrollHeight;
  document.addEventListener(
    "load",
    (e) => {
      if (!(e.target instanceof HTMLImageElement)) return;
      clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        if (Math.abs(root.scrollHeight - lastHeight) < 2) return;
        ScrollTrigger.refresh();
        lastHeight = root.scrollHeight;
      }, 250);
    },
    true,
  );
}

function initNavigationMenu() {
  const menu = $<HTMLDialogElement>("#site-menu");
  const triggers = $$<HTMLButtonElement>("[data-open-menu]");
  const compact = matchMedia("(max-width: 1100px)");
  for (const button of triggers) {
    button.addEventListener("click", () => {
      if (menu.open) return;
      menu.showModal();
      button.setAttribute("aria-expanded", "true");
    });
  }
  menu.addEventListener("close", () => {
    for (const button of triggers) button.setAttribute("aria-expanded", "false");
  });
  menu.addEventListener("click", (event) => {
    if (event.target === menu) menu.close();
  });
  compact.addEventListener("change", (event) => {
    if (!event.matches && menu.open) menu.close();
  });
  document.documentElement.classList.add("menu-ready");
  return menu;
}

/* The destination photographs start loading once the hero film has finished (or when the visitor is
   about three screens from the Holidays section, or after 8 s): they sit far below the fold and
   would otherwise fetch alongside the first hero frames. Same pixels, later request. */
function artReady() {
  const root = document.documentElement;
  const hero = document.getElementById("hero");
  let done = false;
  const observers: (IntersectionObserver | MutationObserver)[] = [];
  const t = window.setTimeout(go, 8000);
  function go() {
    if (done) return;
    done = true;
    root.classList.add("art-ready");
    clearTimeout(t);
    for (const o of observers) o.disconnect();
  }
  if (hero?.dataset.loaded === "true") return go();
  if (hero) {
    const mo = new MutationObserver(() => hero.dataset.loaded === "true" && go());
    mo.observe(hero, { attributes: true, attributeFilter: ["data-loaded"] });
    observers.push(mo);
  }
  const holidays = document.getElementById("holidays");
  if (holidays) {
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && go(), { rootMargin: "300% 0px" });
    io.observe(holidays);
    observers.push(io);
  }
}

/* ── Sky: one fixed layer blends between the sampled tones ───────────── */
function sky() {
  const layer = $(".sky");
  const sections = $$<HTMLElement>("[data-sky]");
  document.documentElement.classList.add("sky-on");
  gsap.set(layer, { backgroundColor: SKY[sections[0].dataset.sky!] });
  for (let i = 1; i < sections.length; i++) {
    const from = SKY[sections[i - 1].dataset.sky!];
    const to = SKY[sections[i].dataset.sky!];
    if (from === to) continue;
    const next = sections[i].dataset.sky;
    // Into night and out of it, the sky layer changes while the corporate section is covering the whole
    // screen: the visible hand-off is that section's own dusk and dawn horizons, never a half-blend
    // of navy and cream (which is grey). Light-to-light changes are short and happen between blocks.
    const st: ScrollTrigger.Vars =
      next === "night"
        ? { trigger: sections[i], start: "top -2%", end: "top -12%", scrub: true }
        : from === SKY.night
          ? { trigger: sections[i - 1], start: "bottom 190%", end: "bottom 140%", scrub: true }
          : { trigger: sections[i], start: "top 72%", end: "top 42%", scrub: true };
    gsap.fromTo(layer, { backgroundColor: from }, { backgroundColor: to, ease: "none", immediateRender: false, scrollTrigger: st });
  }
}

/* ── Site header: appears when the film releases, follows section tone ── */
function sitebar(motion: boolean) {
  const bar = $(".sitebar");
  const links = $$<HTMLAnchorElement>(".sitebar__links a");
  const show = (on: boolean) => {
    bar.dataset.show = String(on);
    bar.toggleAttribute("inert", !on);
  };
  show(false);
  ScrollTrigger.create({ trigger: "#site", start: "top 68px", onToggle: (s) => show(s.isActive), end: "max" });
  ScrollTrigger.create({
    trigger: ".companies",
    start: "top 68px",
    end: "bottom 68px",
    onToggle: (s) => {
      bar.dataset.theme = s.isActive ? "dark" : "light";
      document.documentElement.classList.toggle("is-night", s.isActive);
    },
  });
  // The whole page as one flight along the bar's bottom edge, with a waypoint for every act: each one
  // lights as the plane passes it, and the plane banks with the speed of the scroll.
  const trip = $(".trip", bar);
  const plane = $(".trip__plane", bar);
  const stops = ["#holidays", "#care", "#archive", "#companies", "#plan"]
    .map((id) => document.querySelector<HTMLElement>(id))
    .filter((el): el is HTMLElement => !!el)
    .map((sec) => {
      const dot = document.createElement("i");
      dot.className = "trip__wp";
      trip.append(dot);
      return { sec, dot, at: 0 };
    });
  const bank = motion ? gsap.quickTo(plane, "rotate", { duration: 0.5, ease: "power2.out" }) : null;
  ScrollTrigger.create({
    trigger: "#site",
    start: "top top",
    end: "max",
    onUpdate: (s) => {
      bar.style.setProperty("--trip", s.progress.toFixed(4));
      for (const w of stops) w.dot.classList.toggle("is-passed", s.progress >= w.at - 0.002);
      bank?.(gsap.utils.clamp(-14, 14, s.getVelocity() / -260));
    },
    onRefresh: (s) => {
      const span = Math.max(1, s.end - s.start);
      for (const w of stops) {
        const top = w.sec.getBoundingClientRect().top + window.scrollY;
        w.at = gsap.utils.clamp(0, 1, (top - s.start) / span);
        w.dot.style.left = `${(w.at * 100).toFixed(2)}%`;
      }
    },
  });
  // Level off when the scroll stops.
  if (bank) ScrollTrigger.addEventListener("scrollEnd", () => bank(0));
  for (const a of links) {
    const sec = document.querySelector(a.getAttribute("href")!);
    if (!sec) continue;
    ScrollTrigger.create({
      trigger: sec,
      start: "top 50%",
      end: "bottom 50%",
      onToggle: (s) => (s.isActive ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")),
    });
  }
}

/* ── 02 · Arrival: the sentence settles word by word ───────────────── */
function arrival(motion: boolean) {
  const statement = $("[data-words]");
  const words: HTMLElement[] = [];
  const split = (node: Node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent!.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) frag.append(" ");
          else {
            const w = document.createElement("span");
            w.className = "w";
            w.textContent = part;
            words.push(w);
            frag.append(w);
          }
        }
        child.replaceWith(frag);
      } else split(child);
    }
  };
  if (!motion) return;
  split(statement);
  const section = $("#arrival");
  const aperture = $(".arrival__window", section);
  const landscape = gsap.matchMedia();
  landscape.add(PIN_QUERY, () => {
    // The cabin-window silhouette opens out into a print as the pinned film releases.
    const tl = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: { trigger: section, start: "top 94%", end: "top 22%", scrub: 0.62 },
    });
    tl.fromTo(aperture, { clipPath: "inset(7% 13% round 40% 40% 36% 36%)" }, { clipPath: "inset(0% 0% round 0% 0% 0% 0%)" }, 0)
      .fromTo($("img", aperture), { scale: 1.15, yPercent: 4 }, { scale: 1, yPercent: 0 }, 0)
      .fromTo(section, { "--compass": -14 }, { "--compass": 7 }, 0);
  });
  gsap.fromTo(
    words,
    { yPercent: 38, opacity: 0.82, rotate: -1.5 },
    {
      yPercent: 0,
      rotate: 0,
      opacity: 1,
      ease: "power3.out",
      duration: 0.75,
      stagger: { each: 0.055 },
      scrollTrigger: { trigger: statement, start: "top 86%", toggleActions: "play none none none" },
    },
  );
}

/** Keyboard focus on an off-screen item inside a pinned horizontal strip: scroll the page so the item slides into view. */
function followFocus(container: HTMLElement, st: ScrollTrigger, distance: () => number, isRTL: () => boolean) {
  const onFocus = (e: FocusEvent) => {
    container.scrollLeft = 0; // browsers may try to scroll the clipped box itself
    const el = e.target as HTMLElement;
    const r = el.getBoundingClientRect();
    const gutter = parseFloat(getComputedStyle(document.documentElement).fontSize) * 2;
    const inView = r.left >= 0 && r.right <= window.innerWidth;
    if (inView) return;
    const d = distance();
    if (d <= 0) return;
    const delta = isRTL() ? -(window.innerWidth - r.right - gutter) : r.left - gutter;
    const p = Math.min(1, Math.max(0, st.progress + delta / d));
    window.scrollTo({ top: st.start + (st.end - st.start) * p, behavior: "instant" as ScrollBehavior });
  };
  container.addEventListener("focusin", onFocus);
  return () => container.removeEventListener("focusin", onFocus);
}

/* ── 03 · Holidays: departures board + filmstrip ─────────────────────── */
function holidays(motion: boolean, isRTL: () => boolean) {
  const section = $("#holidays");
  const reels = $$<HTMLElement>(".reel", section);
  const moods = $$<HTMLButtonElement>(".mood", section);
  const board = createBoard($(".board", section), motion);
  const feature = $(".departures__feature", section);
  const featureArt = $(".frame__art", feature);
  const outgoing = $(".departures__outgoing", feature);
  const caption = $(".departures__caption > div", feature);
  const featureName = $(".departures__name", feature);
  const featureRegion = $(".departures__region", feature);
  const featurePlan = $<HTMLButtonElement>(".departures__plan", feature);

  const boardData = (reel: HTMLElement) => ({
    title: reel.dataset.title!,
    rows: $$<HTMLElement>(".frame", reel).map((f) => [f.dataset.dest!, f.dataset.country!, $(".frame__gate", f).textContent!.replace("Gate ", "")]),
  });

  let current = reels[0].dataset.mood!;
  let featureTransition: gsap.core.Timeline | undefined;
  for (const r of reels) r.hidden = r.dataset.mood !== current;

  // The board flips in the first time it scrolls into view.
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      board.show(boardData(reels.find((r) => r.dataset.mood === current)!));
    },
    { threshold: 0.35 },
  );
  io.observe($(".board", section));

  for (const btn of moods) {
    btn.addEventListener("click", () => {
      const mood = btn.dataset.mood!;
      if (mood === current) return;
      current = mood;
      for (const b of moods) b.setAttribute("aria-pressed", String(b === btn));
      const next = reels.find((r) => r.dataset.mood === mood)!;
      board.show(boardData(next));
      for (const r of reels) r.hidden = r !== next;
      const lead = $(".frame", next);
      const destination = lead.dataset.dest!;
      const previousImage = getComputedStyle(featureArt).backgroundImage;
      feature.dataset.art = lead.dataset.art;
      featureName.textContent = destination;
      featureRegion.textContent = lead.dataset.country!;
      featurePlan.dataset.plan = destination;
      featurePlan.setAttribute("aria-label", `Plan a trip to ${destination}`);
      // Keep the outgoing frame under the next photograph while its aperture opens.
      if (motion) {
        const settledImage = featureTransition?.isActive() && featureTransition.progress() < 0.42 ? outgoing.style.backgroundImage : previousImage;
        featureTransition?.kill();
        outgoing.style.backgroundImage = settledImage;
        const side = isRTL() ? "inset(0% 85% 0% 0%)" : "inset(0% 0% 0% 85%)";
        featureTransition = gsap.timeline({ onComplete: () => { outgoing.style.removeProperty("background-image"); } });
        featureTransition.fromTo(featureArt, { clipPath: side, opacity: 0.62, scale: 1.07 }, {
          clipPath: "inset(0% 0% 0% 0%)", opacity: 1, scale: 1, ...M.support, clearProps: "clipPath,opacity,transform",
        }, 0).fromTo(caption, { y: 11, opacity: 0.6 }, { y: 0, opacity: 1, ...M.micro, clearProps: "opacity,transform" }, 0.08);
      }
    });
  }

  // Now boarding: pointing at a destination lights its row on the board (and its gate flaps).
  const rows = $$(".board__row", section);
  for (const reel of reels)
    $$(".frame", reel).forEach((f, i) => {
      const on = (v: boolean) => rows[i]?.classList.toggle("is-boarding", v && reel.dataset.mood === current);
      f.addEventListener("pointerenter", () => on(true));
      f.addEventListener("pointerleave", () => on(false));
      f.addEventListener("focusin", () => on(true));
      f.addEventListener("focusout", () => on(false));
    });

  if (!motion) return;
  const mm = gsap.matchMedia();
  mm.add(PIN_QUERY, () => {
    const strip = $(".filmstrip", section);
    const track = $(".filmstrip__track", section);
    const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);
    const slide = gsap.to(track, {
      x: () => (isRTL() ? 1 : -1) * distance(),
      ease: "none",
      scrollTrigger: {
        trigger: strip,
        start: "center center",
        end: () => `+=${distance()}`,
        pin: true,
        scrub: 0.55,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });
    const stop = followFocus(strip, slide.scrollTrigger!, distance, isRTL);
    // Parallax inside each frame, driven by the horizontal motion.
    for (const art of $$(".frame__art", track)) {
      gsap.fromTo(
        art,
        { xPercent: -6 },
        {
          xPercent: 6,
          ease: "none",
          scrollTrigger: { trigger: art.parentElement!, containerAnimation: slide, start: "left right", end: "right left", scrub: true },
        },
      );
    }
    return stop;
  });
}

/* ── 04 · Care: flight path draws, steps arrive, services index ─────── */
function care(motion: boolean) {
  flightRoute(motion);
  if (!motion) return;
  // No entrance fade here: each step arrives when the plane on the route reaches it.
  const steps = $$(".step");
  // Each picture comes alive as the plane on the route reaches its step (flightRoute fires step:pass).
  // Every card rests in a quiet, still-legible "waiting" state (never blank) and every scene runs the
  // same ~0.75 s, so forward and reverse read alike. fromTo + step-scoped targets keep it deterministic.
  const E = "power3.out";
  const scenes: ((tl: gsap.core.Timeline, q: (s: string) => Element[]) => void)[] = [
    (tl, q) => tl.fromTo(q(".vg-chat__typing"), { opacity: 1, scale: 1 }, { opacity: 0, scale: 0.6, duration: 0.2, immediateRender: true }, 0)
      .fromTo(q(".vg-chat__bubble"), { scale: 0.7, opacity: 0 }, { scale: 1, opacity: 1, transformOrigin: "100% 100%", duration: 0.45, ease: "back.out(1.6)", immediateRender: true }, 0.15)
      .fromTo(q(".vg-chat__meta"), { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: true }, 0.45),
    (tl, q) => tl.fromTo(q(".vg-plan span"), { x: -12, opacity: 0.3 }, { x: 0, opacity: 1, stagger: 0.12, duration: 0.45, ease: E, immediateRender: true }, 0)
      .fromTo(q(".vg-plan svg"), { scale: 0.4 }, { scale: 1, stagger: 0.12, duration: 0.35, ease: "back.out(2)", immediateRender: true }, 0.1),
    (tl, q) => tl.fromTo(q(".vg-stamp__mark"), { scale: 1.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.3, ease: "power4.in", immediateRender: true }, 0)
      .fromTo(q(".vg-stamp__chip"), { y: 6, opacity: 0.35 }, { y: 0, opacity: 1, stagger: 0.1, duration: 0.35, ease: E, immediateRender: true }, 0.3),
    (tl, q) => tl.fromTo(q(".vg-relax__time"), { y: 8, opacity: 0.3 }, { y: 0, opacity: 1, duration: 0.5, ease: E, immediateRender: true }, 0)
      .fromTo(q(".vg-relax__line"), { opacity: 0 }, { opacity: 1, duration: 0.35, immediateRender: true }, 0.4),
  ];
  steps.forEach((step, i) => {
    const tl = gsap.timeline({ paused: true });
    scenes[i]?.(tl, (s) => Array.from(step.querySelectorAll(s)));
    // The plane may already be past this step (reload mid-page): start from the finished state.
    if (step.classList.contains("is-passed")) tl.progress(1);
    step.addEventListener("step:pass", (e) => ((e as CustomEvent<boolean>).detail ? tl.play() : tl.reverse()));
  });
  // Wayfinding: the four sign plates swing down from their hangers like terminal signage and settle
  // with a small overshoot; their lists follow. The motion is the object's own, not a fade-up.
  const signs = { trigger: ".wayfinding", start: "top 85%", toggleActions: "play none none reverse" };
  gsap.fromTo(
    ".sign__plate",
    { rotationX: -88, transformOrigin: "50% 0%", opacity: 0.2 },
    { rotationX: 0, opacity: 1, duration: 1.1, ease: "back.out(2.2)", stagger: 0.09, immediateRender: true, scrollTrigger: signs },
  );
  gsap.fromTo(".sign ul", { opacity: 0 }, { opacity: 1, stagger: 0.09, delay: 0.35, ...M.support, immediateRender: true, scrollTrigger: { ...signs } });
}

/* The logo plane flies a dashed route past the four steps: hops between the numbers
   side by side, one straight line down the stacked steps on narrow screens. */
function flightRoute(motion: boolean) {
  const steps = $(".steps");
  const route = $(".route", steps);
  const svg = $<SVGSVGElement>(".route__svg", route);
  const paths = $$<SVGPathElement>("path", svg);
  const mask = $<SVGPathElement>(".route__mask", svg);
  const plane = $<SVGSVGElement>(".route__plane", route);
  const items = $$(".step", steps);
  let marks: number[] = [];
  let progress = motion ? 0 : 1;

  const draw = () => {
    const box = steps.getBoundingClientRect();
    // Measure the layout, not the entrance animation (steps arrive with a y offset).
    const centres = items.map((li) => {
      const r = $(".step__num", li).getBoundingClientRect();
      const dx = Number(gsap.getProperty(li, "x")) || 0;
      const dy = Number(gsap.getProperty(li, "y")) || 0;
      return { x: r.left + r.width / 2 - dx - box.left, y: r.top + r.height / 2 - dy - box.top };
    });
    const stacked = centres.length > 1 && Math.abs(centres[1].x - centres[0].x) < 10;
    const rtl = getComputedStyle(steps).direction === "rtl";
    let d: string;
    if (stacked) {
      const x = centres[0].x;
      d = `M${x} 0 V${box.height}`;
    } else {
      const hop = Math.min(30, box.width * 0.025);
      const first = centres[0];
      const last = centres[centres.length - 1];
      // Take off just before 01, land past 04.
      const lead = Math.min(90, box.width * 0.06) * (rtl ? -1 : 1);
      const pts = [{ x: first.x - lead, y: first.y }, ...centres, { x: rtl ? 0 : box.width, y: last.y }];
      d = `M${pts[0].x} ${pts[0].y}` + pts.slice(1).map((p, i) => ` Q${(pts[i].x + p.x) / 2} ${Math.min(pts[i].y, p.y) - hop * 2} ${p.x} ${p.y}`).join("");
    }
    svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    for (const p of paths) p.setAttribute("d", d);
    route.classList.toggle("route--stacked", stacked);
    // Where along the route each step's number sits, to light it as the plane passes.
    const total = mask.getTotalLength();
    marks = centres.map((c) => {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i <= 240; i++) {
        const pt = mask.getPointAtLength((total * i) / 240);
        const dist = Math.hypot(pt.x - c.x, pt.y - c.y);
        if (dist < bestD) { bestD = dist; best = i / 240; }
      }
      return best;
    });
    mask.setAttribute("pathLength", "1");
    place();
  };

  const place = () => {
    mask.style.strokeDashoffset = String(1 - progress);
    const total = mask.getTotalLength();
    const at = Math.min(total - 0.5, Math.max(0.5, progress * total));
    const a = mask.getPointAtLength(at - 0.5);
    const b = mask.getPointAtLength(at + 0.5);
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    const pt = mask.getPointAtLength(at);
    plane.style.transform = `translate(${pt.x}px, ${pt.y}px) rotate(${angle}deg)`;
    items.forEach((li, i) => {
      const on = progress >= marks[i] - 0.004;
      if (li.classList.contains("is-passed") === on) return;
      li.classList.toggle("is-passed", on);
      li.dispatchEvent(new CustomEvent("step:pass", { detail: on }));
    });
  };

  draw();
  new ResizeObserver(draw).observe(steps);
  if (!motion) return;
  ScrollTrigger.create({
    trigger: steps,
    start: "top 70%",
    end: () => (route.classList.contains("route--stacked") ? "bottom 55%" : "bottom 45%"),
    scrub: 0.6,
    invalidateOnRefresh: true,
    onUpdate: (st) => { progress = st.progress; place(); },
  });
}

/* ── 05 · Archive: pinned exhibition wall + lightbox ────────────────── */
function archive(motion: boolean, isRTL: () => boolean) {
  const section = $("#archive");
  const imgs = $$<HTMLImageElement>(".exhibit img", section);
  // Horizontally-translated images would lazy-load late: switch them to eager as the wall approaches.
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      for (const i of imgs) i.loading = "eager";
    },
    { rootMargin: "150% 0px" },
  );
  io.observe(section);

  const dialog = $<HTMLDialogElement>(".lightbox", section);
  const full = $<HTMLImageElement>("img", dialog);
  const cap = $(".lightbox__cap", dialog);
  section.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>(".print__open");
    if (!btn) return;
    const img = $<HTMLImageElement>("img", btn);
    full.src = btn.dataset.full!;
    full.alt = img.alt;
    cap.textContent = btn.parentElement!.querySelector(".print__cap")?.textContent ?? "";
    dialog.showModal();
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  if (!motion) return;
  const mm = gsap.matchMedia();
  mm.add(PIN_QUERY, () => {
    const pin = $(".archive__pin", section);
    const wall = $(".archive__wall", section);
    const distance = () => Math.max(0, wall.scrollWidth - window.innerWidth);
    const year = yearTicker($(".archive__year", section), $$<HTMLElement>(".exhibit > li", section), $(".honours", section));
    // The progress ring (cursor) and the timeline plane are driven directly: a custom property written on
    // <html> every scroll tick would re-style the whole document.
    const craft = document.createElement("span");
    craft.className = "archive__craft";
    craft.setAttribute("aria-hidden", "true");
    pin.append(craft);
    let ringCircle: SVGCircleElement | null = null;
    let travel = 0;
    let wallSpan = 0;
    const measure = () => {
      const gutter = parseFloat(getComputedStyle(wall).paddingLeft) || 0;
      travel = Math.max(0, pin.clientWidth - 2 * gutter);
      wallSpan = distance();
      year.measure(Number(gsap.getProperty(wall, "x")) || 0);
    };
    measure();
    const pan = gsap.to(wall, {
      x: () => (isRTL() ? 1 : -1) * distance(),
      ease: "none",
      // All archive indicators follow the rendered wall, including its final glide after input stops.
      onUpdate(this: gsap.core.Tween) {
        const progress = this.progress();
        const direction = isRTL() ? -1 : 1;
        year.update(-direction * progress * wallSpan);
        ringCircle ??= document.querySelector<SVGCircleElement>(".cursor__progress circle");
        ringCircle?.style.setProperty("stroke-dashoffset", (1 - progress).toFixed(4));
        craft.style.transform = `translate3d(${(direction * progress * travel).toFixed(1)}px,0,0)`;
      },
      scrollTrigger: {
        trigger: pin,
        start: "top top",
        end: () => `+=${distance()}`,
        pin: true,
        scrub: 0.7,
        invalidateOnRefresh: true,
        anticipatePin: 1,
        onRefresh: measure,
      },
    });
    year.update(Number(gsap.getProperty(wall, "x")) || 0);
    for (const item of $$(".print, .cert", section)) {
      // Shorter rise, earlier finish: each print has settled before it reaches the centre of the screen.
      gsap.fromTo(item, { y: 36, opacity: 0 }, {
        y: 0,
        opacity: 1,
        ease: "power2.out",
        immediateRender: true,
        scrollTrigger: { trigger: item, containerAnimation: pan, start: "left 100%", end: "left 78%", scrub: true },
      });
    }
    const stopFocus = followFocus(pin, pan.scrollTrigger!, distance, isRTL);
    return () => {
      stopFocus();
      craft.remove();
    };
  });
}

/* The giant year behind the wall: the year of the last dated print that has reached the middle of the
   screen. Undated prints hold the last known year (the wall runs in date order). Digits flip like the
   departures board. */
function yearTicker(el: HTMLElement, items: HTMLElement[], honours?: HTMLElement) {
  const digits = [...(el.textContent ?? "").trim()].map((ch) => {
    const d = document.createElement("span");
    d.className = "archive__digit";
    d.textContent = ch;
    return d;
  });
  el.textContent = "";
  el.append(...digits);
  const dated = items.filter((i) => i.dataset.year);
  let shown = digits.map((d) => d.textContent).join("");
  let left = 0;
  let right = 0;
  let width = 0;
  let rtl = false;
  let marks: { at: number; year: string }[] = [];

  const flipTo = (next: string) => {
    const prev = shown;
    [...next].forEach((ch, i) => {
      const d = digits[i];
      if (!d) return;
      if (prev[i] === ch && d.textContent === ch) return;
      gsap.killTweensOf(d);
      gsap
        .timeline()
        .to(d, { rotateX: -90, opacity: 0.2, duration: 0.18, ease: "power2.in", delay: i * 0.05 })
        .call(() => { d.textContent = ch; })
        .fromTo(d, { rotateX: 90, opacity: 0.2 }, { rotateX: 0, opacity: 1, duration: 0.32, ease: "power3.out" });
    });
    shown = next;
  };

  return {
    measure(wallX: number) {
      width = window.innerWidth;
      rtl = document.documentElement.dir === "rtl";
      marks = dated.map((item) => {
        const r = item.getBoundingClientRect();
        return { at: (rtl ? r.right : r.left) - wallX, year: item.dataset.year! };
      });
      if (honours) {
        const r = honours.getBoundingClientRect();
        left = r.left - wallX;
        right = r.right - wallX;
      }
    },
    update(wallX: number) {
      let current = marks[0]?.year ?? shown;
      for (const mark of marks) if (rtl ? mark.at + wallX > width * 0.45 : mark.at + wallX < width * 0.55) current = mark.year;
      if (current !== shown) flipTo(current);
      if (honours) el.classList.toggle("is-away", rtl ? right + wallX > width * 0.12 : left + wallX < width * 0.88);
    },
  };
}

/* ── 06 · Companies: laptop + phone follow the pillars ───────────────── */
const ANIM =
  ".v-consultant, .opt, .v-actions, .search, .sources, .results tbody tr, .pay, .kpis > div, .centres tr, .toast-ui, .cov-stats > div, .thread__who, .msg--in, .msg--out, .ticket";

function companies(motion: boolean) {
  const stage = $(".tower__stage");
  const devices = $(".devices", stage);
  const pillars = $$<HTMLElement>(".pillar");

  // Number each animatable part so it deals in after the previous one.
  for (const v of $$(".view, .pview", devices))
    $$(ANIM, v).forEach((el, i) => {
      el.classList.add("anim");
      el.style.setProperty("--i", String(i));
    });
  for (const p of $$<SVGPathElement>(".routes__arc", devices)) p.setAttribute("pathLength", "1");

  // Narrow screens: each pillar gets its own inline copy showing only its scene.
  const inline: HTMLElement[] = [];
  for (const p of pillars) {
    const n = p.dataset.pillar!;
    const copy = devices.cloneNode(true) as HTMLElement;
    copy.classList.add("devices--inline");
    copy.dataset.own = n;
    copy.dataset.active = motion ? "-1" : n;
    copy.querySelector(`[data-scene="${n}"]`)?.classList.add("is-own");
    copy.querySelector(`[data-pscene="${n}"]`)?.classList.add("is-own");
    // Keep the copy light: drop every scene this pillar doesn't show.
    for (const v of copy.querySelectorAll(".view:not(.is-own), .pview:not(.is-own), .lock")) v.remove();
    const wrap = document.createElement("div");
    wrap.className = "pillar__devices";
    const cap = document.createElement("p");
    cap.className = "devices__cap";
    cap.textContent = "Illustrative interface · example data";
    wrap.append(copy, cap);
    p.append(wrap);
    inline.push(copy);
  }
  if (motion) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          el.dataset.active = el.dataset.own!;
          io.unobserve(el);
        }
      },
      { threshold: 0.3 },
    );
    for (const c of inline) io.observe(c);
  }

  devices.dataset.active = "0";
  // Entrance: the stage rises out of the dark and turns from a steep angle to its resting three-quarter
  // view as the section arrives, scrubbed so it runs identically in reverse. The resting values match
  // the CSS (.laptop rotateY 7deg / rotateX 2deg).
  if (motion) {
    gsap.fromTo(
      $(".laptop", devices),
      { y: 56, opacity: 0, rotationY: 18, rotationX: 9 },
      {
        y: 0, opacity: 1, rotationY: 7, rotationX: 2, ease: "power2.out", immediateRender: true,
        scrollTrigger: { trigger: ".tower", start: "top 88%", end: "top 38%", scrub: 0.6 },
      },
    );
  }
  for (const p of pillars) {
    ScrollTrigger.create({
      trigger: p,
      start: "top 55%",
      end: "bottom 55%",
      onToggle: (s) => {
        p.classList.toggle("is-active", s.isActive);
        if (s.isActive) devices.dataset.active = p.dataset.pillar!;
      },
    });
  }
}

function bindPlanButtons(enquiry: Enquiry) {
  document.addEventListener("click", (e) => {
    const t = e.target as HTMLElement;
    const personal = t.closest<HTMLElement>("[data-plan]");
    if (personal) return enquiry.open("personal", personal.dataset.plan || "");
    if (t.closest("[data-plan-company]")) enquiry.open("company");
  });
}
