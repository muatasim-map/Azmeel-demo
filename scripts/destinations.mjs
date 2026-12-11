// Paints the twelve holiday destination posters: public/art/destinations/<slug>.svg
// One illustrated series in a modern travel-poster style: layered flat silhouettes, atmospheric depth,
// one light source per scene. 1920×1000 so the card's horizontal parallax (art is 120% wide) never
// shows an edge. Run: node scripts/destinations.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const W = 1920;
const H = 1000;
const OUT = "public/art/destinations";

/* ── Utilities ──────────────────────────────────────────────────────── */
const rng = (seed) => {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
};
const f = (n) => Math.round(n * 10) / 10;
const P = (pts) => pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(" L");

/** Smooth line through points (Catmull-Rom as cubic Béziers). */
function curve(pts, t = 0.5) {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    d += ` C${f(p1[0] + ((p2[0] - p0[0]) * t) / 3)} ${f(p1[1] + ((p2[1] - p0[1]) * t) / 3)} ${f(p2[0] - ((p3[0] - p1[0]) * t) / 3)} ${f(p2[1] - ((p3[1] - p1[1]) * t) / 3)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}
/** A silhouette: its top edge, closed down to the bottom of the poster. */
const fillDown = (pts, { bottom = H, smooth = true } = {}) =>
  `${smooth ? curve(pts) : `M${P(pts)}`} L${f(pts.at(-1)[0])} ${bottom} L${f(pts[0][0])} ${bottom} Z`;

/** Jagged mountain ridge by midpoint displacement; peaks pull it up into summits. */
function ridge(seed, { y, amp, rough = 0.52, depth = 7, x0 = -60, x1 = W + 60, peaks = [] }) {
  const r = rng(seed);
  let pts = [
    [x0, y + (r() - 0.5) * amp],
    [x1, y + (r() - 0.5) * amp],
  ];
  let a = amp;
  for (let k = 0; k < depth; k++) {
    const next = [];
    for (let i = 0; i < pts.length - 1; i++) {
      next.push(pts[i], [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2 + (r() - 0.5) * a]);
    }
    next.push(pts.at(-1));
    pts = next;
    a *= rough;
  }
  for (const pk of peaks) {
    pts = pts.map(([x, yy]) => {
      const t = Math.max(0, 1 - Math.abs(x - pk.x) / pk.w);
      return [x, yy - (yy - pk.y) * Math.pow(t, pk.p ?? 1.5)];
    });
  }
  return pts;
}
/** Soft rolling hills (sum of sines). */
function hills(seed, { y, amp, freq = 2.2, n = 60, x0 = -60, x1 = W + 60 }) {
  const r = rng(seed);
  const ph = [r(), r(), r()].map((v) => v * Math.PI * 2);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const u = (x / W) * Math.PI * freq;
    const v = Math.sin(u + ph[0]) + Math.sin(u * 2.3 + ph[1]) * 0.45 + Math.sin(u * 5.1 + ph[2]) * 0.18;
    pts.push([x, y - v * amp]);
  }
  return pts;
}
/** Height of a point list at x (linear interpolation). */
const heightAt = (pts, x) => {
  for (let i = 0; i < pts.length - 1; i++) {
    if (x >= pts[i][0] && x <= pts[i + 1][0]) {
      const t = (x - pts[i][0]) / (pts[i + 1][0] - pts[i][0] || 1);
      return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
    }
  }
  return pts.at(-1)[1];
};

class Scene {
  constructor() {
    this.defs = [];
    this.body = [];
    this.n = 0;
  }
  id(p) {
    return `${p}${++this.n}`;
  }
  /** Vertical (or angled) gradient; stops: [offset, colour, opacity?]. */
  lin(stops, [x1, y1, x2, y2] = [0, 0, 0, 1], units = "") {
    const id = this.id("g");
    const u = units ? ` gradientUnits="${units}"` : "";
    this.defs.push(
      `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${u}>${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a < 1 ? ` stop-opacity="${a}"` : ""}/>`).join("")}</linearGradient>`,
    );
    return `url(#${id})`;
  }
  rad(stops, { cx = 0.5, cy = 0.5, r = 0.5 } = {}) {
    const id = this.id("r");
    this.defs.push(
      `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}"${a < 1 ? ` stop-opacity="${a}"` : ""}/>`).join("")}</radialGradient>`,
    );
    return `url(#${id})`;
  }
  clip(inner) {
    const id = this.id("c");
    this.defs.push(`<clipPath id="${id}">${inner}</clipPath>`);
    return `url(#${id})`;
  }
  blur(sd) {
    const id = this.id("b");
    this.defs.push(`<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${sd}"/></filter>`);
    return `url(#${id})`;
  }
  add(s) {
    this.body.push(s);
    return this;
  }
  path(d, fill, extra = "") {
    return this.add(`<path d="${d}" fill="${fill}"${extra ? " " + extra : ""}/>`);
  }
  sky(stops) {
    return this.add(`<rect width="${W}" height="${H}" fill="${this.lin(stops)}"/>`);
  }
  /** Sun or moon disc with a wide soft glow. */
  sun(cx, cy, r, core, glow, glowR = 5) {
    const g = this.rad([
      [0, glow, 0.75],
      [0.35, glow, 0.25],
      [1, glow, 0],
    ]);
    this.add(`<circle cx="${cx}" cy="${cy}" r="${r * glowR}" fill="${g}"/>`);
    return this.add(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${core}"/>`);
  }
  /** A horizontal band of haze sitting on a horizon. */
  haze(y, h, colour, a = 0.8) {
    return this.add(`<rect x="0" y="${y - h}" width="${W}" height="${h * 2}" fill="${this.lin([
      [0, colour, 0],
      [0.5, colour, a],
      [1, colour, 0],
    ])}"/>`);
  }
  /** Sparkles on water. */
  shimmer(seed, { y0, y1, x0 = 0, x1 = W, n = 60, colour = "#fff", a = 0.5, len = 40, focus = null }) {
    const r = rng(seed);
    let out = "";
    for (let i = 0; i < n; i++) {
      const y = y0 + (y1 - y0) * Math.pow(r(), 1.4);
      const depth = (y - y0) / (y1 - y0 || 1);
      let x = x0 + (x1 - x0) * r();
      if (focus) x = focus.x + (r() - 0.5) * focus.w * (0.3 + depth);
      const l = len * (0.4 + depth) * (0.5 + r());
      out += `<rect x="${f(x - l / 2)}" y="${f(y)}" width="${f(l)}" height="${f(1.5 + depth * 2.5)}" rx="2" fill="${colour}" opacity="${f(a * (0.4 + r() * 0.6) * 100) / 100}"/>`;
    }
    return this.add(`<g>${out}</g>`);
  }
  birds(seed, { x, y, w, h, n = 5, colour, s = 1 }) {
    const r = rng(seed);
    let out = "";
    for (let i = 0; i < n; i++) {
      const bx = x + r() * w;
      const by = y + r() * h;
      const k = s * (0.6 + r() * 0.7);
      out += `<path d="M${f(bx - 14 * k)} ${f(by - 3 * k)} Q${f(bx - 6 * k)} ${f(by - 9 * k)} ${f(bx)} ${f(by)} Q${f(bx + 6 * k)} ${f(by - 9 * k)} ${f(bx + 14 * k)} ${f(by - 3 * k)}" fill="none" stroke="${colour}" stroke-width="${f(2.6 * k)}" stroke-linecap="round"/>`;
    }
    return this.add(`<g>${out}</g>`);
  }
  stars(seed, { y1, n = 120, colour = "#fff" }) {
    const r = rng(seed);
    let out = "";
    for (let i = 0; i < n; i++) {
      const y = Math.pow(r(), 1.5) * y1;
      out += `<circle cx="${f(r() * W)}" cy="${f(y)}" r="${f(0.8 + r() * r() * 2.6)}" fill="${colour}" opacity="${f((1 - y / y1) * (0.35 + r() * 0.65) * 100) / 100}"/>`;
    }
    return this.add(`<g>${out}</g>`);
  }
  /** Mirror whatever markup is given about the line y, faded, inside the water area. */
  reflect(markup, y, a = 0.35, { blur = 0 } = {}) {
    const c = this.clip(`<rect x="0" y="${y}" width="${W}" height="${H - y}"/>`);
    const fl = blur ? ` filter="${this.blur(blur)}"` : "";
    return this.add(`<g clip-path="${c}" opacity="${a}"><g transform="translate(0 ${2 * y}) scale(1 -1)"${fl}>${markup}</g></g>`);
  }
  svg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>${this.defs.join("")}</defs>${this.body.join("")}</svg>`;
  }
}

/* ── Shapes ─────────────────────────────────────────────────────────── */
function leaf(x, y, ang, len, wid, droop) {
  const a = (ang * Math.PI) / 180;
  const ex = x + Math.cos(a) * len;
  const ey = y + Math.sin(a) * len + droop;
  const mx = x + Math.cos(a) * len * 0.55;
  const my = y + Math.sin(a) * len * 0.55 - droop * 0.1;
  const nx = -Math.sin(a);
  const ny = Math.cos(a);
  return `M${f(x)} ${f(y)} Q${f(mx + nx * wid)} ${f(my + ny * wid)} ${f(ex)} ${f(ey)} Q${f(mx - nx * wid * 0.55)} ${f(my - ny * wid * 0.55)} ${f(x)} ${f(y)}Z`;
}
/** Palm: curved tapered trunk with drooping fronds. */
function palm(x, y, h, lean, colour, seed, s = 1) {
  const r = rng(seed);
  const tx = x + lean;
  const ty = y - h;
  const cx = x + lean * 0.15;
  const cy = y - h * 0.5;
  const w0 = 10 * s;
  const w1 = 4.5 * s;
  let d = `M${f(x - w0)} ${f(y)} Q${f(cx - (w0 + w1) / 2)} ${f(cy)} ${f(tx - w1)} ${f(ty)} L${f(tx + w1)} ${f(ty)} Q${f(cx + (w0 + w1) / 2)} ${f(cy)} ${f(x + w0)} ${f(y)}Z`;
  const fronds = [-172, -150, -128, -100, -72, -48, -24, -6, 150, 30];
  for (const base of fronds) {
    const ang = base + (r() - 0.5) * 14;
    const len = (130 + r() * 60) * s;
    const droop = (Math.abs(Math.cos((ang * Math.PI) / 180)) * 70 + 15) * s;
    d += " " + leaf(tx, ty, ang, len, 17 * s, droop);
  }
  return `<path d="${d}" fill="${colour}"/>`;
}
/** Pine: stacked triangles. */
function pine(x, y, h, colour) {
  const w = h * 0.36;
  let d = `M${f(x - 2)} ${f(y)} L${f(x + 2)} ${f(y)} L${f(x + 2)} ${f(y - h * 0.15)} L${f(x - 2)} ${f(y - h * 0.15)}Z`;
  for (let i = 0; i < 4; i++) {
    const by = y - h * 0.12 - i * h * 0.21;
    const bw = w * (1 - i * 0.2);
    d += ` M${f(x - bw / 2)} ${f(by)} L${f(x)} ${f(by - h * 0.34)} L${f(x + bw / 2)} ${f(by)}Z`;
  }
  return `<path d="${d}" fill="${colour}"/>`;
}
/** Onion-ish dome sitting on y, with a finial. */
function dome(cx, y, r, k = 1.2) {
  return `M${f(cx - r)} ${f(y)} C${f(cx - r)} ${f(y - r * k)} ${f(cx - r * 0.12)} ${f(y - r * k * 1.02)} ${f(cx)} ${f(y - r * k * 1.08)} C${f(cx + r * 0.12)} ${f(y - r * k * 1.02)} ${f(cx + r)} ${f(y - r * k)} ${f(cx + r)} ${f(y)}Z M${f(cx - 1.6)} ${f(y - r * k * 1.06)} L${f(cx + 1.6)} ${f(y - r * k * 1.06)} L${f(cx + 1.2)} ${f(y - r * k * 1.06 - r * 0.45)} L${f(cx - 1.2)} ${f(y - r * k * 1.06 - r * 0.45)}Z`;
}
/** Pencil minaret with two balconies. */
function minaret(x, y, h, w) {
  let d = `M${f(x - w / 2)} ${f(y)} L${f(x - w / 2)} ${f(y - h)} L${f(x)} ${f(y - h - w * 3.4)} L${f(x + w / 2)} ${f(y - h)} L${f(x + w / 2)} ${f(y)}Z`;
  for (const t of [0.62, 0.84]) {
    const by = y - h * t;
    d += ` M${f(x - w * 0.95)} ${f(by)} L${f(x + w * 0.95)} ${f(by)} L${f(x + w * 0.62)} ${f(by + w * 0.9)} L${f(x - w * 0.62)} ${f(by + w * 0.9)}Z`;
  }
  return d;
}
/** Crenellated wall top from x0 to x1 at y. */
function battlement(x0, x1, y, h, m = 14) {
  let d = `M${f(x0)} ${f(y + h)}`;
  let x = x0;
  let up = true;
  d += ` L${f(x0)} ${f(y)}`;
  while (x < x1) {
    const nx = Math.min(x1, x + m);
    d += up ? ` L${f(nx)} ${f(y)} L${f(nx)} ${f(y + m * 0.7)}` : ` L${f(nx)} ${f(y + m * 0.7)} L${f(nx)} ${f(y)}`;
    x = nx;
    up = !up;
  }
  return d + ` L${f(x1)} ${f(y + h)}Z`;
}
const rect = (x, y, w, h) => `M${f(x)} ${f(y)} h${f(w)} v${f(h)} h${f(-w)}Z`;

/* ── The twelve scenes ──────────────────────────────────────────────── */
const scenes = {};

// Island stillness ─────────────────────────────────────────────────────
scenes.maldives = () => {
  const s = new Scene();
  const hz = 560;
  s.sky([[0, "#9fd6e2"], [0.45, "#d9eee9"], [0.56, "#fdf0da"]]);
  s.sun(1330, 430, 62, "#fffaf0", "#fff2cf", 6);
  s.add(`<g opacity="0.55"><ellipse cx="420" cy="250" rx="260" ry="26" fill="#fff"/><ellipse cx="560" cy="232" rx="150" ry="18" fill="#fff"/><ellipse cx="1620" cy="190" rx="200" ry="20" fill="#fff"/></g>`);
  // Sea and lagoon
  s.add(`<rect y="${hz}" width="${W}" height="${H - hz}" fill="${s.lin([[0, "#7fd3d4"], [0.25, "#3fb8bf"], [0.6, "#14899d"], [1, "#0a5a70"]])}"/>`);
  s.add(`<path d="M-50 ${hz + 120} C 500 ${hz + 60} 1300 ${hz + 70} 1990 ${hz + 140} L1990 ${hz + 260} C 1300 ${hz + 190} 500 ${hz + 200} -50 ${hz + 280}Z" fill="#9ae6dc" opacity="0.45"/>`);
  // Far island with palms
  const isl = `<path d="M150 ${hz + 2} C 220 ${hz - 18} 360 ${hz - 20} 440 ${hz + 2}Z" fill="#e9dcc0"/>` + palm(250, hz - 6, 95, -18, "#2f6b5e", 3, 0.45) + palm(330, hz - 8, 120, 14, "#2f6b5e", 4, 0.5) + palm(380, hz - 4, 80, 22, "#3c7a6b", 5, 0.4);
  s.add(isl);
  s.reflect(isl, hz, 0.25);
  // Overwater villas receding along a jetty
  let villas = "";
  const vy = (i) => hz + 150 - i * 24;
  const jetty = [];
  for (let i = 0; i < 7; i++) {
    const k = 1 - i * 0.12;
    const x = 760 + i * 170 * (1 - i * 0.05);
    const y = vy(i);
    const w = 150 * k;
    const st = 36 * k;
    const bh = 36 * k;
    const rh = 50 * k;
    jetty.push([x + w / 2, y - st + 2]);
    let d = "";
    for (let p = 0; p <= 4; p++) d += rect(x + 8 * k + (p * (w - 20 * k)) / 4, y - st, 4 * k, st);
    villas += `<path d="${d}" fill="#4a3a2c"/>`;
    villas += `<path d="${rect(x - 12 * k, y - st - 5 * k, w + 24 * k, 6 * k)}" fill="#6b5240"/>`;
    villas += `<path d="${rect(x, y - st - bh, w, bh)}" fill="#f4ead6"/>`;
    villas += `<path d="${rect(x + w * 0.18, y - st - bh * 0.78, w * 0.64, bh * 0.6)}" fill="#3e5f66" opacity="0.85"/>`;
    villas += `<path d="M${f(x - 18 * k)} ${f(y - st - bh)} L${f(x + w + 18 * k)} ${f(y - st - bh)} L${f(x + w - 26 * k)} ${f(y - st - bh - rh)} L${f(x + 26 * k)} ${f(y - st - bh - rh)}Z" fill="#b9874f"/>`;
    villas += `<path d="M${f(x - 18 * k)} ${f(y - st - bh)} L${f(x + w + 18 * k)} ${f(y - st - bh)} L${f(x + w + 6 * k)} ${f(y - st - bh - 9 * k)} L${f(x - 6 * k)} ${f(y - st - bh - 9 * k)}Z" fill="#8f6236"/>`;
  }
  const jettyD = `M${f(jetty[0][0] - 150)} ${f(jetty[0][1] + 34)} ` + jetty.map(([x, y]) => `L${f(x)} ${f(y)}`).join(" ");
  const jet = `<path d="${jettyD}" fill="none" stroke="#6b5240" stroke-width="7" stroke-linecap="round"/>`;
  s.reflect(jet + villas, hz + 150, 0.22, { blur: 2 });
  s.add(jet + villas);
  s.shimmer(11, { y0: hz + 4, y1: H, n: 90, a: 0.55, len: 46, focus: { x: 1330, w: 520 } });
  s.shimmer(12, { y0: hz + 30, y1: H, n: 50, a: 0.25, len: 60 });
  return s;
};

