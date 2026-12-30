/**
 * ARENA Sport Mini App — 24/7 Live Data Updater
 * Runs via GitHub Actions (Node.js 20+, zero dependencies).
 * Fetches upcoming & finished events from ESPN Public API + TheSportsDB,
 * full news articles translated into Uzbek, fighter headshots, and live YouTube RSS videos.
 * Writes:
 *   - data/events.json
 *   - data/news.json
 *   - data/videos.json
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; ARENA-Sport-MiniApp/2.0; +https://github.com/)",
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

const YOUTUBE_FEEDS = [
  // Futbol — Setanta Sports Premier League, Setanta Sports UZ, Okko + top global highlight channels
  { sport: "Futbol", channel: "Setanta Premier League", id: "UCBFe_1BsDBtUhf1vkp0z5Bg", tag: "Sharh" },
  { sport: "Futbol", channel: "Setanta Uzbekistan", id: "UCyADT4010l-6GjGLAM1azbw", tag: "Setanta UZ" },
  { sport: "Futbol", channel: "Okko Sport", id: "UC9q_Stc4DXWrUPQ8DFEdWDQ", tag: "Okko" },
  { sport: "Futbol", channel: "CBS Sports Golazo", id: "UCET00YnetHT7tOpu12v8jxg", tag: "Golazo" },
  { sport: "Futbol", channel: "TNT Sports Football", id: "UC4i_9WvfPRTuRWEaWyfKuFw", tag: "TNT" },
  { sport: "Futbol", channel: "Sky Sports Football", id: "UCZ7wY7MRDSygp63HIEfdQZA", tag: "Sky" },
  { sport: "Futbol", channel: "Serie A", id: "UCBJeMCIeLQos7wacox4hmLQ", tag: "Serie A" },
  { sport: "Futbol", channel: "ESPN FC", id: "UC6c1z7bA__85CIWZ_jpCK-Q", tag: "ESPN FC" },
  // UFC — UFC Official, UFC Eurasia, Setanta UFC, ESPN MMA, MMA Fighting
  { sport: "UFC", channel: "UFC Official", id: "UCvgfXK4nTYKudb0rFR6noLA", tag: "UFC" },
  { sport: "UFC", channel: "UFC Eurasia", id: "UCU8bQExxd38i-mnn-GLOtfA", tag: "UFC Eurasia" },
  { sport: "UFC", channel: "Setanta Sports UFC", id: "UCJva_wzGQPiX-Gd7OTSvqyA", tag: "Setanta UFC" },
  { sport: "UFC", channel: "ESPN MMA", id: "UCO4AcsPKEkIqDmbeiZLfd1A", tag: "ESPN" },
  { sport: "UFC", channel: "MMA Fighting", id: "UC4f1JueVgo5t9HSmobCRPug", tag: "Intervyu" },
  // Boks — DAZN, Matchroom, Top Rank, Queensberry
  { sport: "Boks", channel: "DAZN Boxing", id: "UCurvRE5fGcdUgCYWgh-BDsg", tag: "DAZN" },
  { sport: "Boks", channel: "Matchroom Boxing", id: "UC7LReVje9aPB4B6XAsXX8WQ", tag: "Matchroom" },
  { sport: "Boks", channel: "Top Rank Boxing", id: "UCbzRzJNHx7ZLlJML9BjZQVQ", tag: "Top Rank" },
  { sport: "Boks", channel: "Queensberry", id: "UCP3MOjimNiqqkhBcuXzO0RA", tag: "Queensberry" },
  // MMA — ONE Championship, PFL MMA
  { sport: "MMA", channel: "ONE Championship", id: "UCiormkBf3jm6mfb7k0yPbKA", tag: "ONE" },
  { sport: "MMA", channel: "PFL MMA", id: "UCPrONRG9hO1f-OrxW-WH-xg", tag: "PFL" },
];

const NEWS_RSS_FEEDS = [
  // O'zbek va MDH eng mashhur sport portallari!
  { sport: "Futbol", source: "Sports.uz", url: "https://sports.uz/rss", nativeUzCyrillic: true },
  { sport: "Futbol", source: "Championat.com", url: "https://www.championat.com/rss/news/football/" },
  { sport: "Boks", source: "Championat.com", url: "https://www.championat.com/rss/news/boxing/" },
  { sport: "Futbol", source: "Sport-Express", url: "https://www.sport-express.ru/services/materials/news/football/se/" },
  // Boks (global)
  { sport: "Boks", source: "Sky Sports Boxing", url: "https://www.skysports.com/rss/12183" },
  { sport: "Boks", source: "World Boxing News", url: "https://www.worldboxingnews.net/feed/" },
  { sport: "Boks", source: "Boxing News 24", url: "https://www.boxingnews24.com/feed/" },
  { sport: "Boks", source: "Boxing Insider", url: "https://boxinginsider.com/feed/" },
  // MMA / UFC (global)
  { sport: "MMA", source: "Bloody Elbow", url: "https://bloodyelbow.com/feed/" },
  { sport: "MMA", source: "LowKick MMA", url: "https://www.lowkickmma.com/feed/" },
  { sport: "MMA", source: "Sherdog", url: "https://www.sherdog.com/rss/news.xml" },
  { sport: "MMA", source: "Cageside Press", url: "https://cagesidepress.com/feed/" },
  // Futbol (global)
  { sport: "Futbol", source: "BBC Sport Football", url: "https://feeds.bbci.co.uk/sport/football/rss.xml" },
  { sport: "Futbol", source: "Sky Sports Football", url: "https://www.skysports.com/rss/12040" },
  { sport: "Futbol", source: "FourFourTwo", url: "https://www.fourfourtwo.com/feeds/all" },
  { sport: "Futbol", source: "Football365", url: "https://www.football365.com/feed" },
  { sport: "Futbol", source: "TEAMtalk", url: "https://www.teamtalk.com/feed" },
  { sport: "Futbol", source: "90min", url: "https://www.90min.com/posts.rss" },
  { sport: "Futbol", source: "CaughtOffside", url: "https://www.caughtoffside.com/feed/" },
];

const NEWS_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000; // Strict 3-day rolling window!

const WEIGHT_MAP = [
  [/women'?s\s+strawweight/i, "Ayollar minimal vazni"],
  [/women'?s\s+flyweight/i, "Ayollar eng yengil vazni"],
  [/women'?s\s+bantamweight/i, "Ayollar yengil (bantam) vazni"],
  [/women'?s\s+featherweight/i, "Ayollar yarim yengil vazni"],
  [/super\s+heavyweight/i, "Super og'ir vazn"],
  [/light\s+heavyweight/i, "Yarim og'ir vazn"],
  [/cruiserweight/i, "Kreyser vazn"],
  [/super\s+middleweight/i, "Super o'rta vazn"],
  [/super\s+welterweight|junior\s+middleweight/i, "Super yarim o'rta vazn"],
  [/super\s+lightweight|junior\s+welterweight/i, "Super yengil vazn"],
  [/super\s+featherweight|junior\s+lightweight/i, "Super yarim yengil vazn"],
  [/super\s+bantamweight|junior\s+featherweight/i, "Super bantam vazni"],
  [/super\s+flyweight|junior\s+bantamweight/i, "Super eng yengil vazn"],
  [/minimumweight|strawweight|mini\s+flyweight/i, "Minimal vazn"],
  [/flyweight/i, "Eng yengil vazn"],
  [/bantamweight/i, "Yengil (bantam) vazn"],
  [/featherweight/i, "Yarim yengil vazn"],
  [/lightweight/i, "Yengil vazn"],
  [/welterweight/i, "Yarim o'rta vazn"],
  [/middleweight/i, "O'rta vazn"],
  [/heavyweight/i, "Og'ir vazn"],
  [/catch\s*weight/i, "Kelishilgan vazn"],
  [/openweight/i, "Mutlaq vazn"],
];

const FALLBACK_COLORS = [
  "#1e4fa3", "#0284c7", "#0f766e", "#1d4ed8", "#0369a1",
  "#4338ca", "#15803d", "#a61c2b", "#7a2c4f", "#b45309",
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function fmtDateParam(dateObj) {
  return `${dateObj.getUTCFullYear()}${pad2(dateObj.getUTCMonth() + 1)}${pad2(dateObj.getUTCDate())}`;
}

function colorFromName(name = "") {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

function normalizeColor(hex, fallbackName) {
  if (!hex || typeof hex !== "string") return colorFromName(fallbackName);
  const clean = hex.replace(/^#/, "").trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean}`;
  return colorFromName(fallbackName);
}

function shortCode(team = {}) {
  const abbr = (team.abbreviation || "").trim().toUpperCase();
  if (abbr && abbr.length >= 2 && abbr.length <= 3) return abbr.slice(0, 2);
  const words = (team.shortDisplayName || team.displayName || "FC").split(/\s+/);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (words[0] || "FC").slice(0, 2).toUpperCase();
}

function translateWeightClass(raw = "") {
  const text = String(raw || "").trim();
  if (!text) return "";
  for (const [rx, uz] of WEIGHT_MAP) {
    if (rx.test(text)) return uz;
  }
  return text;
}

function localizeTitleTerms(text = "") {
  let out = String(text || "");
  for (const [rx, uz] of WEIGHT_MAP) {
    out = out.replace(rx, uz.toLowerCase());
  }
  return out;
}

function cleanLeagueFromEvent(evName = "", fallback = "Turnir") {
  const s = String(evName || "").trim();
  if (!s) return fallback;
  const num = s.match(/UFC\s+\d+/i);
  if (num) return num[0].toUpperCase();
  if (/fight\s+night/i.test(s)) return "UFC Fight Night";
  if (/pfl/i.test(s)) return "PFL MMA";
  return s.split(":")[0].trim().slice(0, 26) || fallback;
}

const ORD_WORDS = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5,
  sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  eleventh: 11, twelfth: 12,
};

function normName(str = "") {
  return String(str)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();
}

function extractRound(text = "") {
  const mNum = text.match(/\b(?:round|rd|r)\s*\.?\s*(\d{1,2})\b/i);
  if (mNum) return Number(mNum[1]);
  const mOrd = text.match(/\b(\d{1,2})(?:st|nd|rd|th)[\s-]*round\b/i);
  if (mOrd) return Number(mOrd[1]);
  const mWord = text.match(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)[\s-]*round\b/i);
  if (mWord) return ORD_WORDS[mWord[1].toLowerCase()] || null;
  return null;
}

function parseFightResult(rawText = "", nameA = "", nameB = "") {
  const raw = String(rawText || "").trim();
  if (!raw || /^final$/i.test(raw) || /^full\s*time$/i.test(raw)) {
    return { winner: null, method: "Yakunlandi", details: "" };
  }
  if (/^postponed$/i.test(raw)) {
    return { winner: null, method: "Qoldirildi", details: "" };
  }
  if (/^cancel/i.test(raw)) {
    return { winner: null, method: "Bekor qilingan", details: "" };
  }

  const firstSentence = raw.split(/(?<=[.!?])\s+/)[0] || raw;
  const low = firstSentence.toLowerCase();

  let winner = null;
  const verbMatch = firstSentence.match(/\b(defeated|def\.?|beat|knocked out|stopped|submitted|outpointed)\b/i);
  if (verbMatch) {
    const beforeVerb = normName(firstSentence.slice(0, verbMatch.index));
    const nA = normName(nameA);
    const nB = normName(nameB);
    const lastA = nA.split(/\s+/).pop() || "";
    const lastB = nB.split(/\s+/).pop() || "";
    if (nA && (beforeVerb.includes(nA) || (lastA.length > 2 && beforeVerb.includes(lastA)))) {
      winner = "A";
    } else if (nB && (beforeVerb.includes(nB) || (lastB.length > 2 && beforeVerb.includes(lastB)))) {
      winner = "B";
    }
  }

  const rnd = extractRound(firstSentence);
  const rndSuffix = rnd ? ` • ${rnd}-raund` : "";
  let method = "Yakunlandi";

  if (/\b(draw|majority draw|split draw|durang)\b/i.test(low)) {
    method = "Durang";
  } else if (/\bno contest\b/i.test(low)) {
    method = "No Contest";
  } else if (/\btechnical knockout\b|\btko\b/i.test(low)) {
    method = `TKO${rndSuffix}`;
  } else if (/\bknockout\b|\bknocked out\b|\bko\b/i.test(low)) {
    method = `KO${rndSuffix}`;
  } else if (/\bsubmission\b|\bsubmitted\b|\bsub\b/i.test(low)) {
    method = `Sub${rndSuffix}`;
  } else if (/\bunanimous decision\b|\bud\b/i.test(low)) {
    method = "Qaror (UD)";
  } else if (/\bsplit decision\b|\bsd\b/i.test(low)) {
    method = "Qaror (SD)";
  } else if (/\bmajority decision\b|\bmd\b/i.test(low)) {
    method = "Qaror (MD)";
  } else if (/\bdecision\b|\boutpointed\b|\bpoints\b/i.test(low)) {
    method = "Ochkolar qarori";
  } else if (raw.length <= 28) {
    method = raw;
  }

  return {
    winner,
    method,
    details: raw.length > 28 ? raw : "",
  };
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

function stripHtmlToParagraphs(html = "") {
  if (!html) return [];
  const rawParas = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>|<\/h\d>|<\/li>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ");

  return decodeEntities(rawParas)
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length >= 45 && !/^play\s*$/i.test(p) && !/espn\+|\bsubscribe\b/i.test(p.slice(0, 28)));
}

const translateCache = new Map();
async function translateToUz(text = "") {
  const clean = String(text || "").trim();
  if (!clean) return "";
  if (translateCache.has(clean)) return translateCache.get(clean);

  // Split safely if longer than 1800 chars
  if (clean.length > 1800) {
    const parts = clean.match(/[\s\S]{1,1600}(?:\. |\n|$)/g) || [clean];
    const translatedParts = [];
    for (const part of parts) {
      translatedParts.push(await translateToUz(part.trim()));
    }
    const joined = translatedParts.join("\n\n").trim();
    translateCache.set(clean, joined);
    return joined;
  }

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=uz&dt=t&q=${encodeURIComponent(clean)}`;
  try {
    const res = await fetchJson(url, 9000);
    const translated = Array.isArray(res?.[0])
      ? res[0].map((part) => part?.[0] || "").join("").trim()
      : "";
    const out = translated || clean;
    translateCache.set(clean, out);
    return out;
  } catch {
    return clean;
  }
}

async function fetchJson(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HEADERS, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

const playerPhotoCache = new Map();
async function lookupFighterPhoto(name = "", sport = "") {
  const clean = String(name || "").trim();
  if (!clean) return null;
  const key = `${sport.toLowerCase()}:${clean.toLowerCase()}`;
  if (playerPhotoCache.has(key)) return playerPhotoCache.get(key);

  let photo = null;

  // 1. For UFC / MMA, ESPN athlete search returns ultra-sharp transparent headshots
  if (/ufc|mma/i.test(sport)) {
    try {
      const es = await fetchJson(
        `https://site.web.api.espn.com/apis/search/v2?query=${encodeURIComponent(clean)}&limit=4&type=player`,
        7000
      );
      const targetLast = normName(clean).split(/\s+/).pop() || "";
      const item = (es?.results?.[0]?.contents || []).find(
        (c) => /mma|ufc/i.test(c.sport || c.league || "") && normName(c.displayName || "").includes(targetLast)
      );
      if (item?.image?.default) {
        photo = item.image.default;
      } else if (item?.uid) {
        const aId = item.uid.match(/a:(\d+)/)?.[1];
        if (aId) photo = `https://a.espncdn.com/i/headshots/mma/players/full/${aId}.png`;
      }
    } catch {
      // fall through to TheSportsDB
    }
  }

  // 2. TheSportsDB cutout/thumb (great for Boxing & MMA fallback)
  if (!photo) {
    try {
      const q = encodeURIComponent(clean);
      const data = await fetchJson(`https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p=${q}`, 7000);
      const players = Array.isArray(data?.player) ? data.player : [];
      const targetLast = normName(clean).split(/\s+/).pop() || "";
      const match =
        players.find((p) => /box|fight|mma|ufc/i.test(p.strSport || "") && normName(p.strPlayer).includes(targetLast)) ||
        players.find((p) => normName(p.strPlayer) === normName(clean)) ||
        players[0];
      photo = match?.strCutout || match?.strThumb || null;
    } catch {
      photo = null;
    }
  }

  playerPhotoCache.set(key, photo);
  return photo;
}

async function lookupBoxerPhoto(name = "") {
  return lookupFighterPhoto(name, "Boks");
}

function parseFootballStatus(comp, eventDateIso) {
  const state = comp?.status?.type?.state;
  if (state === "in") {
    const clock = comp?.status?.displayClock || "";
    return { status: "live", statusText: clock ? `Jonli • ${clock}` : "Jonli" };
  }
  if (state === "post") {
    const desc = (comp?.status?.type?.name || "").toLowerCase();
    if (desc.includes("postpon")) return { status: "pending", statusText: "Qoldirildi" };
    return { status: "finished", statusText: "Tugadi" };
  }
  const eventTime = Date.parse(eventDateIso);
  if (Number.isFinite(eventTime) && eventTime < Date.now() - 3 * 3600 * 1000) {
    return { status: "pending", statusText: "Natija kutilmoqda" };
  }
  return { status: "scheduled", statusText: "" };
}

function extractGoalScorers(comp, homeId, awayId) {
  const home = [];
  const away = [];
  const details = Array.isArray(comp?.details) ? comp.details : [];
  for (const d of details) {
    const isScore = d?.scoringPlay === true || /goal/i.test(d?.type?.text || "");
    if (!isScore) continue;
    const min = d?.clock?.displayValue || "";
    const player =
      d?.athletesInvolved?.[0]?.shortName ||
      d?.athletesInvolved?.[0]?.displayName ||
      "";
    if (!player) continue;
    const label = `${player}${min ? " " + min : ""}${d?.penaltyKick ? " (P)" : ""}${d?.ownGoal ? " (AG)" : ""}`;
    if (String(d?.team?.id) === String(homeId)) home.push(label);
    else if (String(d?.team?.id) === String(awayId)) away.push(label);
  }
  return { home, away };
}

async function fetchFootball() {
  const now = new Date();
  const dayOffsets = [-2, -1, 0, 1, 2, 3];
  const seenIds = new Set();
  const matches = [];

  for (const league of SOCCER_LEAGUES) {
    let leagueCount = 0;
    const dayPromises = dayOffsets.map((offset) => {
      const d = new Date(now.getTime() + offset * 86400000);
      const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.code}/scoreboard?dates=${fmtDateParam(d)}&limit=40`;
      return fetchJson(url).catch(() => null);
    });
    const responses = await Promise.all(dayPromises);

    for (const data of responses) {
      const events = Array.isArray(data?.events) ? data.events : [];
      for (const ev of events) {
        const uid = `espn-${league.code}-${ev.id}`;
        if (seenIds.has(uid)) continue;
        seenIds.add(uid);

        const comp = ev?.competitions?.[0];
        const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
        if (competitors.length < 2) continue;
        const home = competitors.find((c) => c.homeAway === "home") || competitors[0];
        const away = competitors.find((c) => c.homeAway === "away") || competitors[1];
        const dateIso = ev.date || comp.date;
        const { status, statusText } = parseFootballStatus(comp, dateIso);
        const scorers = extractGoalScorers(comp, home?.team?.id, away?.team?.id);
        const scoreNum = (c) => {
          if (status === "scheduled" || status === "pending") return null;
          const n = Number(c?.score);
          return Number.isFinite(n) ? n : null;
        };
        const venueObj = comp?.venue;
        const venue = [venueObj?.fullName, venueObj?.address?.city].filter(Boolean).join(", ");
        const sourceUrl =
          ev?.links?.find((l) => l.rel?.includes("summary"))?.href ||
          `https://www.espn.com/soccer/scoreboard/_/league/${league.code}`;

        matches.push({
          id: uid,
          league: league.name,
          leagueCode: league.code,
          date: dateIso,
          status,
          statusText,
          venue: venue || league.name,
          sourceUrl,
          home: {
            name: home?.team?.shortDisplayName || home?.team?.displayName || "Home",
            short: shortCode(home?.team),
            color: normalizeColor(home?.team?.color, home?.team?.displayName),
            logo: home?.team?.logo || null,
            score: scoreNum(home),
          },
          away: {
            name: away?.team?.shortDisplayName || away?.team?.displayName || "Away",
            short: shortCode(away?.team),
            color: normalizeColor(away?.team?.color, away?.team?.displayName),
            logo: away?.team?.logo || null,
            score: scoreNum(away),
          },
          scorersHome: scorers.home,
          scorersAway: scorers.away,
        });
        leagueCount += 1;
      }
    }
    console.log(`[Football] ${league.name}: fetched ${leagueCount} events`);
  }
  return matches;
}

function parseEspnMmaEvent(ev, sportLabel, defaultLeague) {
  const results = [];
  const competitions = Array.isArray(ev?.competitions) ? ev.competitions : [];
  if (competitions.length === 0) return results;

  const sortedComps = [...competitions].reverse().slice(0, 4);
  for (const comp of sortedComps) {
    const competitors = Array.isArray(comp?.competitors) ? comp.competitors : [];
    if (competitors.length < 2) continue;
    const a = competitors[0];
    const b = competitors[1];
    const nameA = a?.athlete?.displayName || a?.athlete?.shortName;
    const nameB = b?.athlete?.displayName || b?.athlete?.shortName;
    if (!nameA || !nameB) continue;

    const state = comp?.status?.type?.state || ev?.status?.type?.state;
    const status = state === "post" ? "finished" : state === "in" ? "live" : "scheduled";
    let winner = null;
    if (status === "finished") {
      if (a?.winner === true) winner = "A";
      else if (b?.winner === true) winner = "B";
    }
    const rawMethod = comp?.status?.result?.displayName || comp?.status?.type?.detail || "";
    const parsedResult = status === "finished"
      ? parseFightResult(rawMethod, nameA, nameB)
      : { winner: null, method: "", details: "" };
    if (!winner && parsedResult.winner) winner = parsedResult.winner;

    const recA = a?.records?.[0]?.summary || "";
    const recB = b?.records?.[0]?.summary || "";
    const venueObj = comp?.venue || ev?.competitions?.[0]?.venue;
    const venue = [venueObj?.fullName, venueObj?.address?.city, venueObj?.address?.country]
      .filter(Boolean)
      .join(", ");
    const broadcast = comp?.broadcasts?.[0]?.names?.[0] || ev?.competitions?.[0]?.broadcasts?.[0]?.names?.[0];
    const fullVenue = [venue || "E'lon qilinmagan", broadcast].filter(Boolean).join(" • ");
    const rawWeight = comp?.type?.abbreviation || comp?.type?.text || "";
    const uzWeight = translateWeightClass(rawWeight);
    const evName = ev?.shortName || ev?.name || defaultLeague;
    const niceLeague = cleanLeagueFromEvent(evName, defaultLeague);

    const photoA = a?.athlete?.headshot?.href || (a?.id ? `https://a.espncdn.com/i/headshots/mma/players/full/${a.id}.png` : null);
    const photoB = b?.athlete?.headshot?.href || (b?.id ? `https://a.espncdn.com/i/headshots/mma/players/full/${b.id}.png` : null);

    results.push({
      id: `espn-${sportLabel.toLowerCase()}-${comp.id || ev.id}`,
      sport: sportLabel,
      league: niceLeague,
      eventTitle: evName,
      date: comp.date || ev.date,
      timeTba: !comp.date && !ev.date,
      timeNote: status === "finished" ? "yakunlangan jang" : "asosiy karta boshlanishi",
      status,
      winner,
      resultMethod: status === "finished" ? parsedResult.method : "",
      resultDetails: status === "finished" ? parsedResult.details : "",
      weightTitle: [niceLeague, uzWeight].filter(Boolean).join(" • "),
      venue: fullVenue,
      sourceLabel: "espn.com",
      sourceUrl: ev?.links?.[0]?.href || `https://www.espn.com/mma/`,
      featured: comp === sortedComps[0],
      fighterA: {
        name: nameA,
        record: recA,
        photo: photoA,
        flagUrl: a?.athlete?.flag?.href || null,
        country: a?.athlete?.flag?.alt || "",
      },
      fighterB: {
        name: nameB,
        record: recB,
        photo: photoB,
        flagUrl: b?.athlete?.flag?.href || null,
        country: b?.athlete?.flag?.alt || "",
      },
    });
  }
  return results;
}

async function fetchEspnMma(slug, sportLabel, defaultLeague) {
  const now = new Date();
  const from = new Date(now.getTime() - 14 * 86400000);
  const to = new Date(now.getTime() + 60 * 86400000);
  const range = `${fmtDateParam(from)}-${fmtDateParam(to)}`;
  const url = `https://site.api.espn.com/apis/site/v2/sports/mma/${slug}/scoreboard?dates=${range}&limit=20`;
  try {
    const data = await fetchJson(url);
    const events = Array.isArray(data?.events) ? data.events : [];
    const parsed = events.flatMap((ev) => parseEspnMmaEvent(ev, sportLabel, defaultLeague));
    console.log(`[${sportLabel}] ${slug}: parsed ${parsed.length} bouts from ${events.length} cards`);
    return parsed;
  } catch (err) {
    console.warn(`[${sportLabel}] ${slug} failed: ${err.message}`);
    return [];
  }
}

async function fetchTheSportsDbBoxing() {
  const urls = [
    { url: "https://www.thesportsdb.com/api/v1/json/123/eventsnextleague.php?id=4445", status: "scheduled" },
    { url: "https://www.thesportsdb.com/api/v1/json/123/eventspastleague.php?id=4445", status: "finished" },
  ];
  const fights = [];
  for (const target of urls) {
    try {
      const data = await fetchJson(target.url);
      const events = Array.isArray(data?.events) ? data.events : [];
      for (const ev of events.slice(0, 12)) {
        const title = ev.strEvent || "";
        const parts = title.split(/\s+vs\.?\s+/i);
        const fA = ev.strHomeTeam || parts[0]?.trim();
        const fB = ev.strAwayTeam || parts[1]?.trim();
        if (!fA || !fB) continue;
        const dateStr = ev.strTimestamp
          ? (ev.strTimestamp.endsWith("Z") ? ev.strTimestamp : `${ev.strTimestamp}Z`)
          : ev.dateEvent
          ? `${ev.dateEvent}T${ev.strTime || "20:00:00"}Z`
          : null;
        if (!dateStr || Number.isNaN(Date.parse(dateStr))) continue;

        const parsedResult = target.status === "finished"
          ? parseFightResult(ev.strResult || "", fA, fB)
          : { winner: null, method: "", details: "" };
        const [detailsUz, photoA, photoB] = await Promise.all([
          parsedResult.details ? translateToUz(parsedResult.details) : Promise.resolve(""),
          lookupBoxerPhoto(fA),
          lookupBoxerPhoto(fB),
        ]);
        const rawLeagueLabel = (ev.strLeague || "").trim();
        const niceWeightTitle = !rawLeagueLabel || /^boxing$/i.test(rawLeagueLabel)
          ? "Professional boks jangi"
          : localizeTitleTerms(rawLeagueLabel);

        fights.push({
          id: `tsdb-boxing-${ev.idEvent}`,
          sport: "Boks",
          league: "Professional Boks",
          eventTitle: title,
          date: new Date(dateStr).toISOString(),
          timeTba: !ev.strTime || ev.strTime === "00:00:00",
          timeNote: target.status === "finished" ? "yakunlangan jang" : "taxminiy chiqish vaqti",
          status: target.status,
          winner: parsedResult.winner,
          resultMethod: target.status === "finished" ? parsedResult.method : "",
          resultDetails: detailsUz,
          weightTitle: niceWeightTitle,
          venue: [ev.strVenue, ev.strCity, ev.strCountry].filter(Boolean).join(", ") || "E'lon qilinmagan",
          sourceLabel: "thesportsdb.com",
          sourceUrl: "https://www.thesportsdb.com/league/4445-boxing",
          featured: false,
          fighterA: { name: fA, record: "", photo: photoA, country: "" },
          fighterB: { name: fB, record: "", photo: photoB, country: "" },
        });
      }
      console.log(`[Boks] TheSportsDB (${target.status}): fetched ${events.length} events`);
    } catch (err) {
      console.warn(`[Boks] TheSportsDB (${target.status}) failed: ${err.message}`);
    }
  }
  return fights;
}

async function enrichManualFights(manualFights = []) {
  const out = [];
  for (const f of manualFights) {
    const copy = structuredClone(f);
    copy.weightTitle = localizeTitleTerms(copy.weightTitle || "");
    if (!copy.league || copy.league === "UFC") {
      copy.league = cleanLeagueFromEvent(copy.eventTitle, copy.sport);
    }
    const [pA, pB] = await Promise.all([
      copy.fighterA?.photo ? Promise.resolve(copy.fighterA.photo) : lookupFighterPhoto(copy.fighterA?.name, copy.sport),
      copy.fighterB?.photo ? Promise.resolve(copy.fighterB.photo) : lookupFighterPhoto(copy.fighterB?.name, copy.sport),
    ]);
    if (pA && copy.fighterA) copy.fighterA.photo = pA;
    if (pB && copy.fighterB) copy.fighterB.photo = pB;
    out.push(copy);
  }
  return out;
}

async function fetchFullArticleText(selfApiUrl) {
  if (!selfApiUrl) return [];
  try {
    const full = await fetchJson(selfApiUrl, 8000);
    const storyHtml = full?.headlines?.[0]?.story || "";
    const paragraphs = stripHtmlToParagraphs(storyHtml);
    return paragraphs.slice(0, 6);
  } catch {
    return [];
  }
}

function unwrapCdata(str = "") {
  return String(str || "")
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1")
    .trim();
}

function getXmlTag(block = "", tag = "") {
  const rx = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = block.match(rx);
  return m ? decodeEntities(unwrapCdata(m[1])) : "";
}

function extractRssImage(block = "") {
  const mMedia = block.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i);
  if (mMedia) return decodeEntities(mMedia[1]);
  const mEnc = block.match(/<enclosure[^>]+url=["']([^"']+)["'][^>]*type=["']image\//i);
  if (mEnc) return decodeEntities(mEnc[1]);
  const mEnc2 = block.match(/<enclosure[^>]+type=["']image\/[^"']*["'][^>]+url=["']([^"']+)["']/i);
  if (mEnc2) return decodeEntities(mEnc2[1]);
  const mImg = block.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  if (mImg) return decodeEntities(mImg[1]);
  return null;
}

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

function translitUzCyrToLat(str = "") {
  return String(str || "")
    .replace(/([А-Яа-яЎўҚқҒғҲҳЁё])Е|(?<=\s|^)Е/g, (m, prev) => (prev ? `${CYR_TO_LAT[prev] || prev}e` : "Ye"))
    .replace(/(?<=\s|^)е/g, "ye")
    .replace(/[А-Яа-яЎўҚқҒғҲҳЁё]/g, (ch) => CYR_TO_LAT[ch] ?? ch)
    .replace(/«|»/g, '"');
}

function classifySport(title = "", summary = "", category = "", defaultSport = "Futbol") {
  const hay = `${category} ${title} ${summary}`.toLowerCase();
  if (/\bufc\b|дана уайт|dana white|махачев|топурия|чимаев|перейра|хабиб|octagon|raf 17/.test(hay)) return "UFC";
  if (/\bmma\b|\bммa\b|\bpfl\b|\bone championship\b|bellator|aca\b|царукян|рузибоев|нокаут.*октагон/.test(hay)) return "MMA";
  if (/бокс|boks|boxing|усик|usyk|фьюри|джошуа|альварес|канело|бенавидес|жалолов|мадримов|ахмадалиев|нокаут|раунд|wba|wbo|wbc|ibf/.test(hay)) return "Boks";
  if (/футбол|futbol|football|soccer|лига|апл|реал|барсел|арсенал|ливерпуль|челси|манчестер|ювентус|интер|милан|бавар|псж|месси|роналду|хусанов|шoмуродов/.test(hay)) return "Futbol";
  return defaultSport;
}

async function fetchRssNewsFeed(feed) {
  try {
    const xml = await fetchText(feed.url, 9500);
    const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
    const parsed = [];
    for (const b of blocks.slice(0, 14)) {
      let title = getXmlTag(b, "title");
      const link = getXmlTag(b, "link") || b.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] || "";
      const category = getXmlTag(b, "category");
      const pubRaw = getXmlTag(b, "pubDate") || getXmlTag(b, "dc:date") || "";
      const pubMs = Date.parse(pubRaw);
      const dateIso = Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : new Date().toISOString();
      const rawDesc = getXmlTag(b, "content:encoded") || getXmlTag(b, "description") || "";
      const img = extractRssImage(b);
      const paras = stripHtmlToParagraphs(rawDesc);
      let summary = paras[0] || decodeEntities(rawDesc.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
      if (!title || title.length < 10) continue;

      const sport = classifySport(title, summary, category, feed.sport);
      let isNativeUz = false;
      if (feed.nativeUzCyrillic) {
        title = translitUzCyrToLat(title);
        summary = translitUzCyrToLat(summary);
        isNativeUz = true;
      }

      parsed.push({
        id: `rss-${sport.toLowerCase()}-${Math.abs(link.split("").reduce((h, c) => ((h * 31 + c.charCodeAt(0)) | 0), 0)).toString(36)}`,
        sport,
        title,
        summary: summary.slice(0, 340),
        rawBody: isNativeUz ? summary : paras.slice(0, 4).join("\n\n").slice(0, 1800),
        date: dateIso,
        source: feed.source,
        url: link || "https://t.me/managersport_uzbot",
        image: img,
        type: "article",
        skipTranslate: isNativeUz,
      });
    }
    console.log(`[RSS] ${feed.source}: parsed ${parsed.length} items`);
    return parsed;
  } catch (err) {
    console.warn(`[RSS] ${feed.source} failed: ${err.message}`);
    return [];
  }
}

async function fetchNews(videos = []) {
  const espnFeeds = [
    { sport: "UFC", url: "https://site.api.espn.com/apis/site/v2/sports/mma/ufc/news?limit=10", source: "ESPN UFC" },
    { sport: "Futbol", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/news?limit=10", source: "ESPN Premier League" },
    { sport: "Futbol", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/news?limit=8", source: "ESPN La Liga" },
    { sport: "Futbol", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/ita.1/news?limit=8", source: "ESPN Serie A" },
    { sport: "Futbol", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/ger.1/news?limit=8", source: "ESPN Bundesliga" },
    { sport: "Futbol", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/news?limit=6", source: "ESPN UCL" },
  ];

  const [espnResults, rssResults] = await Promise.all([
    Promise.all(
      espnFeeds.map(async (feed) => {
        try {
          const data = await fetchJson(feed.url);
          const articles = Array.isArray(data?.articles) ? data.articles : [];
          console.log(`[News] ${feed.source}: fetched ${articles.length} articles`);
          return articles
            .filter((a) => a?.headline)
            .map((a) => {
              const bestImg = (a.images || []).sort((x, y) => (y.width || 0) - (x.width || 0))[0]?.url || null;
              return {
                id: `news-${feed.sport.toLowerCase()}-${a.dataSourceIdentifier || a.id || Math.random().toString(36).slice(2, 8)}`,
                sport: feed.sport,
                title: a.headline,
                summary: a.description || "",
                selfApiUrl: a.links?.api?.self?.href || null,
                date: a.published || new Date().toISOString(),
                source: feed.source,
                url: a.links?.web?.href || "https://www.espn.com/",
                image: bestImg,
                type: "article",
              };
            });
        } catch (err) {
          console.warn(`[News] ${feed.source} failed: ${err.message}`);
          return [];
        }
      })
    ),
    Promise.all(NEWS_RSS_FEEDS.map(fetchRssNewsFeed)),
  ]);

  const allRaw = [...espnResults.flat(), ...rssResults.flat()];

  // Deduplicate by normalized title prefix
  const seenTitles = new Set();
  const uniqueRaw = [];
  for (const item of allRaw.sort((a, b) => Date.parse(b.date) - Date.parse(a.date))) {
    const key = normName(item.title).slice(0, 42);
    if (!key || seenTitles.has(key)) continue;
    seenTitles.add(key);
    uniqueRaw.push(item);
  }

  // Enforce rolling 3-day freshness window per sport, prioritizing UZ/regional portals (Sports.uz, Championat.com) + crisp images!
  const cutoffMs = Date.now() - NEWS_MAX_AGE_MS;
  const sportsLimits = { Futbol: 24, UFC: 14, Boks: 14, MMA: 10 };
  const sportsOrder = ["Futbol", "UFC", "Boks", "MMA"];
  const selected = [];
  const isPriority = (src = "") => /sports\.uz|championat|sport-express/i.test(src);

  for (const sp of sportsOrder) {
    const spAll = uniqueRaw.filter((i) => i.sport === sp);
    const spFresh = spAll.filter((i) => Date.parse(i.date) >= cutoffMs);
    const pool = spFresh.length >= 6 ? spFresh : spAll;
    // Guarantee strong mix of Sports.uz / Championat / Sport-Express + global top outlets with images
    const prio = pool.filter((i) => isPriority(i.source) && i.image).slice(0, 10);
    const rest = pool.filter((i) => !prio.includes(i) && i.image);
    const noImg = pool.filter((i) => !i.image);
    const orderedPool = [...prio, ...rest, ...noImg];
    const picked = orderedPool.slice(0, sportsLimits[sp] || 10);
    console.log(`[News] Selected ${sp}: ${picked.length} (${prio.length} UZ/CIS priority, ${spFresh.length} within 72h)`);
    selected.push(...picked);
  }

  // Sort strictly newest first (oldest automatically rolls off!)
  selected.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const capped = selected.slice(0, 62);

  console.log(`[News] Fetching full stories & translating ${capped.length} articles to Uzbek...`);
  for (let i = 0; i < capped.length; i += 6) {
    const batch = capped.slice(i, i + 6);
    await Promise.all(
      batch.map(async (item) => {
        if (item.skipTranslate) {
          item.body = [item.summary].filter(Boolean);
          item.lang = "uz";
          delete item.skipTranslate;
          delete item.rawBody;
          return;
        }
        const origTitle = item.title;
        const origSummary = item.summary;
        let bodySource = item.rawBody || origSummary;
        if (item.selfApiUrl) {
          const rawParas = await fetchFullArticleText(item.selfApiUrl);
          if (rawParas.length > 0) bodySource = rawParas.join("\n\n");
        }
        const [uzTitle, uzSummary, uzBody] = await Promise.all([
          translateToUz(origTitle),
          origSummary ? translateToUz(origSummary) : Promise.resolve(""),
          bodySource && bodySource !== origSummary ? translateToUz(bodySource) : Promise.resolve(""),
        ]);
        item.title = uzTitle;
        item.summary = uzSummary || (uzBody.split(/\n{2,}/)[0] || "");
        const finalBody = uzBody || item.summary;
        item.body = finalBody
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter(Boolean);
        item.lang = uzTitle !== origTitle ? "uz" : "en";
        delete item.selfApiUrl;
        delete item.rawBody;
        delete item.skipTranslate;
      })
    );
  }

  // Mix newest video-news highlights per sport (including Setanta Sports match reviews!)
  const videoNewsItems = [];
  for (const sp of sportsOrder) {
    const spVids = videos.filter((v) => v.sport === sp).slice(0, sp === "Futbol" ? 5 : 3);
    for (const v of spVids) {
      videoNewsItems.push({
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

  const combined = [...capped, ...videoNewsItems].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return combined.slice(0, 76);
}

function parseViewsCount(str = "") {
  const s = String(str || "").toUpperCase().trim();
  if (!s) return 0;
  const num = parseFloat(s.replace(/[^0-9.]/g, "")) || 0;
  if (s.includes("M")) return num * 1000000;
  if (s.includes("K")) return num * 1000;
  return num;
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

function deduplicateVideosList(list = []) {
  const best = new Map();
  for (const v of list) {
    const key = `${v.sport}|${videoDedupKey(v.title)}`;
    if (!best.has(key)) {
      best.set(key, v);
    } else if (parseViewsCount(v.views) > parseViewsCount(best.get(key).views)) {
      best.set(key, v);
    }
  }
  return Array.from(best.values()).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

function cleanPromoText(str = "") {
  return String(str || "")
    .replace(/\s*(?:забирай|получи|получите|используй|по промокоду|с промокодом|promo-kodi|promokod|@betboom|betboom|fonbet|winline|1xbet|mostbet|parimatch|фрибет|bepul garov)[\s\S]*$/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function formatViewsUz(count) {
  const n = Number(count);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(n);
}

async function fetchVideos() {
  const collected = [];
  const seenVid = new Set();
  await Promise.all(
    YOUTUBE_FEEDS.map(async (feed) => {
      try {
        const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${feed.id}`, 9000);
        const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) || [];
        let added = 0;
        for (const entry of entries.slice(0, 9)) {
          const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
          const rawTitle = decodeEntities(entry.match(/<title>([^<]+)<\/title>/)?.[1] || "").trim();
          const titleRaw = cleanPromoText(rawTitle);
          const published = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() || new Date().toISOString();
          const viewsRaw = entry.match(/views="(\d+)"/)?.[1] || "";
          if (!videoId || !titleRaw || seenVid.has(videoId)) continue;
          // Skip low-signal holiday greetings or tiny repost captions
          if (/merry christmas|happy holidays|happy new year|instagram|@|via /i.test(titleRaw) && titleRaw.length < 48) continue;
          // Skip Georgian/Ukrainian duplicate highlight uploads on Setanta (keep RU/UZ/EN highest-viewed!)
          if (/setanta/i.test(feed.channel) && (/[\u10A0-\u10FF]/.test(titleRaw) || /\bогляд\b|[іїє]/i.test(titleRaw))) continue;
          seenVid.add(videoId);
          collected.push({
            id: `yt-${videoId}`,
            videoId,
            sport: feed.sport,
            title: titleRaw,
            channel: feed.channel,
            date: published,
            views: formatViewsUz(viewsRaw),
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`,
            url: `https://www.youtube.com/watch?v=${videoId}`,
            tag: feed.tag,
          });
          added += 1;
        }
        console.log(`[Videos] ${feed.channel}: fetched ${added} videos`);
      } catch (err) {
        console.warn(`[Videos] ${feed.channel} failed: ${err.message}`);
      }
    })
  );

  // Sort newest first, prioritize Setanta / UFC Eurasia / match-review channels, keep 80 awesome videos!
  collected.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const caps = { Futbol: 30, Boks: 18, UFC: 20, MMA: 12 };
  const prioCh = (ch = "") => /setanta|ufc eurasia|okko/i.test(ch);
  const balanced = [];
  for (const sp of ["Futbol", "UFC", "Boks", "MMA"]) {
    const spAll = collected.filter((v) => v.sport === sp);
    const prio = spAll.filter((v) => prioCh(v.channel)).slice(0, sp === "Futbol" ? 16 : 8);
    const rest = spAll.filter((v) => !prio.includes(v));
    const chosen = [...prio, ...rest].slice(0, caps[sp] || 12);
    balanced.push(...chosen);
  }
  balanced.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  console.log(`[Videos] Translating ${balanced.length} video titles to Uzbek...`);
  for (let i = 0; i < balanced.length; i += 8) {
    const batch = balanced.slice(i, i + 8);
    await Promise.all(
      batch.map(async (v) => {
        if (/setanta uzbekistan/i.test(v.channel)) return; // Already Uzbek!
        v.title = await translateToUz(v.title);
      })
    );
  }
  const unique = deduplicateVideosList(balanced);
  console.log(`[Videos] Deduplicated: ${balanced.length} -> ${unique.length} unique videos`);
  return unique;
}

function deduplicateFights(list = []) {
  const seen = new Map();
  for (const f of list) {
    const names = [normName(f.fighterA?.name), normName(f.fighterB?.name)].sort().join("|");
    const dayKey = String(f.date || "").slice(0, 10);
    const pairKey = `${names}:${dayKey}`;
    if (!seen.has(pairKey)) {
      seen.set(pairKey, f);
    } else {
      const existing = seen.get(pairKey);
      // Keep richer entry (prefer one with title/photos/records)
      const score = (x) =>
        (x.fighterA?.photo ? 2 : 0) +
        (x.fighterB?.photo ? 2 : 0) +
        (x.fighterA?.record ? 1 : 0) +
        (/titul/i.test(x.weightTitle || "") ? 3 : 0);
      if (score(f) > score(existing)) seen.set(pairKey, f);
    }
  }
  return Array.from(seen.values());
}

function mergeById(primary, secondary) {
  const map = new Map();
  for (const item of secondary) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of primary) {
    if (item?.id) map.set(item.id, item);
  }
  return Array.from(map.values());
}

async function main() {
  const existingEvents = await readJsonSafe(path.join(DATA_DIR, "events.json"), {
    meta: {},
    fights: [],
    football: [],
  });
  const manual = await readJsonSafe(path.join(DATA_DIR, "manual-events.json"), {
    fights: [],
    football: [],
  });

  // Fetch videos first so newest video-news can be mixed into the news feed!
  const [football, ufc, pfl, boxing, enrichedManual, videos] = await Promise.all([
    fetchFootball(),
    fetchEspnMma("ufc", "UFC", "UFC"),
    fetchEspnMma("pfl", "MMA", "PFL"),
    fetchTheSportsDbBoxing(),
    enrichManualFights(manual.fights || []),
    fetchVideos(),
  ]);
  const news = await fetchNews(videos);

  const fetchedFights = [...ufc, ...pfl, ...boxing];
  const anyLive = football.length > 0 || fetchedFights.length > 0;

  const mergedFights = deduplicateFights(
    fetchedFights.length > 0
      ? mergeById(fetchedFights, enrichedManual)
      : mergeById(enrichedManual, existingEvents.fights || [])
  ).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  const mergedFootball = (
    football.length > 0
      ? mergeById(football, manual.football || [])
      : mergeById(manual.football || [], existingEvents.football || [])
  ).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  const outputEvents = {
    meta: {
      updatedAt: new Date().toISOString(),
      mode: anyLive ? "live" : existingEvents.meta?.mode || "seed",
      sources: ["ESPN Public API", "TheSportsDB", "YouTube RSS", "ARENA Curated"],
      counts: {
        fights: mergedFights.length,
        football: mergedFootball.length,
        news: news.length,
        videos: videos.length,
      },
    },
    fights: mergedFights,
    football: mergedFootball,
  };

  await fs.writeFile(
    path.join(DATA_DIR, "events.json"),
    JSON.stringify(outputEvents, null, 2) + "\n",
    "utf8"
  );

  if (news.length > 0) {
    await fs.writeFile(
      path.join(DATA_DIR, "news.json"),
      JSON.stringify({ updatedAt: new Date().toISOString(), items: news }, null, 2) + "\n",
      "utf8"
    );
  }

  if (videos.length > 0) {
    await fs.writeFile(
      path.join(DATA_DIR, "videos.json"),
      JSON.stringify({ updatedAt: new Date().toISOString(), items: videos }, null, 2) + "\n",
      "utf8"
    );
  }

  console.log(
    `Done! Mode=${outputEvents.meta.mode} | Fights=${mergedFights.length} | Football=${mergedFootball.length} | News=${news.length} | Videos=${videos.length}`
  );
}

main().catch((err) => {
  console.error("Fatal updater error:", err);
  process.exit(1);
});
