/* Custom cursor + magnetic buttons. Desktop mouse only, never touch, never reduced motion.
   A small dot follows the pointer exactly; a ring trails behind it. Over interactive things the ring
   swells; over areas with a job it shows a word ("View", "Plan", "Scroll", "Open"); over text fields
   it becomes a thin bar; on the night sections it turns cream. The system pointer is hidden only while
   this is running (html.has-cursor), so it comes back by itself if the script never starts. */
import { gsap } from "gsap";

/** Areas with a label. Innermost match wins (a destination card inside the pinned filmstrip says "Plan"). */
const LABELS: [string, string][] = [
  [".print .print__open", "View moment"],
  [".cert .print__open", "View award"],
  [".honours", "Our achievements"],
  [".frame [data-plan], .departures__plan", "Plan"],
  [".sign summary", "Open"],
  [".wordmark.is-landed", "Relax"],
  ["[data-cursor-scroll]", ""], // word comes from the attribute: "Scroll" or "Our story"
];
const INTERACTIVE = "a, button, [role='button'], summary, label, select, .mood";
const TEXT = "input:not([type='radio']):not([type='checkbox']), textarea";
const DARK = ".companies, .lightbox, [data-cursor-dark]";
const MAGNETIC = ".btn, .pill, .link-cta, .companies__cta .btn, .enquiry button[type='submit']";

export function initCursor(pinQuery: string) {
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (!fine.matches || reduced.matches) return;

  const root = document.documentElement;
  const el = document.createElement("div");
  el.className = "cursor is-hidden";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML =
    '<span class="cursor__ring"><svg class="cursor__progress" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" pathLength="1" /></svg><span class="cursor__label"></span></span><span class="cursor__dot"></span>';
  document.body.append(el);
  const ring = el.querySelector<HTMLElement>(".cursor__ring")!;
  const dot = el.querySelector<HTMLElement>(".cursor__dot")!;
  const label = el.querySelector<HTMLElement>(".cursor__label")!;

  // The pinned horizontal strips say "Scroll" only while they are actually pinned.
  const pinned = matchMedia(pinQuery);
  const markPins = () => {
    const words: [string, string][] = [[".filmstrip", "Scroll"], [".archive__wall", "Our story"]];
    for (const [sel, word] of words)
      for (const s of document.querySelectorAll(sel)) {
        if (pinned.matches) s.setAttribute("data-cursor-scroll", word);
        else s.removeAttribute("data-cursor-scroll");
      }
  };
  markPins();
  pinned.addEventListener("change", markPins);

  const ringX = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3.out" });
  const ringY = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3.out" });
  const dotX = gsap.quickTo(dot, "x", { duration: 0.08, ease: "power2.out" });
  const dotY = gsap.quickTo(dot, "y", { duration: 0.08, ease: "power2.out" });

  let lastTarget: Element | null = null;
  const classify = (t: Element | null) => {
    if (t === lastTarget) return;
    lastTarget = t;
    let text = "";
    let best = -1;
    // Innermost labelled ancestor wins.
    for (const [sel, word] of LABELS) {
      const hit = t?.closest(sel);
      if (!hit) continue;
      const depth = depthOf(hit);
      if (depth > best) { best = depth; text = word || hit.getAttribute("data-cursor-scroll") || ""; }
    }
    const isText = !!t?.closest(TEXT);
    const isHover = !text && !isText && !!t?.closest(INTERACTIVE);
    const disabled = !!t?.closest("[aria-disabled='true'], :disabled");
    el.classList.toggle("is-label", !!text && !isText);
    el.classList.toggle("is-text", isText);
    el.classList.toggle("is-hover", isHover && !disabled);
    el.classList.toggle("is-disabled", disabled);
    el.classList.toggle("is-dark", !!t?.closest(DARK));
    // Inside the pinned archive the ring doubles as a progress bar for the wall (--archive-progress).
    el.classList.toggle("is-progress", pinned.matches && !!t?.closest(".archive__wall"));
    if (text && label.textContent !== text) {
      label.textContent = text;
      // Size the bubble to its word(s): short labels stay round at 88px, longer ones grow.
      const size = Math.max(88, Math.ceil(Math.hypot(label.offsetWidth, label.offsetHeight)) + 18);
      ring.style.setProperty("--cs-label", `${size}px`);
    }
  };

  window.addEventListener(
    "pointermove",
    (e) => {
      if (e.pointerType !== "mouse") return;
      root.classList.add("has-cursor");
      el.classList.remove("is-hidden");
      ringX(e.clientX);
      ringY(e.clientY);
      dotX(e.clientX);
      dotY(e.clientY);
      classify(e.target as Element);
    },
    { passive: true },
  );
  // Scrolling moves content under a still pointer: re-check what is under it.
  window.addEventListener(
    "scroll",
    () => {
      const x = Number(gsap.getProperty(dot, "x"));
      const y = Number(gsap.getProperty(dot, "y"));
      lastTarget = null;
      classify(document.elementFromPoint(x, y));
    },
    { passive: true },
  );
  document.addEventListener("pointerleave", () => {
    el.classList.add("is-hidden");
    root.classList.remove("has-cursor");
  });
  document.addEventListener("pointerdown", () => el.classList.add("is-down"));
  document.addEventListener("pointerup", () => el.classList.remove("is-down"));
  // A modal dialog sits in the top layer above the cursor: hand back the system pointer while it is open.
  const dialogs = document.querySelectorAll("dialog");
  for (const d of dialogs) {
    new MutationObserver(() => root.classList.toggle("cursor-paused", d.hasAttribute("open"))).observe(d, { attributes: true, attributeFilter: ["open"] });
  }

  magnetic();
}

function depthOf(n: Element) {
  let d = 0;
  for (let p: Element | null = n; p; p = p.parentElement) d++;
  return d;
}

/* Main buttons lean towards the pointer and settle when it leaves. Uses the CSS `translate`
   property so it never fights GSAP transforms the hero choreography puts on the same elements. */
function magnetic() {
  const strength = 0.32;
  const reach = 1.35; // pull starts slightly outside the button
  for (const btn of document.querySelectorAll<HTMLElement>(MAGNETIC)) {
    const state = { x: 0, y: 0 };
    const apply = () => (btn.style.translate = `${state.x.toFixed(2)}px ${state.y.toFixed(2)}px`);
    const to = (x: number, y: number, back = false) =>
      gsap.to(state, { x, y, duration: back ? 0.48 : 0.38, ease: "power3.out", overwrite: true, onUpdate: apply });
    const zone = btn;
    zone.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = btn.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const max = Math.max(r.width, r.height) * reach;
      if (Math.hypot(dx, dy) > max) return;
      to(gsap.utils.clamp(-7, 7, dx * strength), gsap.utils.clamp(-5, 5, dy * strength));
    });
    zone.addEventListener("pointerleave", () => to(0, 0, true));
  }
}