scenes.seychelles = () => {
  const s = new Scene();
  const hz = 520;
  s.sky([[0, "#a8d4dd"], [0.42, "#e7efe6"], [0.52, "#f9e6cb"]]);
  s.sun(560, 360, 54, "#fff8ea", "#ffe9c4", 6);
  s.add(`<rect y="${hz}" width="${W}" height="${H - hz}" fill="${s.lin([[0, "#62c3c9"], [0.3, "#2aa3b1"], [1, "#0f6f84"]])}"/>`);
  // Shallow turquoise over sand
  s.add(`<path d="M-50 ${hz + 160} C 600 ${hz + 120} 1200 ${hz + 150} 1990 ${hz + 110} L1990 ${H} L-50 ${H}Z" fill="#8ee2d6" opacity="0.6"/>`);
  s.shimmer(21, { y0: hz + 4, y1: hz + 200, n: 70, a: 0.55, len: 40, focus: { x: 560, w: 600 } });
  // Beach
  s.path(`M-50 ${H} L-50 ${hz + 300} C 400 ${hz + 260} 900 ${hz + 330} 1400 ${hz + 300} C 1650 ${hz + 285} 1850 ${hz + 300} 1990 ${hz + 290} L1990 ${H}Z`, s.lin([[0, "#f6ead2"], [1, "#e6d1ac"]]));
  s.path(`M-50 ${hz + 300} C 400 ${hz + 260} 900 ${hz + 330} 1400 ${hz + 300} C 1650 ${hz + 285} 1850 ${hz + 300} 1990 ${hz + 290}`, "none", `stroke="#fff" stroke-width="6" opacity="0.7"`);
  // Granite boulders: rounded, with vertical weathering grooves
  const boulder = (cx, by, w, h, seed, lit, dark) => {
    const r = rng(seed);
    const pts = [];
    for (let i = 0; i <= 14; i++) {
      const t = Math.PI + (Math.PI * i) / 14;
      const k = 0.9 + r() * 0.16;
      pts.push([cx + Math.cos(t) * (w / 2) * k, by + Math.sin(t) * h * k * (0.92 + 0.08 * Math.sin(t * 3))]);
    }
    // Rooted in the sand: the base runs below the beach line, with a soft contact shadow.
    s.add(`<ellipse cx="${f(cx)}" cy="${f(by + 34)}" rx="${f(w * 0.55)}" ry="${f(22)}" fill="#7a6250" opacity="0.28"/>`);
    const d = fillDown(pts, { bottom: by + 36 });
    const c = s.clip(`<path d="${d}"/>`);
    let grooves = "";
    for (let i = 0; i < 9; i++) {
      const gx = cx - w * 0.42 + (w * 0.84 * i) / 8 + (r() - 0.5) * 18;
      grooves += `<path d="M${f(gx)} ${f(by - h * 1.1)} C ${f(gx + (r() - 0.5) * 30)} ${f(by - h * 0.6)} ${f(gx + (r() - 0.5) * 30)} ${f(by - h * 0.3)} ${f(gx + (r() - 0.5) * 20)} ${f(by + 36)}" fill="none" stroke="${dark}" stroke-width="${f(3 + r() * 5)}" opacity="0.35"/>`;
    }
    s.add(`<path d="${d}" fill="${s.lin([[0, lit], [1, dark]], [0.2, 0, 0.8, 1])}"/>`);
    s.add(`<g clip-path="${c}">${grooves}<rect x="${f(cx)}" y="${f(by - h * 1.2)}" width="${f(w)}" height="${f(h * 1.3)}" fill="${dark}" opacity="0.18"/></g>`);
  };
  boulder(1180, hz + 312, 520, 330, 31, "#c9b2a4", "#7d665b");
  boulder(1560, hz + 300, 620, 420, 32, "#bba293", "#6f594f");
  boulder(860, hz + 318, 260, 150, 33, "#d1bdb0", "#8a7366");
  boulder(1860, hz + 296, 300, 230, 34, "#b39b8d", "#6a554c");
  s.add(palm(1700, hz + 120, 400, -230, "#2b5a44", 35, 1.25));
  s.add(palm(1500, hz + 140, 330, -170, "#356b52", 36, 1.05));
  s.add(palm(120, hz + 330, 380, 110, "#244c3a", 37, 1.2));
  return s;
};

