// Browser QA for the cinematic hero (Playwright, Chromium).
//   npm run dev            (or: npm run build && npm run preview, with BASE=http://localhost:4173)
//   node tests/hero.test.mjs [--only=desktop|laptop|tablet|mobile|reduced] [--shots=dir]
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE || "http://localhost:5173";
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const SHOTS = args.shots || "tests/screenshots";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const log = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};

const profiles = {
  desktop: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
  wide: { viewport: { width: 1920, height: 880 }, deviceScaleFactor: 1 },
  laptop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 },
  tablet: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  reduced: { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" },
};
const STEPS = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];

async function canvasStats(page) {
  return page.evaluate(() => {
    const c = document.querySelector(".hero__canvas");
    const t = document.createElement("canvas");
    t.width = 16;
    t.height = 9;
    const x = t.getContext("2d");
    x.drawImage(c, 0, 0, 16, 9);
    const d = x.getImageData(0, 0, 16, 9).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    return { mean: sum / (d.length / 4) / 3, sig: sum };
  });
}

async function seekAndSettle(page, p, ms = 1500) {
  await page.evaluate((p) => window.__hero.seek(p), p);
  await page.waitForTimeout(ms);
}

async function wheel(page, total, step, delay) {
  const dir = Math.sign(total);
  for (let moved = 0; Math.abs(moved) < Math.abs(total); moved += step * dir) {
    await page.mouse.wheel(0, step * dir);
    await page.waitForTimeout(delay);
  }
}

/** Rects (viewport px) of copy that is actually visible for the active act. */
const copyRects = (page, selectors) =>
  page.evaluate((sels) => {
    const out = [];
    for (const sel of sels)
      for (const el of document.querySelectorAll(sel)) {
        let o = 1;
        for (let n = el; n && n !== document.body; n = n.parentElement) o *= Number(getComputedStyle(n).opacity);
        const r = el.getBoundingClientRect();
        if (o > 0.6 && r.width > 0 && r.height > 0) out.push({ sel, l: r.left, r: r.right, t: r.top, b: r.bottom });
      }
    return out;
  }, selectors);

/** WCAG contrast of dark ink against the lighter 85th-percentile pixel behind a rect (from a real screenshot). */
async function inkContrast(page, rect) {
  const clip = { x: Math.max(0, rect.l - 4), y: Math.max(0, rect.t - 2), width: rect.r - rect.l + 8, height: rect.b - rect.t + 4 };
  const buf = await page.screenshot({ clip });
  return page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    const x = c.getContext("2d");
    x.drawImage(bmp, 0, 0);
    const d = x.getImageData(0, 0, bmp.width, bmp.height).data;
    const lin = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const Ls = [];
    for (let i = 0; i < d.length; i += 4) Ls.push(0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]));
    Ls.sort((a, b) => a - b);
    const bg = Ls[Math.floor(Ls.length * 0.85)];
    const ink = 0.0148; // #0c1f44
    return (bg + 0.05) / (ink + 0.05);
  }, buf.toString("base64"));
}

