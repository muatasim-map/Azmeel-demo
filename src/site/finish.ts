/* Finishing layer: headline reveals, arrival figures, archive print tilt, footer wordmark.
   Everything here is motion-only polish; with motion off the page is already complete at rest. */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(ScrollTrigger, SplitText);

const $$ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => [...root.querySelectorAll<T>(s)];

/* ── Headlines: each line rises from behind its own baseline; the italic phrase lands a beat later.
   Display and Statement titles only. The arrival sentence keeps its own scroll-lit effect. */
export function headlineReveals() {
  for (const title of $$(".section-title, .companies__ask")) {
    SplitText.create(title, {
      type: "lines, words",
      mask: "lines",
      linesClass: "rv-line",
      wordsClass: "rv-word",
      autoSplit: true,
      onSplit(self) {
        const accent = self.words.filter((w) => w.closest("em"));
        const plain = self.lines;
        const tl = gsap.timeline({
          scrollTrigger: { trigger: title, start: "top 86%", toggleActions: "play none none none" },
        });
        tl.from(plain, { yPercent: 115, duration: 1.15, ease: "expo.out", stagger: 0.08 }, 0);
        if (accent.length)
          tl.from(
            accent,
            { yPercent: 55, rotate: -5, opacity: 0, transformOrigin: "0% 100%", duration: 1.05, ease: "expo.out", stagger: 0.05 },
            0.32,
          );
        return tl;
      },
    });
  }
}

/* ── Arrival figures: numbers count up once, the IATA word mark sets letter by letter. ── */
export function arrivalFigures() {
  const strip = document.querySelector<HTMLElement>(".figures");
  if (!strip) return;
  const counters = $$<HTMLElement>("[data-count]", strip);
  const word = strip.querySelector<HTMLElement>("[data-letters]");
  let letters: HTMLElement[] = [];
  if (word) {
    const text = word.textContent ?? "";
    word.setAttribute("aria-label", text);
    word.textContent = "";
    letters = [...text].map((ch) => {
      const s = document.createElement("span");
      s.className = "figures__letter";
      s.setAttribute("aria-hidden", "true");
      s.textContent = ch;
      word.append(s);
      return s;
    });
  }
  // Hold the counters at their start values until the strip arrives.
  for (const c of counters) c.textContent = c.dataset.from ?? "0";
  const items = $$(".figures__item", strip);
  const tl = gsap.timeline({ scrollTrigger: { trigger: strip, start: "top 88%", toggleActions: "play none none none" } });
  tl.from(items, { y: 26, opacity: 0, duration: 0.9, ease: "power3.out", stagger: 0.1 }, 0);
  counters.forEach((c, i) => {
    const state = { v: Number(c.dataset.from ?? 0) };
    tl.to(
      state,
      { v: Number(c.dataset.count), duration: 1.6, ease: "power3.out", onUpdate: () => (c.textContent = String(Math.round(state.v))) },
      0.15 + i * 0.1,
    );
  });
  if (letters.length) tl.from(letters, { yPercent: 100, opacity: 0, duration: 0.7, ease: "expo.out", stagger: 0.07 }, 0.45);
}

/* ── Archive prints lean towards the pointer, like lifting a photo off the wall. ── */
export function printTilt() {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  for (const btn of $$<HTMLElement>(".print__open")) {
    gsap.set(btn, { "--rx": 0, "--ry": 0 });
    const q = {
      rx: gsap.quickTo(btn, "--rx", { duration: 0.5, ease: "power3.out" }),
      ry: gsap.quickTo(btn, "--ry", { duration: 0.5, ease: "power3.out" }),
    };
    btn.addEventListener("pointermove", (e) => {
      const r = btn.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      q.ry(x * 10);
      q.rx(-y * 10);
    });
    btn.addEventListener("pointerleave", () => {
      q.rx(0);
      q.ry(0);
    });
  }
}

