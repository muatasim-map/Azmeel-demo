/**
 * The boarding pass on the enquiry card writes itself from the form: the destination lands on a
 * split-flap field (the departures board's own mechanism), the rest prints in quietly. "Plan this trip"
 * on a destination card arrives here with the destination already flipping in. A valid enquiry prints
 * the stub's barcode. Decorative (aria-hidden): the form fields remain the source of truth.
 */
import { gsap } from "gsap";
import { createBoard } from "./board";
import { M } from "./motion";

export function boardingPass(motion: boolean) {
  const form = document.querySelector<HTMLFormElement>(".enquiry");
  const pass = form?.querySelector<HTMLElement>(".pass");
  if (!form || !pass) return;
  const flaps = createBoard(pass, motion);
  const field = (name: string) => form.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`);
  const out = (key: string) => pass.querySelector<HTMLElement>(`[data-pass="${key}"]`)!;
  const paxLabel = pass.querySelector<HTMLElement>('[data-pass-label="pax"]')!;

  // Short, board-legible codes: first word(s) that fit twelve cells, no punctuation the flaps can't show.
  const code = (v: string, fallback: string) => {
    const clean = v.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/gi, " ").replace(/\s+/g, " ").trim();
    if (!clean) return fallback;
    let s = "";
    for (const w of clean.split(" ")) {
      if ((s ? s.length + 1 : 0) + w.length > 12) break;
      s = s ? `${s} ${w}` : w;
    }
    return s || clean.slice(0, 12);
  };

  let shownTo = "";
  const renderTo = () => {
    const company = form.dataset.mode === "company";
    const to = company ? code(field("company")?.value ?? "", "Corporate") : code(field("destination")?.value ?? "", "Anywhere");
    if (to.toUpperCase() === shownTo) return;
    shownTo = to.toUpperCase();
    flaps.show({ title: to, rows: [] });
  };

  const print = (el: HTMLElement, text: string) => {
    if (el.textContent === text) return;
    el.textContent = text;
    if (motion) gsap.fromTo(el, { opacity: 0, y: 4 }, { opacity: 1, y: 0, ...M.micro });
  };

  const renderMeta = () => {
    const company = form.dataset.mode === "company";
    paxLabel.textContent = company ? "Trips / yr" : "Travellers";
    print(out("when"), company ? "All year" : (field("when")?.value.trim() || "Open"));
    print(out("pax"), (company ? field("volume")?.value : field("travellers")?.value.trim()) || "—");
    const name = field("name")?.value.trim() ?? "";
    print(out("name"), name ? name.split(/\s+/).slice(0, 2).join(" ") : "—");
  };

  let timer = 0;
  const update = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      renderTo();
      renderMeta();
    }, motion ? 320 : 0);
  };
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  form.addEventListener("enquiry:open", update);
  form.addEventListener("enquiry:ready", () => {
    pass.classList.remove("is-printed");
    void pass.offsetWidth;
    pass.classList.add("is-printed");
  });

  // The pass "boards" the first time the form comes into view: the destination flips in from blank.
  if (!motion) {
    renderTo();
    renderMeta();
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      renderTo();
      renderMeta();
    },
    { threshold: 0.4 },
  );
  io.observe(pass);
}