async function runCinematic(name) {
  let portrait = profiles[name].viewport.width / profiles[name].viewport.height < 1;
  const browser = await chromium.launch();
  const ctx = await browser.newContext(profiles[name]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((l) => l.getEntries().forEach((e) => !e.hadRecentInput && (window.__cls += e.value))).observe({ type: "layout-shift", buffered: true });
  });

  const t0 = Date.now();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.__hero?.mode === "cinematic", null, { timeout: 25000 });
  log(`${name}: cinematic mode ready`, true, `${Date.now() - t0} ms to first scrubbable state`);
  await page.waitForTimeout(2600); // intro
  log(`${name}: first frame not black`, (await canvasStats(page)).mean > 20);

  const geo = await page.evaluate(() => window.__hero.geo);
  const vp = profiles[name].viewport;
  if (geo?.stacked) portrait = true; // stacked composition: check the vertical zones instead of columns
  log(`${name}: layout`, true, portrait ? "stacked" : "column");

  // ── 11-point progression: screenshots + collision + legibility ─────────────
  let blank = 0;
  const collisions = [];
  const lowContrast = [];
  for (const p of STEPS) {
    await seekAndSettle(page, p);
    const tag = String(Math.round(p * 100)).padStart(3, "0");
    await page.screenshot({ path: path.join(SHOTS, `${name}-${tag}.png`) });
    if ((await canvasStats(page)).mean < 20) blank++;

    if (geo && p <= 0.05) {
      {
        for (const r of await copyRects(page, [".act--origin .line__inner", ".act--origin .arabic", ".act--origin .lede", ".act--origin .btn"]))
          if (r.r > geo.originRight + 2) collisions.push(`p=${p} ${r.sel} right ${Math.round(r.r)} > window ${Math.round(geo.originRight)}`);
      }
    }
    if (geo && !portrait) {
      if (p >= 0.2 && p <= 0.3) {
        for (const r of await copyRects(page, [".act--borders .line__inner", ".stop__value .line__inner", ".stop__label", ".route__note"]))
          if (r.r > geo.bordersRight + 2) collisions.push(`p=${p} ${r.sel} right ${Math.round(r.r)} > glass ${Math.round(geo.bordersRight)}`);
      }
      if (p >= 0.9) {
        for (const r of await copyRects(page, [".act--promise .line__inner", ".act--promise .lede", ".act--promise .btn", ".credentials"]))
          if (r.r > geo.promiseRight + 2) collisions.push(`p=${p} ${r.sel} right ${Math.round(r.r)} > aircraft nose ${Math.round(geo.promiseRight)}`);
      }
    }
    if (portrait && p >= 0.9) {
      // Aircraft occupies ≈ 26–66 % of the height in the footage: promise copy must sit above/below it.
      const head = await copyRects(page, [".promise__head .line__inner"]);
      const foot = await copyRects(page, [".promise__foot .lede", ".promise__foot .btn", ".credentials"]);
      const H = vp.height;
      for (const r of head) if (r.b > H * 0.3) collisions.push(`p=${p} headline bottom ${Math.round(r.b)} reaches aircraft zone (${Math.round(H * 0.3)})`);
      for (const r of foot) if (r.t < H * 0.64) collisions.push(`p=${p} ${r.sel} top ${Math.round(r.t)} reaches aircraft zone (${Math.round(H * 0.64)})`);
    }
    // Nav legibility whenever the nav is shown
    if (p <= 0.3 || p >= 0.7) {
      const rects = await copyRects(page, [".nav__links a", ".nav__lang", ".btn--small span"]);
      for (const r of rects) {
        const c = await inkContrast(page, r);
        if (c < 4.5) lowContrast.push(`p=${p} ${r.sel} ${c.toFixed(1)}:1`);
      }
    }
  }
  log(`${name}: no black frames across 11 points`, blank === 0, blank ? `${blank} blank` : "");
  log(`${name}: no copy collides with window / aircraft`, collisions.length === 0, collisions.slice(0, 4).join(" | "));
  log(`${name}: navigation contrast ≥ 4.5:1 where visible`, lowContrast.length === 0, lowContrast.slice(0, 4).join(" | "));

  // ── Forward vs reverse consistency ────────────────────────────────────────
  const snap = () =>
    page.evaluate(() => {
      const sel = [".act--origin .line__inner", ".act--borders .line__inner", ".route__line i", ".act--promise .line__inner", ".promise__cta", ".hero__veil--promise", ".hero__veil--borders", ".hero__veil--origin", ".nav__links"];
      const s = sel.map((q) => {
        const e = document.querySelector(q);
        const cs = getComputedStyle(e);
        return `${Number(cs.opacity).toFixed(2)}|${cs.transform}`;
      });
      return s.join(";");
    });
  let inconsistent = [];
  for (const p of [0.15, 0.27, 0.45, 0.6, 0.8]) {
    await seekAndSettle(page, Math.max(0, p - 0.12), 700);
    await seekAndSettle(page, p, 1400);
    const fwd = [await snap(), (await canvasStats(page)).sig];
    await seekAndSettle(page, Math.min(1, p + 0.12), 700);
    await seekAndSettle(page, p, 1400);
    const rev = [await snap(), (await canvasStats(page)).sig];
    if (fwd[0] !== rev[0] || Math.abs(fwd[1] - rev[1]) > 1500) inconsistent.push(`p=${p}`);
  }
  log(`${name}: forward and reverse scrub reach identical state`, inconsistent.length === 0, inconsistent.join(", "));

  // ── Input patterns ────────────────────────────────────────────────────────
  await page.waitForFunction(() => window.__hero.loaded >= 240, null, { timeout: 60000 }).catch(() => {});
  const loaded = await page.evaluate(() => window.__hero.loaded);
  log(`${name}: all frames loaded`, loaded === 240, `${loaded}/240`);
  const heap = await page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1));
  log(`${name}: JS heap after full load`, heap < 0 || heap < 120, `${heap} MB`);

  await seekAndSettle(page, 0);
  await page.mouse.move(400, 400);
  await page.evaluate(() => {
    window.__s = { draws: 0, worst: 0 };
    const o = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...a) {
      window.__s.draws++;
      return o.apply(this, a);
    };
    let last = performance.now();
    const tick = (t) => ((window.__s.worst = Math.max(window.__s.worst, t - last)), (last = t), requestAnimationFrame(tick));
    requestAnimationFrame(tick);
  });
  const scenarios = [
    ["slow forward wheel", () => wheel(page, 2400, 40, 30)],
    ["fast forward wheel", () => wheel(page, 3600, 240, 16)],
    ["reverse wheel", () => wheel(page, -3800, 120, 20)],
    ["rapid direction changes", async () => { for (let k = 0; k < 8; k++) await wheel(page, k % 2 ? -480 : 600, 120, 12); }],
  ];
  for (const [label, fn] of scenarios) {
    await page.evaluate(() => Object.assign(window.__s, { draws: 0, worst: 0 }));
    await fn();
    await page.waitForTimeout(900);
    const s = await page.evaluate(() => window.__s);
    const st = await canvasStats(page);
    log(`${name}: ${label}`, st.mean > 20 && s.draws > 0, `draws=${s.draws} worstFrame=${s.worst.toFixed(0)}ms`);
  }

  // ── Release, overflow, CLS, keyboard ──────────────────────────────────────
  await page.evaluate(() => window.scrollTo(0, document.querySelector("#arrival").getBoundingClientRect().top + scrollY - innerHeight * 0.4));
  await page.waitForTimeout(900);
  const rel = await page.evaluate(() => {
    const a = document.querySelector("#arrival").getBoundingClientRect();
    return { afterTop: Math.round(a.top), vh: innerHeight, progress: window.__hero.progress };
  });
  log(`${name}: pin releases into following content`, rel.afterTop < rel.vh && rel.progress === 1, JSON.stringify(rel));
  await page.screenshot({ path: path.join(SHOTS, `${name}-release.png`) });
  log(`${name}: no horizontal overflow`, !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  const cls = await page.evaluate(() => window.__cls);
  log(`${name}: cumulative layout shift`, cls < 0.02, cls.toFixed(4));

  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(600);
  await page.focus(".act--promise .btn");
  await page.waitForTimeout(1400);
  const pf = await page.evaluate(() => window.__hero.progress);
  log(`${name}: focusing Act 04 CTA scrolls film to it`, pf > 0.88, `progress=${pf.toFixed(3)}`);

  // Navigation is real: every nav/CTA anchor resolves to a section; the one placeholder says so.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  const navOk = await page.evaluate(() => {
    const links = [...document.querySelectorAll('.nav a[href^="#"], .act a[href^="#"]')];
    return { n: links.length, bad: links.filter((a) => !document.querySelector(a.getAttribute("href"))).map((a) => a.getAttribute("href")) };
  });
  log(`${name}: hero nav and CTA anchors all resolve to sections`, navOk.n >= 6 && navOk.bad.length === 0, JSON.stringify(navOk));
  const soon = await page.evaluate(() => [...document.querySelectorAll(".nav .soon")].every((e) => e.getAttribute("aria-disabled") === "true" && !e.hasAttribute("href")));
  log(`${name}: the Arabic placeholder is disabled, not a fake link`, soon);

  log(`${name}: no console errors`, errors.length === 0, errors.slice(0, 3).join(" | "));
  await browser.close();
}

