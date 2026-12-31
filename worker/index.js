/**
 * SPORT ARENA — 24/7 Autonomous Cloudflare Worker Updater & API
 * - Serves /api/events.json, /api/news.json, /api/videos.json, /api/status
 * - Runs Cron Trigger every 10 minutes (rotating events -> news -> videos),
 *   so every category refreshes automatically every 30 minutes 24/7
 *   well within Cloudflare Workers Free Plan (<= 22 subrequests per run).
 * - Uses KV (env.SPORT_KV) when bound, Edge Cache (caches.default) otherwise,
 *   and always falls back safely to static ./data/*.json via env.ASSETS.
 */

const CACHE_TTL_SEC = 1800; // 30 minutes
const STALE_MAX_SEC = 86400; // 24 hours stale-while-revalidate
const CACHE_ORIGIN = "https://sport-arena-cache.internal/v1";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; SportArenaWorker/2.0)",
  Accept: "application/json, application/xml, text/xml",
};

const SOCCER_LEAGUES = [
  { code: "eng.1", name: "Premier League" },
  { code: "esp.1", name: "La Liga" },
  { code: "ita.1", name: "Serie A" },
  { code: "ger.1", name: "Bundesliga" },
  { code: "fra.1", name: "Ligue 1" },
  { code: "uefa.champions", name: "Champions League" },
];

const NEWS_RSS_FEEDS = [
  { sport: "Futbol", source: "Sports.uz", url: "https://sports.uz/rss", nativeUzCyrillic: true },
  { sport: "Futbol", source: "Championat.com", url: "https://www.championat.com/rss/news/football/" },
  { sport: "Boks", source: "Championat.com", url: "https://www.championat.com/rss/news/boxing/" },
  { sport: "Boks", source: "Sky Sports Boxing", url: "https://www.skysports.com/rss/12183" },
  { sport: "Boks", source: "World Boxing News", url: "https://www.worldboxingnews.net/feed/" },
  { sport: "MMA", source: "Bloody Elbow", url: "https://bloodyelbow.com/feed/" },
  { sport: "MMA", source: "LowKick MMA", url: "https://www.lowkickmma.com/feed/" },
  { sport: "Futbol", source: "BBC Sport Football", url: "https://feeds.bbci.co.uk/sport/football/rss.xml" },
  { sport: "Futbol", source: "Sky Sports Football", url: "https://www.skysports.com/rss/12040" },
  { sport: "Futbol", source: "FourFourTwo", url: "https://www.fourfourtwo.com/feeds/all" },
];

// 23 high-volume active YouTube channels split into 2 rotating batches
// to stay well within Cloudflare Workers Free-tier 50 subrequests/run!
const YOUTUBE_BATCH_A = [
  // Futbol (6)
  { sport: "Futbol", channel: "Setanta Premier League", id: "UCBFe_1BsDBtUhf1vkp0z5Bg", tag: "Sharh" },
  { sport: "Futbol", channel: "Setanta Uzbekistan", id: "UCyADT4010l-6GjGLAM1azbw", tag: "Setanta UZ" },
  { sport: "Futbol", channel: "CBS Sports Golazo", id: "UCET00YnetHT7tOpu12v8jxg", tag: "Golazo" },
  { sport: "Futbol", channel: "Sky Sports Football", id: "UCZ7wY7MRDSygp63HIEfdQZA", tag: "Sky" },
  { sport: "Futbol", channel: "Bundesliga", id: "UC6UL29enLNe4mqwTfAyeNuw", tag: "Bundesliga" },
  { sport: "Futbol", channel: "talkSPORT", id: "UCWw6scNyopJ0yjMu1SyOEyw", tag: "talkSPORT" },
  // UFC (3)
  { sport: "UFC", channel: "UFC Official", id: "UCvgfXK4nTYKudb0rFR6noLA", tag: "UFC" },
  { sport: "UFC", channel: "UFC Eurasia", id: "UCU8bQExxd38i-mnn-GLOtfA", tag: "UFC Eurasia" },
  { sport: "UFC", channel: "ESPN MMA", id: "UCO4AcsPKEkIqDmbeiZLfd1A", tag: "ESPN" },
  // Boks (2)
  { sport: "Boks", channel: "DAZN Boxing", id: "UCurvRE5fGcdUgCYWgh-BDsg", tag: "DAZN" },
  { sport: "Boks", channel: "Matchroom Boxing", id: "UC7LReVje9aPB4B6XAsXX8WQ", tag: "Matchroom" },
  // MMA (1)
  { sport: "MMA", channel: "ONE Championship", id: "UCiormkBf3jm6mfb7k0yPbKA", tag: "ONE" },
];

const YOUTUBE_BATCH_B = [
  // Futbol (2)
  { sport: "Futbol", channel: "ESPN FC", id: "UC6c1z7bA__85CIWZ_jpCK-Q", tag: "ESPN FC" },
  { sport: "Futbol", channel: "Goal", id: "UCjVd6vTuoAYLFYvX5TSK1aA", tag: "Goal" },
  // Boks (4 — very high daily upload volume!)
  { sport: "Boks", channel: "iFL TV", id: "UCdl_gZZR6BtKi45eHFGAduw", tag: "iFL TV" },
  { sport: "Boks", channel: "Boxing Social", id: "UCZEOvoFUl6pkx7rts8KKkhw", tag: "Boks" },
  { sport: "Boks", channel: "FightHype", id: "UCmxZw7N4Jyljr1RbSs4Ymaw", tag: "FightHype" },
  { sport: "Boks", channel: "Sky Sports Boxing", id: "UC_JQGBtA7P0RwkRxd7xpJcA", tag: "Sky Boks" },
  // UFC (2 — daily interviews & fight buzz!)
  { sport: "UFC", channel: "Full Send MMA", id: "UCTvuMRhyrTVgbEdLyymZq8g", tag: "Intervyu" },
  { sport: "UFC", channel: "The Mac Life", id: "UC789h3eqw0H1HqGmIsI26OA", tag: "Mac Life" },
  // MMA (3)
  { sport: "MMA", channel: "Ariel Helwani", id: "UCVOdVp54jLrFhRUm4S29HeA", tag: "Helwani" },
  { sport: "MMA", channel: "Bellator MMA", id: "UCnkMTsKYqhHm6l6GQzg4szg", tag: "Bellator" },
  { sport: "MMA", channel: "PFL MMA", id: "UCPrONRG9hO1f-OrxW-WH-xg", tag: "PFL" },
];

const YOUTUBE_FEEDS = [...YOUTUBE_BATCH_A, ...YOUTUBE_BATCH_B];

