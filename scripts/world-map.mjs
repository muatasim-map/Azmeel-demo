// Generates the dotted world map + routes for the "World on one desk" screen.
// Land data: Natural Earth (public domain) via world-atlas. Equirectangular, cropped to where the routes go.
// Writes the <svg class="routes"> markup into index.html between the WORLD-MAP markers.
//   node scripts/world-map.mjs
import fs from "node:fs";
import { feature } from "topojson-client";
import { geoContains } from "d3-geo";

const topo = JSON.parse(fs.readFileSync("node_modules/world-atlas/land-50m.json", "utf8"));
const land = feature(topo, topo.objects.land);

const LON = [-128, 158];
const LAT = [-42, 72];
const W = 600;
const H = Math.round((W * (LAT[1] - LAT[0])) / (LON[1] - LON[0]));
const STEP = 3.1; // degrees between dots
const x = (lon) => ((lon - LON[0]) / (LON[1] - LON[0])) * W;
const y = (lat) => ((LAT[1] - lat) / (LAT[1] - LAT[0])) * H;

let dots = "";
let n = 0;
for (let lat = LAT[1] - STEP / 2; lat > LAT[0]; lat -= STEP)
  for (let lon = LON[0] + STEP / 2; lon < LON[1]; lon += STEP)
    if (geoContains(land, [lon, lat])) {
      dots += `M${x(lon).toFixed(1)} ${y(lat).toFixed(1)}h0`;
      n++;
    }

// Example routes inside an illustrative screen (not a claim about Flyazmeel's network).
const HOME = { name: "Dammam", lon: 50.1, lat: 26.4 };
const CITIES = [
  { name: "London", lon: -0.1, lat: 51.5 },
  { name: "Frankfurt", lon: 8.7, lat: 50.1 },
  { name: "Istanbul", lon: 29.0, lat: 41.0 },
  { name: "Cairo", lon: 31.2, lat: 30.0 },
  { name: "Mumbai", lon: 72.9, lat: 19.1 },
  { name: "Kuala Lumpur", lon: 101.7, lat: 3.1 },
  { name: "New York", lon: -74.0, lat: 40.7 },
];
const hx = x(HOME.lon);
const hy = y(HOME.lat);
const arcs = CITIES.map((c) => {
  const cx = x(c.lon);
  const cy = y(c.lat);
  const mx = (hx + cx) / 2;
  const my = (hy + cy) / 2;
  const len = Math.hypot(cx - hx, cy - hy);
  // Bow every arc towards the north (up), more for longer routes, like great-circle lines on a flat map.
  const lift = Math.min(70, len * 0.32);
  const qx = mx;
  const qy = my - lift;
  return { ...c, cx, cy, d: `M${hx.toFixed(1)} ${hy.toFixed(1)}Q${qx.toFixed(1)} ${qy.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)}` };
});

const svg = `<svg class="routes" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                              <path class="routes__land" d="${dots}" />
                              ${arcs.map((a) => `<path class="routes__arc" d="${a.d}" />`).join("")}
                              ${arcs.map((a) => `<circle class="routes__end" cx="${a.cx.toFixed(1)}" cy="${a.cy.toFixed(1)}" r="2.6" />`).join("")}
                              <circle class="routes__home-pulse" cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="4" /><circle class="routes__home" cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="4" />
                            </svg>`;

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf('<svg class="routes"');
const end = html.indexOf("</svg>", start) + "</svg>".length;
if (start < 0) throw new Error("routes svg not found in index.html");
fs.writeFileSync("index.html", html.slice(0, start) + svg + html.slice(end));
console.log(`map ${W}×${H}, ${n} land dots, ${arcs.length} routes, ${svg.length} bytes`);
