// Paints the four aeronautical-chart backgrounds: public/art/chart/<name>.svg
// They are used as CSS masks (black = ink, transparent = paper), so every section tints them with its own colour.
// Run: node scripts/chart-art.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "art", "chart");
mkdirSync(OUT, { recursive: true });

const f = (n) => +n.toFixed(2);
const rad = (deg) => ((deg - 90) * Math.PI) / 180; // bearing 0 = north (up), clockwise
const at = (cx, cy, r, deg) => [f(cx + r * Math.cos(rad(deg))), f(cy + r * Math.sin(rad(deg)))];
const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none" stroke="#000" stroke-linecap="round" stroke-linejoin="round" font-family="ui-monospace, Menlo, Consolas, monospace">${body}</svg>\n`;
const ticks = (cx, cy, rOut, every, len, from = 0, to = 360, width = 1) => {
  let d = "";
  for (let b = from; b < to; b += every) {
    const [x1, y1] = at(cx, cy, rOut, b);
    const [x2, y2] = at(cx, cy, rOut - len(b), b);
    d += `M${x1} ${y1}L${x2} ${y2}`;
  }
  return `<path stroke-width="${width}" d="${d}"/>`;
};
const label = (x, y, text, size, rot = 0) =>
  `<text x="${x}" y="${y}" fill="#000" stroke="none" font-size="${size}" letter-spacing="1" text-anchor="middle" dominant-baseline="middle"${rot ? ` transform="rotate(${f(rot)} ${x} ${y})"` : ""}>${text}</text>`;

// Seeded randomness, so the art is identical on every run.
let seed = 2012;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/* ── Compass rose (Arrival): true ring in degrees, magnetic ring offset 3°, eight-point star. ── */
{
  const c = 500;
  let b = "";
  b += `<circle cx="${c}" cy="${c}" r="490" stroke-width="1.4"/><circle cx="${c}" cy="${c}" r="478" stroke-width="0.8"/>`;
  b += ticks(c, c, 478, 1, (d) => (d % 10 === 0 ? 24 : d % 5 === 0 ? 13 : 6), 0, 360, 0.9);
  for (let d = 0; d < 360; d += 30) {
    const [x, y] = at(c, c, 432, d);
    b += label(x, y, String(d).padStart(3, "0"), 17, d);
  }
  // North: a solid arrowhead outside the numerals.
  b += `<path fill="#000" stroke="none" d="M${c} 22 L${c + 9} 44 L${c - 9} 44Z"/>`;
  // Magnetic ring, rotated by a small variation as on real charts.
  b += `<g transform="rotate(3 ${c} ${c})"><circle cx="${c}" cy="${c}" r="330" stroke-width="0.8"/>${ticks(c, c, 330, 5, (d) => (d % 30 === 0 ? 16 : 8), 0, 360, 0.8)}</g>`;
  // Eight-point star: long cardinals, short intercardinals; one half of every point inked solid.
  const point = (deg, len, w) => {
    const tip = at(c, c, len, deg);
    const l = at(c, c, w, deg - 45);
    const r = at(c, c, w, deg + 45);
    return `<path stroke-width="1" d="M${c} ${c}L${l[0]} ${l[1]}L${tip[0]} ${tip[1]}L${r[0]} ${r[1]}Z"/><path fill="#000" stroke="none" d="M${c} ${c}L${tip[0]} ${tip[1]}L${r[0]} ${r[1]}Z"/>`;
  };
  for (const d of [45, 135, 225, 315]) b += point(d, 175, 26);
  for (const d of [0, 90, 180, 270]) b += point(d, 300, 36);
  b += `<circle cx="${c}" cy="${c}" r="18" stroke-width="1"/><circle cx="${c}" cy="${c}" r="5" fill="#000" stroke="none"/>`;
  writeFileSync(join(OUT, "compass.svg"), svg(1000, 1000, b));
}