scenes.bali = () => {
  const s = new Scene();
  const hz = 470;
  s.sky([[0, "#7c6f9a"], [0.32, "#e7a98a"], [0.5, "#f8d7a8"]]);
  s.sun(700, 400, 70, "#fff1d6", "#ffd39e", 6);
  // Volcano in the mist
  s.path(fillDown([[0, hz + 40], [420, hz - 30], [860, hz - 250], [960, hz - 262], [1060, hz - 250], [1500, hz - 40], [1920, hz + 30]], { smooth: true }), s.lin([[0, "#9e86a6"], [1, "#d3a99a"]]));
  s.haze(hz + 30, 70, "#f5cfae", 0.85);
  // Jungle ridge with a meru tower
  const jr = hills(41, { y: hz + 90, amp: 30, freq: 3 });
  s.path(fillDown(jr), "#6d5f72");
  const meru = (x, by, tiers, w0, col) => {
    let d = rect(x - w0 * 0.42, by - 40, w0 * 0.84, 40);
    let y = by - 40;
    for (let t = 0; t < tiers; t++) {
      const w = w0 * (1 - t * 0.09);
      d += ` M${f(x - w / 2)} ${f(y)} L${f(x + w / 2)} ${f(y)} L${f(x + w * 0.36)} ${f(y - 16)} L${f(x - w * 0.36)} ${f(y - 16)}Z`;
      d += rect(x - w * 0.24, y - 24, w * 0.48, 8);
      y -= 24;
    }
    d += ` M${f(x - 4)} ${f(y)} L${f(x)} ${f(y - 30)} L${f(x + 4)} ${f(y)}Z`;
    return `<path d="${d}" fill="${col}"/>`;
  };
  s.add(meru(1420, heightAt(jr, 1420) + 6, 9, 120, "#4b3f52"));
  s.add(meru(1560, heightAt(jr, 1560) + 8, 5, 80, "#4b3f52"));
  s.add(palm(1250, heightAt(jr, 1250) + 10, 140, -20, "#4b3f52", 42, 0.6));
  s.add(palm(300, heightAt(jr, 300) + 10, 160, 30, "#4b3f52", 43, 0.65));
  // Rice terraces: stacked curved paddies, each lip catching the sky
  const greens = ["#a6b85a", "#8fae4e", "#76a046", "#5e8f3f", "#4b7d39", "#3a6a33", "#2d5a2d"];
  const lines = [];
  for (let k = 0; k <= 8; k++) {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const x = -60 + (2040 * i) / 40;
      const y = hz + 130 + k * k * 7 + k * 26 + Math.sin(x / 260 + k * 0.7) * (16 + k * 4) + Math.sin(x / 90 + k) * 4;
      pts.push([x, y]);
    }
    lines.push(pts);
  }
  for (let k = 0; k < 8; k++) {
    s.path(fillDown(lines[k]), greens[Math.min(k, greens.length - 1)]);
    s.path(curve(lines[k]), "none", `stroke="#f7d9a8" stroke-width="${f(2 + k * 0.6)}" opacity="${f(0.75 - k * 0.06)}"`);
  }
  s.add(palm(1720, H + 40, 520, -120, "#203f22", 44, 1.4));
  return s;
};

