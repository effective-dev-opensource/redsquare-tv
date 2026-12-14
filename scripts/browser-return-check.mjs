import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const origin = process.env.TEST_ORIGIN || "http://localhost:3007";
const output = process.env.EVIDENCE_DIR || "test-results/habr-review";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const results = [];
const ids = () => page.locator(".video-grid .video-card").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-video-id")));
try {
  for (const path of ["/", "/categories/engineering", "/categories/science", "/search?q=the"]) {
    await page.goto(origin + path);
    await page.locator(".video-grid .video-card").nth(35).waitFor();
    for (const count of [72, 108]) {
      await page.locator("[data-catalog-sentinel]").scrollIntoViewIfNeeded();
      await page.locator(".video-grid .video-card").nth(count - 1).waitFor();
    }
    const link = page.locator(".video-grid .video-card h3 a").nth(84);
    await link.scrollIntoViewIfNeeded();
    const before = await ids();
    const y = await page.evaluate(() => scrollY);
    const href = await link.getAttribute("href");
    await link.click();
    await page.waitForURL(origin + href);
    await page.locator(".watch-title h1").waitFor();
    let returnQueries = 0;
    const listener = (request) => { if (request.url().endsWith("/api/catalog/query")) returnQueries++; };
    page.on("request", listener);
    await page.goBack();
    await page.locator(".video-grid .video-card").nth(before.length - 1).waitFor();
    await page.waitForFunction((y) => Math.abs(scrollY - y) < 5, y);
    const after = await ids();
    assert.deepEqual(after.slice(0, before.length), before);
    assert.equal(new Set(after).size, after.length);
    assert.equal(returnQueries, 0, "Returning must reuse loaded cards");
    page.off("request", listener);
    results.push({ path, cardsBefore: before.length, cardsAfter: after.length, beforeY: y, afterY: await page.evaluate(() => scrollY), returnQueries });
    await page.locator("[data-catalog-sentinel]").scrollIntoViewIfNeeded();
    await page.locator(".video-grid .video-card").nth(after.length + 35).waitFor();
  }
} finally {
  await writeFile(`${output}/scroll-return.json`, JSON.stringify(results, null, 2) + "\n");
  await context.close();
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
