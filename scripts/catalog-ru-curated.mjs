#!/usr/bin/env node
// Curated Russian-language hardcore educational YouTube videos.
// Usage: set -a; source .env.local; set +a; node scripts/catalog-ru-curated.mjs [--offline]
// Steps: channels.list -> uploads playlistItems.list (+ Vert Dider playlists.list/playlistItems.list) -> videos.list
//        -> gates/score/select -> commentThreads.list (selected only) -> data/ru-curated.json -> validation.
// No search.list. All API responses are cached (compact) in .cache/v3/ru-curated/, so reruns cost 0 units.
// The key (YOUTUBE_API_KEY) is never printed or written.
//
// Score mapping (ytScore -> site score): the site ranks with -log(U)/(1+log1p(score)) where score is HackerTube's
// quality score. The YouTube-based ytScore is mapped by percentile within each subject: videos are ranked by ytScore
// (ties by id), the percentile p in [0,1] is taken, and the video gets the HackerTube score found at the same
// percentile of the score distribution of original HackerTube cards (cards without `source`) in the matching category
// (math/physics -> science, space -> space, engineering -> engineering), rounded to a multiple of 0.5.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = path.join(REPO, '.cache/v3/ru-curated');
fs.mkdirSync(CACHE, { recursive: true });
const CFG = JSON.parse(fs.readFileSync(path.join(REPO, 'data/ru-curated-channels.json'), 'utf8'));
const OFFLINE = process.argv.includes('--offline');
const KEY = process.env.YOUTUBE_API_KEY;
const ASOF = new Date(CFG.asOf + 'T00:00:00Z');
const SUBJECTS = ['math', 'physics', 'space', 'engineering'];
// JS \b does not work next to Cyrillic; rewrite it as lookarounds.
const LB = '(?<![а-яёА-ЯЁ])', LA = '(?![а-яёА-ЯЁ])';
const rx = (re) => new RegExp(re.source.replace(/\\b(?=[А-Яа-яЁё])/g, LB).replace(/(?<=[А-Яа-яЁё\]])\\b/g, LA), re.flags);

// ---------- cache + quota (round 2 budget counted from units.base) ----------
const rd = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(CACHE, f), 'utf8')); } catch { return d; } };
const wr = (f, o) => fs.writeFileSync(path.join(CACHE, f), JSON.stringify(o));
const units = rd('units.json', { n: 0 });
if (units.base == null) { units.base = units.n; wr('units.json', units); }
const startUnits = units.n;
let capped = false; let missedCalls = 0;
async function api(endpoint, params) {
  if (OFFLINE) { missedCalls++; return { error: 'offline' }; }
  if (!KEY) throw new Error('YOUTUBE_API_KEY missing');
  if (units.n - units.base >= CFG.unitBudget) { capped = true; missedCalls++; return { error: 'unit-cap' }; }
  units.n += 1; wr('units.json', units);
  const qs = new URLSearchParams({ ...params, key: KEY });
  const r = await fetch(`https://www.googleapis.com/youtube/v3/${endpoint}?${qs}`);
  if (r.status === 403 || r.status === 404 || r.status === 400) {
    const j = await r.json().catch(() => ({}));
    const reason = j.error?.errors?.[0]?.reason || String(r.status);
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') { capped = true; missedCalls++; }
    return { error: reason, status: r.status };
  }
  if (!r.ok) throw new Error(`${endpoint} HTTP ${r.status}`);
  return r.json();
}