const WEIGHT_MAP = [
  [/women'?s\s+strawweight/i, "Ayollar minimal vazni"],
  [/women'?s\s+flyweight/i, "Ayollar eng yengil vazni"],
  [/women'?s\s+bantamweight/i, "Ayollar yengil (bantam) vazni"],
  [/super\s+heavyweight/i, "Super og'ir vazn"],
  [/light\s+heavyweight/i, "Yarim og'ir vazn"],
  [/cruiserweight/i, "Kreyser vazn"],
  [/super\s+middleweight/i, "Super o'rta vazn"],
  [/super\s+welterweight/i, "Super yarim o'rta vazn"],
  [/super\s+lightweight/i, "Super yengil vazn"],
  [/super\s+featherweight/i, "Super yarim yengil vazn"],
  [/flyweight/i, "Eng yengil vazn"],
  [/bantamweight/i, "Yengil (bantam) vazn"],
  [/featherweight/i, "Yarim yengil vazn"],
  [/lightweight/i, "Yengil vazn"],
  [/welterweight/i, "Yarim o'rta vazn"],
  [/middleweight/i, "O'rta vazn"],
  [/heavyweight/i, "Og'ir vazn"],
];

const CYR_TO_LAT = {
  А: "A", Б: "B", В: "V", Г: "G", Д: "D", Е: "E", Ё: "Yo", Ж: "J", З: "Z", И: "I", Й: "Y",
  К: "K", Л: "L", М: "M", Н: "N", О: "O", П: "P", Р: "R", С: "S", Т: "T", У: "U", Ф: "F",
  Х: "X", Ц: "Ts", Ч: "Ch", Ш: "Sh", Щ: "Sh", Ъ: "'", Ы: "I", Ь: "", Э: "E", Ю: "Yu", Я: "Ya",
  Ў: "O'", Қ: "Q", Ғ: "G'", Ҳ: "H",
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y",
  к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "x", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ъ: "'", ы: "i", ь: "", э: "e", ю: "yu", я: "ya",
  ў: "o'", қ: "q", ғ: "g'", ҳ: "h",
};

const FALLBACK_COLORS = [
  "#1e4fa3", "#0284c7", "#0f766e", "#1d4ed8", "#0369a1",
  "#4338ca", "#15803d", "#a61c2b", "#7a2c4f", "#b45309",
];

function logEvent(level, event, data = {}) {
  const payload = JSON.stringify({ level, event, ts: new Date().toISOString(), ...data });
  if (level === "error") console.error(payload);
  else console.log(payload);
}

function normName(str = "") {
  return String(str)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();
}

function decodeEntities(str = "") {
  return String(str)
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function translitUzCyrToLat(str = "") {
  return String(str || "")
    .replace(/([А-Яа-яЎўҚқҒғҲҳЁё])Е|(?<=\s|^)Е/g, (_, prev) => (prev ? `${CYR_TO_LAT[prev] || prev}e` : "Ye"))
    .replace(/(?<=\s|^)е/g, "ye")
    .replace(/[А-Яа-яЎўҚқҒғҲҳЁё]/g, (ch) => CYR_TO_LAT[ch] ?? ch)
    .replace(/«|»/g, '"');
}

function colorFromName(name = "") {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

function normalizeColor(hex, fallbackName) {
  if (!hex || typeof hex !== "string") return colorFromName(fallbackName);
  const clean = hex.replace(/^#/, "").trim();
  return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean}` : colorFromName(fallbackName);
}

function shortCode(team = {}) {
  const abbr = (team.abbreviation || "").trim().toUpperCase();
  if (abbr && abbr.length >= 2 && abbr.length <= 3) return abbr.slice(0, 2);
  const words = (team.shortDisplayName || team.displayName || "FC").split(/\s+/);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (words[0] || "FC").slice(0, 2).toUpperCase();
}

function translateWeightClass(raw = "") {
  for (const [rx, uz] of WEIGHT_MAP) {
    if (rx.test(raw)) return uz;
  }
  return String(raw || "").trim();
}

function cleanLeagueFromEvent(evName = "", fallback = "Turnir") {
  const s = String(evName || "").trim();
  const num = s.match(/UFC\s+\d+/i);
  if (num) return num[0].toUpperCase();
  if (/fight\s+night/i.test(s)) return "UFC Fight Night";
  if (/pfl/i.test(s)) return "PFL MMA";
  return s.split(":")[0].trim().slice(0, 26) || fallback;
}

function parseViewsCount(str = "") {
  const s = String(str || "").toUpperCase().trim();
  const num = parseFloat(s.replace(/[^0-9.]/g, "")) || 0;
  if (s.includes("M")) return num * 1000000;
  if (s.includes("K")) return num * 1000;
  return num;
}

function formatViewsUz(count) {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

function cleanPromoText(str = "") {
  return String(str || "")
    .replace(/\s*(?:забирай|получи|получите|используй|по промокоду|с промокодом|promo-kodi|promokod|@betboom|betboom|fonbet|winline|1xbet|mostbet|parimatch|фрибет|bepul garov)[\s\S]*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function videoDedupKey(title = "") {
  return String(title || "")
    .toLowerCase()
    .replace(/["'«»“”`‘’ʼʻ]/g, "")
    .replace(/\b(oyin|o yin|sharhi|sharh|umumiy|korinish|ko rinish|highlights|highlight|review|recap|обзор|огляд|матч|vs|v)\b/g, " ")
    .replace(/[^a-z0-9а-яёўқғҳ]+/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 56);
}

function classifySport(title = "", summary = "", category = "", defaultSport = "Futbol") {
  const hay = `${category} ${title} ${summary}`.toLowerCase();
  if (/\bufc\b|дана уайт|dana white|махачев|топурия|чимаев|перейра|хабиб|octagon|raf 17/.test(hay)) return "UFC";
  if (/\bmma\b|\bpfl\b|\bone championship\b|bellator|aca\b|царукян|рузибоев/.test(hay)) return "MMA";
  if (/бокс|boks|boxing|усик|usyk|фьюри|джошуа|альварес|канело|бенавидес|жалолов|мадримов|ахмадалиев|нокаут|wba|wbo|wbc|ibf/.test(hay)) return "Boks";
  if (/футбол|futbol|football|soccer|лига|апл|реал|барсел|арсенал|ливерпуль|челси|манчестер|ювентус|интер|милан|бавар|псж|месси|роналду/.test(hay)) return "Futbol";
  return defaultSport;
}

function parseFightResult(rawText = "", nameA = "", nameB = "") {
  const raw = String(rawText || "").trim();
  if (!raw || /^final$/i.test(raw) || /^full\s*time$/i.test(raw)) {
    return { winner: null, method: "Yakunlandi", details: "" };
  }
  const first = raw.split(/(?<=[.!?])\s+/)[0] || raw;
  const low = first.toLowerCase();
  let winner = null;
  const verbMatch = first.match(/\b(defeated|def\.?|beat|knocked out|stopped|submitted|outpointed)\b/i);
  if (verbMatch) {
    const before = normName(first.slice(0, verbMatch.index));
    const nA = normName(nameA);
    const nB = normName(nameB);
    const lastA = nA.split(/\s+/).pop() || "";
    const lastB = nB.split(/\s+/).pop() || "";
    if (nA && (before.includes(nA) || (lastA.length > 2 && before.includes(lastA)))) winner = "A";
    else if (nB && (before.includes(nB) || (lastB.length > 2 && before.includes(lastB)))) winner = "B";
  }
  const numM = first.match(/\b(?:round|rd|r)\s*\.?\s*(\d{1,2})\b/i);
  const wMap = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };
  const wordM = first.match(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)[\s-]*round\b/i);
  const rnd = numM ? numM[1] : wordM ? wMap[wordM[1].toLowerCase()] : null;
  const rTxt = rnd ? ` • ${rnd}-raund` : "";
  let method = "Yakunlandi";
  if (/\b(draw|durang)\b/i.test(low)) method = "Durang";
  else if (/\bno contest\b/i.test(low)) method = "No Contest";
  else if (/\btko\b|technical knockout/i.test(low)) method = `TKO${rTxt}`;
  else if (/\bko\b|knockout|knocked out/i.test(low)) method = `KO${rTxt}`;
  else if (/\bsub\b|submission|submitted/i.test(low)) method = `Sub${rTxt}`;
  else if (/unanimous decision|\bud\b/i.test(low)) method = "Qaror (UD)";
  else if (/split decision|\bsd\b/i.test(low)) method = "Qaror (SD)";
  else if (/majority decision|\bmd\b/i.test(low)) method = "Qaror (MD)";
  else if (/decision|outpointed|points/i.test(low)) method = "Ochkolar qarori";
  return { winner, method, details: raw.length > 28 ? raw : "" };
}

async function fetchJsonSafe(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextSafe(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!res.ok) return "";
    return await res.text();
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

function detectSourceLang(text = "") {
  return /[а-яё]{3,}/i.test(String(text || "")) ? "ru" : "en";
}

function stripHtmlToParagraphs(html = "") {
  if (!html) return [];
  const rawParas = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, "")
    .replace(/<footer[\s\S]*?<\/footer>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>|<\/h\d>|<\/li>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ");

  return decodeEntities(rawParas)
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) =>
      p.length >= 50 &&
      !/cookie|privacy policy|terms of (use|service)|all rights reserved|subscribe|sign up for|newsletter|all teams premier league|advertisement/i.test(p)
    );
}