// Old cities ───────────────────────────────────────────────────────────
scenes.istanbul = () => {
  const s = new Scene();
  const hz = 640;
  s.sky([[0, "#f3c48e"], [0.4, "#f6a96c"], [0.62, "#ea8a5a"]]);
  s.sun(1100, 520, 120, "#ffe9c2", "#ffd093", 4);
  s.birds(51, { x: 300, y: 180, w: 600, h: 160, n: 7, colour: "#7a3b2d", s: 1.2 });
  // Far shore
  s.path(fillDown(hills(52, { y: hz - 30, amp: 14, freq: 2 })), "#d67c58");
  // Skyline: mosque with cascading domes and four minarets; a Galata-style tower
  const sk = "#7a3326";
  let d = "";
  const mx = 760;
  const base = hz - 30;
  d += rect(mx - 260, base - 70, 520, 72);
  d += dome(mx, base - 130, 120, 1.0);
  d += rect(mx - 130, base - 132, 260, 64);
  d += dome(mx - 165, base - 70, 70, 0.95) + dome(mx + 165, base - 70, 70, 0.95);
  d += dome(mx - 270, base - 60, 40, 0.95) + dome(mx + 270, base - 60, 40, 0.95);
  for (const [x, h] of [[mx - 330, 300], [mx + 330, 300], [mx - 225, 250], [mx + 225, 250], [mx - 420, 230], [mx + 420, 230]]) d += minaret(x, base + 2, h, 16);
  // Galata
  const gx = 1500;
  d += rect(gx - 40, base - 230, 80, 232) + `M${gx - 54} ${base - 228} L${gx} ${base - 340} L${gx + 54} ${base - 228}Z` + rect(gx - 54, base - 236, 108, 12);
  // City roofs
  const r = rng(53);
  for (let x = -40; x < W + 40; x += 30 + r() * 40) {
    const h = 26 + r() * 60;
    d += rect(x, base - h, 34 + r() * 40, h + 4);
  }
  d += rect(-40, base - 4, W + 80, 40);
  const skyline = `<path d="${d}" fill="${sk}"/>`;
  s.add(skyline);
  s.add(`<rect y="${hz}" width="${W}" height="${H - hz}" fill="${s.lin([[0, "#c96a4c"], [0.4, "#8e4334"], [1, "#4c2220"]])}"/>`);
  s.reflect(skyline, hz, 0.35, { blur: 3 });
  s.shimmer(54, { y0: hz + 4, y1: H, n: 110, a: 0.6, colour: "#ffd9a0", len: 54, focus: { x: 1100, w: 560 } });
  // Ferry
  const fy = hz + 170;
  s.add(`<path d="M380 ${fy} L760 ${fy} L720 ${fy + 34} L410 ${fy + 34}Z M440 ${fy} L440 ${fy - 40} L690 ${fy - 40} L690 ${fy}Z M470 ${fy - 40} L470 ${fy - 66} L640 ${fy - 66} L640 ${fy - 40}Z M590 ${fy - 66} L590 ${fy - 104} L612 ${fy - 104} L612 ${fy - 66}Z" fill="#3a1916"/>`);
  s.add(`<path d="M445 ${fy - 30} h240 v8 h-240z M475 ${fy - 58} h160 v7 h-160z" fill="#ffcf8a" opacity="0.8"/>`);
  return s;
};