// ---------- 1. channels ----------
const chCache = rd('channels.json', {});
const legacy = rd('handles.json', {});
for (const [h, c] of Object.entries(legacy)) if (c && !chCache['handle:' + h]) chCache['handle:' + h] = c;
const compactCh = (c) => ({ id: c.id, title: c.snippet.title, subs: +c.statistics.subscriberCount || 0, videos: +c.statistics.videoCount || 0, uploads: c.contentDetails.relatedPlaylists.uploads });
const allRefs = [...CFG.channels.map(c => c.ref), 'id:' + CFG.vertDider.channelId];
async function resolveChannels() {
  const ids = allRefs.filter(r => r.startsWith('id:') && !(r in chCache)).map(r => r.slice(3));
  for (let i = 0; i < ids.length; i += 50) {
    const b = ids.slice(i, i + 50);
    const j = await api('channels', { part: 'snippet,statistics,contentDetails', id: b.join(','), maxResults: 50 });
    if (j.error) break;
    const got = new Map((j.items || []).map(c => [c.id, c]));
    for (const id of b) chCache['id:' + id] = got.has(id) ? compactCh(got.get(id)) : null;
  }
  for (const ref of allRefs) {
    if (ref in chCache) continue;
    const [t, v] = ref.split(':');
    const j = await api('channels', { part: 'snippet,statistics,contentDetails', [t === 'handle' ? 'forHandle' : 'forUsername']: v });
    if (j.error) continue;
    chCache[ref] = j.items?.[0] ? compactCh(j.items[0]) : null;
  }
  wr('channels.json', chCache);
}

// ---------- 2. uploads / playlists ----------
async function fetchPlaylist(playlistId, maxPages) {
  const f = `pl-${playlistId}.json`;
  const st = rd(f, { items: [], next: null, pages: 0, done: false });
  while (!st.done && st.pages < maxPages) {
    const j = await api('playlistItems', { part: 'snippet', playlistId, maxResults: 50, ...(st.next ? { pageToken: st.next } : {}) });
    if (j.error) { if (!['unit-cap', 'offline', 'quotaExceeded'].includes(j.error)) st.done = true; break; }
    for (const it of j.items || []) st.items.push([it.snippet.resourceId.videoId, it.snippet.title, it.snippet.publishedAt]);
    st.pages += 1; st.next = j.nextPageToken || null; if (!st.next) st.done = true;
    wr(f, st);
  }
  return st.items;
}
async function fetchChannelPlaylists(channelId) {
  const f = `playlists-${channelId}.json`;
  const st = rd(f, { items: [], next: null, done: false });
  while (!st.done) {
    const j = await api('playlists', { part: 'snippet,contentDetails', channelId, maxResults: 50, ...(st.next ? { pageToken: st.next } : {}) });
    if (j.error) break;
    for (const p of j.items) st.items.push([p.id, p.snippet.title, p.contentDetails.itemCount]);
    st.next = j.nextPageToken || null; if (!st.next) st.done = true;
    wr(f, st);
  }
  return st.items;
}

