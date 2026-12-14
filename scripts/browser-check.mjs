import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
const origin = process.env.TEST_ORIGIN || "http://localhost:3001";
const output = process.env.EVIDENCE_DIR || "test-results";
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
let report = { origin, checkedAt: new Date().toISOString(), checks: [], playback: [], errors: [], network: [] };
const pattern = process.env.SCENARIO_PATTERN ? new RegExp(process.env.SCENARIO_PATTERN) : null;
if (pattern) {
  report = JSON.parse(await readFile(`${output}/browser.json`, "utf8"));
  assert.equal(report.origin, origin, "Focused recheck must use the same tested origin");
  report.checkedAt = new Date().toISOString();
  report.checks = report.checks.filter((entry) => !pattern.test(entry.name));
}
const cards = JSON.parse(await readFile("src/data/generated/hackertube/cards.json", "utf8"));
const check = async (name, run) => {
  if (pattern && !pattern.test(name)) return;
  try { const detail = await run(); report.checks.push({ name, passed: true, detail }); console.log(JSON.stringify({name,passed:true})); }
  catch (error) { report.checks.push({ name, passed: false, error: error.message }); console.log(JSON.stringify({name,passed:false,error:error.message})); }
};
const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
desktop.setDefaultNavigationTimeout(60000);
const page = await desktop.newPage();
page.setDefaultTimeout(15000);
page.on("pageerror", (error) => report.errors.push(error.message));
page.on("response", async (response) => {
  if (response.url() === `${origin}/api/catalog/query`) {
    const body = await response.body().catch(() => Buffer.alloc(0));
    let data; try { data = JSON.parse(body); } catch { /* Non-JSON failures are captured by the scenario. */ }
    report.network.push({ path: "/api/catalog/query", status: response.status(), bytes: body.length, records: data?.cards?.length, cache: response.headers()["cache-control"] });
  }
});
const waitCards = async (target = page, count = 36) => { await target.locator(".video-card").nth(count - 1).waitFor(); };
const mainCardIds = async () => page.locator(".video-card h3 a").evaluateAll((links) => links.map((link) => link.getAttribute("href").split("/").pop()));
const playbackId = (card) => card.playback?.videoId ?? card.id;
const startPlayback = async (target) => {
  await target.getByRole("button", { name: /^Смотреть:/ }).click();
  await target.locator('.player[data-player-state="playing"]').waitFor({ timeout: 150000 });
  const before = Number(await target.locator(".player").getAttribute("data-current-time"));
  await target.waitForFunction((time) => Number(document.querySelector(".player")?.getAttribute("data-current-time")) > time + 2, before, { timeout: 30000 });
  return { before, after: Number(await target.locator(".player").getAttribute("data-current-time")) };
};
const providerMedia = async (target, host) => Promise.all(target.frames().filter((frame) => frame.url().includes(host)).map(async (frame) => {
  try { return await frame.evaluate(() => { const video = document.querySelector("video"); return video ? { time: video.currentTime, duration: video.duration, width: video.videoWidth, paused: video.paused } : null; }); } catch { return null; }
}));
const pickCard = (predicate, what) => { const card = cards.find(predicate); assert.ok(card, `No card with ${what} in cards.json`); return card; };
await check("desktop first/later batches, midpoint previews, exact count and no rejected controls", async () => {
  await page.goto(origin);
  await waitCards();
  assert.equal(await page.locator("main select").count(), 0);
  for (const label of ["Все видео", "Программная инженерия", "Космос", "Научпоп", "Фильмы про IT"]) assert.ok(await page.locator("#desktop-navigation").getByRole("link", { name: label, exact: true }).count());
  for (const label of ["История", "Понравившиеся", "Подборки", "Настройки", "О проекте"]) assert.equal(await page.locator("#desktop-navigation").getByRole("link", { name: label, exact: true }).count(), 0);
  const first = await mainCardIds();
  await page.locator("[data-catalog-sentinel]").scrollIntoViewIfNeeded();
  await waitCards(page, 72);
  assert.equal(await page.getByRole("button", { name: "Показать ещё", exact: true }).count(), 0);
  const second = await mainCardIds();
  assert.deepEqual(second.slice(0, 36), first);
  assert.equal(new Set(second).size, 72);
  await page.locator("[data-catalog-sentinel]").scrollIntoViewIfNeeded();
  await waitCards(page, 108);
  const third = await mainCardIds();
  assert.deepEqual(third.slice(0, 72), second);
  assert.equal(new Set(third).size, 108);
  assert.ok(await page.locator('main img[src*="/hq2.jpg"]').count());
  assert.equal(await page.locator('main img[src*="hqdefault"]').count(), 0);
  await page.screenshot({ path: `${output}/desktop-home.png`, fullPage: false });
  return { firstBatch: 36, secondBatch: 72, thirdBatch: 108, unique: 108, automatic: true };
});
await check("API boundary, body limit, cache privacy, snapshot and no upstream watched IDs", async () => {
  const body = { view: "feed", seed: "browser-test", offset: 0 };
  const response = await page.request.post(`${origin}/api/catalog/query`, { data: body });
  assert.equal(response.status(), 200);
  assert.equal(response.headers()["cache-control"], "private, no-store");
  assert.equal((await response.json()).cards.length, 36);
  assert.equal((await page.request.post(`${origin}/api/catalog/query`, { data: { ...body, snapshot: "old" } })).status(), 409);
  assert.equal((await page.request.post(`${origin}/api/catalog/query`, { data: { ...body, view: "history" } })).status(), 400);
  const sent = [];
  const listener = (request) => { if (request.url().endsWith("/api/catalog/query")) sent.push(request.postData() ?? ""); };
  page.on("request", listener);
  await page.goto(origin); await waitCards();
  page.off("request", listener);
  assert.ok(sent.length > 0 && sent.every((data) => !data.includes("watched")));
  assert.equal((await page.request.post(`${origin}/api/catalog/query`, { headers: { Origin: "https://other.example" }, data: body })).status(), 403);
  assert.equal((await page.request.post(`${origin}/api/catalog/query`, { data: { ...body, padding: "x".repeat(262144) } })).status(), 413);
});
await check("watch opening stays unwatched; mark shows on feed cards without hiding them; History removed", async () => {
  const id = "WXuK6gekU1Y";
  const filmCard = () => page.locator(".video-card").filter({ has: page.locator(`h3 a[href="/watch/${id}"]`) });
  await page.goto(`${origin}/watch/${id}`);
  await page.getByRole("button", { name: "Я посмотрел", exact: true }).waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
  await page.goto(`${origin}/categories/films`);
  await filmCard().waitFor();
  assert.equal(await filmCard().getAttribute("data-watched"), null);
  await page.goto(`${origin}/watch/${id}`);
  await page.getByRole("button", { name: "Я посмотрел", exact: true }).click();
  await page.getByRole("button", { name: "Отметить непросмотренным", exact: true }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: "Отметить непросмотренным", exact: true }).waitFor();
  await page.goto(`${origin}/categories/films`);
  await filmCard().waitFor();
  assert.equal(await filmCard().getAttribute("data-watched"), "");
  assert.match(await filmCard().innerText(), /Просмотрено/);
  await page.goto(`${origin}/search?q=AlphaGo`);
  await filmCard().waitFor();
  assert.match(await filmCard().innerText(), /Просмотрено/);
  await page.goto(`${origin}/watch/${id}`);
  await page.getByRole("button", { name: "Отметить непросмотренным", exact: true }).click();
  await page.goto(`${origin}/categories/films`);
  await filmCard().waitFor();
  assert.equal(await filmCard().getAttribute("data-watched"), null);
  await page.goto(`${origin}/history`);
  await page.waitForURL(`${origin}/`);
});
await check("watch actions stay aligned before and after marking; YouTube pill, dataset link, text logo goes home", async () => {
  const shots = [];
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
  context.setDefaultNavigationTimeout(60000);
    const target = await context.newPage();
    await target.goto(`${origin}/watch/bSfe5M_zG2s`);
    const mark = target.getByRole("button", { name: "Я посмотрел", exact: true });
    const youtube = target.locator(".watch-actions .youtube-link");
    await mark.waitFor();
    const before = [await mark.boundingBox(), await youtube.boundingBox()];
    assert.equal(Math.round(before[0].height), Math.round(before[1].height), `same height at ${width}`);
    assert.ok(Math.abs(before[0].y - before[1].y) < 1, `same row at ${width}`);
    assert.equal(await youtube.getAttribute("href"), "https://www.youtube.com/watch?v=bSfe5M_zG2s");
    if (width === 1440) {
      assert.equal((await target.locator(".masthead .brand").innerText()).trim(), "RedSquare TV");
      assert.equal(await target.title().then((title) => title.endsWith("· RedSquare TV")), true, "page title uses the new name");
      assert.equal(await target.locator(".watch-tags").count(), 0, "no tag or category chips on the watch page");
      await target.locator(".brand-accent").first().click();
      await target.waitForURL(`${origin}/`);
      await target.goBack(); await mark.waitFor();
    }
    await target.locator(".watch-actions").screenshot({ path: `${output}/watch-actions-${width}-before.png` });
    await mark.click();
    const unmark = target.getByRole("button", { name: "Отметить непросмотренным", exact: true });
    await unmark.waitFor();
    const after = [await unmark.boundingBox(), await youtube.boundingBox()];
    assert.ok(Math.abs(after[1].y - before[1].y) < 1, `YouTube link does not move at ${width}`);
    assert.ok(Math.abs(after[0].y - after[1].y) < 1, `same row after marking at ${width}`);
    await target.locator(".watch-actions").screenshot({ path: `${output}/watch-actions-${width}-after.png` });
    shots.push(width);
    assert.equal(await target.locator('footer a[href*="open-index"]').getAttribute("href"), "https://huggingface.co/datasets/open-index/hacker-news");
    await context.close();
  }
  return { widths: shots };
});
await check("search beyond first batch, empty results and Back/Forward", async () => {
  await page.goto(origin);
  await waitCards();
  const initial = new Set(await mainCardIds());
  const candidate = cards.find((card) => !initial.has(card.id) && card.title.length > 25 && card.title.length < 160);
  assert.ok(candidate);
  await page.getByRole("searchbox").fill(candidate.title);
  await page.getByRole("searchbox").press("Enter");
  await page.locator(`.video-card h3 a[href="/watch/${candidate.id}"]`).waitFor();
  await page.goto(`${origin}/search?q=zzzzunknownqueryzzzz`);
  await page.getByRole("heading", { name: "Ничего не нашлось" }).waitFor();
  await page.goBack();
  await page.locator(`.video-card h3 a[href="/watch/${candidate.id}"]`).waitFor();
  await page.goForward();
  await page.getByRole("heading", { name: "Ничего не нашлось" }).waitFor();
  return { outsideFirstBatch: candidate.id };
});
await check("retryable catalog network failure", async () => {
  await page.route("**/api/catalog/query", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"temporary"}' }));
  await page.goto(`${origin}/categories/space`);
  await page.getByRole("button", { name: "Повторить загрузку" }).waitFor();
  await page.unroute("**/api/catalog/query");
  await page.getByRole("button", { name: "Повторить загрузку" }).click();
  await waitCards();
});
await check("cross-tab watched change marks a loaded card in place without reshuffling or refetching", async () => {
  await page.goto(origin);
  await waitCards();
  const before = await mainCardIds();
  const id = before[3];
  let refetched = 0;
  const listener = (request) => { if (request.url().endsWith("/api/catalog/query")) refetched += 1; };
  page.on("request", listener);
  const other = await desktop.newPage();
  await other.goto(`${origin}/watch/${id}`);
  await other.getByRole("button", { name: "Я посмотрел", exact: true }).click();
  await page.locator(`.video-card[data-video-id="${id}"][data-watched]`).waitFor();
  assert.deepEqual(await mainCardIds(), before);
  await other.getByRole("button", { name: "Отметить непросмотренным", exact: true }).click();
  await page.locator(`.video-card[data-video-id="${id}"]:not([data-watched])`).waitFor();
  page.off("request", listener);
  assert.equal(refetched, 0);
  await other.close();
});
await check("snapshot conflict restarts paging instead of appending an obsolete offset", async () => {
  await page.goto(origin); await waitCards();
  let conflicted = false;
  await page.route("**/api/catalog/query", (route) => {
    if (!conflicted && route.request().postDataJSON().offset === 36) {
      conflicted = true;
      return route.fulfill({ status: 409, contentType: "application/json", body: '{"error":"snapshot changed","snapshot":"new-test-snapshot"}' });
    }
    return route.continue();
  });
  await page.locator("[data-catalog-sentinel]").scrollIntoViewIfNeeded();
  await page.waitForResponse((response) => response.url().endsWith("/api/catalog/query") && response.request().postDataJSON().offset === 0);
  await page.evaluate(() => scrollTo(0, 0));
  await waitCards();
  assert.ok(conflicted);
  assert.equal((await mainCardIds()).length, 36);
  await page.unroute("**/api/catalog/query");
});
await check("watch layout, no duplicate lower grid, unavailable IDs, legacy redirect", async () => {
  await page.goto(`${origin}/watch/bSfe5M_zG2s`);
  await page.waitForFunction(() => document.querySelectorAll(".watch-sidebar").length === 1);
  await page.locator(".watch-sidebar").waitFor();
  const primary = await page.locator(".watch-main").boundingBox();
  const sidebar = await page.locator(".watch-sidebar").boundingBox();
  assert.ok(primary && sidebar && sidebar.x >= primary.x + primary.width);
  assert.equal(await page.getByRole("heading", { name: /Ещё по теме|Продолжить разбираться/ }).count(), 0);
  await page.screenshot({ path: `${output}/desktop-watch-top.png`, fullPage: false });
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.screenshot({ path: `${output}/desktop-watch-bottom.png`, fullPage: false });
  const missing = await page.goto(`${origin}/watch/does-not-exist`);
  assert.ok([200, 404].includes(missing.status()));
  await page.getByRole("heading", { name: "Здесь пока нет ответа", exact: true }).waitFor();
  assert.ok(await page.locator('meta[name="robots"][content*="noindex"]').count());
  await page.goto(`${origin}/watch/alphago`);
  await page.waitForURL(`${origin}/watch/WXuK6gekU1Y`);
});
await check("blocked browser storage remains usable and does not link to Settings", async () => {
  const context = await browser.newContext();
  context.setDefaultNavigationTimeout(60000);
  await context.addInitScript(() => { Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } }); });
  const target = await context.newPage();
  await target.goto(`${origin}/watch/WXuK6gekU1Y`);
  await target.getByRole("button", { name: "Я посмотрел", exact: true }).click();
  await target.getByRole("button", { name: "Отметить непросмотренным", exact: true }).waitFor();
  assert.equal(await target.locator('a[href="/settings"]').count(), 0);
  assert.match(await target.locator("main").innerText(), /сохран|хранилище/i);
  await context.close();
});
await check("mobile drawer/navigation, dark/light, midpoint fallback and no horizontal overflow", async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  context.setDefaultNavigationTimeout(60000);
  const target = await context.newPage();
  await target.goto(origin);
  await waitCards(target);
  await target.getByRole("button", { name: "Переключить меню", exact: true }).click();
  await target.locator("#mobile-navigation").getByRole("link", { name: "Космос", exact: true }).click();
  await target.waitForURL(`${origin}/categories/space`);
  await waitCards(target);
  assert.ok(target.url().endsWith("/categories/space"));
  assert.equal(await target.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await target.screenshot({ path: `${output}/mobile-category.png`, fullPage: false });
  await target.getByRole("button", { name: "Переключить светлую и тёмную тему" }).click();
  const theme = await target.locator("html").getAttribute("data-theme");
  await target.reload(); await waitCards(target);
  assert.equal(await target.locator("html").getAttribute("data-theme"), theme);
  await target.goto(`${origin}/watch/bSfe5M_zG2s`);
  assert.equal(await target.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await target.screenshot({ path: `${output}/mobile-watch.png`, fullPage: true });
  await target.route("**/hq2.jpg", (route) => route.abort());
  await target.goto(origin);
  await waitCards(target);
  await target.locator(".thumbnail-fallback").first().waitFor();
  assert.equal(await target.locator('img[src*="hqdefault"]').count(), 0);
  await context.close();
});
await check("legacy preferences migrate theme/menu without opening history, keyboard focus", async () => {
  const context = await browser.newContext();
  context.setDefaultNavigationTimeout(60000);
  await context.addInitScript(() => localStorage.setItem("redsquare-tv:preferences:v1", JSON.stringify({ version: 1, theme: "dark", menuCollapsed: true, likedIds: ["alphago"], history: [{ videoId: "alphago", openedAt: Date.now() }] })));
  const target = await context.newPage();
  await target.goto(origin);
  await waitCards(target);
  assert.equal(await target.locator(".video-card[data-watched]").count(), 0);
  assert.equal(await target.locator("html").getAttribute("data-theme"), "dark");
  assert.match(await target.locator("#desktop-navigation").getAttribute("class"), /compact/);
  await target.keyboard.press("Tab");
  assert.ok(await target.locator(".skip-link").evaluate((element) => element === document.activeElement));
  await context.close();
});
await check("genuine ENDED marks watched automatically, centered end screen with replay and undo", async () => {
  const context = await browser.newContext();
  context.setDefaultNavigationTimeout(60000);
  await context.addInitScript(() => {
    window.YT = { Player: class {
      constructor(iframe, options) { window.__testPlayerEvents = options.events; setTimeout(() => { options.events.onReady(); options.events.onStateChange({ data: 1 }); }, 10); }
      getCurrentTime() { return 5; }
      getPlayerState() { return 1; }
      destroy() {}
    } };
  });
  await context.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Mock iframe boundary</title>" }));
  const target = await context.newPage();
  await target.goto(`${origin}/watch/WXuK6gekU1Y`);
  await target.getByRole("button", { name: /^Смотреть:/ }).click();
  await target.locator('.player[data-player-state="playing"]').waitFor();
  assert.ok(await target.getByRole("button", { name: "Я посмотрел", exact: true }).count());
  await target.evaluate(() => window.__testPlayerEvents.onStateChange({ data: 0 }));
  await target.getByRole("heading", { name: /Видео просмотрено/ }).waitFor();
  await target.getByRole("button", { name: "Отметить непросмотренным", exact: true }).waitFor();
  assert.equal(await target.getByRole("button", { name: "Подтвердить просмотр", exact: true }).count(), 0);
  assert.equal(await target.locator("iframe").count(), 0);
  for (const width of [1920, 1440, 1280, 1024, 768, 600, 390, 360]) {
    await target.setViewportSize({ width, height: 900 });
    const surface = await target.locator(".player-surface").boundingBox();
    const panel = await target.locator(".completion-prompt").boundingBox();
    assert.ok(panel && surface && panel.x >= surface.x && panel.y >= surface.y && panel.x + panel.width <= surface.x + surface.width + 1 && panel.y + panel.height <= surface.y + surface.height + 1, `end screen fits player at ${width}`);
    assert.ok(Math.abs(panel.x + panel.width / 2 - surface.x - surface.width / 2) < 2, `centered horizontally at ${width}`);
    assert.ok(Math.abs(panel.y + panel.height / 2 - surface.y - surface.height / 2) < 2, `centered vertically at ${width}`);
    assert.equal(await target.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `no overflow at ${width}`);
    await target.screenshot({ path: `${output}/completion-${width}.png` });
  }
  await target.setViewportSize({ width: 1440, height: 900 });
  await target.getByRole("button", { name: "Отменить отметку", exact: true }).click();
  await target.getByRole("heading", { name: "Отметка снята" }).waitFor();
  await target.getByRole("button", { name: "Я посмотрел", exact: true }).waitFor();
  await target.getByRole("button", { name: "Отметить просмотренным", exact: true }).click();
  await target.getByRole("heading", { name: /Видео просмотрено/ }).waitFor();
  await target.getByRole("button", { name: "Смотреть снова", exact: true }).click();
  await target.locator('.player[data-player-state="playing"]').waitFor();
  assert.equal(await target.locator("iframe").count(), 1);
  await target.getByRole("button", { name: "Отметить непросмотренным", exact: true }).waitFor();
  await target.evaluate(() => window.__testPlayerEvents.onError({ data: 153 }));
  await target.getByRole("button", { name: "Повторить запуск", exact: true }).waitFor();
  assert.match(await target.locator(".player").innerText(), /источнике запроса/);
  await context.close();
  return { mockedBoundary: true, playbackEvidence: false, widths: [1920, 1440, 1280, 1024, 768, 600, 390, 360] };
});
await check("home, category and watch pages have no horizontal overflow at every width", async () => {
  const context = await browser.newContext();
  context.setDefaultNavigationTimeout(60000);
  const target = await context.newPage();
  const shots = [];
  for (const width of [1920, 1440, 1280, 1024, 768, 600, 390, 360]) {
    await target.setViewportSize({ width, height: 900 });
    for (const [name, path] of [["home", "/"], ["space", "/categories/space"], ["watch", "/watch/bSfe5M_zG2s"]]) {
      await target.goto(`${origin}${path}`);
      if (name === "watch") await target.locator(".watch-sidebar .video-card").first().waitFor();
      else await waitCards(target);
      assert.equal(await target.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} overflows at ${width}`);
      const file = `${output}/width-${name}-${width}.png`;
      await target.screenshot({ path: file });
      shots.push(file);
    }
  }
  await context.close();
  return { screenshots: shots.length };
});
await check("real YouTube starts across engineering/space/science/documentary sample", async () => {
  const sample = ["bSfe5M_zG2s", ...["space", "science"].map((category) => cards.filter((card) => card.categoryIds.includes(category) && card.playback?.provider !== "rutube").sort((a, b) => b.score - a.score)[0].id), "WXuK6gekU1Y"];
  for (const id of [...new Set(sample)]) {
    const card = cards.find((entry) => entry.id === id);
    const videoId = card ? playbackId(card) : id;
    const target = await desktop.newPage();
    try {
      await target.goto(`${origin}/watch/${id}`);
      await target.getByRole("button", { name: /^Смотреть:/ }).click();
      await target.locator('.player[data-player-state="playing"]').waitFor({ timeout: 45000 });
      assert.ok((await target.locator("iframe").first().getAttribute("src")).startsWith(`https://www.youtube-nocookie.com/embed/${videoId}`), `iframe plays ${videoId}`);
      const before = Number(await target.locator(".player").getAttribute("data-current-time"));
      await target.waitForFunction((time) => Number(document.querySelector(".player")?.getAttribute("data-current-time")) > time + 1, before, { timeout: 20000 });
      const after = Number(await target.locator(".player").getAttribute("data-current-time"));
      const frames = await Promise.all(target.frames().filter((frame) => frame.url().includes("youtube")).map(async (frame) => {
        try { return await frame.evaluate(() => { const video = document.querySelector("video"); return video ? { time: video.currentTime, width: video.videoWidth, paused: video.paused } : null; }); } catch { return null; }
      }));
      assert.ok(frames.some((media) => media && media.width > 0 && media.time > 0 && !media.paused));
      report.playback.push({ id, success: true, before, after, media: frames.filter(Boolean) });
    } catch (error) {
      report.playback.push({ id, success: false, error: error.message, state: await target.locator(".player").getAttribute("data-player-state").catch(() => null), visible: (await target.locator(".player").innerText().catch(() => "")).slice(0, 800) });
    } finally { await target.close(); }
  }
  assert.ok(report.playback.every((entry) => entry.success), "Some real player starts failed; inspect playback evidence");
});
await check("RUTUBE film plays with advancing time and video, then seek to the end shows end screen and marks watched", async () => {
  const card = pickCard((entry) => entry.playback?.provider === "rutube", 'playback.provider "rutube"');
  const target = await desktop.newPage();
  try {
    await target.goto(`${origin}/watch/${card.id}`);
    const { before, after } = await startPlayback(target);
    assert.ok((await target.locator(".player-host iframe").first().getAttribute("src")).startsWith("https://rutube.ru/play/embed/"), "RUTUBE iframe src");
    const media = (await providerMedia(target, "rutube")).filter(Boolean);
    assert.ok(media.some((entry) => entry.width > 0), "rutube frame video has positive videoWidth");
    const duration = Math.max(...media.map((entry) => entry.duration).filter(Number.isFinite), 0);
    assert.ok(duration > 10, `rutube video duration known (${duration})`);
    await target.evaluate((time) => document.querySelector(".player-host iframe").contentWindow.postMessage(JSON.stringify({ type: "player:setCurrentTime", data: { time } }), "https://rutube.ru"), duration - 5);
    await target.getByRole("button", { name: "Смотреть снова", exact: true }).waitFor({ timeout: 90000 });
    await target.getByRole("button", { name: "Отменить отметку", exact: true }).waitFor();
    await target.screenshot({ path: `${output}/rutube-end-screen.png` });
    report.playback.push({ id: card.id, provider: "rutube", videoId: card.playback.videoId, success: true, before, after, duration, media });
    return { id: card.id, videoId: card.playback.videoId, duration };
  } catch (error) {
    report.playback.push({ id: card.id, provider: "rutube", videoId: card.playback.videoId, success: false, error: error.message, state: await target.locator(".player").getAttribute("data-player-state").catch(() => null), visible: (await target.locator(".player").innerText().catch(() => "")).slice(0, 800) });
    throw error;
  } finally { await target.close(); }
});
await check("swapped Russian dub plays from playback.videoId with translation block and provider source link", async () => {
  const card = pickCard((entry) => entry.translation, "translation (dub)");
  const videoId = playbackId(card);
  const target = await desktop.newPage();
  try {
    await target.goto(`${origin}/watch/${card.id}`);
    assert.equal(await target.locator(".dub-badge").count(), 0, "no dub badge");
    assert.equal(await target.locator(".watch-translation").count(), 0, "no self-written translation line");
    await target.locator(".hn-evidence").first().waitFor();
    assert.ok(await target.locator(".hn-evidence").count() >= 1, "dub keeps .hn-evidence");
    assert.equal((await target.locator("h1").innerText()).trim(), card.title, "dub shows its YouTube title");
    assert.equal(await target.locator(".youtube-link").getAttribute("href"), `https://www.youtube.com/watch?v=${videoId}`);
    const { before, after } = await startPlayback(target);
    const src = await target.locator(".player-host iframe").first().getAttribute("src");
    assert.ok(src.includes(videoId), "iframe plays playback.videoId");
    if (videoId !== card.id) assert.ok(!src.includes(card.id), "iframe does not play the card id");
    report.playback.push({ id: card.id, provider: "youtube", videoId, dub: true, success: true, before, after });
    return { id: card.id, videoId, channel: card.translation.channel };
  } finally { await target.close(); }
});
await check("share button copies or shares our /watch link, hint clears, row fits at 360 px", async () => {
  const dub = pickCard((entry) => entry.translation, "translation (dub)");
  const film = pickCard((entry) => entry.source === "film" && entry.playback?.provider === "rutube", 'film with playback.provider "rutube"');
  const shareName = "Поделиться ссылкой на видео";
  const result = {};
  let context;
  try {
    context = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
    await context.addInitScript(() => { Object.defineProperty(Navigator.prototype, "share", { value: undefined, configurable: true }); });
    let target = await context.newPage();
    await target.goto(`${origin}/watch/${dub.id}`);
    await target.getByRole("button", { name: shareName }).click();
    await target.locator(".share-status", { hasText: "Ссылка скопирована" }).waitFor();
    assert.equal(await target.evaluate(() => navigator.clipboard.readText()), `${origin}/watch/${dub.id}`);
    const box = async (selector) => target.locator(selector).first().evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    const shareBox = await target.getByRole("button", { name: shareName }).evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
    const ytBox = await box(".youtube-link");
    assert.ok(Math.abs(shareBox.height - ytBox.height) <= 1, `share height ${shareBox.height} vs youtube-link ${ytBox.height}`);
    assert.ok(Math.abs(shareBox.y - ytBox.y) <= 1, `share y ${shareBox.y} vs youtube-link ${ytBox.y}`);
    assert.ok(shareBox.x > ytBox.x, "share sits to the right of the source button");
    assert.ok(Math.abs(shareBox.width - shareBox.height) <= 1, `share is round: ${shareBox.width}x${shareBox.height}`);
    await target.waitForTimeout(2600);
    assert.equal((await target.locator(".share-status").innerText()).trim(), "", "hint clears");
    await context.close();
    context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => { window.__shared = []; Object.defineProperty(Navigator.prototype, "share", { value: async (data) => { window.__shared.push(data); }, configurable: true }); Object.defineProperty(Navigator.prototype, "canShare", { value: () => true, configurable: true }); });
    target = await context.newPage();
    await target.goto(`${origin}/watch/${film.id}`);
    const title = (await target.locator("h1").first().innerText()).trim();
    await target.getByRole("button", { name: shareName }).click();
    await target.waitForFunction(() => window.__shared.length >= 1);
    await target.waitForTimeout(300);
    const shared = await target.evaluate(() => window.__shared);
    assert.equal(shared.length, 1, "exactly one share call");
    assert.equal(shared[0].url, `${origin}/watch/${film.id}`);
    assert.equal(shared[0].title, title);
    assert.equal(await target.locator(".share-status", { hasText: "Ссылка скопирована" }).count(), 0, "no copied hint after system share");
    await context.close();
    context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    target = await context.newPage();
    await target.goto(`${origin}/watch/bSfe5M_zG2s`);
    await target.getByRole("button", { name: "Я посмотрел", exact: true }).click();
    await target.locator(".watch-actions").waitFor();
    assert.equal(await target.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no horizontal overflow at 360");
    const rects = await target.locator(".watch-actions > *").evaluateAll((els) => els.filter((el) => el.offsetWidth > 1).map((el) => { const r = el.getBoundingClientRect(); return { cls: el.className, y: r.y, right: r.right }; }));
    assert.ok(rects.length >= 2, `visible watch-actions children: ${rects.length}`);
    const width = await target.evaluate(() => innerWidth);
    for (const r of rects) { assert.ok(Math.abs(r.y - rects[0].y) <= 1, `one row: ${JSON.stringify(rects)}`); assert.ok(r.right <= width, `right edge ${r.right} <= ${width}`); }
    await target.locator(".watch-actions").screenshot({ path: `${output}/share-360.png` });
    result.rects = rects;
    return { dub: dub.id, film: film.id, title, rects };
  } finally { await context?.close(); }
});
await check("curated Russian video shows 1-3 YouTube comments, no Hacker News evidence, and plays", async () => {
  const card = pickCard((entry) => entry.source === "ru-curated", 'source "ru-curated"');
  const target = await desktop.newPage();
  try {
    await target.goto(`${origin}/watch/${card.id}`);
    const evidence = target.locator(".curated-evidence");
    await evidence.waitFor();
    await evidence.getByRole("heading", { name: "Комментарии с YouTube" }).waitFor();
    const comments = await target.locator(".yt-comment").count();
    assert.ok(comments >= 1 && comments <= 3, `1-3 .yt-comment, got ${comments}`);
    assert.equal(await target.locator(".hn-evidence").count(), 0);
    const { before, after } = await startPlayback(target);
    report.playback.push({ id: card.id, provider: card.playback?.provider ?? "youtube", videoId: playbackId(card), curated: true, success: true, before, after });
    return { id: card.id, comments };
  } finally { await target.close(); }
});
await check("first 32 feed cards have a balanced Russian selection while both pools remain", async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  context.setDefaultNavigationTimeout(60000);
  const target = await context.newPage();
  target.setDefaultTimeout(30000);
  const found = {};
  try {
    for (const [name, path, slug] of [["home", "/", null], ...["engineering", "space", "science", "films"].map((slug) => [slug, `/categories/${slug}`, slug])]) {
      const total = cards.filter((card) => !slug || card.categoryIds.includes(slug)).length;
      const expected = Math.min(36, total || 36);
      await target.goto(`${origin}${path}`);
      await waitCards(target, expected);
      const ru = await target.locator(".video-card").evaluateAll((nodes) => nodes.slice(0, 32).filter((node) => node.getAttribute("data-audio") === "ru" || node.getAttribute("data-language-selection") === "title-cyrillic").length);
      const pool = cards.filter((card) => !slug || card.categoryIds.includes(slug));
      const russian = pool.filter((card) => card.audioLanguage === "ru" || card.languageSelectionBasis === "title-cyrillic").length;
      if (russian >= 16 && pool.length - russian >= 16) assert.equal(ru, 16, `${name}: expected 16 Russian selections in first 32`);
      else assert.ok(ru >= Math.min(16, russian), `${name}: available Russian selections must remain visible`);
      found[name] = ru;
    }
  } finally { await context.close(); }
  return found;
});
await check("no chips under the actions on dub, curated and film watch pages", async () => {
  const picks = [["dub", pickCard((entry) => entry.translation, "translation (dub)")], ["curated", pickCard((entry) => entry.source === "ru-curated", 'source "ru-curated"')], ["film", pickCard((entry) => entry.source === "film", 'source "film"')]];
  const checked = {};
  for (const [kind, card] of picks) {
    const target = await desktop.newPage();
    try {
      await target.goto(`${origin}/watch/${card.id}`);
      await target.locator(".watch-actions").first().waitFor();
      const hrefs = await target.locator(".watch-tags a").evaluateAll((links) => links.map((link) => link.getAttribute("href")));
      assert.equal(hrefs.length, 0, `${kind} ${card.id}: no chips under the actions`);
      if (kind === "film") assert.equal(await target.locator(".watch-source").count(), 0, "no self-written film source block");
      checked[kind] = hrefs;
    } finally { await target.close(); }
  }
  return checked;
});
for (const context of browser.contexts()) {
  for (const target of context.pages()) await target.goto("about:blank", { waitUntil: "domcontentloaded" });
  await context.close();
}
await browser.close();
assert.ok(report.network.every((request) => request.records === undefined || request.records <= 36));
report.passed = report.checks.every((entry) => entry.passed) && report.errors.length === 0;
await writeFile(`${output}/browser.json`, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ origin, passed: report.passed, checks: report.checks, playback: report.playback, pageErrors: report.errors, responses: report.network.length }, null, 2));
if (!report.passed) process.exitCode = 1;
