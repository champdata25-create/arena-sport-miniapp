/**
 * ARENA Sport Mini App — 24/7 Live Data Updater
 * Runs via GitHub Actions (Node.js 20+, zero dependencies).
 * Fetches upcoming & finished events from ESPN Public API + TheSportsDB,
 * merges curated events from data/manual-events.json, and writes:
 *   - data/events.json
 *   - data/news.json
 */

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; ARENA-Sport-MiniApp/1.0; +https://github.com/)",
  Accept: "application/json",
};

const SOCCER_LEAGUES = [
  { code: "eng.1", name: "Premier League" },
  { code: "esp.1", name: "La Liga" },
  { code: "ita.1", name: "Serie A" },
  { code: "ger.1", name: "Bundesliga" },
  { code: "fra.1", name: "Ligue 1" },
  { code: "uefa.champions", name: "Champions League" },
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

  // Only inspect first sentence for winner/method (avoids co-main event confusion!)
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

const translateCache = new Map();
async function translateToUz(text = "") {
  const clean = String(text || "").trim();
  if (!clean) return "";
  if (translateCache.has(clean)) return translateCache.get(clean);

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=uz&dt=t&q=${encodeURIComponent(clean)}`;
  try {
    const res = await fetchJson(url, 8000);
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

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function parseFootballStatus(comp, eventDateIso) {
  const state = comp?.status?.type?.state;
  const detail = comp?.status?.type?.shortDetail || "";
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
  return { status: "scheduled", statusText: detail && detail.includes("PM") ? "" : "" };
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
  // ESPN soccer scoreboard accepts single-day ?dates=YYYYMMDD (ranges return HTTP 400)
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

  // Pick main card top bouts (up to 4 per card to keep UI clean & crisp)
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
    const rawMethod =
      comp?.status?.result?.displayName ||
      comp?.status?.type?.detail ||
      "";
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
    const fullVenue = [venue || "TBA", broadcast].filter(Boolean).join(" • ");
    const weight = comp?.type?.abbreviation || comp?.type?.text || "";
    const evName = ev?.shortName || ev?.name || defaultLeague;

    results.push({
      id: `espn-${sportLabel.toLowerCase()}-${comp.id || ev.id}`,
      sport: sportLabel,
      league: defaultLeague,
      eventTitle: evName,
      date: comp.date || ev.date,
      timeTba: !comp.date && !ev.date,
      timeNote: status === "finished" ? "yakunlangan jang" : "asosiy karta boshlanishi",
      status,
      winner,
      resultMethod: status === "finished" ? parsedResult.method : "",
      resultDetails: status === "finished" ? parsedResult.details : "",
      weightTitle: [evName, weight].filter(Boolean).join(" • "),
      venue: fullVenue,
      sourceLabel: "espn.com",
      sourceUrl: ev?.links?.[0]?.href || `https://www.espn.com/mma/`,
      featured: comp === sortedComps[0],
      fighterA: {
        name: nameA,
        record: recA,
        country: "",
        flag: sportLabel === "UFC" ? "🥋" : "🥊",
      },
      fighterB: {
        name: nameB,
        record: recB,
        country: "",
        flag: sportLabel === "UFC" ? "🥋" : "🥊",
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
        const detailsUz = parsedResult.details
          ? await translateToUz(parsedResult.details)
          : "";
        const rawLeagueLabel = (ev.strLeague || "").trim();
        const niceWeightTitle = !rawLeagueLabel || /^boxing$/i.test(rawLeagueLabel)
          ? "Professional boks jangi"
          : rawLeagueLabel;

        fights.push({
          id: `tsdb-boxing-${ev.idEvent}`,
          sport: "Boks",
          league: "Boks",
          eventTitle: title,
          date: new Date(dateStr).toISOString(),
          timeTba: !ev.strTime || ev.strTime === "00:00:00",
          timeNote: target.status === "finished" ? "yakunlangan jang" : "taxminiy chiqish vaqti",
          status: target.status,
          winner: parsedResult.winner,
          resultMethod: target.status === "finished" ? parsedResult.method : "",
          resultDetails: detailsUz,
          resultDetailsOriginal: parsedResult.details || "",
          weightTitle: niceWeightTitle,
          venue: [ev.strVenue, ev.strCity, ev.strCountry].filter(Boolean).join(", ") || "TBA",
          sourceLabel: "thesportsdb.com",
          sourceUrl: "https://www.thesportsdb.com/league/4445-boxing",
          featured: false,
          fighterA: { name: fA, record: "", country: "", flag: "🥊" },
          fighterB: { name: fB, record: "", country: "", flag: "🥊" },
        });
      }
      console.log(`[Boks] TheSportsDB (${target.status}): fetched ${events.length} events`);
    } catch (err) {
      console.warn(`[Boks] TheSportsDB (${target.status}) failed: ${err.message}`);
    }
  }
  return fights;
}