/* ── Airway chart (Services): graticule with minute ticks, VORs, fixes and labelled airways. ── */
{
  const W = 1600;
  const H = 800;
  let b = "";
  let grid = "";
  let mins = "";
  for (let x = 100; x < W; x += 200) {
    grid += `M${x} 0V${H}`;
    for (let y = 20; y < H; y += 20) mins += `M${x - (y % 100 === 0 ? 6 : 3)} ${y}h${y % 100 === 0 ? 12 : 6}`;
  }
  for (let y = 80; y < H; y += 160) {
    grid += `M0 ${y}H${W}`;
    for (let x = 20; x < W; x += 20) mins += `M${x} ${y - (x % 100 === 0 ? 6 : 3)}v${x % 100 === 0 ? 12 : 6}`;
  }
  b += `<path stroke-width="0.8" d="${grid}"/><path stroke-width="0.7" d="${mins}"/>`;

  const vors = [
    [330, 260],
    [880, 520],
    [1340, 210],
  ];
  const fixes = [
    [120, 560],
    [610, 130],
    [600, 690],
    [1120, 360],
    [1180, 700],
    [1520, 480],
  ];
  const airways = [
    [fixes[0], vors[0], "UL602"],
    [vors[0], fixes[1], "UM688"],
    [vors[0], vors[1], "UT430"],
    [fixes[2], vors[1], "W19"],
    [vors[1], fixes[3], "UL602"],
    [fixes[3], vors[2], "UM688"],
    [vors[1], fixes[4], "N318"],
    [vors[2], fixes[5], "UT430"],
    [fixes[1], vors[2], "B415"],
  ];
  for (const [[x1, y1], [x2, y2], name] of airways) {
    b += `<path stroke-width="1.3" d="M${x1} ${y1}L${x2} ${y2}"/>`;
    const mx = f((x1 + x2) / 2);
    const my = f((y1 + y2) / 2);
    let ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    if (ang > 90) ang -= 180;
    if (ang < -90) ang += 180;
    b += `<g transform="rotate(${f(ang)} ${mx} ${my})"><rect x="${f(mx - 30)}" y="${f(my - 22)}" width="60" height="16" rx="3" stroke-width="0.9"/>${label(mx, f(my - 13.5), name, 11)}</g>`;
  }
  // VOR: hexagon, centre dot, compass ring ticked every 10° with north marked.
  for (const [x, y] of vors) {
    let hex = "";
    for (let i = 0; i < 6; i++) {
      const [hx, hy] = at(x, y, 11, i * 60 + 30);
      hex += `${i ? "L" : "M"}${hx} ${hy}`;
    }
    b += `<path stroke-width="1.2" d="${hex}Z"/><circle cx="${x}" cy="${y}" r="2.5" fill="#000" stroke="none"/>`;
    b += `<circle cx="${x}" cy="${y}" r="46" stroke-width="0.9"/>${ticks(x, y, 46, 10, (d) => (d % 30 === 0 ? 9 : 5), 0, 360, 0.8)}`;
    b += `<path fill="#000" stroke="none" d="M${x} ${y - 58}L${x + 4} ${y - 49}L${x - 4} ${y - 49}Z"/>`;
  }
  // Reporting points: open triangles.
  for (const [x, y] of fixes) b += `<path stroke-width="1.2" d="M${x} ${y - 9}L${f(x + 8)} ${y + 6}L${f(x - 8)} ${y + 6}Z"/>`;
  writeFileSync(join(OUT, "airways.svg"), svg(W, H, b));
}

