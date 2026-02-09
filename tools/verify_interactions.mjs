import { chromium } from 'playwright';
import fs from 'node:fs';

const outDir = '/Users/reddog/work/incremental/output/web-game';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(String(err)));

await page.goto('http://127.0.0.1:5173', { waitUntil: 'networkidle' });

await page.evaluate(() => window.advanceTime(30000));
await page.click('#buy-wheel-btn');
await page.evaluate(() => window.advanceTime(120000));
await page.click('#buy-robot-btn');
await page.evaluate(() => window.advanceTime(10000));

const state = await page.evaluate(() => window.render_game_to_text());
fs.writeFileSync(`${outDir}/state-interactions.json`, state + '\n');
await page.screenshot({ path: `${outDir}/shot-interactions.png`, fullPage: true });

if (errors.length) {
  fs.writeFileSync(`${outDir}/console-errors.txt`, errors.join('\n') + '\n');
}

console.log(state);
console.log(`consoleErrors=${errors.length}`);

await browser.close();
