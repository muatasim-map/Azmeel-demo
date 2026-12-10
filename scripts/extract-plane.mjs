// Step 1 of extracting the logo's plane (it is negative space between the orange and navy shapes):
// render the mark's box region with both colour layers in black on white, at high resolution.
// Step 2 (scripts/trace-plane.py) traces the white gap inside the rounded box into a path.
import { chromium } from "playwright";
import fs from "node:fs";
const svg = fs
  .readFileSync("public/brand/flyazmeel-logo.svg", "utf8")
  .replace(/viewBox="[^"]+"/, 'viewBox="140 116 265 180" width="2650" height="1800"')
  .replace(/fill="#1A438B"/g, 'fill="#000"')
  .replace(/fill="#F58A27"/g, 'fill="#000"');
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 2650, height: 1800 } });
await p.setContent(`<body style="margin:0;background:#fff">${svg}</body>`);
await p.screenshot({ path: process.argv[2], clip: { x: 0, y: 0, width: 2650, height: 1800 } });
await b.close();
