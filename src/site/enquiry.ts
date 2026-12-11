/**
 * "Plan my journey" — one form, two modes (personal / company).
 * There is no backend yet, so submitting never pretends to send: it validates,
 * says plainly that this is a prototype, and offers to open the visitor's own
 * email app with the enquiry written out to the published address.
 */
export type Mode = "personal" | "company";

export interface Enquiry {
  open(mode: Mode, destination?: string): void;
}

const LEAD_INBOX = "ask@flyazmeel.com"; // profile p.11 — CLIENT: confirm the lead inbox

export function initEnquiry(scrollTo: (el: HTMLElement, after?: () => void) => void): Enquiry {
  const form = document.querySelector<HTMLFormElement>(".enquiry")!;
  const status = form.querySelector<HTMLElement>(".enquiry__status")!;
  const sets = [...form.querySelectorAll<HTMLFieldSetElement>(".enquiry__set[data-for]")];

  const setMode = (mode: Mode) => {
    form.dataset.mode = mode;
    form.querySelector<HTMLInputElement>(`input[name="kind"][value="${mode}"]`)!.checked = true;
    for (const s of sets) {
      s.hidden = s.dataset.for !== mode;
      s.disabled = s.hidden;
    }
  };
  setMode("personal");

  form.addEventListener("change", (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === "kind") setMode(t.value as Mode);
    if (t.getAttribute("aria-invalid") === "true" && t.value.trim()) t.removeAttribute("aria-invalid");
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const required = [...form.querySelectorAll<HTMLInputElement>("input[required]")];
    const missing = required.filter((i) => !i.value.trim());
    for (const i of required) i.toggleAttribute("aria-invalid", false);
    for (const i of missing) i.setAttribute("aria-invalid", "true");
    if (missing.length) {
      status.dataset.tone = "error";
      status.textContent = "Please add your name and a phone number or email so a consultant can reply.";
      missing[0].focus();
      return;
    }
    const data = new FormData(form);
    const mode = form.dataset.mode as Mode;
    const lines =
      mode === "personal"
        ? [`Destination: ${data.get("destination") || "Open to ideas"}`, `When: ${data.get("when") || "-"}`, `Travellers: ${data.get("travellers") || "-"}`]
        : [`Company: ${data.get("company") || "-"}`, `Trips per year: ${data.get("volume") || "-"}`, `Interested in: ${data.getAll("needs").join(", ") || "-"}`];
    lines.push(`Name: ${data.get("name")}`, `Contact: ${data.get("contact")}`);
    const subject = mode === "personal" ? "Holiday enquiry" : "Corporate travel enquiry";
    const href = `mailto:${LEAD_INBOX}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join("\n"))}`;
    status.dataset.tone = "ok";
    form.dispatchEvent(new CustomEvent("enquiry:ready"));
    status.innerHTML = "";
    status.append(
      "Prototype: online enquiries aren’t connected yet, so nothing was sent. ",
      Object.assign(document.createElement("a"), { href, textContent: "Email this enquiry instead" }),
      " or call us on the numbers beside this form.",
    );
  });

  return {
    open(mode, destination) {
      setMode(mode);
      if (mode === "personal" && destination !== undefined) {
        form.querySelector<HTMLInputElement>('input[name="destination"]')!.value = destination;
      }
      form.dispatchEvent(new CustomEvent("enquiry:open"));
      const narrow = matchMedia("(max-width: 899px), (max-aspect-ratio: 1/1)").matches;
      const target = narrow ? form : document.getElementById("plan")!;
      scrollTo(target, () => {
        const next =
          mode === "company"
            ? form.querySelector<HTMLInputElement>('input[name="company"]')
            : destination
              ? form.querySelector<HTMLInputElement>('input[name="when"]')
              : form.querySelector<HTMLInputElement>('input[name="destination"]');
        next?.focus({ preventScroll: true });
        form.classList.remove("is-flash");
        void form.offsetWidth;
        form.classList.add("is-flash");
      });
    },
  };
}