async function runReduced() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(profiles.reduced);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: "networkidle" });
  const mode = await page.evaluate(() => window.__hero.mode);
  log("reduced-motion: static mode", mode === "static", mode);
  const frameReqs = await page.evaluate(() => performance.getEntriesByType("resource").filter((r) => r.name.includes("/seq/")).length);
  log("reduced-motion: no sequence frames requested", frameReqs === 0, `${frameReqs} requests`);
  await page.screenshot({ path: path.join(SHOTS, "reduced-top.png") });
  await page.evaluate(() => window.scrollTo(0, innerHeight));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, "reduced-panel2.png") });
  const chk = await page.evaluate(() => {
    const panel = document.querySelector(".static-panel");
    const rects = [...panel.querySelectorAll(".line__inner, .lede, .btn, .credentials")].map((e) => e.getBoundingClientRect());
    const pr = panel.getBoundingClientRect();
    return { stacked: panel.dataset.layout === "stacked", limit: Number(panel.dataset.promiseRight), maxRight: Math.max(...rects.map((r) => r.right)), H: pr.height };
  });
  log("reduced-motion: promise copy clear of aircraft", chk.stacked || chk.maxRight <= chk.limit + 2, `max right ${Math.round(chk.maxRight)} / limit ${chk.limit}`);
  log("reduced-motion: no errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

const only = args.only;
for (const name of ["desktop", "wide", "laptop", "tablet", "mobile"]) if (!only || only === name) await runCinematic(name);
if (!only || only === "reduced") await runReduced();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
fs.writeFileSync(path.join(SHOTS, "results.json"), JSON.stringify(results, null, 2));
process.exit(failed.length ? 1 : 0);