// ---------- subject routing + gates ----------
const RX0 = {
  space: /космос|космич|астроном|астрофиз|звезд|звёзд|галакти|чёрн\w* дыр|черн\w* дыр|планет|солнечн\w* систем|вселенн|\bМКС\b|ракет|\bлун[аыеу]\b|\bмарс|телескоп|спутник|NASA|SpaceX|Starship|космонавт|комет|астероид|большой взрыв|тёмн\w* материи|темн\w* материи|реликтов|сверхновы|нейтронн\w* звезд|экзопланет|квазар|пульсар|орбит/i,
  physics: /физик|квант|механик|термодинам|электродинам|электромагн|относительност|оптик|элементарн\w* частиц|ядерн|\bатом|энтропи|гравитац|магнит|плазм|бозон|кварк|сверхпроводн|радиоактив|колебани|электричеств|маятник|теория поля|стандартн\w* модел|свет\b|энерги|лазер|температур/i,
  math: /математик|матан|математическ\w* анализ|алгебр|геометр|топологи|теорем|интеграл|производн|вероятност|комбинаторик|теори\w* чисел|простые числа|простых чисел|уравнени|доказательств|множеств|дискретн\w* математик|теори\w* игр|матриц|гипотез\w* |парадокс|последовательност|число|числа|мнимы|комплексн|фрактал|бесконечн/i,
  engineering: /программир|разработ|\bкод\b|python|java\b|javascript|typescript|kotlin|golang|\bgo\b|rust|c\+\+|алгоритм|структур\w* данных|баз\w* данных|\bsql\b|backend|бэкенд|фронтенд|frontend|devops|kubernetes|docker|микросервис|highload|высоконагруж|тестировани|\bgit\b|linux|\bapi\b|нейросет|нейронн\w* сет|машинн\w* обучени|clickhouse|postgres|компилятор|software|\bsre\b|\bllm\b|android|\bios\b|\bgpt\b|трансформер|глубинн\w* обучени|компьютер|процессор|операционн\w* систем|криптограф|шифрован|ЭВМ|микроархитектур|распределённ|распределенн|консенсус|\bAI\b|\bML\b|искусственн\w* интеллект/i,
};
const RX = Object.fromEntries(Object.entries(RX0).map(([k, v]) => [k, rx(v)]));
function routeSubject(text, fallback) {
  const scores = SUBJECTS.map(s => [s, (text.match(new RegExp(RX[s].source, 'gi')) || []).length]);
  scores.sort((a, b) => b[1] - a[1]);
  if (scores[0][1] === 0) return fallback || null;
  if (scores[0][1] === scores[1][1] && fallback && scores.slice(0, 2).some(x => x[0] === fallback)) return fallback;
  return scores[0][0];
}
const HERITAGE_TITLE = rx(/Королёв|Королев|Гагарин|Терешкова|Леонов|Циолковск|Челомей|Глушко|Янгель|Келдыш|Цандер|Кибальчич|Лебедев|Глушков|МЭСМ|БЭСМ|Сетунь|Брусенцов|\bЭВМ\b|ОГАС|Эльбрус|Буран|«Энергия»|Восход\b|Восток\b|Союз\b|Салют|\bМир\b|Луноход|Венер|Спутник|\bН-1\b|Р-7|Туполев|Ильюшин|Микоян|Курчатов|Харитон|Зворыкин|Шухов|Ползунов|Кулибин|Яблочков|Лодыгин|Байконур|Звёздн\w* городок|космическ\w* программ|Космический век|советск\w* (космос|ракет|ЭВМ|компьютер|инженер|наук|конструктор|авиа|учёные|ученые)|академик|главн\w* конструктор/i);
const HERITAGE_SPACE = rx(/космо|ракет|Королёв|Королев|Гагарин|спутник|\bлун|Венер|Союз|Восток|Восход|Буран|\bМир\b|Салют|Байконур|Челомей|Глушко|Циолковск|орбит|Терешкова|Леонов|Звёздн|Цандер|Янгель|Келдыш|«Энергия»|\bН-1\b|Р-7/i);
// Hardcore gate: drop beginner/school/exam-prep, politics, broadcasts, shorts, clickbait.
const BEGINNER = rx(/лекция\s*№?\s*1(?![0-9])|с нуля|для начинающих|начинающ|\bоснов[аыуе]\b|основы\b|\bурок\b|введение в|для чайников|новичк|школьн|домашн\w* задани|разбор задач|ЕГЭ|ЕНТ\b|ОГЭ|олимпиад|подготовк\w* к |вводная лекция|лекция\s*1\b|lecture\s*1\b|для детей|детям|базов\w* курс|курс молодого|ликбез|азы\b|с чего начать|собеседовани/i);
const EXCLUDE_TITLE = rx(/трансляци|Греф|Мишустин|чиновник|МНЕ СЕГОДНЯ|перешел на темную|Путин|президент|референдум|ДНР|ЛНР|\bСВО\b|выбор[ыов]|политик|Госдум|правительств|Чрезвычайн\w* Комитет|тестов\w* стрим|\bshorts?\b|#shorts|трейлер|анонс|розыгрыш|реклама|прямой эфир|стрим\b|запись трансляции|интервью с кандидат|поступлени|как поступить|подкаст #|выпуск №|пресс-конференц|предполётн|экспертный комментарий|космическая афиша|главное за неделю|разбор полётов|дайджест|новости|образовани|Кравцов|Мединск|Рособрнадзор|Минпросвещ|враг|Оруэлл|покаяни|обращени|Спицын|арест|Победы|Разговоры о важном|друзьям|поздравлен|Священная война|Кумач|песни|стихи|junior|джуни|экскурси|обзор на |обзор новой|people tech|\bUX\b|дизайн|рекрутер|соискател|ретро|офис|гуляем|управление (it-)?проект|бакалавриат|а что дальше|запах|обоняни|депресс|лечат|компьютерные игры|расследовани|Каневск|ответственност|Русский музей|животн|зарплат|вакансии|уходит из|моя история|кликбейт|спонсор|подписчик|ответы на вопросы|q&a|класс[еау]?(?![а-яё])|кенгуру|межнар|поздравительн|новогодн|учител/i);
const CLICKBAIT = rx(/шок|сенсаци|тайн\w* правительств|заговор|рептилоид|нибиру|плоск\w* земл|вас обманывают|скрывают от вас|гороскоп|эзотерик|астролог|ТОП[ -]?\d+|экстрасенс|мистик|не были на луне|американцы не|нло|инопланетян|запрещ/i);
const HUMANITIES = rx(/философи|психолог|религи|атеизм|литератур|искусствовед|театр|кинокритик|мифолог|лингвист|биотехнолог|биолог|генетик|медицин|мозг|вирус|здоров|пищ|секс|смерт|рожден|язык[иов]|общество|социолог|экономик|soft skills|карьер|выгорани|менеджмент|лидерств|мотивац|тимлид|найм|воспитай|обезьян|ментор|стартап/i);
const titleReject = (t) => BEGINNER.test(t) ? 'beginner/school/exam title' : EXCLUDE_TITLE.test(t) ? 'politics/broadcast/promo title' : CLICKBAIT.test(t) ? 'clickbait title' : HUMANITIES.test(t) ? 'humanities title' : null;

// ---------- 3. videos ----------
const vCache = rd('videos.json', {});
const isoDur = (s) => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(s || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };
async function fetchVideos(ids) {
  const need = [...new Set(ids)].filter(i => !(i in vCache));
  for (let i = 0; i < need.length; i += 50) {
    const b = need.slice(i, i + 50);
    const j = await api('videos', { part: 'snippet,contentDetails,statistics,status', id: b.join(','), maxResults: 50 });
    if (j.error) break;
    const got = new Map((j.items || []).map(v => [v.id, v]));
    for (const id of b) {
      const v = got.get(id);
      if (!v) { vCache[id] = null; continue; }
      const rr = v.contentDetails.regionRestriction || null;
      vCache[id] = {
        t: v.snippet.title, ch: v.snippet.channelTitle, cid: v.snippet.channelId, pub: v.snippet.publishedAt,
        dur: isoDur(v.contentDetails.duration), v: +v.statistics.viewCount || 0, l: v.statistics.likeCount == null ? null : +v.statistics.likeCount,
        c: v.statistics.commentCount == null ? null : +v.statistics.commentCount,
        emb: !!v.status.embeddable, priv: v.status.privacyStatus, kids: !!v.status.madeForKids,
        rr: rr ? { a: rr.allowed || null, b: rr.blocked || null } : null,
        lang: v.snippet.defaultAudioLanguage || v.snippet.defaultLanguage || null, live: v.snippet.liveBroadcastContent,
        desc: (v.snippet.description || '').slice(0, 700),
      };
    }
    wr('videos.json', vCache);
  }
}
const ruBlocked = (rr) => !!rr && ((rr.b && rr.b.includes('RU')) || (rr.a && !rr.a.includes('RU')));
const CYR = /[А-Яа-яЁё]/;

function score(v) {
  const views = Math.max(v.v, 1), likes = v.l ?? 0, com = v.c ?? 0;
  const likeRate = Math.min(100 * likes / views, 8);
  const ageY = (ASOF - new Date(v.pub)) / (365.25 * 86400000);
  const recency = Math.max(0, 0.5 * (1 - ageY / 6));
  return Math.round((Math.log10(views) + 0.4 * likeRate + 0.7 * Math.log10(com + 1) + recency) * 1000) / 1000;
}

// ---------- summary ----------
function summarize(desc, title) {
  const lines = (desc || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).filter(l =>
    !/\*{3,}|^(ссылки|лектор|о лекторе|о спикере|о докладчике|об авторе|спикер|докладчик|команда|продюсер|режисс|съ[её]мка|монтаж|подробнее|таймкод|спасибо|ведущ|гост[ьи]|оператор)/i.test(l) &&
    !/https?:\/\/|www\.|t\.me|@\w+|^\s*#|\b\d{1,2}:\d{2}\b|подпис|patreon|boosty|донат|реклам|telegram|телеграм|вконтакте|instagram|поддерж|©|плейлист|промокод|скидк|купи|заказ|билет|регистрац|курс\b|канал/i.test(l));
  let text = lines.join(' ').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}️]/gu, '').replace(/(^|\s)[—–-]+(?=\s|$)/g, ' ').replace(/#\S+/g, '').replace(/\s+/g, ' ').trim();
  text = text.replace(/^[^А-Яа-яЁёA-Za-z0-9«"]+/, '');
  const T = title.replace(/\s+/g, ' ').trim();
  const cyr = (text.match(/[А-Яа-яЁё]/g) || []).length;
  if (text.length < 40 || cyr < text.replace(/\s/g, '').length * 0.5) return T;
  const sents = text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || [text];
  let out = '';
  for (const s of sents) { if ((out + s).length > 300) break; out += s; if (out.split(/[.!?]/).length > 2) break; }
  out = (out || text.slice(0, 280)).trim();
  return out.length >= 30 ? out : T;
}

// ---------- comments ----------
const cmCache = rd('comments.json', {});
function cleanComment(t) {
  const x = (t || '').replace(/\s+/g, ' ').trim();
  if (x.length < 15) return null;
  if (x.replace(/https?:\/\/\S+/g, '').trim().length < 15) return null;
  if (/https?:\/\/|t\.me|подпиш|розыгрыш|заработ|казино|ставк|инвест|whatsapp|telegram|@\w{4,}/i.test(x)) return null;
  if (!CYR.test(x)) return null;
  return x.length > 400 ? x.slice(0, 399).trimEnd() + '…' : x;
}
async function fetchComments(id) {
  if (id in cmCache) return cmCache[id];
  const j = await api('commentThreads', { part: 'snippet', videoId: id, order: 'relevance', maxResults: 5, textFormat: 'plainText' });
  if (j.error && ['unit-cap', 'offline', 'quotaExceeded'].includes(j.error)) return [];
  const out = [];
  for (const it of j.items || []) {
    const s = it.snippet.topLevelComment.snippet; const t = cleanComment(s.textDisplay);
    if (t && out.length < 3) out.push({ author: s.authorDisplayName, text: t, likeCount: s.likeCount || 0, publishedAt: s.publishedAt });
  }
  cmCache[id] = out; wr('comments.json', cmCache);
  return out;
}

// ---------- exclusion set ----------
// Candidate stage skips ids already used as planned Russian-dub swaps. Catalog collisions are checked after selection.
const cards = JSON.parse(fs.readFileSync(path.join(REPO, 'src/data/generated/hackertube/cards.json'), 'utf8'));
const cardIds = new Set(cards.map(c => c.id));
function loadSwapIds() {
  const { swaps } = JSON.parse(fs.readFileSync(path.join(REPO, 'data/ru-swaps.json'), 'utf8'));
  return new Set(swaps.map((swap) => swap.ruVideoId));
}
// ---------- main ----------
await resolveChannels();
const ex = loadSwapIds();
const rejects = {}; const rej = (r) => { rejects[r] = (rejects[r] || 0) + 1; };
const unresolved = [];
const sources = []; // {key, name, info, kind, why, theme, cap, subjectRule, ...}
for (const c of CFG.channels) {
  const info = chCache[c.ref];
  if (!info) { unresolved.push(c.ref + (c.optional ? ' (optional)' : '')); continue; }
  sources.push({ ...c, key: c.ref, info });
}
const seedSrc = { key: 'seed', info: { id: 'seed', title: 'Hand-picked videos (found via web search, uploader varies)' }, kind: 'original', theme: 'ru-heritage', minViews: 2000, cap: 40, why: 'Seed list: Soviet/Russian space, computing and engineering history lectures and documentaries (verify uploader)' };
const seedSrcW = { ...seedSrc, theme: 'space-history', why: 'Seed list: world space history and milestones (Apollo, Shuttle, Hubble, JWST, EHT, LIGO, Rosetta, Cassini and others)' };
const vdInfo = chCache['id:' + CFG.vertDider.channelId];
const cand = [];
const sourceStats = new Map();

function considerVideo(src, id, meta) {
  const v = vCache[id]; if (!v) { rej('video unavailable'); return; }
  if (v.priv !== 'public') { rej('not public'); return; }
  if (!v.emb) { rej('not embeddable'); return; }
  if (v.kids) { rej('madeForKids'); return; }
  if (v.live !== 'none') { rej('live/upcoming'); return; }
  if (ruBlocked(v.rr)) { rej('RU region block'); return; }
  const minDur = src.minDuration ?? 240;
  if (v.dur < minDur || v.dur > 4 * 3600) { rej('duration out of range'); return; }
  if (!CYR.test(v.t)) { rej('title not Russian'); return; }
  if (!meta.vd && (v.lang ? !v.lang.toLowerCase().startsWith('ru') : false)) { rej('language not ru'); return; }
  if (!meta.seed && v.cid !== (meta.vd ? CFG.vertDider.channelId : src.info.id)) { rej('other channel'); return; }
  let subject = meta.subject;
  const text = v.t + ' ' + v.t + ' ' + v.desc.slice(0, 200);
  let flag = meta.flag || null;
  if (subject === 'auto') { subject = routeSubject(text, meta.fallback); if (!subject) { rej('no subject match'); return; } if (subject === meta.fallback && !RX[subject].test(text)) flag = (flag ? flag + '; ' : '') + 'subject by fallback'; }
  if (subject === 'heritage') subject = HERITAGE_SPACE.test(v.t + ' ' + v.desc.slice(0, 200)) ? 'space' : 'engineering';
  const floor = meta.minViews ?? src.minViews ?? CFG.minViews[subject];
  if (v.v < floor) { rej('below view floor'); return; }
  cand.push({ id, src, subject, v, score: score(v), theme: src.theme || null, flag, playlist: meta.playlist || null });
}

for (const src of sources) {
  const items = await fetchPlaylist(src.info.uploads, src.maxPages || 10);
  const keep = [];
  for (const [id, title] of items) {
    if (ex.has(id)) { rej('already in catalog/C swaps'); continue; }
    if (title === 'Private video' || title === 'Deleted video') { rej('private/deleted'); continue; }
    const tr = titleReject(title); if (tr) { rej(tr); continue; }
    if (src.subject === 'auto' && !routeSubject(title, src.fallback)) { rej('no subject match'); continue; }
    if (src.require && !new RegExp(src.require, 'i').test(title)) { rej('channel keyword requirement'); continue; }
    if (src.theme === 'ru-heritage' && !HERITAGE_TITLE.test(title)) { rej('channel keyword requirement'); continue; }
    keep.push(id);
  }
  await fetchVideos(keep);
  sourceStats.set(src.key, { listed: items.length, prefiltered: keep.length });
  for (const id of keep) considerVideo(src, id, { subject: src.subject, fallback: src.fallback });
}

// Seed videos (explicit ids, videos.list only)
{
  const ids = (CFG.seedVideos || []).filter(id => !ex.has(id));
  await fetchVideos(ids);
  const idsW = (CFG.seedVideosWorld || []).filter(id => !ex.has(id) && !ids.includes(id));
  await fetchVideos(idsW);
  sourceStats.set('seed', { listed: ids.length + idsW.length, prefiltered: ids.length + idsW.length });
  for (const id of ids) { const v = vCache[id]; const tr = v && titleReject(v.t); if (tr) { rej(tr); continue; } considerVideo(seedSrc, id, { seed: true, subject: 'heritage', flag: 'seed video: verify uploader and quality' }); }
  // World space history seeds: subject is always space, theme space-history
  for (const id of idsW) { const v = vCache[id]; const tr = v && titleReject(v.t); if (tr) { rej(tr); continue; } considerVideo(seedSrcW, id, { seed: true, subject: 'space', flag: 'seed video: verify uploader and quality' }); }
}
// Vert Dider: topical playlists only
const vdSrc = { key: 'vd', info: vdInfo, kind: 'dub', minDuration: CFG.vertDider.minDuration, minViews: CFG.vertDider.minViews, why: 'Vert Dider topical playlists (Russian dubs of science videos)', cap: CFG.vertDider.cap };
const vdPlaylists = vdInfo ? await fetchChannelPlaylists(CFG.vertDider.channelId) : [];
const vdSeen = new Set(); const vdUsed = [];
for (const rule of CFG.vertDider.playlists) {
  const pl = vdPlaylists.find(p => new RegExp(rule.match).test(p[1]));
  if (!pl) { unresolved.push('VD playlist ' + rule.match); continue; }
  const items = await fetchPlaylist(pl[0], 12);
  const keep = [];
  for (const [id, title] of items) {
    if (vdSeen.has(id)) continue;
    if (ex.has(id)) { rej('already in catalog/C swaps'); continue; }
    if (title === 'Private video' || title === 'Deleted video') { rej('private/deleted'); continue; }
    const tr = titleReject(title); if (tr) { rej(tr); continue; }
    vdSeen.add(id); keep.push(id);
  }
  await fetchVideos(keep);
  vdUsed.push({ playlist: pl[1], listed: items.length, taken: keep.length, subject: rule.subject });
  for (const id of keep) considerVideo(vdSrc, id, { vd: true, subject: rule.subject, fallback: rule.fallback, playlist: pl[1], flag: rule.flag });
}
sourceStats.set('vd', { listed: vdUsed.reduce((a, b) => a + b.listed, 0), prefiltered: vdSeen.size });

// dedupe by channel + normalized title and by id
const seenT = new Set(); const seenId = new Set(); const uniq = [];
for (const x of cand.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1))) {
  if (seenId.has(x.id)) continue;
  const k = x.v.cid + '|' + x.v.t.toLowerCase().replace(/[^а-яa-z0-9]+/g, ' ').trim();
  if (seenT.has(k)) { rej('duplicate title'); continue; }
  seenT.add(k); seenId.add(x.id); uniq.push(x);
}

