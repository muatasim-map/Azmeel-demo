// Renders the logo mark's sub-paths separately so the plane silhouette can be identified.
import { chromium } from "playwright";
import fs from "node:fs";
const svg = fs.readFileSync("public/brand/flyazmeel-logo.svg", "utf8");
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 900, height: 500 } });
await p.setContent(`<body style="margin:0;background:#ddd">${svg.replace('viewBox="17 113 778 185"', 'viewBox="17 113 400 185" width="900" height="420"')}</body>`);
await p.screenshot({ path: out });
await b.close();