scenes.baku = () => {
  const s = new Scene();
  const hz = 700;
  s.sky([[0, "#1f2a5c"], [0.45, "#55507f"], [0.7, "#e69468"]]);
  s.stars(61, { y1: 380, n: 70 });
  s.sun(380, 220, 26, "#fff6e4", "#cdd4ff", 5);
  // Hill
  const hill = hills(62, { y: hz - 110, amp: 40, freq: 1.4 });
  s.path(fillDown(hill), "#2a2a52");
  // Flame Towers, lit
  const flame = (x, by, w, h, lean) =>
    `M${f(x - w / 2)} ${f(by)} C${f(x - w * 0.62)} ${f(by - h * 0.45)} ${f(x - w * 0.2 + lean * 0.5)} ${f(by - h * 0.82)} ${f(x + lean)} ${f(by - h)} C${f(x + w * 0.35 + lean * 0.4)} ${f(by - h * 0.78)} ${f(x + w * 0.62)} ${f(by - h * 0.4)} ${f(x + w / 2)} ${f(by)}Z`;
  const fg = s.lin([[0, "#ffd36b"], [0.5, "#ff9a3c"], [1, "#d8462a"]]);
  const towers = [
    [1180, 150, 470, 18],
    [1360, 175, 560, 26],
    [1540, 140, 430, -10],
  ];
  for (const [x, w, h, lean] of towers) {
    const by = heightAt(hill, x) + 30;
    s.add(`<path d="${flame(x, by, w, h, lean)}" fill="${fg}"/>`);
    let grid = "";
    for (let i = 1; i < 14; i++) grid += `<rect x="${x - w}" y="${f(by - (h * i) / 14)}" width="${w * 2}" height="2" fill="#7a2a1c" opacity="0.28"/>`;
    const c = s.clip(`<path d="${flame(x, by, w, h, lean)}"/>`);
    s.add(`<g clip-path="${c}">${grid}<rect x="${x}" y="${by - h}" width="${w}" height="${h}" fill="#8a2c1a" opacity="0.18"/></g>`);
  }
  s.add(`<circle cx="1360" cy="${hz - 300}" r="420" fill="${s.rad([[0, "#ff9a3c", 0.25], [1, "#ff9a3c", 0]])}"/>`);
  // Old city: walls and the Maiden Tower
  const wy = hz - 40;
  let d = battlement(-40, 1990, wy - 40, 90, 16);
  d += rect(560, wy - 230, 130, 240) + `M560 ${wy - 230} h130 v-14 h-130z`;
  d += battlement(552, 698, wy - 262, 30, 12);
  d += rect(690, wy - 170, 40, 175);
  const wall = `<path d="${d}" fill="#17183a"/>`;
  s.add(wall);
  // Caspian boulevard
  s.add(`<rect y="${hz}" width="${W}" height="${H - hz}" fill="${s.lin([[0, "#3b3a6a"], [1, "#0f1330"]])}"/>`);
  s.reflect(wall, hz, 0.3, { blur: 2 });
  s.shimmer(63, { y0: hz + 4, y1: H, n: 90, a: 0.55, colour: "#ffb067", len: 40, focus: { x: 1360, w: 600 } });
  let lamps = "";
  for (let i = 0; i < 9; i++) {
    const x = 80 + i * 230;
    lamps += `<rect x="${x - 3}" y="${hz - 120}" width="6" height="125" fill="#0c0d24"/><circle cx="${x}" cy="${hz - 126}" r="9" fill="#ffd38a"/><circle cx="${x}" cy="${hz - 126}" r="34" fill="${s.rad([[0, "#ffd38a", 0.55], [1, "#ffd38a", 0]])}"/>`;
  }
  s.add(lamps);
  return s;
};

scenes.marrakech = () => {
  const s = new Scene();
  const hz = 560;
  s.sky([[0, "#f6c9b4"], [0.5, "#f8dcc2"], [0.6, "#f6e2c8"]]);
  s.sun(1500, 300, 64, "#fff4e2", "#ffd9b5", 5);
  // Atlas with snow
  const atlas = ridge(71, { y: hz - 120, amp: 220, peaks: [{ x: 420, y: hz - 330, w: 520 }, { x: 1120, y: hz - 300, w: 600 }, { x: 1720, y: hz - 260, w: 420 }] });
  const atlasD = fillDown(atlas, { smooth: false });
  s.path(atlasD, s.lin([[0, "#b9a2c0"], [1, "#e2c3c0"]]));
  const snow = s.clip(`<path d="${atlasD}"/>`);
  const sl = ridge(72, { y: hz - 230, amp: 50, rough: 0.6 });
  s.add(`<g clip-path="${snow}"><path d="M-60 0 L1980 0 ${sl.map(([x, y]) => `L${f(x)} ${f(y)}`).reverse().join(" ")}Z" fill="#fbf4f0"/></g>`);
  s.haze(hz - 40, 80, "#f6dcc6", 0.95);
  // Palm grove and city wall
  for (const [x, h, lean, sd, sc] of [[120, 300, 30, 73, 0.9], [260, 380, -20, 74, 1], [1720, 340, -30, 75, 0.95], [1860, 280, 20, 76, 0.85], [1580, 260, 10, 77, 0.8]]) s.add(palm(x, hz + 60, h, lean, "#4f5a3c", sd, sc));
  const wallY = hz + 70;
  s.path(battlement(-40, 1990, wallY, 120, 22), "#c9704a");
  s.path(rect(-40, wallY + 60, 2040, 70), "#b55f3d", `opacity="0.6"`);
  // Koutoubia minaret: square tower, arched panels, lantern
  const kx = 900;
  const top = hz - 360;
  let d = rect(kx - 70, top, 140, wallY + 130 - top);
  d += battlement(kx - 76, kx + 76, top - 20, 22, 13);
  d += rect(kx - 26, top - 120, 52, 104) + dome(kx, top - 120, 26, 0.9);
  s.path(d, s.lin([[0, "#d98a5e"], [1, "#b65e3a"]], [0, 0, 1, 0]));
  s.path(rect(kx, top, 70, wallY + 130 - top), "#8f4027", `opacity="0.28"`);
  let panels = "";
  for (const [py, ph] of [[top + 40, 70], [top + 150, 90], [top + 280, 70]]) {
    panels += `M${kx - 40} ${py + ph} L${kx - 40} ${py + 20} Q${kx - 40} ${py} ${kx} ${py} Q${kx + 40} ${py} ${kx + 40} ${py + 20} L${kx + 40} ${py + ph}Z `;
  }
  s.path(panels, "#7d3620", `opacity="0.55"`);
  // Ground: terracotta plaza with the minaret's long evening shadow and a row of orange trees
  s.path(`M-40 ${wallY + 130} L1980 ${wallY + 130} L1980 ${H} L-40 ${H}Z`, s.lin([[0, "#dc9468"], [1, "#b15b3a"]]));
  s.path(`M${kx - 70} ${wallY + 130} L${kx + 70} ${wallY + 130} L${kx - 260} ${H} L${kx - 620} ${H}Z`, "#8f4027", `opacity="0.22"`);
  const rt = rng(78);
  let grove = "";
  for (let x = 60; x < W; x += 150 + rt() * 40) {
    if (Math.abs(x - kx) < 120) continue;
    const ty = wallY + 150 + rt() * 10;
    const rr = 46 + rt() * 14;
    grove += `<path d="${rect(x - 5, ty - 10, 10, 50)}" fill="#5b3a26"/><circle cx="${f(x)}" cy="${f(ty - rr)}" r="${f(rr)}" fill="#3f5a32"/><circle cx="${f(x - rr * 0.3)}" cy="${f(ty - rr * 1.25)}" r="${f(rr * 0.55)}" fill="#4f6d3c"/>`;
    for (let k = 0; k < 6; k++) grove += `<circle cx="${f(x + (rt() - 0.5) * rr * 1.3)}" cy="${f(ty - rr + (rt() - 0.5) * rr * 1.2)}" r="5" fill="#f39a32"/>`;
  }
  s.add(grove);
  return s;
};