// ---------- review gate (labels written by hand in reviews.json; reapplied deterministically) ----------
const reviews = (() => { try { return JSON.parse(fs.readFileSync(path.join(REPO, 'data/ru-curated-reviews.json'), 'utf8')); } catch { return {}; } })();
const reviewOk = (r) => r && (r.level === 'hardcore' || r.level === 'intermediate') && r.fit === 'on-topic';

// ---------- selection: no quotas and no caps; every reviewed-OK candidate is taken ----------
const selected = uniq.filter(x => reviewOk(reviews[x.id]));
const unreviewedPool = uniq.filter(x => !reviews[x.id]).length;

for (const x of selected) x.comments = await fetchComments(x.id);

// ---------- score mapping (ytScore -> HackerTube scale, percentile within subject) ----------
const hnScores = (cat) => cards.filter(c => !c.source && c.categoryIds.includes(cat)).map(c => c.score).sort((a, b) => a - b);
const refCat = { math: 'science', physics: 'science', space: 'space', engineering: 'engineering' };
const quantile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(p * (sorted.length - 1))))];
const round05 = (x) => Math.round(x * 2) / 2;
const mapped = new Map();
for (const sj of SUBJECTS) {
  const grp = selected.filter(x => x.subject === sj).sort((a, b) => a.score - b.score || (a.id < b.id ? -1 : 1));
  const ref = hnScores(refCat[sj]);
  grp.forEach((x, i) => mapped.set(x.id, round05(quantile(ref, grp.length > 1 ? i / (grp.length - 1) : 0.5))));
}

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const excludedCollisions = [];
const videos = [];
for (const x of selected) {
  if (cardIds.has(x.id)) { excludedCollisions.push(x.id); continue; }
  const comments = (x.comments || []).slice(0, 3).map(c => ({ author: c.author, text: c.text.trim().slice(0, 600), likeCount: c.likeCount }));
  videos.push({
    id: x.id, title: x.v.t.trim(), channel: x.v.ch, channelId: x.v.cid, channelUrl: `https://www.youtube.com/channel/${x.v.cid}`,
    categoryIds: x.subject === 'engineering' ? ['engineering'] : x.subject === 'space' ? ['space', 'science'] : ['science'],
    subject: x.subject, kind: x.src.kind, summary: summarize(x.v.desc, x.v.t).trim() || x.v.t.trim(), durationSeconds: x.v.dur, publishedAt: x.v.pub,
    viewCount: x.v.v, likeCount: x.v.l, commentCount: x.v.c, ytScore: x.score, score: mapped.get(x.id), topComments: comments,
  });
}
videos.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

