import "lenis/dist/lenis.css";
import "./site.css";
import "./companies.css";
import "./art.css";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { createBoard } from "./board";
import { initEnquiry, type Enquiry } from "./enquiry";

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
let lenis: Lenis | null = null;

/** Wide landscape screens get the pinned horizontal sequences; everything else scrolls natively. */
const PIN_QUERY = "(min-width: 900px) and (min-aspect-ratio: 101/100)";

export function initSite({ motion }: SiteOptions) {
  if (started) return;
  started = true;
  const root = document.documentElement;
  root.classList.toggle("motion-on", motion);
  const isRTL = () => root.dir === "rtl";

  // ── Smooth scrolling: desktop pointers only; touch stays native ──────
  const finePointer = matchMedia("(pointer: fine)").matches && !("ontouchstart" in window && navigator.maxTouchPoints > 0);
  if (motion && finePointer) {
    lenis = new Lenis({ autoRaf: false, lerp: 0.11, wheelMultiplier: 0.95 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis?.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    root.dataset.smooth = "lenis";
  }

  const scrollToEl = (el: HTMLElement, after?: () => void) => {
    if (lenis) lenis.scrollTo(el, { duration: 1.4, onComplete: () => after?.() });
    else {
      el.scrollIntoView({ behavior: motion ? "smooth" : "auto", block: "start" });
      if (after) window.setTimeout(after, motion ? 700 : 0);
    }
  };

  // In-page links (nav, footer, hero CTAs) go through the same scroller and move focus for keyboard users.
  document.addEventListener("click", (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href")!.slice(1);
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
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
  sitebar();
  if (motion) sky();

  ScrollTrigger.sort();
  ScrollTrigger.refresh();
  // Late-loading images change layout heights; keep trigger positions honest.
  window.addEventListener("load", () => ScrollTrigger.refresh(), { once: true });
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
    gsap.fromTo(
      layer,
      { backgroundColor: from },
      {
        backgroundColor: to,
        ease: "none",
        immediateRender: false,
        // Into night and out of it, the change happens while the corporate section's own soft edges
        // (copy-free) cover the screen; elsewhere it blends under the incoming section.
        scrollTrigger:
          sections[i].dataset.sky === "night"
            ? { trigger: sections[i], start: "top 35%", end: "top 5%", scrub: true }
            : from === SKY.night
              ? { trigger: sections[i], start: "top 100%", end: "top 70%", scrub: true }
              : { trigger: sections[i], start: "top 85%", end: "top 25%", scrub: true },
      },
    );
  }
}

/* ── Site header: appears when the film releases, follows section tone ── */
function sitebar() {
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
    onToggle: (s) => (bar.dataset.theme = s.isActive ? "dark" : "light"),
  });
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

/* ── 02 · Arrival: the sentence lights up word by word ───────────────── */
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
  split(statement);
  if (!motion) return;
  gsap.fromTo(
    words,
    { opacity: 0.16 },
    {
      opacity: 1,
      ease: "none",
      stagger: 0.12,
      scrollTrigger: { trigger: statement, start: "top 78%", end: "bottom 48%", scrub: true },
    },
  );
  gsap.from(".trustmarks li", {
    opacity: 0,
    y: 14,
    stagger: 0.08,
    duration: 0.9,
    ease: "power3.out",
    scrollTrigger: { trigger: ".trustmarks", start: "top 88%", toggleActions: "play none none reverse" },
  });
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

  const boardData = (reel: HTMLElement) => ({
    title: reel.dataset.title!,
    rows: $$<HTMLElement>(".frame", reel).map((f) => [f.dataset.dest!, f.dataset.country!, $(".frame__gate", f).textContent!.replace("Gate ", "")]),
  });

  let current = reels[0].dataset.mood!;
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
      if (motion) {
        gsap.fromTo($$(".frame", next), { opacity: 0, y: 28 }, { opacity: 1, y: 0, stagger: 0.08, duration: 0.8, ease: "power3.out", clearProps: "opacity,transform" });
      }
    });
  }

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
        scrub: 0.6,
        invalidateOnRefresh: true,
      },
    });
    const stop = followFocus(strip, slide.scrollTrigger!, distance, isRTL);
    // Parallax inside each frame, driven by the horizontal motion.
    for (const art of $$(".frame__art", section)) {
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
  const steps = $$(".step");
  gsap.from(steps, {
    opacity: 0,
    y: 40,
    stagger: 0.12,
    duration: 1,
    ease: "power3.out",
    scrollTrigger: { trigger: ".steps", start: "top 80%", toggleActions: "play none none reverse" },
  });
  const tl = gsap.timeline({ scrollTrigger: { trigger: ".steps", start: "top 65%", toggleActions: "play none none reverse" } });
  tl.from(".vg-chat__bubble", { scale: 0.6, opacity: 0, transformOrigin: "100% 100%", duration: 0.6, ease: "back.out(1.8)" }, 0.2)
    .from(".vg-plan span", { x: -20, opacity: 0, stagger: 0.12, duration: 0.5, ease: "power3.out" }, 0.4)
    .from(".vg-stamp__mark", { scale: 1.8, opacity: 0, duration: 0.45, ease: "power4.in" }, 0.8)
    .from(".vg-stamp__chip", { y: 12, opacity: 0, stagger: 0.1, duration: 0.4 }, 1.1)
    .from(".vg-relax__time", { opacity: 0, y: 12, duration: 0.8 }, 1.2);
  gsap.from(".sign", {
    opacity: 0,
    y: 30,
    stagger: 0.1,
    duration: 0.9,
    ease: "power3.out",
    scrollTrigger: { trigger: ".wayfinding", start: "top 85%", toggleActions: "play none none reverse" },
  });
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
    items.forEach((li, i) => li.classList.toggle("is-passed", progress >= marks[i] - 0.004));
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
    const pan = gsap.to(wall, {
      x: () => (isRTL() ? 1 : -1) * distance(),
      ease: "none",
      scrollTrigger: { trigger: pin, start: "top top", end: () => `+=${distance()}`, pin: true, scrub: 0.6, invalidateOnRefresh: true },
    });
    for (const item of $$(".print, .cert", section)) {
      gsap.from(item, {
        y: 60,
        opacity: 0,
        ease: "power2.out",
        scrollTrigger: { trigger: item, containerAnimation: pan, start: "left 95%", end: "left 70%", scrub: true },
      });
    }
    return followFocus(pin, pan.scrollTrigger!, distance, isRTL);
  });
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