/** Single-text translation with Google GTX primary + MyMemory automatic fallback */
async function translateOneToUz(text = "") {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return { text: "", provider: "none" };
  const sl = detectSourceLang(clean);

  // Tier 1: Google Translate GTX
  try {
    const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sl}&tl=uz&dt=t&q=${encodeURIComponent(clean.slice(0, 1400))}`;
    const gRes = await fetchJsonSafe(gUrl, 6500);
    const gOut = Array.isArray(gRes?.[0]) ? gRes[0].map((p) => p?.[0] || "").join("").trim() : "";
    if (gOut && gOut.toLowerCase() !== clean.toLowerCase()) {
      return { text: decodeEntities(gOut), provider: "google" };
    }
  } catch {
    // fall through to MyMemory
  }

  // Tier 2: MyMemory (reliable from Cloudflare Workers IPs for en|uz and ru|uz!)
  try {
    const mUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean.slice(0, 480))}&langpair=${sl}|uz`;
    const mRes = await fetchJsonSafe(mUrl, 6500);
    const mOut = String(mRes?.responseData?.translatedText || "").trim();
    const isErrorMsg = /MYMEMORY WARNING|INVALID TARGET|PLEASE SELECT TWO DISTINCT/i.test(mOut);
    if (mOut && !isErrorMsg && mOut.toLowerCase() !== clean.toLowerCase()) {
      return { text: decodeEntities(mOut), provider: "mymemory" };
    }
  } catch {
    // return original
  }

  return { text: clean, provider: "orig" };
}

/**
 * Batch-translate short strings into Uzbek:
 * - Splits by source language (en/ru) so Google GTX handles each batch cleanly.
 * - Uses numbered marker [[#k#]] which survives translation reliably.
 * - Falls back to MyMemory for any item left untranslated (respecting subrequest cap).
 */
async function batchTranslateToUz(texts = [], maxFallbackCalls = 8) {
  if (!texts.length) return { items: [], stats: { google: 0, mymemory: 0, orig: 0 } };
  const out = [...texts];
  const translatedFlags = new Array(texts.length).fill(false);
  const stats = { google: 0, mymemory: 0, orig: 0 };

  const groups = { en: [], ru: [] };
  texts.forEach((raw, idx) => {
    const clean = String(raw || "").replace(/\s+/g, " ").trim();
    if (!clean) {
      translatedFlags[idx] = true;
      return;
    }
    const lang = detectSourceLang(clean);
    groups[lang].push({ idx, text: clean });
  });

  for (const [lang, entries] of Object.entries(groups)) {
    const chunkSize = 8;
    for (let i = 0; i < entries.length; i += chunkSize) {
      const chunk = entries.slice(i, i + chunkSize);
      const joined = chunk.map((e, k) => `[[#${k}#]] ${e.text}`).join("\n");
      const gUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${lang}&tl=uz&dt=t&q=${encodeURIComponent(joined.slice(0, 3600))}`;
      const gRes = await fetchJsonSafe(gUrl, 8000);
      const merged = Array.isArray(gRes?.[0]) ? gRes[0].map((p) => p?.[0] || "").join("") : "";
      if (merged) {
        for (let k = 0; k < chunk.length; k += 1) {
          const rx = new RegExp(`\\[\\[#\\s*${k}\\s*#\\]\\]\\s*([\\s\\S]*?)(?=\\[\\[#\\s*\\d+\\s*#\\]\\]|$)`);
          const m = merged.match(rx);
          const candidate = m ? decodeEntities(m[1].trim()) : "";
          if (candidate && candidate.toLowerCase() !== chunk[k].text.toLowerCase()) {
            out[chunk[k].idx] = candidate;
            translatedFlags[chunk[k].idx] = true;
            stats.google += 1;
          }
        }
      }
    }
  }

  // Fallback: MyMemory for any untranslated items (bounded to protect Free-tier subrequest limit)
  let fallbackUsed = 0;
  for (let idx = 0; idx < texts.length; idx += 1) {
    if (translatedFlags[idx]) continue;
    if (fallbackUsed >= maxFallbackCalls) {
      stats.orig += 1;
      continue;
    }
    fallbackUsed += 1;
    const res = await translateOneToUz(texts[idx]);
    if (res.provider === "mymemory" || res.provider === "google") {
      out[idx] = res.text;
      translatedFlags[idx] = true;
      stats[res.provider] += 1;
    } else {
      stats.orig += 1;
    }
  }

  return { items: out, stats };
}

function unwrapCdata(str = "") {
  return String(str || "").replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1").trim();
}

function getXmlTag(block = "", tag = "") {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? decodeEntities(unwrapCdata(m[1])) : "";
}