const scoreMapping = 'The site ranks with -log(U)/(1+log1p(score)) where score is the HackerTube quality score. ytScore is the YouTube-based curation score (log10(views) + 0.4 * min(100*likes/views, 8) + 0.7 * log10(comments+1) + recency). score maps ytScore onto the HackerTube scale by percentile within each subject: videos are ranked by ytScore (ties by id), the percentile p in [0,1] is taken, and the video gets the score at the same percentile of the score distribution of original HackerTube cards (cards without a source field) in the matching category (math and physics -> science, space -> space, engineering -> engineering), rounded to a multiple of 0.5.';
fs.writeFileSync(path.join(REPO, 'data/ru-curated.json'), JSON.stringify({ version: 1, generatedBy: 'scripts/catalog-ru-curated.mjs', scoreMapping, excludedCollisions, videos }, null, 2) + '\n');

// ---------- validation ----------
const errs = [];
const idset = new Set();
for (const o of videos) {
  if (!YT_ID.test(o.id)) errs.push('bad id ' + o.id);
  if (idset.has(o.id)) errs.push('duplicate ' + o.id);
  idset.add(o.id);
  const v = vCache[o.id];
  if (!v?.emb) errs.push('not embeddable ' + o.id);
  if (v?.priv !== 'public') errs.push('not public ' + o.id);
  if (ruBlocked(v?.rr)) errs.push('RU blocked ' + o.id);
  if (v?.kids) errs.push('madeForKids ' + o.id);
  if (!o.title) errs.push('empty title ' + o.id);
  if (!o.summary) errs.push('empty summary ' + o.id);
  if (o.topComments.some(c => c.text.length > 600)) errs.push('long comment ' + o.id);
  if (titleReject(o.title)) errs.push('hardcore gate violated ' + o.id);
  if (!reviewOk(reviews[o.id])) errs.push('missing or failing review ' + o.id);
  if (o.categoryIds.includes('space') && !o.categoryIds.includes('science')) errs.push('space without science ' + o.id);
}
if (units.n - units.base > CFG.unitBudget) errs.push('unit budget exceeded');

