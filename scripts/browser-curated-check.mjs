// Browser check for a sample of curated Russian videos (two per subject where available): the page shows the
// YouTube comments block instead of HN, plays the video and advances. Frames go to the evidence folder.
// Usage: TEST_ORIGIN=http://localhost:3002 node scripts/browser-curated-check.mjs
import { chromium } from "playwright-core";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const origin = process.env.TEST_ORIGIN || "http://localhost:3002";
const output = process.env.EVIDENCE_DIR || "test-results/curated";
await mkdir(output, { recursive: true });
const { videos } = JSON.parse(await readFile("data/ru-curated.json", "utf8"));
const sample = ["math", "physics", "space", "engineering"].flatMap((subject) => videos.filter((video) => video.subject === subject).slice(0, subject === "space" ? 3 : 2));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const results = [];
for (const video of sample) {
  const page = await context.newPage();
  const entry = { id: video.id, subject: video.subject, channel: video.channel };
  try {
    await page.goto(`${origin}/watch/${video.id}`, { waitUntil: "domcontentloaded" });
    entry.comments = await page.locator(".curated-evidence .yt-comment").count();
    entry.hn = await page.locator(".hn-evidence").count();
    entry.meta = await page.locator(".watch-source-meta").innerText();
    await page.getByRole("button", { name: /^Смотреть:/ }).click();
    await page.locator('.player[data-player-state="playing"]').waitFor({ timeout: 60_000 });
    const before = Number(await page.locator(".player").getAttribute("data-current-time"));
    await page.waitForFunction((time) => Number(document.querySelector(".player")?.getAttribute("data-current-time")) > time + 2, before, { timeout: 30_000 });
    await page.screenshot({ path: `${output}/${video.id}.png` });
    entry.expectedComments = Math.min(3, video.topComments.length);
    entry.passed = entry.comments === entry.expectedComments && entry.hn === 0 && (await page.locator(".curated-evidence").count()) === 1;
  } catch (error) {
    entry.passed = false;
    entry.error = error.message.split("\n")[0];
  } finally { await page.close(); }
  console.log(JSON.stringify(entry));
  results.push(entry);
}
await browser.close();
await writeFile(`${output}/curated-browser.json`, JSON.stringify({ origin, checkedAt: new Date().toISOString(), sampled: results.length, of: videos.length, results }, null, 2) + "\n");
console.log(JSON.stringify({ sampled: results.length, passed: results.filter((entry) => entry.passed).length }));
if (results.some((entry) => !entry.passed)) process.exitCode = 1;