function extractRssImage(block = "") {
  return (
    decodeEntities(block.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i)?.[1] || "") ||
    decodeEntities(block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image\//i)?.[1] || "") ||
    decodeEntities(block.match(/<enclosure[^>]+type=["']image\/[^"']*["'][^>]+url=["']([^"']+)["']/i)?.[1] || "") ||
    decodeEntities(block.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i)?.[1] || "") ||
    null
  );
}

/* ---------- Storage helpers (KV optional, Edge Cache always, static fallback) ---------- */
async function readStored(key, env) {
  if (env.SPORT_KV) {
    try {
      const val = await env.SPORT_KV.get(key, "json");
      if (val) return { data: val, source: "kv" };
    } catch {
      // fall through
    }
  }
  const cacheReq = new Request(`${CACHE_ORIGIN}/${key}`);
  const hit = await caches.default.match(cacheReq);
  if (hit) {
    try {
      return { data: await hit.json(), source: "cache" };
    } catch {
      // fall through
    }
  }
  return null;
}

async function writeStored(key, data, env) {
  const body = JSON.stringify(data);
  if (env.SPORT_KV) {
    try {
      await env.SPORT_KV.put(key, body, { expirationTtl: STALE_MAX_SEC });
    } catch (err) {
      logEvent("warn", "kv_write_failed", { key, error: err?.message });
    }
  }
  const cacheReq = new Request(`${CACHE_ORIGIN}/${key}`);
  const cacheRes = new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${CACHE_TTL_SEC}`,
    },
  });
  await caches.default.put(cacheReq, cacheRes);
}

async function readStaticAsset(assetPath, env, requestOrigin) {
  try {
    const res = await env.ASSETS.fetch(new Request(`${requestOrigin}${assetPath}`));
    if (res.ok) return await res.json();
  } catch {
    // ignore
  }
  return null;
}

/* ---------- Resource 1: Live Events (Football + UFC + MMA + Boxing) ---------- */
async function refreshEvents(env, origin = "https://arena-sport-miniapp.aromik.workers.dev") {
  const manual = (await readStaticAsset("/data/manual-events.json", env, origin)) || { fights: [], football: [] };
  const staticEvents = (await readStaticAsset("/data/events.json", env, origin)) || { fights: [], football: [] };

  const soccerCalls = SOCCER_LEAGUES.map((l) =>
    fetchJsonSafe(`https://site.api.espn.com/apis/site/v2/sports/soccer/${l.code}/scoreboard?limit=25`).then((d) => ({ l, d }))
  );
  const now = new Date();
  const fmtD = (d) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  const mmaRange = `${fmtD(new Date(now.getTime() - 10 * 86400000))}-${fmtD(new Date(now.getTime() + 45 * 86400000))}`;

  const [soccerRes, ufcData, pflData, tsdbNext, tsdbPast] = await Promise.all([
    Promise.all(soccerCalls),
    fetchJsonSafe(`https://site.api.espn.com/apis/site/v2/sports/mma/ufc/scoreboard?dates=${mmaRange}&limit=15`),
    fetchJsonSafe(`https://site.api.espn.com/apis/site/v2/sports/mma/pfl/scoreboard?dates=${mmaRange}&limit=10`),
    fetchJsonSafe("https://www.thesportsdb.com/api/v1/json/123/eventsnextleague.php?id=4445"),
    fetchJsonSafe("https://www.thesportsdb.com/api/v1/json/123/eventspastleague.php?id=4445"),
  ]);

  const footballMap = new Map((staticEvents.football || []).map((m) => [m.id, m]));
  for (const { l, d } of soccerRes) {
    for (const ev of d?.events || []) {
      const comp = ev?.competitions?.[0];
      const comps = comp?.competitors || [];
      if (comps.length < 2) continue;
      const home = comps.find((c) => c.homeAway === "home") || comps[0];
      const away = comps.find((c) => c.homeAway === "away") || comps[1];
      const eventDateIso = ev.date || comp.date;
      const state = comp?.status?.type?.state;
      const eventMs = Date.parse(eventDateIso);
      const isOverdue = Number.isFinite(eventMs) && eventMs < Date.now() - 3 * 3600000;
      const status = state === "in" ? "live" : state === "post" ? "finished" : isOverdue ? "pending" : "scheduled";
      const clock = comp?.status?.displayClock || "";
      const statusText = status === "live" ? (clock ? `Jonli • ${clock}` : "Jonli") : status === "finished" ? "Tugadi" : status === "pending" ? "Natija kutilmoqda" : "";
      const scorersHome = [];
      const scorersAway = [];
      for (const det of comp?.details || []) {
        if (!det?.scoringPlay) continue;
        const lbl = `${det?.athletesInvolved?.[0]?.shortName || ""} ${det?.clock?.displayValue || ""}`.trim();
        if (!lbl) continue;
        if (String(det?.team?.id) === String(home?.team?.id)) scorersHome.push(lbl);
        else scorersAway.push(lbl);
      }
      const id = `espn-${l.code}-${ev.id}`;
      footballMap.set(id, {
        id,
        league: l.name,
        leagueCode: l.code,
        date: ev.date || comp.date,
        status,
        statusText,
        venue: [comp?.venue?.fullName, comp?.venue?.address?.city].filter(Boolean).join(", ") || l.name,
        sourceUrl: ev?.links?.[0]?.href || `https://www.espn.com/soccer/scoreboard/_/league/${l.code}`,
        home: {
          name: home?.team?.shortDisplayName || home?.team?.displayName || "Home",
          short: shortCode(home?.team),
          color: normalizeColor(home?.team?.color, home?.team?.displayName),
          logo: home?.team?.logo || null,
          score: status === "scheduled" ? null : Number(home?.score ?? 0),
        },
        away: {
          name: away?.team?.shortDisplayName || away?.team?.displayName || "Away",
          short: shortCode(away?.team),
          color: normalizeColor(away?.team?.color, away?.team?.displayName),
          logo: away?.team?.logo || null,
          score: status === "scheduled" ? null : Number(away?.score ?? 0),
        },
        scorersHome,
        scorersAway,
      });
    }
  }

  const fightsMap = new Map();
  for (const f of [...(staticEvents.fights || []), ...(manual.fights || [])]) {
    if (f?.id) fightsMap.set(f.id, f);
  }

  const parseEspnCard = (data, sportLabel, defaultLeague) => {
    for (const ev of data?.events || []) {
      const comps = [...(ev?.competitions || [])].reverse().slice(0, 4);
      for (const comp of comps) {
        const fighters = comp?.competitors || [];
        if (fighters.length < 2) continue;
        const a = fighters[0];
        const b = fighters[1];
        const nameA = a?.athlete?.displayName || a?.athlete?.shortName;
        const nameB = b?.athlete?.displayName || b?.athlete?.shortName;
        if (!nameA || !nameB) continue;
        const state = comp?.status?.type?.state || ev?.status?.type?.state;
        const status = state === "post" ? "finished" : state === "in" ? "live" : "scheduled";
        const parsedRes = status === "finished"
          ? parseFightResult(comp?.status?.result?.displayName || comp?.status?.type?.detail || "", nameA, nameB)
          : { winner: null, method: "", details: "" };
        let winner = null;
        if (status === "finished") winner = a?.winner === true ? "A" : b?.winner === true ? "B" : parsedRes.winner;
        const evName = ev?.shortName || ev?.name || defaultLeague;
        const league = cleanLeagueFromEvent(evName, defaultLeague);
        const uzWeight = translateWeightClass(comp?.type?.abbreviation || comp?.type?.text || "");
        const id = `espn-${sportLabel.toLowerCase()}-${comp.id || ev.id}`;
        const prev = fightsMap.get(id);
        fightsMap.set(id, {
          id,
          sport: sportLabel,
          league,
          eventTitle: evName,
          date: comp.date || ev.date,
          timeTba: !comp.date && !ev.date,
          timeNote: status === "finished" ? "yakunlangan jang" : "asosiy karta boshlanishi",
          status,
          winner,
          resultMethod: status === "finished" ? parsedRes.method : "",
          resultDetails: status === "finished" ? parsedRes.details : "",
          weightTitle: [league, uzWeight].filter(Boolean).join(" • "),
          venue: [comp?.venue?.fullName || ev?.competitions?.[0]?.venue?.fullName, comp?.venue?.address?.city].filter(Boolean).join(", ") || "E'lon qilinmagan",
          sourceLabel: "espn.com",
          sourceUrl: ev?.links?.[0]?.href || "https://www.espn.com/mma/",
          featured: comp === comps[0],
          fighterA: {
            name: nameA,
            record: a?.records?.[0]?.summary || prev?.fighterA?.record || "",
            photo: a?.athlete?.headshot?.href || prev?.fighterA?.photo || (a?.id ? `https://a.espncdn.com/i/headshots/mma/players/full/${a.id}.png` : null),
          },
          fighterB: {
            name: nameB,
            record: b?.records?.[0]?.summary || prev?.fighterB?.record || "",
            photo: b?.athlete?.headshot?.href || prev?.fighterB?.photo || (b?.id ? `https://a.espncdn.com/i/headshots/mma/players/full/${b.id}.png` : null),
          },
        });
      }
    }
  };

  parseEspnCard(ufcData, "UFC", "UFC");
  parseEspnCard(pflData, "MMA", "PFL");

  for (const [data, st] of [[tsdbNext, "scheduled"], [tsdbPast, "finished"]]) {
    for (const ev of (data?.events || []).slice(0, 8)) {
      const parts = String(ev.strEvent || "").split(/\s+vs\.?\s+/i);
      const fA = ev.strHomeTeam || parts[0]?.trim();
      const fB = ev.strAwayTeam || parts[1]?.trim();
      if (!fA || !fB) continue;
      const dateStr = ev.strTimestamp
        ? (ev.strTimestamp.endsWith("Z") ? ev.strTimestamp : `${ev.strTimestamp}Z`)
        : ev.dateEvent ? `${ev.dateEvent}T${ev.strTime || "20:00:00"}Z` : null;
      if (!dateStr || Number.isNaN(Date.parse(dateStr))) continue;
      const parsedRes = st === "finished" ? parseFightResult(ev.strResult || "", fA, fB) : { winner: null, method: "", details: "" };
      const id = `tsdb-boxing-${ev.idEvent}`;
      const prev = fightsMap.get(id);
      fightsMap.set(id, {
        id,
        sport: "Boks",
        league: "Professional Boks",
        eventTitle: ev.strEvent,
        date: new Date(dateStr).toISOString(),
        timeTba: !ev.strTime || ev.strTime === "00:00:00",
        timeNote: st === "finished" ? "yakunlangan jang" : "taxminiy chiqish vaqti",
        status: st,
        winner: parsedRes.winner,
        resultMethod: st === "finished" ? parsedRes.method : "",
        resultDetails: prev?.resultDetails || parsedRes.details || "",
        weightTitle: "Professional boks jangi",
        venue: [ev.strVenue, ev.strCity, ev.strCountry].filter(Boolean).join(", ") || "E'lon qilinmagan",
        sourceLabel: "thesportsdb.com",
        sourceUrl: "https://www.thesportsdb.com/league/4445-boxing",
        featured: false,
        fighterA: { name: fA, record: prev?.fighterA?.record || "", photo: prev?.fighterA?.photo || null },
        fighterB: { name: fB, record: prev?.fighterB?.record || "", photo: prev?.fighterB?.photo || null },
      });
    }
  }

  // Deduplicate same fight pair on same day
  const dedup = new Map();
  for (const f of fightsMap.values()) {
    const key = `${[normName(f.fighterA?.name), normName(f.fighterB?.name)].sort().join("|")}:${String(f.date || "").slice(0, 10)}`;
    const prev = dedup.get(key);
    const sc = (x) => (x.fighterA?.photo ? 2 : 0) + (x.fighterB?.photo ? 2 : 0) + (/titul/i.test(x.weightTitle || "") ? 3 : 0);
    if (!prev || sc(f) > sc(prev)) dedup.set(key, f);
  }

  const fights = Array.from(dedup.values()).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const football = Array.from(footballMap.values()).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  const payload = {
    meta: {
      updatedAt: new Date().toISOString(),
      mode: "live",
      updater: "cloudflare-worker-cron",
      sources: ["ESPN Public API", "TheSportsDB", "Sports.uz", "Championat.com", "Setanta Sports"],
      counts: { fights: fights.length, football: football.length },
    },
    fights,
    football,
  };

  await writeStored("events.json", payload, env);
  logEvent("info", "refreshed_events", { fights: fights.length, football: football.length });
  return payload;
}

