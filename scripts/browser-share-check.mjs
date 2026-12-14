import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
// Browser check for the share button: clipboard fallback with hint, navigator.share payload, 360 px layout.
// Usage: TEST_ORIGIN=http://localhost:3002 node scripts/browser-share-check.mjs
const origin = process.env.TEST_ORIGIN || "http://localhost:3002";
const out = "test-results/share";
const shareName = "Поделиться ссылкой на видео";
await mkdir(out, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true });
const result = {};
let ctx;
try {
  // 1. Clipboard fallback (no navigator.share), desktop.
  ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }); });
  let p = await ctx.newPage();
  await p.goto(`${origin}/watch/aoag03mSuXQ`);
  await p.getByRole("button", { name: shareName }).click();
  await p.locator(".share-status", { hasText: "Ссылка скопирована" }).waitFor();
  result.copied = await p.evaluate(() => navigator.clipboard.readText());
  assert.equal(result.copied, `${origin}/watch/aoag03mSuXQ`);
  const rect = (sel) => p.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const share = await p.getByRole("button", { name: shareName }).evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const yt = await rect(".youtube-link");
  result.desktopRow = { share, yt };
  assert.ok(share.x > yt.x && Math.abs(share.width - share.height) <= 1, "share is round and right of the source button");
  assert.ok(Math.abs(share.height - yt.height) <= 1 && Math.abs(share.y - yt.y) <= 1, `share/youtube-link mismatch ${JSON.stringify(result.desktopRow)}`);
  await p.locator(".watch-actions").screenshot({ path: `${out}/share-copied-1440.png` });
  await p.waitForTimeout(2600);
  assert.equal((await p.locator(".share-status").innerText()).trim(), "", "hint clears");
  await ctx.close();
  // 2. System share sheet path.
  ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(() => { window.__shared = []; Object.defineProperty(Navigator.prototype, "share", { value: async (data) => { window.__shared.push(data); }, configurable: true }); Object.defineProperty(Navigator.prototype, "canShare", { value: () => true, configurable: true }); });
  p = await ctx.newPage();
  await p.goto(`${origin}/watch/film-tetris`);
  const title = (await p.locator("h1").first().innerText()).trim();
  await p.getByRole("button", { name: shareName }).click();
  await p.waitForFunction(() => window.__shared.length >= 1);
  await p.waitForTimeout(300);
  const shared = await p.evaluate(() => window.__shared);
  result.shared = shared;
  assert.equal(shared.length, 1);
  assert.equal(shared[0].url, `${origin}/watch/film-tetris`);
  assert.equal(shared[0].title, title);
  assert.equal(await p.locator(".share-status", { hasText: "Ссылка скопирована" }).count(), 0);
  await ctx.close();
  // 3. 360 px layout: no horizontal overflow, buttons on one row inside the viewport.
  ctx = await b.newContext({ viewport: { width: 360, height: 800 } });
  p = await ctx.newPage();
  await p.goto(`${origin}/watch/bSfe5M_zG2s`); await p.locator(".watch-actions").waitFor();
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, "no overflow at 360");
  result.row360 = await p.locator(".watch-actions > *").evaluateAll((els) => els.filter((el) => el.offsetWidth > 1).map((el) => { const r = el.getBoundingClientRect(); return { cls: el.className.split(" ").pop(), y: r.y, right: r.right }; }));
  assert.ok(result.row360.length >= 2);
  for (const r of result.row360) assert.ok(Math.abs(r.y - result.row360[0].y) <= 1 && r.right <= 360, `row360 ${JSON.stringify(result.row360)}`);
  await p.locator(".watch-actions").screenshot({ path: `${out}/share-360.png` });
  console.log(JSON.stringify({ passed: true, ...result }));
} catch (error) {
  console.log(JSON.stringify({ passed: false, error: error.message, ...result }));
  process.exitCode = 1;
} finally {
  await ctx?.close().catch(() => {});
  await b.close();
}