/* ── Radar scope and globe (For companies): range rings, bearing ring, orthographic graticule. ── */
{
  const c = 500;
  let b = "";
  for (const r of [100, 200, 300, 400]) b += `<circle cx="${c}" cy="${c}" r="${r}" stroke-width="${r === 400 ? 1.1 : 0.8}"/>`;
  b += `<circle cx="${c}" cy="${c}" r="480" stroke-width="1.3"/>`;
  b += ticks(c, c, 480, 2, (d) => (d % 30 === 0 ? 22 : d % 10 === 0 ? 12 : 5), 0, 360, 0.9);
  for (let d = 0; d < 360; d += 30) {
    const [x, y] = at(c, c, 442, d);
    b += label(x, y, String(d).padStart(3, "0"), 15, d);
  }
  b += `<path stroke-width="0.8" stroke-dasharray="3 7" d="M${c} 20V980M20 ${c}H980"/>`;
  // Globe, seen from above the equator.
  const R = 300;
  let g = "";
  for (let lon = 15; lon < 90; lon += 15) g += `<ellipse cx="${c}" cy="${c}" rx="${f(R * Math.sin((lon * Math.PI) / 180))}" ry="${R}"/>`;
  let par = `M${c} ${c - R}V${c + R}`;
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = f(c - R * Math.sin((lat * Math.PI) / 180));
    const hw = f(R * Math.cos((lat * Math.PI) / 180));
    par += `M${f(c - hw)} ${y}H${f(c + hw)}`;
  }
  b += `<g stroke-width="0.7">${g}<path d="${par}"/></g>`;
  writeFileSync(join(OUT, "radar.svg"), svg(1000, 1000, b));
}

/* ── Terrain contours (Plan): three summits, every fifth line an index contour, spot-height marks. ── */
{
  const W = 1200;
  const H = 900;
  let b = "";
  const peaks = [
    { x: 900, y: 640, n: 14, step: 22 },
    { x: 260, y: 820, n: 9, step: 22 },
    { x: 1150, y: 150, n: 6, step: 22 },
  ];
  for (const p of peaks) {
    const waves = Array.from({ length: 4 }, (_, j) => ({ k: j + 2, a: 4 + rand() * 9, ph: rand() * Math.PI * 2 }));
    for (let i = 1; i <= p.n; i++) {
      const r0 = 14 + i * p.step;
      let d = "";
      const N = 96;
      for (let s = 0; s <= N; s++) {
        const t = (s / N) * Math.PI * 2;
        const wob = waves.reduce((sum, w) => sum + w.a * Math.sin(w.k * t + w.ph + i * 0.08), 0) * (0.35 + i / p.n);
        const r = r0 + wob;
        d += `${s ? "L" : "M"}${f(p.x + r * Math.cos(t))} ${f(p.y + r * 0.82 * Math.sin(t))}`;
      }
      b += `<path stroke-width="${i % 5 === 0 ? 1.6 : 0.8}" d="${d}Z"/>`;
    }
    // Spot height: dot inside an open triangle.
    b += `<circle cx="${p.x}" cy="${p.y}" r="2.5" fill="#000" stroke="none"/><path stroke-width="1" d="M${p.x} ${p.y - 10}L${p.x + 9} ${p.y + 6}L${p.x - 9} ${p.y + 6}Z"/>`;
  }
  writeFileSync(join(OUT, "contours.svg"), svg(W, H, b));
}

/* ── Section rule: a scale bar, ticked every 20 units with a longer tick every 100. Tiles horizontally. ── */
{
  let d = "M0 28H1600";
  for (let x = 0; x <= 1600; x += 20) d += `M${x} 28v${x % 100 === 0 ? -16 : x % 50 === 0 ? -11 : -6}`;
  let b = `<path stroke-width="1" d="${d}"/>`;
  for (let x = 400; x < 1600; x += 400) b += `<path stroke-width="1.2" d="M${x} 28L${x + 7} 20L${x} 12L${x - 7} 20Z"/>`;
  writeFileSync(join(OUT, "rule.svg"), svg(1600, 32, b));
}