/* ---------- Resource 2: Live Videos (Setanta + UFC Eurasia + DAZN + Global, deduped!) ---------- */
async function refreshVideos(env, origin = "https://arena-sport-miniapp.aromik.workers.dev", batchIndex = null) {
  const prevStored = await readStored("videos.json", env);
  const staticVids = await readStaticAsset("/data/videos.json", env, origin);
  const prevItems = prevStored?.data?.items?.length ? prevStored.data.items : (staticVids?.items || []);

  // Rotate cleanly between Batch A (12 channels) and Batch B (11 channels)
  const useBatch = batchIndex !== null ? (batchIndex % 2) : (new Date().getUTCMinutes() >= 30 ? 1 : 0);
  const activeFeeds = useBatch === 0 ? YOUTUBE_BATCH_A : YOUTUBE_BATCH_B;

  const results = await Promise.all(
    activeFeeds.map(async (feed) => {
      const xml = await fetchTextSafe(`https://www.youtube.com/feeds/videos.xml?channel_id=${feed.id}`, 9000);
      if (!xml) return [];
      const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
      const out = [];
      for (const entry of entries.slice(0, 8)) {
        const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
        const titleRaw = cleanPromoText(decodeEntities(entry.match(/<title>([^<]+)<\/title>/)?.[1] || ""));
        const published = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() || new Date().toISOString();
        const views = formatViewsUz(entry.match(/views="(\d+)"/)?.[1] || "");
        if (!videoId || !titleRaw) continue;
        if (/merry christmas|happy holidays|happy new year/i.test(titleRaw) && titleRaw.length < 48) continue;
        if (/setanta/i.test(feed.channel) && (/[\u10A0-\u10FF]/.test(titleRaw) || /\bогляд\b|[іїє]/i.test(titleRaw))) continue;
        out.push({
          id: `yt-${videoId}`,
          videoId,
          sport: feed.sport,
          title: titleRaw,
          channel: feed.channel,
          date: published,
          views,
          thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`,
          url: `https://www.youtube.com/watch?v=${videoId}`,
          tag: feed.tag,
        });
      }
      return out;
    })
  );

  // Per-channel quota so every active channel stays represented!
  const chosenMap = new Map();
  results.forEach((group) => {
    for (const v of group.slice(0, 6)) {
      chosenMap.set(v.videoId, v);
    }
  });

  // Preserve previous Uzbek translations by videoId!
  const prevById = new Map(prevItems.map((v) => [v.videoId, v]));
  const chosen = Array.from(chosenMap.values());

  const toTranslateIdx = [];
  const toTranslateTexts = [];
  chosen.forEach((v, idx) => {
    const prev = prevById.get(v.videoId);
    if (prev?.lang === "uz" && prev.title) {
      v.title = prev.title;
      v.lang = "uz";
    } else if (/setanta uzbekistan/i.test(v.channel)) {
      v.lang = "uz";
    } else {
      toTranslateIdx.push(idx);
      toTranslateTexts.push(v.title);
    }
  });

  const trRes = await batchTranslateToUz(toTranslateTexts, 4);
  toTranslateIdx.forEach((idx, i) => {
    chosen[idx].title = cleanPromoText(trRes.items[i] || chosen[idx].title);
    if (trRes.items[i] && trRes.items[i] !== toTranslateTexts[i]) chosen[idx].lang = "uz";
  });

  // Merge fresh batch with previous KV videos so BOTH Batch A + Batch B stay live together (120+ videos!)
  for (const prev of prevItems) {
    if (!chosenMap.has(prev.videoId)) {
      chosen.push(prev);
    }
  }

  // Deduplicate multi-language uploads (keep highest-viewed!)
  const best = new Map();
  for (const v of chosen) {
    const key = `${v.sport}|${videoDedupKey(v.title)}`;
    if (!best.has(key) || parseViewsCount(v.views) > parseViewsCount(best.get(key).views)) {
      best.set(key, v);
    }
  }

  // Keep up to 128 rich diverse videos (Futbol: 40, Boks: 32, UFC: 30, MMA: 26)
  const allUnique = Array.from(best.values()).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const caps = { Futbol: 40, Boks: 32, UFC: 30, MMA: 26 };
  const sportCounts = {};
  const items = [];
  for (const v of allUnique) {
    sportCounts[v.sport] = sportCounts[v.sport] || 0;
    if (sportCounts[v.sport] >= (caps[v.sport] || 24)) continue;
    sportCounts[v.sport] += 1;
    items.push(v);
  }

  if (items.length < 15 && prevItems.length >= 15) {
    logEvent("warn", "videos_guard_kept_previous", { fetched: items.length, kept: prevItems.length });
    return prevStored?.data || { updatedAt: new Date().toISOString(), items: prevItems };
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    updater: "cloudflare-worker-cron",
    batch: useBatch === 0 ? "A" : "B",
    translationStats: trRes.stats,
    items,
  };
  await writeStored("videos.json", payload, env);
  logEvent("info", "refreshed_videos", { batch: payload.batch, count: items.length, tr: trRes.stats });
  return payload;
}

