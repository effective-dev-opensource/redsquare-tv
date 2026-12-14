// Browser check for a sample of Russian dub swaps: one or two per dubbing channel. The site page plays the
// dub's YouTube ID, time advances, the page shows the dub's YouTube title; frames are saved.
// Usage: TEST_ORIGIN=http://localhost:3002 node scripts/browser-dubs-check.mjs
import { chromium } from "playwright-core";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const origin = process.env.TEST_ORIGIN || "http://localhost:3002";
const output = process.env.EVIDENCE_DIR || "test-results/dubs";
await mkdir(output, { recursive: true });
const { swaps } = JSON.parse(await readFile("data/ru-swaps.json", "utf8"));
const perChannel = new Map();
for (const swap of swaps) {
  const list = perChannel.get(swap.ruChannel) ?? [];
  if (list.length < (swap.ruChannel === "Vert Dider" ? 3 : 1)) list.push(swap);
  perChannel.set(swap.ruChannel, list);
}
const sample = [...perChannel.values()].flat();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const results = [];
for (const swap of sample) {
  const page = await context.newPage();
  const entry = { id: swap.id, ruVideoId: swap.ruVideoId, channel: swap.ruChannel };
  try {
    await page.goto(`${origin}/watch/${swap.id}`, { waitUntil: "domcontentloaded" });
    entry.title = await page.locator("h1").first().innerText();
    entry.sourceButton = await page.locator(".watch-actions .youtube-link").getAttribute("href");
    await page.getByRole("button", { name: /^Смотреть:/ }).click();
    await page.locator('.player[data-player-state="playing"]').waitFor({ timeout: 60_000 });
    entry.iframe = (await page.locator(".player-host iframe").getAttribute("src")).split("?")[0];
    const before = Number(await page.locator(".player").getAttribute("data-current-time"));
    await page.waitForFunction((time) => Number(document.querySelector(".player")?.getAttribute("data-current-time")) > time + 2, before, { timeout: 30_000 });
    await page.locator(".player").screenshot({ path: `${output}/${swap.id}.png` });
    entry.passed = entry.iframe.endsWith(`/${swap.ruVideoId}`) && entry.sourceButton === `https://www.youtube.com/watch?v=${swap.ruVideoId}` && entry.title === swap.ruTitle && (await page.locator(".watch-translation").count()) === 0;
  } catch (error) {
    entry.passed = false;
    entry.error = error.message.split("\n")[0];
  } finally { await page.close(); }
  console.log(JSON.stringify(entry));
  results.push(entry);
}
await browser.close();
await writeFile(`${output}/dubs-browser.json`, JSON.stringify({ origin, checkedAt: new Date().toISOString(), sampled: results.length, of: swaps.length, results }, null, 2) + "\n");
console.log(JSON.stringify({ sampled: results.length, passed: results.filter((entry) => entry.passed).length }));
if (results.some((entry) => !entry.passed)) process.exitCode = 1;
