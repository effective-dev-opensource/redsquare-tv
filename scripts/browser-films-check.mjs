// Browser check for every film card: the site player starts, time advances, the media is full length,
// and frames near the start and the middle are saved so a reviewer can confirm it is the right film.
// Usage: TEST_ORIGIN=http://localhost:3002 node scripts/browser-films-check.mjs [film-id ...]
import { chromium } from "playwright-core";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const origin = process.env.TEST_ORIGIN || "http://localhost:3002";
const output = process.env.EVIDENCE_DIR || "test-results/films";
await mkdir(output, { recursive: true });
const { films } = JSON.parse(await readFile("data/films.json", "utf8"));
const only = new Set(process.argv.slice(2));
const selected = films.filter((film) => !only.size || only.has(film.id));
const reportPath = `${output}/films-check.json`;
let previous = [];
try { previous = JSON.parse(await readFile(reportPath, "utf8")).results; } catch { /* first run */ }
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const results = [];

async function mediaState(page) {
  for (const frame of page.frames()) {
    if (!/youtube|rutube/.test(frame.url())) continue;
    try {
      const state = await frame.evaluate(() => {
        const video = document.querySelector("video");
        return video ? { time: video.currentTime, duration: video.duration, width: video.videoWidth, paused: video.paused } : null;
      });
      if (state && state.width > 0) return state;
    } catch { /* frame navigated */ }
  }
  return null;
}

async function seek(page, provider, time) {
  if (provider === "rutube") {
    await page.evaluate((target) => document.querySelector(".player-host iframe")?.contentWindow?.postMessage(JSON.stringify({ type: "player:setCurrentTime", data: { time: target } }), "https://rutube.ru"), time);
    return;
  }
  for (const frame of page.frames()) {
    if (!frame.url().includes("youtube")) continue;
    try { await frame.evaluate((target) => { const video = document.querySelector("video"); if (video) video.currentTime = target; }, time); } catch { /* ignore */ }
  }
}

for (const film of selected) {
  const page = await context.newPage();
  const entry = { id: film.id, title: film.titleRu, provider: film.playback.provider, videoId: film.playback.videoId, expectedSeconds: film.durationSeconds, audioLanguage: film.audioLanguage };
  try {
    await page.goto(`${origin}/watch/${film.id}`, { waitUntil: "domcontentloaded" });
    entry.pageTitle = await page.locator("h1").first().innerText();
    entry.sourceButton = await page.locator(".watch-actions .youtube-link").getAttribute("href");
    await page.getByRole("button", { name: /^Смотреть:/ }).click();
    await page.waitForFunction(() => ["playing"].includes(document.querySelector(".player")?.getAttribute("data-player-state")), null, { timeout: 150_000 });
    entry.stateSeen = "playing";
    const startDeadline = Date.now() + 60_000;
    let first;
    while (Date.now() < startDeadline) { first = await mediaState(page); if (first && first.time > 3 && !first.paused) break; await page.waitForTimeout(1000); }
    if (!first) throw new Error("no media element with frames");
    entry.mediaDuration = Math.round(first.duration);
    await page.waitForTimeout(4000);
    const second = await mediaState(page);
    entry.advanced = Boolean(second && second.time > first.time + 2);
    entry.videoWidth = second?.width ?? first.width;
    await page.locator(".player").screenshot({ path: `${output}/${film.id}-start.png` });
    const middle = Math.round((entry.mediaDuration || film.durationSeconds) / 2);
    // Capture the middle only after the media really reached it and plays again (a buffering frame proves nothing).
    let after;
    for (let attempt = 0; attempt < 3; attempt++) {
      await seek(page, film.playback.provider, middle);
      const deadline = Date.now() + 30_000;
      while (Date.now() < deadline) {
        after = await mediaState(page);
        if (after && Math.abs(after.time - middle) < 60 && !after.paused) break;
        if (after?.paused && Math.abs(after.time - middle) < 60) await seek(page, film.playback.provider, after.time);
        await page.waitForTimeout(1000);
      }
      if (after && Math.abs(after.time - middle) < 60) break;
    }
    const playing = after?.time ?? 0;
    await page.waitForTimeout(4000);
    after = (await mediaState(page)) ?? after;
    entry.middleAdvanced = Boolean(after && after.time > playing);
    entry.middleTime = after ? Math.round(after.time) : null;
    await page.locator(".player").screenshot({ path: `${output}/${film.id}-middle.png` });
    entry.fullLength = entry.mediaDuration >= film.durationSeconds * 0.97;
    entry.passed = entry.advanced && entry.fullLength && entry.videoWidth > 0 && Math.abs((entry.middleTime ?? 0) - middle) < 60;
  } catch (error) {
    entry.passed = false;
    entry.error = error.message.split("\n")[0];
    entry.state = await page.locator(".player").getAttribute("data-player-state").catch(() => null);
    await page.screenshot({ path: `${output}/${film.id}-error.png` }).catch(() => {});
  } finally {
    await page.close();
  }
  console.log(JSON.stringify(entry));
  results.push(entry);
}
await browser.close();
const merged = [...previous.filter((row) => !results.some((entry) => entry.id === row.id) && films.some((film) => film.id === row.id)), ...results];
await writeFile(reportPath, JSON.stringify({ origin, checkedAt: new Date().toISOString(), egressNote: "Browser runs from the machine's network; Russian availability comes from provider region data in data/films.json.", results: merged }, null, 2) + "\n");
console.log(JSON.stringify({ checked: results.length, passed: results.filter((entry) => entry.passed).length }));
if (results.some((entry) => !entry.passed)) process.exitCode = 1;