/* ── Routes (Holidays): great-circle fan from Jubail, open triangles at the far ends, a faint graticule. ── */
{
  const W = 1200;
  const H = 520;
  const o = [150, 330];
  let b = "";
  let g = "";
  for (let x = 50; x < W; x += 100) g += `M${x} 0V${H}`;
  for (let y = 30; y < H; y += 100) g += `M0 ${y}H${W}`;
  b += `<path stroke-width="0.7" d="${g}"/>`;
  const ends = [[1080, 120], [1010, 330], [930, 470], [790, 60], [700, 440], [520, 90], [470, 470], [330, 60]];
  for (const [x, y] of ends) {
    const mx = (o[0] + x) / 2;
    const my = (o[1] + y) / 2 - Math.hypot(x - o[0], y - o[1]) * 0.28;
    b += `<path stroke-width="1.3" stroke-dasharray="2 7" d="M${o[0]} ${o[1]}Q${f(mx)} ${f(my)} ${x} ${y}"/>`;
    b += `<path stroke-width="1.2" d="M${x} ${y - 8}L${x + 7} ${y + 5}L${x - 7} ${y + 5}Z"/>`;
  }
  b += `<circle cx="${o[0]}" cy="${o[1]}" r="6" fill="#000" stroke="none"/><circle cx="${o[0]}" cy="${o[1]}" r="20" stroke-width="1"/><circle cx="${o[0]}" cy="${o[1]}" r="38" stroke-width="0.8"/>`;
  writeFileSync(join(OUT, "routes.svg"), svg(W, H, b));
}

/* ── Timeline (Archive): 2012 → 2026 axis; milestone years (2012, 2014, 2017, 2022) carry waypoint diamonds. ── */
{
  const W = 1600;
  const H = 60;
  const x0 = 40;
  const x1 = W - 40;
  const yr = (y) => f(x0 + ((y - 2012) / (2026 - 2012)) * (x1 - x0));
  let d = `M${x0} 36H${x1}`;
  for (let y = 2012; y <= 2026; y++) d += `M${yr(y)} 36v${-10}`;
  for (let m = 2012 * 4; m < 2026 * 4; m++) if (m % 4) d += `M${yr(m / 4)} 36v-5`;
  let b = `<path stroke-width="1.1" d="${d}"/>`;
  for (const y of [2012, 2014, 2017, 2022]) {
    const x = yr(y);
    b += `<path stroke-width="1.3" fill="#000" d="M${x} 6L${f(x + 8)} 16L${x} 26L${f(x - 8)} 16Z"/>`;
  }
  writeFileSync(join(OUT, "timeline.svg"), svg(W, H, b));
}

/* ── Globe (Footer): orthographic view centred on Jubail (27°N 49.7°E), graticule every 15°, Jubail fixed. ── */
{
  const R = 470;
  const c = 500;
  const phi0 = (27 * Math.PI) / 180;
  const lam0 = 49.7;
  const proj = (lat, lon) => {
    const p = (lat * Math.PI) / 180;
    const dl = ((lon - lam0) * Math.PI) / 180;
    const cosc = Math.sin(phi0) * Math.sin(p) + Math.cos(phi0) * Math.cos(p) * Math.cos(dl);
    return { v: cosc > 0.02, x: f(c + R * Math.cos(p) * Math.sin(dl)), y: f(c - R * (Math.cos(phi0) * Math.sin(p) - Math.sin(phi0) * Math.cos(p) * Math.cos(dl))) };
  };
  const line = (pts) => {
    let d = "";
    let pen = false;
    for (const q of pts) {
      if (!q.v) { pen = false; continue; }
      d += `${pen ? "L" : "M"}${q.x} ${q.y}`;
      pen = true;
    }
    return d;
  };
  let d = "";
  for (let lon = -180; lon < 180; lon += 15) d += line(Array.from({ length: 73 }, (_, i) => proj(-90 + i * 2.5, lon)));
  for (let lat = -75; lat <= 75; lat += 15) d += line(Array.from({ length: 145 }, (_, i) => proj(lat, -180 + i * 2.5)));
  const j = proj(27, 49.7);
  const b = `<circle cx="${c}" cy="${c}" r="${R}" stroke-width="1.4"/><path stroke-width="0.8" d="${d}"/><circle cx="${j.x}" cy="${j.y}" r="6" fill="#000" stroke="none"/><circle cx="${j.x}" cy="${j.y}" r="18" stroke-width="1.1"/><circle cx="${j.x}" cy="${j.y}" r="34" stroke-width="0.8" stroke-dasharray="3 6"/>`;
  writeFileSync(join(OUT, "globe.svg"), svg(1000, 1000, b));
}

console.log("chart art written to", OUT);