async function fetchNews() {
  const feeds = [
    { sport: "UFC", url: "https://site.api.espn.com/apis/site/v2/sports/mma/ufc/news?limit=6", source: "ESPN MMA" },
    { sport: "Futbol", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/news?limit=6", source: "ESPN Premier League" },
    { sport: "Futbol", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/news?limit=5", source: "ESPN La Liga" },
    { sport: "Futbol", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/news?limit=5", source: "ESPN UCL" },
  ];
  const items = [];
  for (const feed of feeds) {
    try {
      const data = await fetchJson(feed.url);
      const articles = Array.isArray(data?.articles) ? data.articles : [];
      for (const a of articles) {
        if (!a?.headline) continue;
        items.push({
          id: `news-${feed.sport.toLowerCase()}-${a.dataSourceIdentifier || a.id || Math.random().toString(36).slice(2, 8)}`,
          sport: feed.sport,
          title: a.headline,
          summary: a.description || "",
          date: a.published || new Date().toISOString(),
          source: feed.source,
          url: a.links?.web?.href || "https://www.espn.com/",
          image: a.images?.[0]?.url || null,
        });
      }
      console.log(`[News] ${feed.source}: fetched ${articles.length} articles`);
    } catch (err) {
      console.warn(`[News] ${feed.source} failed: ${err.message}`);
    }
  }
  const sorted = items.sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 22);
  console.log(`[News] Translating ${sorted.length} articles to Uzbek...`);
  // Translate headlines & summaries in small batches to avoid rate limits
  for (let i = 0; i < sorted.length; i += 4) {
    const batch = sorted.slice(i, i + 4);
    await Promise.all(
      batch.map(async (item) => {
        const origTitle = item.title;
        const origSummary = item.summary;
        const [uzTitle, uzSummary] = await Promise.all([
          translateToUz(origTitle),
          origSummary ? translateToUz(origSummary) : Promise.resolve(""),
        ]);
        item.titleOriginal = origTitle;
        item.summaryOriginal = origSummary;
        item.title = uzTitle;
        item.summary = uzSummary;
        item.lang = uzTitle !== origTitle ? "uz" : "en";
      })
    );
  }
  return sorted;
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
  const existingNews = await readJsonSafe(path.join(DATA_DIR, "news.json"), {
    updatedAt: new Date().toISOString(),
    items: [],
  });

  const [football, ufc, pfl, boxing, news] = await Promise.all([
    fetchFootball(),
    fetchEspnMma("ufc", "UFC", "UFC"),
    fetchEspnMma("pfl", "MMA", "PFL"),
    fetchTheSportsDbBoxing(),
    fetchNews(),
  ]);

  const fetchedFights = [...ufc, ...pfl, ...boxing];
  const anyLive = football.length > 0 || fetchedFights.length > 0;

  // Keep manual/curated fights always included, plus live fetched fights
  const mergedFights = (
    fetchedFights.length > 0
      ? mergeById(fetchedFights, manual.fights || [])
      : mergeById(manual.fights || [], existingEvents.fights || [])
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
      sources: ["ESPN Public API", "TheSportsDB", "ARENA Curated"],
      counts: {
        fights: mergedFights.length,
        football: mergedFootball.length,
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
  } else if (!existingNews.items?.length) {
    console.warn("[News] No live articles returned; keeping existing news.json");
  }

  console.log(
    `Done! Mode=${outputEvents.meta.mode} | Fights=${mergedFights.length} | Football=${mergedFootball.length} | News=${news.length}`
  );
}

main().catch((err) => {
  console.error("Fatal updater error:", err);
  process.exit(1);
});