/* ---------- Resource 3: Live 3-Day Uzbek News (Sports.uz, Championat.com, Sky, BBC, ESPN) ---------- */
async function refreshNews(env, origin = "https://arena-sport-miniapp.aromik.workers.dev") {
  const prevStored = await readStored("news.json", env);
  const staticNews = await readStaticAsset("/data/news.json", env, origin);
  const prevArticles = [
    ...(prevStored?.data?.items || []),
    ...(staticNews?.items || []),
  ].filter((n) => n && n.type !== "video");
  const prevById = new Map();
  for (const p of prevArticles) {
    if (p.id && !prevById.has(p.id)) prevById.set(p.id, p);
  }

  const [rssGroups, espnUfc, espnEpl] = await Promise.all([
    Promise.all(
      NEWS_RSS_FEEDS.map(async (feed) => {
        const xml = await fetchTextSafe(feed.url, 8000);
        if (!xml) return [];
        const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
        const out = [];
        for (const b of blocks.slice(0, 10)) {
          let title = getXmlTag(b, "title");
          const link = getXmlTag(b, "link") || b.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] || "";
          // Skip Sky Sports /live-blog/ stubs (no real readable article body!)
          if (/\/live-blog\//i.test(link)) continue;
          const category = getXmlTag(b, "category");
          const pubMs = Date.parse(getXmlTag(b, "pubDate") || getXmlTag(b, "dc:date") || "");
          const dateIso = Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : new Date().toISOString();
          const rawDesc = getXmlTag(b, "content:encoded") || getXmlTag(b, "description") || "";
          const descParas = stripHtmlToParagraphs(rawDesc);
          let summary = decodeEntities(rawDesc.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 420);
          const image = extractRssImage(b);
          if (!title || title.length < 10) continue;
          const sport = classifySport(title, summary, category, feed.sport);
          let nativeUz = false;
          if (feed.nativeUzCyrillic) {
            title = translitUzCyrToLat(title);
            summary = translitUzCyrToLat(summary);
            nativeUz = true;
          }
          out.push({
            id: `rss-${sport.toLowerCase()}-${Math.abs(link.split("").reduce((h, c) => ((h * 31 + c.charCodeAt(0)) | 0), 0)).toString(36)}`,
            sport,
            type: "article",
            title,
            summary,
            rawBody: nativeUz ? summary : descParas.slice(0, 5).join("\n\n"),
            date: dateIso,
            source: feed.source,
            url: link || "https://t.me/managersport_uzbot",
            image,
            nativeUz,
          });
        }
        return out;
      })
    ),
    fetchJsonSafe("https://site.api.espn.com/apis/site/v2/sports/mma/ufc/news?limit=8"),
    fetchJsonSafe("https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/news?limit=8"),
  ]);

  const espnArticles = [];
  for (const [sport, source, data] of [["UFC", "ESPN UFC", espnUfc], ["Futbol", "ESPN Premier League", espnEpl]]) {
    for (const a of data?.articles || []) {
      if (!a?.headline) continue;
      const img = (a.images || []).sort((x, y) => (y.width || 0) - (x.width || 0))[0]?.url || null;
      espnArticles.push({
        id: `news-${sport.toLowerCase()}-${a.dataSourceIdentifier || a.id || crypto.randomUUID().slice(0, 8)}`,
        sport,
        type: "article",
        title: a.headline,
        summary: a.description || "",
        selfApiUrl: a.links?.api?.self?.href || null,
        date: a.published || new Date().toISOString(),
        source,
        url: a.links?.web?.href || "https://www.espn.com/",
        image: img,
        nativeUz: false,
      });
    }
  }

  const all = [...rssGroups.flat(), ...espnArticles].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const seen = new Set();
  const unique = [];
  for (const item of all) {
    const k = normName(item.title).slice(0, 42);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    unique.push(item);
  }

  const cutoffMs = Date.now() - 3 * 24 * 3600 * 1000;
  const limits = { Futbol: 20, UFC: 12, Boks: 12, MMA: 10 };
  const isPrio = (s = "") => /sports\.uz|championat/i.test(s);
  const picked = [];
  for (const sp of ["Futbol", "UFC", "Boks", "MMA"]) {
    const spAll = unique.filter((x) => x.sport === sp);
    const fresh = spAll.filter((x) => Date.parse(x.date) >= cutoffMs);
    const pool = fresh.length >= 4 ? fresh : spAll;
    const prio = pool.filter((x) => isPrio(x.source) && x.image).slice(0, 8);
    const rest = pool.filter((x) => !prio.includes(x) && x.image);
    const noImg = pool.filter((x) => !x.image);
    picked.push(...[...prio, ...rest, ...noImg].slice(0, limits[sp] || 10));
  }
  picked.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  // Preserve previous Uzbek translations & bodies so items never revert to English!
  const needIdx = [];
  const needTitles = [];
  const needSums = [];
  picked.forEach((n, i) => {
    const prev = prevById.get(n.id);
    if (prev?.lang === "uz" && !/[а-яё]{3,}/i.test(prev.title || "")) {
      n.title = prev.title;
      n.summary = prev.summary || n.summary;
      n.body = Array.isArray(prev.body) && prev.body.length ? prev.body : [n.summary].filter(Boolean);
      n.lang = "uz";
      n.alreadyDone = true;
    } else if (!n.nativeUz) {
      needIdx.push(i);
      needTitles.push(n.title);
      needSums.push(n.summary || n.title);
    }
  });

  const [trTitlesRes, trSumsRes] = await Promise.all([
    batchTranslateToUz(needTitles, 8),
    batchTranslateToUz(needSums, 6),
  ]);
  needIdx.forEach((idx, k) => {
    const newT = trTitlesRes.items[k];
    const newS = trSumsRes.items[k];
    const changed = Boolean(newT && newT !== needTitles[k]);
    picked[idx].title = newT || picked[idx].title;
    picked[idx].summary = newS || picked[idx].summary;
    picked[idx].lang = changed ? "uz" : "en";
  });
  picked.forEach((n) => {
    if (n.nativeUz) n.lang = "uz";
    if (!Array.isArray(n.body) || !n.body.length) {
      n.body = n.rawBody && n.rawBody.length > (n.summary || "").length ? n.rawBody.split(/\n{2,}/) : [n.summary].filter(Boolean);
    }
    delete n.nativeUz;
    delete n.alreadyDone;
    delete n.rawBody;
    delete n.selfApiUrl;
  });

  // Mix 6 newest video-news per sport (24 total!) right into the news feed
  const storedVids = await readStored("videos.json", env);
  const fallbackVids = storedVids?.data?.items?.length ? null : await readStaticAsset("/data/videos.json", env, origin);
  const vidList = storedVids?.data?.items?.length ? storedVids.data.items : (fallbackVids?.items || []);
  const videoNews = [];
  for (const sp of ["Futbol", "UFC", "Boks", "MMA"]) {
    for (const v of vidList.filter((x) => x.sport === sp).slice(0, sp === "Futbol" ? 8 : 5)) {
      videoNews.push({
        id: `vnews-${v.videoId}`,
        sport: v.sport,
        type: "video",
        videoId: v.videoId,
        embedUrl: v.embedUrl,
        title: v.title,
        summary: `${v.channel} kanalidan yangi video sharh. Videoni shu yerning o'zida tomosha qiling!`,
        date: v.date,
        source: `${v.channel} • Video`,
        url: v.url,
        image: v.thumbnail,
        views: v.views,
        lang: "uz",
      });
    }
  }

  const items = [...picked, ...videoNews].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 82);
  const uzCount = picked.filter((n) => n.lang === "uz").length;
  const payload = {
    updatedAt: new Date().toISOString(),
    updater: "cloudflare-worker-cron",
    translationStats: {
      uzCount,
      totalArticles: picked.length,
      titles: trTitlesRes.stats,
      summaries: trSumsRes.stats,
    },
    items,
  };
  await writeStored("news.json", payload, env);
  logEvent("info", "refreshed_news", { count: items.length, uzCount, totalArticles: picked.length, titles: trTitlesRes.stats });
  return payload;
}

