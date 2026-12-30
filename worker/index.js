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

const YOUTUBE_FEEDS = [
  { sport: "Futbol", channel: "Setanta Premier League", id: "UCBFe_1BsDBtUhf1vkp0z5Bg", tag: "Sharh" },
  { sport: "Futbol", channel: "Setanta Uzbekistan", id: "UCyADT4010l-6GjGLAM1azbw", tag: "Setanta UZ" },
  { sport: "Futbol", channel: "CBS Sports Golazo", id: "UCET00YnetHT7tOpu12v8jxg", tag: "Golazo" },
  { sport: "Futbol", channel: "Sky Sports Football", id: "UCZ7wY7MRDSygp63HIEfdQZA", tag: "Sky" },
  { sport: "UFC", channel: "UFC Official", id: "UCvgfXK4nTYKudb0rFR6noLA", tag: "UFC" },
  { sport: "UFC", channel: "UFC Eurasia", id: "UCU8bQExxd38i-mnn-GLOtfA", tag: "UFC Eurasia" },
  { sport: "UFC", channel: "ESPN MMA", id: "UCO4AcsPKEkIqDmbeiZLfd1A", tag: "ESPN" },
  { sport: "Boks", channel: "DAZN Boxing", id: "UCurvRE5fGcdUgCYWgh-BDsg", tag: "DAZN" },
  { sport: "Boks", channel: "Matchroom Boxing", id: "UC7LReVje9aPB4B6XAsXX8WQ", tag: "Matchroom" },
  { sport: "MMA", channel: "ONE Championship", id: "UCiormkBf3jm6mfb7k0yPbKA", tag: "ONE" },
  { sport: "MMA", channel: "PFL MMA", id: "UCPrONRG9hO1f-OrxW-WH-xg", tag: "PFL" },
];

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

