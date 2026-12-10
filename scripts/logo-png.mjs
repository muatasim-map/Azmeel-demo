import { chromium } from 'playwright';
import fs from 'fs';
const b = await chromium.launch();
for (const [file, out, w, h] of [['public/brand/flyazmeel-logo.svg','public/brand/flyazmeel-logo@2x.png',840,200],['public/brand/flyazmeel-mark.svg','public/brand/favicon-192.png',192,192]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(`<body style="margin:0;background:transparent;display:grid;place-items:center;height:${h}px"><img src="data:image/svg+xml;base64,${fs.readFileSync(file).toString('base64')}" style="width:${w}px;height:${h}px;object-fit:contain"></body>`);
  await p.screenshot({ path: out, omitBackground: true });
}
await b.close();
