import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path'; import { chromium } from 'playwright';
const expr = process.argv[2];
const b = await chromium.launch(); const p = await b.newPage();
p.on('pageerror', e=>console.log('ERR', e.message));
await p.route(/cdn|googleapis|gstatic|script\.google|espn\.com|espncdn/, r=>r.abort());
await p.goto(pathToFileURL(resolve('index.html')).href+'?skin=off#/history'); await p.reload(); await p.waitForTimeout(1500);
const o = await p.evaluate(expr); console.log(typeof o==='string'?o:JSON.stringify(o,null,1)); await b.close();