/* ---------- Resource 4: On-demand Full Article Extractor + Uzbek Translator ---------- */
function isSafeArticleUrl(raw = "") {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || /^\d+\.\d+\.\d+\.\d+$/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

async function fetchFullArticleContent(targetUrl, source = "") {
  if (!isSafeArticleUrl(targetUrl)) return { paragraphs: [], image: null };

  // Fast path 1: ESPN article URL -> ESPN Core API JSON
  const espnId = targetUrl.match(/\/(?:story|id)\/(?:_\/id\/)?(\d{6,10})/)?.[1];
  if (/espn\./i.test(targetUrl) && espnId) {
    const core = await fetchJsonSafe(`https://content.core.api.espn.com/v1/sports/news/${espnId}`, 8000);
    const h = core?.headlines?.[0];
    if (h?.story) {
      const paras = stripHtmlToParagraphs(h.story).slice(0, 8);
      const img = (h.images || []).sort((x, y) => (y.width || 0) - (x.width || 0))[0]?.url || null;
      if (paras.length >= 1) return { paragraphs: paras, image: img };
    }
  }

  // Fast path 2: HTML extraction for Sky Sports, BBC, FourFourTwo, World Boxing News, etc.
  const html = await fetchTextSafe(targetUrl, 8500);
  if (!html || html.length < 1500) return { paragraphs: [], image: null };

  let scoped = html;
  const bodyMatch =
    html.match(/<div[^>]+class="[^"]*(?:sdc-article-body|article__body|entry-content|post-content|article-content__text|story-body)[^"]*"[^>]*>([\s\S]{300,18000}?)<\/div>\s*(?:<div|<section|<aside|<footer)/i) ||
    html.match(/<article[^>]*>([\s\S]{300,20000}?)<\/article>/i);
  if (bodyMatch) scoped = bodyMatch[1];

  const paras = [...scoped.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((m) => decodeEntities(m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()))
    .filter((t) =>
      t.length >= 60 &&
      !/cookie|privacy|terms of|subscribe|all rights reserved|sign up|newsletter|all teams premier league|follow us on|click here to|download the app|document\.currentscript|football f1 cricket|aston villa bournemouth|watch the best live coverage/i.test(t)
    )
    .slice(0, 8);

  const ogImg = decodeEntities(html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] || "") || null;
  return { paragraphs: paras, image: ogImg };
}

async function handleArticleRequest(request, env) {
  const url = new URL(request.url);
  const articleUrl = (url.searchParams.get("url") || "").trim();
  const id = (url.searchParams.get("id") || "").trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  const source = (url.searchParams.get("source") || "").trim();

  if (!articleUrl || !isSafeArticleUrl(articleUrl)) {
    return jsonResponse({ paragraphs: [], error: "invalid_url" }, "error", 60);
  }

  const cacheKey = `article:${id || Math.abs(articleUrl.split("").reduce((h, c) => ((h * 31 + c.charCodeAt(0)) | 0), 0)).toString(36)}`;
  if (env.SPORT_KV) {
    try {
      const cached = await env.SPORT_KV.get(cacheKey, "json");
      if (cached?.paragraphs?.length) return jsonResponse(cached, "kv-article", 3600);
    } catch {
      // ignore
    }
  }

  const extracted = await fetchFullArticleContent(articleUrl, source);
  if (!extracted.paragraphs.length) {
    return jsonResponse({ paragraphs: [], image: extracted.image }, "empty", 300);
  }

  // Translate paragraphs into Uzbek cleanly
  let finalParas = extracted.paragraphs;
  if (/sports\.uz/i.test(source) || /sports\.uz/i.test(articleUrl)) {
    finalParas = extracted.paragraphs.map(translitUzCyrToLat);
  } else {
    const tr = await batchTranslateToUz(extracted.paragraphs, 4);
    finalParas = tr.items;
  }

  const payload = {
    id,
    paragraphs: finalParas.filter(Boolean).slice(0, 8),
    image: extracted.image,
    updatedAt: new Date().toISOString(),
  };

  if (env.SPORT_KV && payload.paragraphs.length) {
    try {
      await env.SPORT_KV.put(cacheKey, JSON.stringify(payload), { expirationTtl: 7 * 86400 });
    } catch {
      // ignore
    }
  }
  return jsonResponse(payload, "live-article", 3600);
}

/* ---------- HTTP Response Helper ---------- */
function jsonResponse(data, source = "live", maxAge = 300) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": `public, max-age=${maxAge}, s-maxage=${CACHE_TTL_SEC}, stale-while-revalidate=${STALE_MAX_SEC}`,
      "Access-Control-Allow-Origin": "*",
      "X-Sport-Arena-Source": source,
    },
  });
}