// ---------- summary ----------
const med = (a) => a.length ? a[Math.floor((a.length - 1) / 2)] : NaN;
const per = Object.fromEntries(SUBJECTS.map(s => [s, videos.filter(o => o.subject === s).length]));
console.log('subjects', JSON.stringify(per), 'total', videos.length, 'dubs', videos.filter(o => o.kind === 'dub').length);
console.log('summary fell back to title', videos.filter(o => o.summary === o.title).length);
console.log('excludedCollisions', excludedCollisions.length ? excludedCollisions.join(', ') : 'none');
for (const sj of SUBJECTS) {
  const m = videos.filter(o => o.subject === sj).map(o => o.score).sort((a, b) => a - b);
  console.log(`score ${sj}: mapped min ${m[0]} median ${med(m)} max ${m[m.length - 1]} | HackerTube(${refCat[sj]}) median ${med(hnScores(refCat[sj]))}`);
}
console.log('units this run', units.n - startUnits, 'all-time', units.n, capped ? `CAPPED, skipped calls ${missedCalls}` : '');
console.log('qualified candidates', uniq.length, 'unreviewed pool', unreviewedPool, 'unresolved', unresolved.join(', ') || 'none');
console.log(errs.length ? 'VALIDATION FAILED:\n' + errs.join('\n') : 'VALIDATION OK');
process.exit(errs.length ? 1 : 0);
