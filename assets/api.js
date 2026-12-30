/**
 * ARENA Sport — Data Loader
 * Primary source: ./data/*.json (auto-updated 24/7 by GitHub Actions on GitHub Pages)
 * Optional live refresh: checks ESPN public JSON endpoints in browser when user taps refresh.
 */

const CACHE_KEY = "arena_sport_cache_v1";

function pad2(n) {
  return String(n).padStart(2, "0");
}

function fmtDateParam(d) {
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
}

async function fetchJson(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function loadInitialData() {
  const bust = `?v=${Math.floor(Date.now() / 60000)}`;
  try {
    const [events, news, videos] = await Promise.all([
      fetchJson(`./data/events.json${bust}`),
      fetchJson(`./data/news.json${bust}`).catch(() => ({ items: [] })),
      fetchJson(`./data/videos.json${bust}`).catch(() => ({ items: [] })),
    ]);

    const payload = {
      meta: events.meta || { updatedAt: new Date().toISOString(), mode: "seed" },
      fights: Array.isArray(events.fights) ? events.fights : [],
      football: Array.isArray(events.football) ? events.football : [],
      news: Array.isArray(news.items) ? news.items : [],
      videos: Array.isArray(videos.items) ? videos.items : [],
    };

    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota
    }
    return payload;
  } catch (err) {
    console.warn("Static JSON load failed, trying local cache:", err);
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) return JSON.parse(cached);
    } catch {
      // ignore
    }
    return {
      meta: { updatedAt: new Date().toISOString(), mode: "offline" },
      fights: [],
      football: [],
      news: [],
      videos: [],
    };
  }
}

/**
 * Lightweight browser-side live refresh against ESPN's public scoreboard.
 * If blocked by CORS or network, silently returns null and keeps GitHub JSON data.
 */
export async function tryLiveEspnRefresh() {
  const now = new Date();
  const range = `${fmtDateParam(new Date(now.getTime() - 2 * 86400000))}-${fmtDateParam(new Date(now.getTime() + 5 * 86400000))}`;
  const leagues = [
    { code: "eng.1", name: "Premier League" },
    { code: "esp.1", name: "La Liga" },
    { code: "uefa.champions", name: "Champions League" },
  ];

  const liveFootball = [];
  for (const l of leagues) {
    try {
      const data = await fetchJson(
        `https://site.api.espn.com/apis/site/v2/sports/soccer/${l.code}/scoreboard?dates=${range}&limit=25`,
        5500
      );
      const events = Array.isArray(data?.events) ? data.events : [];
      for (const ev of events) {
        const comp = ev?.competitions?.[0];
        const comps = Array.isArray(comp?.competitors) ? comp.competitors : [];
        if (comps.length < 2) continue;
        const home = comps.find((c) => c.homeAway === "home") || comps[0];
        const away = comps.find((c) => c.homeAway === "away") || comps[1];
        const state = comp?.status?.type?.state;
        const status = state === "in" ? "live" : state === "post" ? "finished" : "scheduled";
        const clock = comp?.status?.displayClock || "";
        const statusText = status === "live" ? (clock ? `Jonli • ${clock}` : "Jonli") : status === "finished" ? "Tugadi" : "";

        const scorersHome = [];
        const scorersAway = [];
        for (const d of comp?.details || []) {
          if (!d?.scoringPlay) continue;
          const label = `${d?.athletesInvolved?.[0]?.shortName || ""} ${d?.clock?.displayValue || ""}`.trim();
          if (!label) continue;
          if (String(d?.team?.id) === String(home?.team?.id)) scorersHome.push(label);
          else scorersAway.push(label);
        }

        const colorHex = (c) => (c && /^[0-9a-fA-F]{6}$/.test(c) ? `#${c}` : "#1e4fa3");
        const abbr = (t) => ((t?.abbreviation || t?.shortDisplayName || "FC").replace(/\s+/g, "").slice(0, 2).toUpperCase());

        liveFootball.push({
          id: `espn-${l.code}-${ev.id}`,
          league: l.name,
          leagueCode: l.code,
          date: ev.date || comp.date,
          status,
          statusText,
          venue: [comp?.venue?.fullName, comp?.venue?.address?.city].filter(Boolean).join(", ") || l.name,
          sourceUrl: ev?.links?.[0]?.href || `https://www.espn.com/soccer/`,
          home: {
            name: home?.team?.shortDisplayName || home?.team?.displayName || "Home",
            short: abbr(home?.team),
            color: colorHex(home?.team?.color),
            logo: home?.team?.logo || null,
            score: status === "scheduled" ? null : Number(home?.score ?? 0),
          },
          away: {
            name: away?.team?.shortDisplayName || away?.team?.displayName || "Away",
            short: abbr(away?.team),
            color: colorHex(away?.team?.color),
            logo: away?.team?.logo || null,
            score: status === "scheduled" ? null : Number(away?.score ?? 0),
          },
          scorersHome,
          scorersAway,
        });
      }
    } catch {
      // CORS or offline — ignore silently
    }
  }

  return liveFootball.length > 0 ? liveFootball : null;
}