// Mountain air ─────────────────────────────────────────────────────────
scenes.alps = () => {
  const s = new Scene();
  const hz = 600;
  s.sky([[0, "#7fb6dc"], [0.5, "#cfe6f2"], [0.6, "#eef6f6"]]);
  s.sun(1540, 210, 48, "#ffffff", "#fff7da", 5);
  // Far range
  s.path(fillDown(ridge(81, { y: hz - 170, amp: 160, peaks: [{ x: 300, y: hz - 300, w: 300 }, { x: 1500, y: hz - 280, w: 360 }] }), { smooth: false }), "#b7cfe0");
  // The horn: lit face and shadow face
  const peak = [[560, hz - 60], [820, hz - 260], [930, hz - 470], [975, hz - 520], [1000, hz - 505], [1012, hz - 470], [1090, hz - 330], [1240, hz - 190], [1420, hz - 60]];
  const peakD = `M${P(peak)} L1420 ${hz} L560 ${hz}Z`;
  s.path(peakD, s.lin([[0, "#ffffff"], [0.6, "#e3eef6"], [1, "#9fbcd2"]]));
  s.path(`M975 ${hz - 520} L1000 ${hz - 505} L1012 ${hz - 470} L1090 ${hz - 330} L1240 ${hz - 190} L1420 ${hz - 60} L1420 ${hz} L1000 ${hz} L1010 ${hz - 300} L990 ${hz - 420}Z`, "#8fb0c9", `opacity="0.75"`);
  const ridgeLine = s.clip(`<path d="${peakD}"/>`);
  s.add(`<g clip-path="${ridgeLine}" opacity="0.5"><path d="M940 ${hz - 400} L880 ${hz - 250} L900 ${hz - 160} M1040 ${hz - 360} L1100 ${hz - 220} M820 ${hz - 200} L760 ${hz - 120}" stroke="#7d9cb6" stroke-width="5" fill="none" stroke-linecap="round"/></g>`);
  s.haze(hz - 20, 60, "#f2f7f6", 0.9);
  // Forested shores
  const shore = hills(82, { y: hz + 10, amp: 18, freq: 3 });
  let trees = `<path d="${fillDown(shore, { bottom: hz + 60 })}" fill="#2f5b4a"/>`;
  const r = rng(83);
  for (let x = -20; x < W + 20; x += 14 + r() * 18) {
    if (x > 640 && x < 1300 && r() < 0.7) continue;
    trees += pine(x, heightAt(shore, x) + 8, 50 + r() * 70, r() < 0.5 ? "#244b3c" : "#2f5b4a");
  }
  s.add(trees);
  // Lake
  const lake = hz + 50;
  s.add(`<rect y="${lake}" width="${W}" height="${H - lake}" fill="${s.lin([[0, "#86b8cf"], [0.5, "#4c87a6"], [1, "#24546f"]])}"/>`);
  s.reflect(`<path d="${peakD}" fill="#e3eef6"/>${trees}`, lake, 0.35, { blur: 3 });
  s.shimmer(84, { y0: lake + 4, y1: H, n: 70, a: 0.4, len: 50 });
  // Red train crossing a viaduct
  const vy = lake + 180;
  let v = rect(-40, vy, 2040, 18);
  for (let x = 0; x < W; x += 160) v += `M${x} ${vy + 18} L${x} ${H} L${x + 24} ${H} L${x + 24} ${vy + 60} Q${x + 80} ${vy + 18} ${x + 136} ${vy + 60} L${x + 136} ${H} L${x + 160} ${H} L${x + 160} ${vy + 18}Z `;
  s.path(v, "#d9cfc0");
  let train = "";
  for (let i = 0; i < 4; i++) {
    const tx = 980 + i * 150;
    train += `<path d="${rect(tx, vy - 52, 142, 50)}" fill="#c8202e"/><path d="${rect(tx + 10, vy - 44, 122, 16)}" fill="#f6efe2" opacity="0.9"/>`;
  }
  train += `<path d="M980 ${vy - 2} L980 ${vy - 52} L960 ${vy - 30} L960 ${vy - 2}Z" fill="#a8121f"/>`;
  s.add(train);
  return s;
};

scenes.tbilisi = () => {
  const s = new Scene();
  const hz = 760;
  s.sky([[0, "#f2c49a"], [0.45, "#f7dcb8"], [0.6, "#fbe9cf"]]);
  s.sun(420, 300, 58, "#fff6e4", "#ffdcae", 5);
  s.path(fillDown(ridge(91, { y: 430, amp: 120, rough: 0.5 })), "#c9a597");
  // Ridge with fortress walls and a conical-domed church
  const fr = hills(92, { y: 420, amp: 60, freq: 1.6 });
  s.path(fillDown(fr), "#8c6a5e");
  let fort = "";
  for (let x = 1100; x < 1820; x += 120) {
    const y = heightAt(fr, x);
    fort += battlement(x, x + 120, y - 50, 60, 14);
  }
  for (const tx of [1120, 1400, 1700]) {
    const y = heightAt(fr, tx);
    fort += rect(tx - 30, y - 120, 60, 120) + battlement(tx - 34, tx + 34, y - 136, 20, 11);
  }
  s.path(fort, "#6c4c43");
  const cx = 560;
  const cy = heightAt(fr, cx);
  s.path(rect(cx - 60, cy - 80, 120, 82) + rect(cx - 26, cy - 140, 52, 62) + `M${cx - 32} ${cy - 140} L${cx} ${cy - 210} L${cx + 32} ${cy - 140}Z`, "#6c4c43");
  // Old town houses with carved wooden balconies, rising up the slope
  const r = rng(93);
  const facades = ["#e7d3b8", "#c98f6e", "#9db5a8", "#e2b48c", "#b9c4c8", "#d9a48a", "#efe1c8"];
  let houses = "";
  const mix = (hex, to, t) => {
    const a = parseInt(hex.slice(1), 16);
    const b = parseInt(to.slice(1), 16);
    const ch = (sh) => Math.round(((a >> sh) & 255) * (1 - t) + ((b >> sh) & 255) * t);
    return `rgb(${ch(16)} ${ch(8)} ${ch(0)})`;
  };
  for (let row = 2; row >= 0; row--) {
    const baseY = hz - 10 - row * 95;
    const fade = row * 0.28;
    for (let x = -30 - row * 55; x < W + 40; ) {
      const w = 110 + r() * 90;
      const h = 120 + r() * 70 + (row === 0 ? 30 : 0);
      const top = baseY - h;
      const col = mix(facades[Math.floor(r() * facades.length)], "#f3d6b8", fade);
      houses += `<g><path d="${rect(x, top, w, h + 10)}" fill="${col}"/>`;
      houses += `<path d="M${f(x - 8)} ${f(top)} L${f(x + w / 2)} ${f(top - 34)} L${f(x + w + 8)} ${f(top)}Z" fill="${mix("#8a4b3a", "#f3d6b8", fade)}"/>`;
      // balcony: rail, balusters and a dark recess
      const by = top + h * 0.42;
      houses += `<path d="${rect(x + 6, by - 46, w - 12, 46)}" fill="${mix("#5b4038", "#f3d6b8", fade)}"/>`;
      let bal = rect(x - 4, by, w + 8, 6) + rect(x - 4, by + 26, w + 8, 5);
      for (let b = x + 4; b < x + w; b += 11) bal += rect(b, by + 6, 3, 20);
      houses += `<path d="${bal}" fill="${mix("#5a3b2c", "#f3d6b8", fade)}"/>`;
      houses += `<path d="${rect(x + w * 0.2, top + h * 0.68, w * 0.18, h * 0.22)}${rect(x + w * 0.6, top + h * 0.68, w * 0.18, h * 0.22)}" fill="${mix("#4a3730", "#f3d6b8", fade)}"/></g>`;
      x += w + 6;
    }
  }
  s.add(houses);
  // Kura river
  s.add(`<rect y="${hz}" width="${W}" height="${H - hz}" fill="${s.lin([[0, "#9a9c8a"], [1, "#4e5a52"]])}"/>`);
  s.shimmer(94, { y0: hz + 4, y1: H, n: 60, a: 0.5, colour: "#ffe3b8", len: 50 });
  return s;
};

