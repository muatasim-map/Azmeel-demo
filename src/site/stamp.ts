/**
 * Chart stamps on the destination photographs: a small inset in the bottom-right corner with a fine
 * graticule, Jubail as the fixed origin, a great-circle-style arc to the destination and its true
 * latitude / longitude / distance. The box is one shared map (lon −10…120, lat −12…48, 1 unit = 1°),
 * so every stamp shows the destination's real position relative to the others. Decorative: the card's
 * own text carries the destination.
 */
const JUBAIL = { lat: 27.0, lon: 49.7 };

// One representative point per card (CLIENT: swap if the team prefers another point, see docs/IMAGE-CREDITS.md).
const DEST: Record<string, [number, number]> = {
  Maldives: [4.18, 73.51], // Malé
  Seychelles: [-4.36, 55.83], // La Digue
  Bali: [-8.43, 115.28], // Tegallalang
  Istanbul: [41.01, 28.98],
  Baku: [40.41, 49.87],
  Marrakech: [31.63, -8.0],
  "Swiss Alps": [46.02, 7.75], // Zermatt
  Tbilisi: [41.72, 44.79],
  Sarajevo: [43.86, 18.41],
  AlUla: [26.61, 37.92],
  "Red Sea": [16.7, 41.9], // Farasan Islands
  Abha: [18.22, 42.51],
};

const rad = (d: number) => (d * Math.PI) / 180;
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};
const pos = (lat: number, lon: number) => ({ x: lon + 10, y: 48 - lat });
const dms = (lat: number, lon: number) => `${Math.abs(lat).toFixed(1)}°${lat < 0 ? "S" : "N"} ${Math.abs(lon).toFixed(1)}°${lon < 0 ? "W" : "E"}`;

export function chartStamps() {
  const frames = [...document.querySelectorAll<HTMLElement>(".frame[data-dest]")];
  const io = "IntersectionObserver" in window
    ? new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.classList.add("is-drawn");
            io!.unobserve(e.target);
          }
        },
        { threshold: 0.6 },
      )
    : null;

  for (const frame of frames) {
    const d = DEST[frame.dataset.dest ?? ""];
    const media = frame.querySelector<HTMLElement>(".frame__media");
    if (!d || !media) continue;
    const o = pos(JUBAIL.lat, JUBAIL.lon);
    const t = pos(d[0], d[1]);
    const len = Math.hypot(t.x - o.x, t.y - o.y);
    // Control point: midpoint pushed "up" (north) by a quarter of the span, like a great-circle on a flat chart.
    const cx = (o.x + t.x) / 2;
    const cy = (o.y + t.y) / 2 - Math.max(5, len * 0.28);
    let grid = "";
    for (let lon = 0; lon <= 120; lon += 30) grid += `M${lon + 10} 0V60`;
    for (let lat = 45; lat >= -15; lat -= 15) grid += `M0 ${48 - lat}H130`;
    const dist = Math.round(km(JUBAIL, { lat: d[0], lon: d[1] }) / 10) * 10;

    const stamp = document.createElement("div");
    stamp.className = "frame__stamp";
    stamp.setAttribute("aria-hidden", "true");
    stamp.innerHTML =
      `<svg viewBox="-3 -3 136 66" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">` +
      `<path class="stamp__grid" stroke-width="0.35" d="${grid}"/>` +
      `<path stroke-width="0.7" d="M0 0h130v60H0Z"/>` +
      `<path class="stamp__arc" pathLength="100" stroke-width="1.1" d="M${o.x} ${o.y}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${t.x.toFixed(1)} ${t.y.toFixed(1)}"/>` +
      `<circle cx="${o.x}" cy="${o.y}" r="1.6" fill="currentColor" stroke="none"/><circle cx="${o.x}" cy="${o.y}" r="4" stroke-width="0.5"/>` +
      `<path class="stamp__fix" fill="var(--fa-orange)" stroke="none" d="M${t.x.toFixed(1)} ${(t.y - 3.2).toFixed(1)}L${(t.x + 3.2).toFixed(1)} ${t.y.toFixed(1)}L${t.x.toFixed(1)} ${(t.y + 3.2).toFixed(1)}L${(t.x - 3.2).toFixed(1)} ${t.y.toFixed(1)}Z"/>` +
      `</svg>` +
      `<p><span>${dms(d[0], d[1])}</span><span>≈ ${dist.toLocaleString("en-US")} km</span></p>`;
    media.append(stamp);
    if (io) io.observe(frame);
    else frame.classList.add("is-drawn");
  }
}