/** Batch-translate up to ~12 short strings in ONE single subrequest! */
async function batchTranslateToUz(texts = []) {
  if (!texts.length) return [];
  const SEP = "\n|||\n";
  const out = [...texts];
  const chunkSize = 10;

  for (let i = 0; i < texts.length; i += chunkSize) {
    const chunk = texts.slice(i, i + chunkSize).map((s) => String(s || "").replace(/\s+/g, " ").trim());
    const joined = chunk.join(SEP);
    if (joined.length > 3500) {
      // Split smaller if chunk is large
      for (let j = 0; j < chunk.length; j += 3) {
        const sub = chunk.slice(j, j + 3);
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=uz&dt=t&q=${encodeURIComponent(sub.join(SEP))}`;
        const res = await fetchJsonSafe(url, 7000);
        const translated = Array.isArray(res?.[0]) ? res[0].map((p) => p?.[0] || "").join("") : "";
        const parts = translated.split(/\s*\|\|\|\s*/);
        if (parts.length === sub.length) {
          for (let k = 0; k < sub.length; k += 1) {
            if (parts[k]?.trim()) out[i + j + k] = parts[k].trim();
          }
        }
      }
      continue;
    }

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=uz&dt=t&q=${encodeURIComponent(joined)}`;
    const res = await fetchJsonSafe(url, 8000);
    const translated = Array.isArray(res?.[0]) ? res[0].map((p) => p?.[0] || "").join("") : "";
    const parts = translated.split(/\s*\|\|\|\s*/);
    if (parts.length === chunk.length) {
      for (let k = 0; k < chunk.length; k += 1) {
        if (parts[k]?.trim()) out[i + k] = parts[k].trim();
      }
    }
  }
  return out;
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
      const state = comp?.status?.type?.state;
      const status = state === "in" ? "live" : state === "post" ? "finished" : "scheduled";
      const clock = comp?.status?.displayClock || "";
      const statusText = status === "live" ? (clock ? `Jonli • ${clock}` : "Jonli") : status === "finished" ? "Tugadi" : "";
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
async function refreshVideos(env) {
  const results = await Promise.all(
    YOUTUBE_FEEDS.map(async (feed) => {
      const xml = await fetchTextSafe(`https://www.youtube.com/feeds/videos.xml?channel_id=${feed.id}`, 7000);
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

  const flat = results.flat().sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const caps = { Futbol: 26, UFC: 16, Boks: 14, MMA: 12 };
  const chosen = [];
  const counts = {};
  for (const v of flat) {
    counts[v.sport] = counts[v.sport] || 0;
    if (counts[v.sport] >= (caps[v.sport] || 12)) continue;
    counts[v.sport] += 1;
    chosen.push(v);
  }

  // Batch translate non-Uzbek titles (only ~6 subrequests total!)
  const toTranslateIdx = [];
  const toTranslateTexts = [];
  chosen.forEach((v, idx) => {
    if (!/setanta uzbekistan/i.test(v.channel)) {
      toTranslateIdx.push(idx);
      toTranslateTexts.push(v.title);
    }
  });
  const translated = await batchTranslateToUz(toTranslateTexts);
  toTranslateIdx.forEach((idx, i) => {
    chosen[idx].title = cleanPromoText(translated[i] || chosen[idx].title);
  });

  // Deduplicate multi-language uploads (keep highest-viewed!)
  const best = new Map();
  for (const v of chosen) {
    const key = `${v.sport}|${videoDedupKey(v.title)}`;
    if (!best.has(key) || parseViewsCount(v.views) > parseViewsCount(best.get(key).views)) {
      best.set(key, v);
    }
  }
  const items = Array.from(best.values()).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const payload = {
    updatedAt: new Date().toISOString(),
    updater: "cloudflare-worker-cron",
    items,
  };
  await writeStored("videos.json", payload, env);
  logEvent("info", "refreshed_videos", { count: items.length });
  return payload;
}

/* ---------- Resource 3: Live 3-Day Uzbek News (Sports.uz, Championat.com, Sky, BBC, ESPN) ---------- */
async function refreshNews(env) {
  const [rssGroups, espnUfc, espnEpl] = await Promise.all([
    Promise.all(
      NEWS_RSS_FEEDS.map(async (feed) => {
        const xml = await fetchTextSafe(feed.url, 7500);
        if (!xml) return [];
        const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
        const out = [];
        for (const b of blocks.slice(0, 10)) {
          let title = getXmlTag(b, "title");
          const link = getXmlTag(b, "link") || b.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] || "";
          const category = getXmlTag(b, "category");
          const pubMs = Date.parse(getXmlTag(b, "pubDate") || getXmlTag(b, "dc:date") || "");
          const dateIso = Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : new Date().toISOString();
          const rawDesc = getXmlTag(b, "content:encoded") || getXmlTag(b, "description") || "";
          let summary = decodeEntities(rawDesc.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).slice(0, 340);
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

  // Batch translate titles + summaries in ~10 subrequests total!
  const needIdx = [];
  const needTitles = [];
  const needSums = [];
  picked.forEach((n, i) => {
    if (!n.nativeUz) {
      needIdx.push(i);
      needTitles.push(n.title);
      needSums.push(n.summary || n.title);
    }
  });
  const [trTitles, trSums] = await Promise.all([
    batchTranslateToUz(needTitles),
    batchTranslateToUz(needSums),
  ]);
  needIdx.forEach((idx, k) => {
    picked[idx].title = trTitles[k] || picked[idx].title;
    picked[idx].summary = trSums[k] || picked[idx].summary;
    picked[idx].lang = "uz";
  });
  picked.forEach((n) => {
    if (n.nativeUz) n.lang = "uz";
    n.body = [n.summary].filter(Boolean);
    delete n.nativeUz;
  });

  // Mix newest video-news from cached/stored videos
  const storedVids = await readStored("videos.json", env);
  const vidList = storedVids?.data?.items || [];
  const videoNews = [];
  for (const sp of ["Futbol", "UFC", "Boks", "MMA"]) {
    for (const v of vidList.filter((x) => x.sport === sp).slice(0, sp === "Futbol" ? 4 : 2)) {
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

  const items = [...picked, ...videoNews].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 68);
  const payload = {
    updatedAt: new Date().toISOString(),
    updater: "cloudflare-worker-cron",
    items,
  };
  await writeStored("news.json", payload, env);
  logEvent("info", "refreshed_news", { count: items.length });
  return payload;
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

    if (url.pathname === "/api/events.json") {
      return handleApiData("events.json", refreshEvents, request, env, ctx);
    }
    if (url.pathname === "/api/news.json") {
      return handleApiData("news.json", refreshNews, request, env, ctx);
    }
    if (url.pathname === "/api/videos.json") {
      return handleApiData("videos.json", refreshVideos, request, env, ctx);
    }
    if (url.pathname === "/api/status") {
      const [ev, nw, vd] = await Promise.all([
        readStored("events.json", env),
        readStored("news.json", env),
        readStored("videos.json", env),
      ]);
      return jsonResponse({
        ok: true,
        service: "SPORT ARENA 24/7 Cloudflare Worker Updater",
        cron: "*/10 * * * * (events @ :00/:30, news @ :10/:40, videos @ :20/:50)",
        kvBound: Boolean(env.SPORT_KV),
        events: { source: ev?.source || "static", updatedAt: ev?.data?.meta?.updatedAt || null, fights: ev?.data?.fights?.length || 0, football: ev?.data?.football?.length || 0 },
        news: { source: nw?.source || "static", updatedAt: nw?.data?.updatedAt || null, count: nw?.data?.items?.length || 0 },
        videos: { source: vd?.source || "static", updatedAt: vd?.data?.updatedAt || null, count: vd?.data?.items?.length || 0 },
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
