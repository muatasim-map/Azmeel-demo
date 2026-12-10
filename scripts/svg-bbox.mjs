import { chromium } from 'playwright';
import fs from 'fs';
const svg = fs.readFileSync(process.argv[2], 'utf8');
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 800, height: 450 } });
await p.setContent(`<body style="margin:0;background:#fff">${svg}</body>`);
const r = await p.evaluate(() => { const o = {}; for (const g of document.querySelectorAll('svg g')) { const bb = g.getBBox(); o[g.id] = [bb.x, bb.y, bb.width, bb.height]; } const bb = document.querySelector('svg').getBBox(); o.all = [bb.x, bb.y, bb.width, bb.height]; return o; });
console.log(JSON.stringify(r));
await p.screenshot({ path: process.argv[3] });
await b.close();
