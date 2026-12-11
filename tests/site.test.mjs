// Browser QA for the landing page after the hero (Playwright, Chromium).
//   npm run dev  (or: npm run build && npm run preview, with BASE=http://localhost:4173)
//   node tests/site.test.mjs [--only=desktop|laptop|tablet|mobile|reduced] [--shots=dir]
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE || "http://localhost:5173";
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const SHOTS = args.shots || "tests/screenshots/site";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const log = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};

const profiles = {
  desktop: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
  laptop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  tablet: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  reduced: { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" },
};

const wait = (page, ms) => page.waitForTimeout(ms);

/** Scroll so an element's top sits at `at` px from the viewport top, then let scrubs settle. */
async function goTo(page, sel, at = 0, ms = 1300) {
  await page.evaluate(([sel, at]) => window.scrollTo(0, document.querySelector(sel).getBoundingClientRect().top + scrollY - at), [sel, at]);
  await wait(page, ms);
}

const scrollBy = async (page, dy, ms = 1300) => {
  await page.evaluate((dy) => window.scrollTo(0, scrollY + dy), dy);
  await wait(page, ms);
};

/** WCAG contrast of an element's text colour against the median pixel of its clip (from a real screenshot). */
async function textContrast(page, sel, index = 0) {
  const info = await page.evaluate(
    ([sel, index]) => {
      const el = document.querySelectorAll(sel)[index];
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { l: r.left, t: r.top, w: r.width, h: r.height, color: cs.color, vw: innerWidth, vh: innerHeight };
    },
    [sel, index],
  );
  if (!info || info.w < 4 || info.h < 4) return null;
  const clip = {
    x: Math.max(0, info.l),
    y: Math.max(0, info.t),
    width: Math.min(info.w, info.vw - Math.max(0, info.l)),
    height: Math.min(info.h, info.vh - Math.max(0, info.t)),
  };
  if (clip.width < 4 || clip.height < 4) return null;
  const buf = await page.screenshot({ clip });
  return page.evaluate(
    async ([b64, color]) => {
      const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const x = c.getContext("2d");
      x.drawImage(bmp, 0, 0);
      const d = x.getImageData(0, 0, bmp.width, bmp.height).data;
      const px = [];
      for (let i = 0; i < d.length; i += 4) px.push([d[i], d[i + 1], d[i + 2]]);
      const lin = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      px.sort((a, b) => lum(a) - lum(b));
      const [r, g, b, a = 1] = color.match(/[\d.]+/g).map(Number);
      // Background = the pixel group opposite to the text colour (text is the minority of pixels).
      const fg = lum([r, g, b]);
      const lo = lum(px[Math.floor(px.length * 0.12)]);
      const hi = lum(px[Math.floor(px.length * 0.88)]);
      const bg = Math.abs(fg - lo) > Math.abs(fg - hi) ? lo : hi;
      void a;
      const L1 = Math.max(fg, bg);
      const L2 = Math.min(fg, bg);
      return (L1 + 0.05) / (L2 + 0.05);
    },
    [buf.toString("base64"), info.color],
  );
}

async function runProfile(name) {
  const prof = profiles[name];
  const reduced = name === "reduced";
  const narrow = prof.viewport.width < 900 || prof.viewport.width / prof.viewport.height <= 1;
  const browser = await chromium.launch();
  const ctx = await browser.newContext(prof);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  const failedReqs = [];
  page.on("requestfailed", (r) => failedReqs.push(r.url()));
  page.on("response", (r) => r.status() >= 400 && failedReqs.push(`${r.status()} ${r.url()}`));

  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => ["cinematic", "static"].includes(window.__hero?.mode), null, { timeout: 25000 });
  await wait(page, 2600);
  const mode = await page.evaluate(() => window.__hero.mode);
  log(`${name}: hero mode`, reduced ? mode === "static" : mode === "cinematic", mode);

  // ── Structure & semantics ────────────────────────────────────────────────
  const struct = await page.evaluate(() => ({
    h1: document.querySelectorAll("h1").length,
    h2: [...document.querySelectorAll("h2")].map((h) => h.textContent.trim().replace(/\s+/g, " ")),
    landmarks: ["header", "main", "footer", "nav"].map((t) => document.querySelectorAll(t).length),
    ids: ["arrival", "holidays", "care", "archive", "companies", "plan"].every((id) => document.getElementById(id)),
    imgNoAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
    btnNoName: [...document.querySelectorAll("button, a")].filter((e) => !(e.textContent.trim() || e.getAttribute("aria-label") || e.querySelector("img[alt]:not([alt=''])"))).length,
    badAnchors: [...document.querySelectorAll('a[href^="#"]')].filter((a) => a.getAttribute("href").length > 1 && !document.querySelector(a.getAttribute("href"))).map((a) => a.getAttribute("href")),
    lang: document.documentElement.lang,
  }));
  log(`${name}: one h1 and a section h2 for every chapter`, struct.h1 === 1 && struct.h2.length >= 7, `${struct.h2.length} h2`);
  log(`${name}: all section anchors exist and resolve`, struct.ids && struct.badAnchors.length === 0, struct.badAnchors.join(","));
  log(`${name}: images have alt; interactive elements have names`, struct.imgNoAlt === 0 && struct.btnNoName === 0, `${struct.imgNoAlt} / ${struct.btnNoName}`);

  // ── Site header: hidden in the hero, shown after, dark over the corporate chapter ──
  await goTo(page, "#arrival", 300);
  const barHidden = await page.evaluate(() => document.querySelector(".sitebar").dataset.show);
  await goTo(page, "#arrival", 0);
  const barShown = await page.evaluate(() => document.querySelector(".sitebar").dataset.show);
  log(`${name}: site header appears only after the hero`, barHidden === "false" && barShown === "true", `${barHidden} → ${barShown}`);
  await page.screenshot({ path: path.join(SHOTS, `${name}-01-arrival.png`) });

  // ── Arrival sentence is fully legible once read ───────────────────────────
  await goTo(page, ".arrival__statement", Math.round(prof.viewport.height * 0.2), 1800);
  const lit = await page.evaluate(() => [...document.querySelectorAll(".arrival__statement .w")].map((w) => Number(getComputedStyle(w).opacity)));
  log(`${name}: arrival sentence fully lit by the end of its range`, Math.min(...lit) > 0.95, `min ${Math.min(...lit).toFixed(2)} across ${lit.length} words`);
  const cArr = await textContrast(page, ".arrival__statement", 0);
  log(`${name}: arrival contrast ≥ 4.5:1`, cArr === null || cArr >= 4.5, cArr && cArr.toFixed(1));

  // ── Holidays: board, moods, filmstrip, Plan this trip ─────────────────────
  await goTo(page, "#holidays", 0, 2200);
  await page.screenshot({ path: path.join(SHOTS, `${name}-02-holidays-board.png`) });
  const board = () => page.evaluate(() => [...document.querySelectorAll(".board [data-flap]")].map((f) => [...f.children].map((c) => c.textContent).join("").trim()).slice(0, 4));
  const b1 = await board();
  log(`${name}: departures board shows the first mood`, b1[0] === "ISLAND STILLNESS" && b1[1] === "MALDIVES", b1.join(" | "));
  await page.click('.mood[data-mood="mountain"]');
  await wait(page, 2400);
  const b2 = await board();
  const reelState = await page.evaluate(() => ({ visible: [...document.querySelectorAll(".reel")].filter((r) => !r.hidden).map((r) => r.dataset.mood), pressed: [...document.querySelectorAll(".mood")].map((m) => m.getAttribute("aria-pressed")) }));
  log(`${name}: choosing a mood flips the board and swaps the reel`, b2[0] === "MOUNTAIN AIR" && b2[1] === "SWISS ALPS" && reelState.visible.join() === "mountain" && reelState.pressed.join() === "false,false,true,false", `${b2.join(" | ")} ${JSON.stringify(reelState)}`);
  await page.screenshot({ path: path.join(SHOTS, `${name}-03-holidays-filmstrip.png`) });

  // Filmstrip reaches its last frame and the closing CTA (pinned slide on wide screens; vertical stack on narrow).
  const strip = await page.evaluate(() => document.querySelector(".filmstrip").getBoundingClientRect().height);
  if (!narrow && !reduced) {
    await goTo(page, ".filmstrip", 120, 1500);
    const trackLeftStart = await page.evaluate(() => document.querySelector(".filmstrip__track").getBoundingClientRect().left);
    await scrollBy(page, 6000, 2200);
    const end = await page.evaluate(() => {
      const e = document.querySelector(".filmstrip__end").getBoundingClientRect();
      const btn = document.querySelector(".filmstrip__end .pill").getBoundingClientRect();
      return { right: e.right, btnRight: btn.right, vw: innerWidth, left: document.querySelector(".filmstrip__track").getBoundingClientRect().left };
    });
    log(`${name}: pinned filmstrip slides to the closing CTA`, end.left < trackLeftStart - 100 && end.btnRight <= end.vw && end.btnRight > 0, JSON.stringify(end));
  } else {
    log(`${name}: filmstrip is a plain readable list/scroller`, strip > 200, `${Math.round(strip)}px tall`);
  }
  // "Plan this trip" pre-fills the enquiry.
  await page.evaluate(() => document.querySelector('.reel:not([hidden]) [data-plan]').click());
  await wait(page, 2600);
  const pre = await page.evaluate(() => ({ dest: document.querySelector('[name="destination"]').value, focus: document.activeElement?.name, mode: document.querySelector(".enquiry").dataset.mode }));
  log(`${name}: Plan this trip pre-fills the enquiry`, pre.dest === "Swiss Alps" && pre.mode === "personal", JSON.stringify(pre));

  // ── Care: steps + wayfinding ──────────────────────────────────────────────
  await goTo(page, "#care", 60, 1800);
  await page.screenshot({ path: path.join(SHOTS, `${name}-04-care.png`) });
  const svc = await page.evaluate(() => ({ items: document.querySelectorAll(".sign details").length, groups: document.querySelectorAll(".sign").length }));
  log(`${name}: services index lists every service in four journey groups`, svc.items >= 14 && svc.groups === 4, JSON.stringify(svc));
  await page.click(".sign details summary");
  const opened = await page.evaluate(() => document.querySelector(".sign details").open);
  log(`${name}: a service row expands`, opened);
  await goTo(page, ".wayfinding", 100, 1500);
  await page.screenshot({ path: path.join(SHOTS, `${name}-05-wayfinding.png`) });

  // ── Archive wall ──────────────────────────────────────────────────────────
  await goTo(page, ".archive__pin", 0, 2200);
  await page.screenshot({ path: path.join(SHOTS, `${name}-06-archive-start.png`) });
  if (!narrow && !reduced) {
    await scrollBy(page, 2400, 2200);
    await page.screenshot({ path: path.join(SHOTS, `${name}-07-archive-mid.png`) });
    // Scroll to the last pinned pixel (spacer bottom minus one viewport).
    await page.evaluate(() => {
      const sp = document.querySelector(".archive__pin").parentElement;
      window.scrollTo(0, sp.getBoundingClientRect().top + scrollY + sp.offsetHeight - innerHeight - 3);
    });
    await wait(page, 2200);
    const hon = await page.evaluate(() => {
      const r = document.querySelector(".honours").getBoundingClientRect();
      return { left: r.left, right: r.right, vw: innerWidth, top: r.top, bottom: r.bottom, vh: innerHeight };
    });
    log(`${name}: archive wall ends with the recognition list fully on screen`, hon.right <= hon.vw + 1 && hon.left >= 0 && hon.top >= 0 && hon.bottom <= hon.vh, JSON.stringify(hon));
    await page.screenshot({ path: path.join(SHOTS, `${name}-08-archive-end.png`) });
  } else {
    await goTo(page, ".exhibit", 80, 1500);
    await page.screenshot({ path: path.join(SHOTS, `${name}-07-archive-mid.png`) });
  }
  // Lightbox
  await page.evaluate(() => document.querySelector(".print__open").scrollIntoView({ block: "center", inline: "center" }));
  await wait(page, 600);
  await page.evaluate(() => document.querySelector(".print__open").click());
  await wait(page, 500);
  const lb = await page.evaluate(() => ({ open: document.querySelector(".lightbox").open, src: document.querySelector(".lightbox img").src.split("/").pop() }));
  await page.keyboard.press("Escape");
  await wait(page, 300);
  const lbClosed = await page.evaluate(() => !document.querySelector(".lightbox").open);
  log(`${name}: archive print opens in a lightbox and Escape closes it`, lb.open && lb.src.endsWith(".jpg") && lbClosed, JSON.stringify(lb));

  // ── Companies ─────────────────────────────────────────────────────────────
  await goTo(page, ".companies", 0, 1800);
  const theme = await page.evaluate(() => document.querySelector(".sitebar").dataset.theme);
  log(`${name}: header turns dark over the corporate chapter`, theme === "dark", theme);
  await goTo(page, ".tower", 100, 1500);
  await page.screenshot({ path: path.join(SHOTS, `${name}-09-companies.png`) });
  const pillars = await page.evaluate(() => document.querySelectorAll(".pillar").length);
  log(`${name}: five corporate pillars`, pillars === 5, String(pillars));
  if (!narrow) {
    const seen = [];
    for (let i = 0; i < 5; i++) {
      await page.evaluate((i) => window.scrollTo(0, document.querySelectorAll(".pillar")[i].getBoundingClientRect().top + scrollY - innerHeight * 0.35), i);
      await wait(page, 1500);
      const st = await page.evaluate(() => {
        const d = document.querySelector(".tower__stage .devices");
        const shown = [...d.querySelectorAll("[data-scene], [data-pscene]")].filter((v) => getComputedStyle(v).opacity > 0.9 && getComputedStyle(v).visibility !== "hidden").map((v) => Number(v.dataset.scene ?? v.dataset.pscene));
        return { active: d.dataset.active, on: shown.length ? shown : ["none"], stuck: document.querySelector(".tower__stage").getBoundingClientRect().top };
      });
      seen.push(`${st.active}/${st.on.includes(Number(st.active)) ? st.active : st.on.join(",")}`);
      if (i === 3 || i === 4) await page.screenshot({ path: path.join(SHOTS, `${name}-10-pillar-${i + 1}.png`) });
    }
    log(`${name}: control-tower scene follows each pillar`, seen.every((s, i) => s === `${i}/${i}`), seen.join(" "));
  }
  for (const [sel, label] of [
    [".pillar__facts li", "pillar facts"],
    [".pillar > p", "pillar copy"],
    [".companies .section-lede", "corporate intro"],
  ]) {
    await page.evaluate((sel) => document.querySelector(sel).scrollIntoView({ block: "center" }), sel);
    await wait(page, 900);
    const c = await textContrast(page, sel, 0);
    log(`${name}: corporate ${label} contrast ≥ 4.5:1 on night`, c === null || c >= 4.5, c && c.toFixed(1));
  }
  await goTo(page, ".companies__cta", Math.round(prof.viewport.height * 0.4), 1200);
  await page.screenshot({ path: path.join(SHOTS, `${name}-11-companies-cta.png`) });

  // ── Plan my journey ───────────────────────────────────────────────────────
  await page.click("[data-plan-company]");
  await wait(page, 2600);
  const co = await page.evaluate(() => ({ mode: document.querySelector(".enquiry").dataset.mode, vis: !document.querySelector('[data-for="company"]').hidden, focus: document.activeElement?.name, personalHidden: document.querySelector('[data-for="personal"]').hidden }));
  log(`${name}: "Talk to our corporate team" opens the company form`, co.mode === "company" && co.vis && co.personalHidden && co.focus === "company", JSON.stringify(co));
  await page.screenshot({ path: path.join(SHOTS, `${name}-12-plan-company.png`) });
  await page.click(".enquiry button[type=submit]");
  await wait(page, 300);
  const inv = await page.evaluate(() => ({ bad: [...document.querySelectorAll('[aria-invalid="true"]')].map((i) => i.name), msg: document.querySelector(".enquiry__status").textContent }));
  log(`${name}: empty submit explains what is missing and flags fields`, inv.bad.join() === "name,contact" && /name/i.test(inv.msg), JSON.stringify(inv));
  await page.fill('[name="name"]', "Test Person");
  await page.fill('[name="contact"]', "test@example.com");
  await page.click(".enquiry button[type=submit]");
  await wait(page, 300);
  const sent = await page.evaluate(() => ({ msg: document.querySelector(".enquiry__status").textContent, href: document.querySelector(".enquiry__status a")?.getAttribute("href") ?? "" }));
  log(`${name}: submit is honest that nothing was sent, and offers a mailto`, /nothing was sent/i.test(sent.msg) && sent.href.startsWith("mailto:ask@flyazmeel.com"), sent.msg.slice(0, 60));
  await page.check('input[name="kind"][value="personal"]');
  const back = await page.evaluate(() => document.querySelector(".enquiry").dataset.mode);
  log(`${name}: switch returns to personal mode`, back === "personal");
  await goTo(page, "#plan", 60, 1500);
  await page.screenshot({ path: path.join(SHOTS, `${name}-13-plan.png`) });
  const cPlan = await textContrast(page, ".plan .section-lede", 0);
  log(`${name}: enquiry intro contrast ≥ 4.5:1`, cPlan === null || cPlan >= 4.5, cPlan && cPlan.toFixed(1));

  // ── Footer + honest placeholders ──────────────────────────────────────────
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await wait(page, 1500);
  await page.screenshot({ path: path.join(SHOTS, `${name}-14-footer.png`) });
  await page.click(".footer .soon >> nth=0", { force: true });
  await wait(page, 400);
  const toast = await page.evaluate(() => ({ show: document.querySelector(".toast").dataset.show, text: document.querySelector(".toast").textContent }));
  log(`${name}: placeholder controls say so plainly`, toast.show === "true" && /next iteration/i.test(toast.text), toast.text);
  const disabled = await page.evaluate(() => [...document.querySelectorAll(".soon")].every((e) => e.getAttribute("aria-disabled") === "true"));
  log(`${name}: every placeholder is aria-disabled`, disabled);

  // ── Layout integrity ──────────────────────────────────────────────────────
  const overflow = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: innerWidth }));
  log(`${name}: no horizontal page overflow`, overflow.doc <= overflow.vw + 1, JSON.stringify(overflow));
  if (narrow) {
    // Nothing sticks out of the viewport on a stacked layout.
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll(".site *, .footer *")]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && (r.right > innerWidth + 1 || r.left < -1) && !e.closest(".hero, dialog, [hidden]");
        })
        .map((e) => e.className || e.tagName)
        .slice(0, 6),
    );
    log(`${name}: no element extends beyond the viewport`, wide.length === 0, wide.join(", "));
  }
  const reducedHidden = reduced
    ? await page.evaluate(() => ({ scrollers: [...document.querySelectorAll(".filmstrip, .archive__pin")].map((e) => getComputedStyle(e).overflowX), pinned: document.querySelectorAll(".pin-spacer").length, wLit: Math.min(...[...document.querySelectorAll(".arrival__statement .w")].map((w) => Number(getComputedStyle(w).opacity))) }))
    : null;
  if (reducedHidden) log(`${name}: horizontal sequences are native scrollers, nothing pinned, text fully lit`, reducedHidden.scrollers.every((o) => o === "auto") && reducedHidden.pinned === 0 && reducedHidden.wLit === 1, JSON.stringify(reducedHidden));

  const real = failedReqs.filter((u) => !/favicon/.test(u));
  log(`${name}: no failed requests`, real.length === 0, real.slice(0, 3).join(" | "));
  log(`${name}: no console errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
}

/** Keyboard: tab order is sane, off-screen frames slide into view, focus is always visible. */
async function runKeyboard() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(profiles.desktop);
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__hero?.mode === "cinematic", null, { timeout: 25000 });
  await wait(page, 2500);
  await goTo(page, "#holidays", 0, 1800);
  // Focus the last frame's CTA directly, as Tab would, and check it was brought into view.
  await page.evaluate(() => document.querySelector('.reel:not([hidden]) .frame:last-child [data-plan]').focus());
  await wait(page, 1500);
  const r = await page.evaluate(() => {
    const b = document.activeElement.getBoundingClientRect();
    return { left: b.left, right: b.right, vw: innerWidth, name: document.activeElement.dataset.plan, strip: document.querySelector(".filmstrip").scrollLeft };
  });
  log("keyboard: focusing an off-screen frame slides it into view", r.left >= 0 && r.right <= r.vw && r.strip === 0, JSON.stringify(r));
  // Enter on a Plan button reaches the form with focus in it.
  await page.keyboard.press("Enter");
  await wait(page, 2600);
  const f = await page.evaluate(() => ({ tag: document.activeElement?.name, dest: document.querySelector('[name="destination"]').value }));
  log("keyboard: Enter on Plan this trip lands focus inside the enquiry", f.tag === "when" && f.dest.length > 0, JSON.stringify(f));
  // Skip link works.
  // From a fresh page: the previous step left focus (and the browser's focus starting point) in the form.
  await page.goto(BASE, { waitUntil: "networkidle" });
  await wait(page, 1500);
  await page.keyboard.press("Tab");
  const skip = await page.evaluate(() => document.activeElement?.className);
  log("keyboard: first Tab stop is the skip link", /skip-link/.test(skip), skip);
  await page.keyboard.press("Enter");
  await wait(page, 2200);
  const hash = await page.evaluate(() => ({ h: location.hash, top: Math.round(document.querySelector("#arrival").getBoundingClientRect().top) }));
  log("keyboard: skip link jumps past the film", hash.h === "#arrival" && Math.abs(hash.top) < 8, JSON.stringify(hash));
  await browser.close();
}

const only = args.only;
for (const name of ["desktop", "laptop", "tablet", "mobile", "reduced"]) if (!only || only === name) await runProfile(name);
if (!only || only === "keyboard") await runKeyboard();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
fs.writeFileSync(path.join(SHOTS, "results.json"), JSON.stringify(results, null, 2));
process.exit(failed.length ? 1 : 0);