/* ── Footer wordmark: the logo plane crosses FLY AZMEEL trailing a cloud; where the cloud has passed,
   the outline letters are solid brand colours (FLY orange, AZMEEL navy). It plays as the wordmark
   arrives and runs backwards if you scroll back up: at the very end of the page there are only a few
   hundred pixels of scroll left, too little for a scrubbed sweep to read as a flight. ── */
export function wordmark(motion: boolean) {
  const mark = document.querySelector<HTMLElement>(".wordmark");
  if (!mark) return;
  const texts = $$<HTMLElement>(".wordmark__text", mark);

  // One line, edge to edge on every screen: fit the font size to the container width.
  const fit = () => {
    const probe = texts[0];
    probe.style.fontSize = "100px";
    const w = probe.scrollWidth;
    const avail = mark.clientWidth;
    if (!w || !avail) return;
    // 0.5% inset: sub-pixel rounding must never push the italic final "l" past the clip edge.
    mark.style.setProperty("--wm-size", `${(99.5 * avail) / w}px`);
    probe.style.fontSize = "";
  };
  fit();
  new ResizeObserver(fit).observe(mark);
  document.fonts?.ready.then(fit);

  if (!motion) {
    mark.classList.add("is-done");
    return;
  }
  // The information rows settle in first, then the plane takes the word: function before ornament.
  const footer = mark.closest(".footer");
  if (footer) {
    gsap.fromTo(
      footer.querySelectorAll(":scope > .footer__brand, :scope > .footer__col, :scope > .footer__base"),
      { y: 18, opacity: 0 },
      {
        y: 0, opacity: 1, duration: 0.8, stagger: 0.07, ease: "power3.out", immediateRender: true,
        scrollTrigger: { trigger: footer, start: "clamp(top 88%)", toggleActions: "play none none reverse" },
      },
    );
  }
  mark.style.setProperty("--wm-x", "-0.15");
  const state = { x: -0.15 };
  gsap.to(state, {
    x: 1.64,
    duration: 4.2,
    ease: "power1.inOut",
    onUpdate: () => {
      mark.style.setProperty("--wm-x", state.x.toFixed(4));
      mark.classList.toggle("is-landed", state.x >= 1.6);
    },
    // clamp(): on short screens the word sits at the very end of the page, where "top 92%" could never be reached.
    scrollTrigger: { trigger: mark, start: "clamp(top 92%)", toggleActions: "play none none reverse" },
  });
  cloudBrush(mark);
}

/* After landing, a soft cloud follows the mouse over the word: letters under it turn back to cloud,
   and the colour soaks back in behind. Three points chase the pointer with growing lag, so the hole
   in the colour is a short trail that closes up. Desktop mouse only. */
function cloudBrush(mark: HTMLElement) {
  if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  mark.classList.add("can-brush");
  const solid = mark.querySelector<HTMLElement>(".wordmark__text--solid")!;
  const lags = [0.12, 0.38, 0.8];
  const set = (k: string, v: number) => mark.style.setProperty(k, v.toFixed(1));
  const pts = lags.map((d, i) => {
    const p = { x: 0, y: 0, r: 0 };
    const n = i + 1;
    const upd = () => { set(`--b${n}x`, p.x); set(`--b${n}y`, p.y); set(`--r${n}`, p.r); };
    return {
      p,
      move: (x: number, y: number) => gsap.to(p, { x, y, duration: d, ease: "power2.out", overwrite: "auto", onUpdate: upd }),
      size: (r: number) => gsap.to(p, { r, duration: r ? 0.5 : 1.4 + i * 0.3, ease: r ? "power3.out" : "power2.inOut", overwrite: "auto", onUpdate: upd }),
    };
  });
  mark.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !mark.classList.contains("is-landed")) return;
    const r = solid.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const size = parseFloat(getComputedStyle(mark).getPropertyValue("--wm-size")) || 200;
    pts.forEach((pt, i) => {
      if (pt.p.r === 0) { pt.p.x = x; pt.p.y = y; }
      pt.move(x, y);
      pt.size(size * (0.24 - i * 0.05));
    });
  });
  mark.addEventListener("pointerleave", () => pts.forEach((pt) => pt.size(0)));
}