async function handleApiData(key, refresher, request, env, ctx) {
  const url = new URL(request.url);
  const force = url.searchParams.get("force") === "1";

  const stored = await readStored(key, env);
  if (stored?.data) {
    const updatedMs = Date.parse(stored.data?.meta?.updatedAt || stored.data?.updatedAt || "");
    const ageSec = Number.isFinite(updatedMs) ? (Date.now() - updatedMs) / 1000 : 999999;
    // Serve cache immediately when fresh, or honor force=1 only if older than 120s
    if (!force || ageSec < 120) {
      if (ageSec > CACHE_TTL_SEC) {
        ctx.waitUntil(refresher(env, url.origin).catch((e) => logEvent("error", `bg_refresh_${key}`, { error: e?.message })));
      }
      return jsonResponse(stored.data, stored.source);
    }
  }

  // No cache (or forced refresh): fetch live now, fall back to bundled static asset
  try {
    const fresh = await refresher(env, url.origin);
    return jsonResponse(fresh, "live-fresh", 120);
  } catch (err) {
    logEvent("error", `refresh_failed_${key}`, { error: err?.message });
    const fallback = await readStaticAsset(`/data/${key}`, env, url.origin);
    if (fallback) return jsonResponse(fallback, "static-fallback", 60);
    return new Response(JSON.stringify({ error: "Ma'lumot yuklanmadi" }), { status: 502, headers: { "Content-Type": "application/json" } });
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/api/article") {
      return handleArticleRequest(request, env);
    }
    if (url.pathname === "/api/events.json") {
      return handleApiData("events.json", refreshEvents, request, env, ctx);
    }
    if (url.pathname === "/api/news.json") {
      return handleApiData("news.json", refreshNews, request, env, ctx);
    }
    if (url.pathname === "/api/videos.json") {
      const bParam = url.searchParams.get("batch");
      if (bParam === "0" || bParam === "1") {
        const fresh = await refreshVideos(env, url.origin, Number(bParam));
        return jsonResponse(fresh, `live-batch-${bParam}`, 120);
      }
      return handleApiData("videos.json", refreshVideos, request, env, ctx);
    }
    if (url.pathname === "/api/status") {
      const [ev, nw, vd] = await Promise.all([
        readStored("events.json", env),
        readStored("news.json", env),
        readStored("videos.json", env),
      ]);
      const vidChannels = {};
      for (const v of vd?.data?.items || []) vidChannels[v.channel] = (vidChannels[v.channel] || 0) + 1;
      return jsonResponse({
        ok: true,
        service: "SPORT ARENA 24/7 Cloudflare Worker Updater",
        cron: "*/10 * * * * (events @ :00/:30, news @ :10/:40, videos @ :20/:50)",
        kvBound: Boolean(env.SPORT_KV),
        events: { source: ev?.source || "static", updatedAt: ev?.data?.meta?.updatedAt || null, fights: ev?.data?.fights?.length || 0, football: ev?.data?.football?.length || 0 },
        news: { source: nw?.source || "static", updatedAt: nw?.data?.updatedAt || null, count: nw?.data?.items?.length || 0, translationStats: nw?.data?.translationStats || null },
        videos: { source: vd?.source || "static", updatedAt: vd?.data?.updatedAt || null, count: vd?.data?.items?.length || 0, channels: vidChannels },
      }, "status", 30);
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(event, env, ctx) {
    const minute = new Date(event.scheduledTime || Date.now()).getUTCMinutes();
    const slot = Math.floor(minute / 10) % 3;
    logEvent("info", "cron_tick", { cron: event.cron, minute, slot });

    if (slot === 0) {
      ctx.waitUntil(refreshEvents(env).catch((e) => logEvent("error", "cron_events_failed", { error: e?.message })));
    } else if (slot === 1) {
      ctx.waitUntil(refreshNews(env).catch((e) => logEvent("error", "cron_news_failed", { error: e?.message })));
    } else {
      ctx.waitUntil(refreshVideos(env).catch((e) => logEvent("error", "cron_videos_failed", { error: e?.message })));
    }
  },
};