scenes.sarajevo = () => {
  const s = new Scene();
  const hz = 720;
  s.sky([[0, "#bcd9e0"], [0.5, "#e3eee8"], [0.7, "#f1f2e6"]]);
  s.sun(1480, 250, 50, "#ffffff", "#fff4d8", 5);
  s.path(fillDown(hills(101, { y: 380, amp: 60, freq: 1.3 })), "#a9c3b4");
  s.haze(400, 50, "#e8f0ea", 0.7);
  const h2 = hills(102, { y: 470, amp: 70, freq: 1.8 });
  s.path(fillDown(h2), "#7fa48c");
  const h3 = hills(103, { y: 560, amp: 60, freq: 2.4 });
  s.path(fillDown(h3), "#5d8a6c");
  // Red-roofed houses scattered on the slopes, and a slender minaret
  const r = rng(104);
  let homes = "";
  for (let i = 0; i < 60; i++) {
    const x = r() * W;
    const y = heightAt(h3, x) + 20 + r() * 120;
    const w = 26 + r() * 22;
    homes += `<path d="${rect(x, y - 20, w, 22)}" fill="#f2ece0"/><path d="M${f(x - 4)} ${f(y - 20)} L${f(x + w / 2)} ${f(y - 34)} L${f(x + w + 4)} ${f(y - 20)}Z" fill="#b84a32"/>`;
  }
  s.add(homes);
  s.path(minaret(1260, heightAt(h3, 1260) + 120, 260, 18) + dome(1150, heightAt(h3, 1150) + 122, 50, 0.9) + rect(1090, heightAt(h3, 1150) + 122, 120, 40), "#f4f0e6");
  const front = hills(105, { y: hz - 40, amp: 30, freq: 3 });
  s.path(fillDown(front), "#3f6e52");
  // River and the old stone arch bridge
  s.add(`<rect y="${hz}" width="${W}" height="${H - hz}" fill="${s.lin([[0, "#7fa9a3"], [1, "#3b6763"]])}"/>`);
  const bx = 960;
  const bridge = `<path d="M${bx - 420} ${hz + 20} L${bx - 420} ${hz - 30} Q${bx} ${hz - 150} ${bx + 420} ${hz - 30} L${bx + 420} ${hz + 20} L${bx + 250} ${hz + 20} Q${bx} ${hz - 200} ${bx - 250} ${hz + 20}Z" fill="${s.lin([[0, "#e8dcc4"], [1, "#b9a98c"]])}"/><path d="M${bx - 430} ${hz - 30} Q${bx} ${hz - 152} ${bx + 430} ${hz - 30}" fill="none" stroke="#a89878" stroke-width="10"/>`;
  s.add(bridge);
  s.reflect(bridge, hz + 20, 0.35, { blur: 2 });
  s.shimmer(106, { y0: hz + 24, y1: H, n: 60, a: 0.45, len: 50 });
  return s;
};

// Close to home ────────────────────────────────────────────────────────
scenes.alula = () => {
  const s = new Scene();
  const hz = 700;
  s.sky([[0, "#0e1838"], [0.45, "#2e2f62"], [0.7, "#d8875a"]]);
  s.stars(111, { y1: 520, n: 170 });
  // Crescent moon
  s.add(`<circle cx="1520" cy="190" r="140" fill="${s.rad([[0, "#fff4d8", 0.25], [1, "#fff4d8", 0]])}"/>`);
  const mid = s.id("m");
  s.defs.push(`<mask id="${mid}"><circle cx="1520" cy="190" r="44" fill="#fff"/><circle cx="1544" cy="174" r="40" fill="#000"/></mask>`);
  s.add(`<circle cx="1520" cy="190" r="44" fill="#fff4d8" mask="url(#${mid})"/>`);
  // Distant mesas
  s.path(`M-40 ${hz} L-40 ${hz - 90} L160 ${hz - 96} L200 ${hz - 70} L520 ${hz - 74} L560 ${hz - 120} L760 ${hz - 124} L800 ${hz - 70} L1980 ${hz - 60} L1980 ${hz}Z`, "#6a3f45");
  // Elephant Rock: the trunk reaches down to the sand, leaving an arch of sky
  const ex = 1000;
  const rock = `M${ex - 420} ${hz + 10} C${ex - 430} ${hz - 140} ${ex - 380} ${hz - 300} ${ex - 220} ${hz - 380} C${ex - 60} ${hz - 450} ${ex + 140} ${hz - 440} ${ex + 260} ${hz - 360} C${ex + 360} ${hz - 290} ${ex + 380} ${hz - 160} ${ex + 330} ${hz - 40} C${ex + 320} ${hz - 10} ${ex + 300} ${hz + 6} ${ex + 280} ${hz + 10} L${ex + 200} ${hz + 10} C${ex + 210} ${hz - 60} ${ex + 190} ${hz - 140} ${ex + 120} ${hz - 170} C${ex + 40} ${hz - 205} ${ex - 60} ${hz - 190} ${ex - 110} ${hz - 120} C${ex - 140} ${hz - 70} ${ex - 150} ${hz - 20} ${ex - 150} ${hz + 10}Z`;
  s.path(rock, s.lin([[0, "#d08a5a"], [0.55, "#a65a3c"], [1, "#6e3528"]], [0.1, 0, 0.9, 1]));
  const rc = s.clip(`<path d="${rock}"/>`);
  let strata = "";
  for (let i = 0; i < 9; i++) strata += `<path d="M${ex - 500} ${hz - 380 + i * 42} C${ex - 100} ${hz - 400 + i * 42} ${ex + 200} ${hz - 360 + i * 44} ${ex + 500} ${hz - 380 + i * 42}" fill="none" stroke="#5c2b22" stroke-width="5" opacity="0.25"/>`;
  s.add(`<g clip-path="${rc}">${strata}<rect x="${ex - 200}" y="${hz - 460}" width="700" height="480" fill="${s.lin([[0, "#3b1c1a", 0], [0.6, "#3b1c1a", 0.32], [1, "#3b1c1a", 0.4]], [0, 0, 1, 0])}"/></g>`);
  // Warm rim light from the last of the sun
  s.add(`<path d="M${ex - 410} ${hz - 100} C${ex - 400} ${hz - 240} ${ex - 330} ${hz - 340} ${ex - 220} ${hz - 380}" fill="none" stroke="#ffbf86" stroke-width="6" opacity="0.6" stroke-linecap="round"/>`);
  // Dunes
  s.path(fillDown(hills(112, { y: hz + 60, amp: 30, freq: 1.6 })), s.lin([[0, "#c9794c"], [1, "#7a3e2c"]]));
  s.path(fillDown(hills(113, { y: hz + 180, amp: 40, freq: 1.2 })), s.lin([[0, "#a85d3d"], [1, "#4e2620"]]));
  // A small camp fire glow and tent, for scale
  s.add(`<circle cx="520" cy="${hz + 70}" r="60" fill="${s.rad([[0, "#ffb35c", 0.7], [1, "#ffb35c", 0]])}"/><path d="M470 ${hz + 82} L520 ${hz + 30} L570 ${hz + 82}Z" fill="#f2d3a6"/><circle cx="600" cy="${hz + 80}" r="5" fill="#ffd28a"/>`);
  return s;
};

scenes.redsea = () => {
  const s = new Scene();
  const wl = 430;
  s.sky([[0, "#8fd0e4"], [0.35, "#d5eef0"], [0.43, "#fbf1dc"]]);
  s.sun(1500, 200, 54, "#fffaf0", "#fff0c8", 5);
  // Island resort
  s.path(`M520 ${wl} C620 ${wl - 40} 980 ${wl - 46} 1100 ${wl}Z`, "#f1e2c2");
  let resort = "";
  for (let i = 0; i < 5; i++) {
    const x = 640 + i * 78;
    resort += `<path d="${rect(x, wl - 62, 60, 30)}" fill="#fbf7ee"/><path d="M${x - 8} ${wl - 62} L${x + 30} ${wl - 80} L${x + 68} ${wl - 62}Z" fill="#c9a57a"/>`;
  }
  s.add(resort);
  s.add(palm(600, wl - 20, 150, -20, "#2f6d58", 121, 0.6) + palm(1040, wl - 20, 170, 24, "#2f6d58", 122, 0.65) + palm(980, wl - 24, 120, -10, "#3a7c64", 123, 0.5));
  // Dhow on the horizon
  s.add(`<path d="M260 ${wl - 6} L400 ${wl - 6} L380 ${wl + 4} L280 ${wl + 4}Z M330 ${wl - 8} L330 ${wl - 120} L400 ${wl - 14}Z" fill="#6a4a36"/>`);
  // Underwater: light rays, reef, fish
  s.add(`<rect y="${wl}" width="${W}" height="${H - wl}" fill="${s.lin([[0, "#3cc0c7"], [0.35, "#1690a6"], [1, "#0a4a6a"]])}"/>`);
  s.add(`<rect y="${wl - 3}" width="${W}" height="8" fill="#e8fbf8" opacity="0.8"/>`);
  let rays = "";
  for (let i = 0; i < 9; i++) {
    const x = 120 + i * 220;
    rays += `<path d="M${x} ${wl} L${x + 60} ${wl} L${x + 240} ${H} L${x + 90} ${H}Z" fill="#fff" opacity="0.07"/>`;
  }
  s.add(rays);
  const r = rng(124);
  let reef = "";
  const coral = ["#f2846a", "#f7b26a", "#e45f7e", "#b65fa8", "#ffd27a"];
  // Branching fan corals
  const branch = (x, y, len, ang, depth, col, w) => {
    if (depth === 0 || len < 6) return "";
    const a = (ang * Math.PI) / 180;
    const x2 = x + Math.cos(a) * len;
    const y2 = y + Math.sin(a) * len;
    return `<path d="M${f(x)} ${f(y)} L${f(x2)} ${f(y2)}" stroke="${col}" stroke-width="${f(w)}" stroke-linecap="round"/>` + branch(x2, y2, len * 0.74, ang - 22 - r() * 10, depth - 1, col, w * 0.72) + branch(x2, y2, len * 0.74, ang + 22 + r() * 10, depth - 1, col, w * 0.72);
  };
  for (let i = 0; i < 12; i++) reef += branch(40 + i * 165 + r() * 60, H - 50 - r() * 30, 38 + r() * 30, -90 + (r() - 0.5) * 20, 5, coral[i % coral.length], 11);
  // Brain and plate corals
  for (let i = 0; i < 26; i++) {
    const x = r() * W;
    const rr = 22 + r() * 42;
    reef += `<ellipse cx="${f(x)}" cy="${f(H - 40 - r() * 20)}" rx="${f(rr * 1.4)}" ry="${f(rr)}" fill="${coral[Math.floor(r() * coral.length)]}" opacity="0.9"/>`;
  }
  s.add(`<g>${reef}</g>`);
  s.path(fillDown(hills(125, { y: H - 30, amp: 14, freq: 4 })), "#e8d1a2");
  let fish = "";
  for (let i = 0; i < 26; i++) {
    const x = 200 + r() * 1500;
    const y = wl + 140 + r() * 300;
    const k = 0.6 + r() * 0.8;
    const col = r() < 0.6 ? "#ffcf4a" : "#ff8a3c";
    fish += `<path d="M${f(x)} ${f(y)} q${f(18 * k)} ${f(-12 * k)} ${f(36 * k)} 0 q${f(-18 * k)} ${f(12 * k)} ${f(-36 * k)} 0Z M${f(x + 34 * k)} ${f(y)} l${f(12 * k)} ${f(-9 * k)} l0 ${f(18 * k)}Z" fill="${col}"/>`;
  }
  s.add(`<g>${fish}</g>`);
  return s;
};

scenes.abha = () => {
  const s = new Scene();
  s.sky([[0, "#b9c9c6"], [0.5, "#e6ebe2"], [1, "#eef0e6"]]);
  s.sun(1380, 240, 60, "#fffdf6", "#fffbe8", 4);
  const r1 = ridge(131, { y: 360, amp: 160, rough: 0.55 });
  s.path(fillDown(r1), "#a7b8ae");
  s.haze(420, 80, "#eef1ea", 0.95);
  const r2 = ridge(132, { y: 470, amp: 150, rough: 0.55 });
  s.path(fillDown(r2), "#7e9787");
  s.haze(540, 70, "#eef1ea", 0.85);
  // Cable car across the valley
  s.add(`<path d="M-40 260 Q 900 420 1980 330" fill="none" stroke="#3d4a44" stroke-width="3"/>`);
  s.add(`<path d="M842 ${388} L842 410 M818 410 h48 v40 h-48z" stroke="#3d4a44" stroke-width="3" fill="#d9442f"/><path d="M824 418 h36 v12 h-36z" fill="#fde9c8"/>`);
  const r3 = ridge(133, { y: 640, amp: 120, rough: 0.5, peaks: [{ x: 600, y: 520, w: 500, p: 1.2 }] });
  s.path(fillDown(r3), "#5c7a63");
  // Terraced village of painted Asiri houses
  const r = rng(134);
  const bands = ["#d9442f", "#f2b33a", "#2f8a6a", "#2a5fa8"];
  let village = "";
  for (let i = 0; i < 34; i++) {
    const x = 260 + r() * 700;
    const y = heightAt(r3, x) + 60 + r() * 200;
    const w = 46 + r() * 40;
    const h = 60 + r() * 70;
    village += `<path d="${rect(x, y - h, w, h)}" fill="#f4efe4"/>`;
    village += `<path d="${rect(x, y - h, w, 6)}${rect(x, y - h + 12, w, 4)}" fill="${bands[Math.floor(r() * 4)]}"/>`;
    village += `<path d="${rect(x, y - h + 20, w, 3)}" fill="${bands[Math.floor(r() * 4)]}"/>`;
    for (let k = 0; k < 2; k++) village += `<path d="${rect(x + 8 + k * (w / 2), y - h * 0.55, 9, 14)}" fill="#3b2f28"/>`;
  }
  s.add(village);
  s.haze(H - 160, 120, "#eef1ea", 0.9);
  // Terrace walls in the foreground
  for (let k = 0; k < 5; k++) {
    const pts = hills(140 + k, { y: 760 + k * 60, amp: 16, freq: 2 });
    s.path(fillDown(pts), ["#4f6d55", "#456049", "#3a5240", "#304536", "#26382c"][k]);
    s.path(curve(pts), "none", `stroke="#c2b28c" stroke-width="5" opacity="0.6"`);
  }
  return s;
};

/* ── Write ─────────────────────────────────────────────────────────── */
mkdirSync(OUT, { recursive: true });
for (const [slug, make] of Object.entries(scenes)) {
  const svg = make().svg();
  writeFileSync(`${OUT}/${slug}.svg`, svg);
  console.log(slug.padEnd(11), `${(svg.length / 1024).toFixed(1)} KB`);
}
