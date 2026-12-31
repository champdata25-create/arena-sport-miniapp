/**
 * ARENA Sport Telegram Mini App — Main Controller
 */

import { fetchFullArticle, loadInitialData, looksNonUzbek, translateItemsOnClient, tryLiveEspnRefresh } from "./api.js";
import {
  renderFightDetailSheet,
  renderFightsView,
  renderFootballDetailSheet,
  renderFootballView,
  renderHomeView,
  renderNewsDetailSheet,
  renderNewsView,
  renderSavedSheet,
  renderVideoPlayerSheet,
  renderVideoView,
} from "./ui.js";
import {
  formatDateUz,
  formatTimeUz,
  getTelegramApp,
  haptic,
  initTelegramApp,
  openExternalUrl,
  shareToTelegram,
} from "./utils.js";

const SAVED_KEY = "arena_sport_saved_v1";

function loadSavedSet() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

function persistSavedSet(set) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // ignore
  }
}

const state = {
  tab: "home",
  homeSport: "Hammasi",
  fightFilter: "Hammasi",
  footballFilter: "Hammasi",
  footballLeague: "Barcha ligalar",
  videoFilter: "Hammasi",
  newsFilter: "Hammasi",
  search: "",
  refreshing: false,
  meta: { updatedAt: new Date().toISOString(), mode: "seed" },
  fights: [],
  football: [],
  news: [],
  videos: [],
  saved: loadSavedSet(),
  openSheet: null,
};

const viewContainer = document.getElementById("viewContainer");
const bottomNav = document.getElementById("bottomNav");
const sheetBackdrop = document.getElementById("sheetBackdrop");
const sheetContent = document.getElementById("sheetContent");
const toastEl = document.getElementById("toast");

let toastTimer = null;
function showToast(msg) {
  clearTimeout(toastTimer);
  toastEl.textContent = msg;
  toastEl.hidden = false;
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, 2200);
}

function syncNavUI() {
  bottomNav.querySelectorAll(".nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === state.tab);
  });
}

function render({ preserveSearchFocus = false } = {}) {
  const prevSelectionStart = preserveSearchFocus
    ? document.getElementById("searchInput")?.selectionStart ?? null
    : null;

  let html = "";
  switch (state.tab) {
    case "fights":
      html = renderFightsView(state);
      break;
    case "football":
      html = renderFootballView(state);
      break;
    case "video":
      html = renderVideoView(state);
      break;
    case "news":
      html = renderNewsView(state);
      break;
    default:
      html = renderHomeView(state);
  }

  viewContainer.innerHTML = html;
  syncNavUI();

  if (preserveSearchFocus) {
    const input = document.getElementById("searchInput");
    if (input) {
      input.focus();
      if (prevSelectionStart !== null) {
        input.setSelectionRange(prevSelectionStart, prevSelectionStart);
      }
    }
  }
}

function openSheet(html, meta) {
  state.openSheet = meta;
  sheetContent.innerHTML = html;
  sheetBackdrop.hidden = false;
  document.body.style.overflow = "hidden";
  const tg = getTelegramApp();
  if (tg?.BackButton) tg.BackButton.show();
}

function closeSheet() {
  if (sheetBackdrop.hidden) return;
  sheetBackdrop.hidden = true;
  sheetContent.innerHTML = "";
  state.openSheet = null;
  document.body.style.overflow = "";
  const tg = getTelegramApp();
  if (tg?.BackButton) tg.BackButton.hide();
}

function toggleBookmark(id) {
  if (!id) return;
  if (state.saved.has(id)) {
    state.saved.delete(id);
    showToast("Saqlanganlardan olib tashlandi");
  } else {
    state.saved.add(id);
    showToast("Eslatma uchun saqlandi ✓");
  }
  persistSavedSet(state.saved);
  haptic("light");
  render();

  // Keep open sheet updated if relevant
  if (state.openSheet?.type === "fight" && state.openSheet.id === id) {
    const fight = state.fights.find((f) => f.id === id);
    if (fight) sheetContent.innerHTML = renderFightDetailSheet(fight, state.saved.has(id));
  } else if (state.openSheet?.type === "football" && state.openSheet.id === id) {
    const match = state.football.find((m) => m.id === id);
    if (match) sheetContent.innerHTML = renderFootballDetailSheet(match, state.saved.has(id));
  } else if (state.openSheet?.type === "saved") {
    sheetContent.innerHTML = renderSavedSheet(state);
  }
}

function switchTab(tab, opts = {}) {
  if (state.tab === tab && !opts.force) return;
  state.tab = tab;
  state.search = "";
  haptic("selection");
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
}

async function refreshData() {
  if (state.refreshing) return;
  state.refreshing = true;
  haptic("light");
  render();

  try {
    const latest = await loadInitialData({ force: true });
    state.meta = latest.meta;
    state.fights = latest.fights;
    state.football = latest.football;
    state.news = latest.news;
    state.videos = latest.videos;

    // Bonus: try live ESPN soccer refresh directly if browser CORS permits
    const liveFootball = await tryLiveEspnRefresh();
    if (liveFootball?.length) {
      const merged = new Map(state.football.map((m) => [m.id, m]));
      for (const m of liveFootball) merged.set(m.id, m);
      state.football = Array.from(merged.values());
      state.meta = {
        ...state.meta,
        mode: "live",
        updatedAt: new Date().toISOString(),
      };
      showToast("Jonli natijalar yangilandi ✓");
    } else {
      showToast("Ma'lumotlar yangilandi ✓");
    }
  } catch {
    showToast("Serverga ulanib bo'lmadi, kesh ko'rsatilmoqda");
  } finally {
    state.refreshing = false;
    render();
  }
}

/* ---------- Delegated Event Listeners ---------- */
bottomNav.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-tab]");
  if (!btn) return;
  switchTab(btn.dataset.tab);
});

sheetBackdrop.addEventListener("click", (e) => {
  if (e.target === sheetBackdrop) closeSheet();
});

document.addEventListener("click", (e) => {
  // Bookmark toggle inside card
  const bmBtn = e.target.closest("[data-bookmark], [data-sheet-bookmark]");
  if (bmBtn) {
    e.stopPropagation();
    toggleBookmark(bmBtn.dataset.bookmark || bmBtn.dataset.sheetBookmark);
    return;
  }

  // External link
  const extEl = e.target.closest("[data-external-link]");
  if (extEl) {
    e.preventDefault();
    e.stopPropagation();
    haptic("light");
    openExternalUrl(extEl.dataset.externalLink);
    return;
  }

  // Share buttons
  const shareFightBtn = e.target.closest("[data-share-fight]");
  if (shareFightBtn) {
    const f = state.fights.find((x) => x.id === shareFightBtn.dataset.shareFight);
    if (f) {
      const when = f.status === "finished"
        ? `Natija: ${f.resultMethod}`
        : `${formatDateUz(f.date, false)}, ${f.timeTba ? "vaqti TBA" : formatTimeUz(f.date) + " (UZ)"}`;
      shareToTelegram(`${f.sport}: ${f.fighterA.name} vs ${f.fighterB.name}\n${when}\n${f.weightTitle || ""}`);
    }
    return;
  }

  const shareFootballBtn = e.target.closest("[data-share-football]");
  if (shareFootballBtn) {
    const m = state.football.find((x) => x.id === shareFootballBtn.dataset.shareFootball);
    if (m) {
      const info = m.status === "finished" || m.status === "live"
        ? `Hisob: ${m.home.score ?? 0}:${m.away.score ?? 0}`
        : `${formatDateUz(m.date, false)}, ${formatTimeUz(m.date)} (UZ)`;
      shareToTelegram(`⚽ ${m.league}\n${m.home.name} vs ${m.away.name}\n${info}`);
    }
    return;
  }

  const shareNewsBtn = e.target.closest("[data-share-news]");
  if (shareNewsBtn) {
    const n = state.news.find((x) => x.id === shareNewsBtn.dataset.shareNews);
    if (n) {
      shareToTelegram(`${n.sport}: ${n.title}\n\n${n.summary || ""}`);
    }
    return;
  }

  const shareVideoBtn = e.target.closest("[data-share-video]");
  if (shareVideoBtn) {
    const id = shareVideoBtn.dataset.shareVideo;
    const v = state.videos.find((x) => x.id === id) || state.news.find((x) => x.id === id);
    if (v) {
      shareToTelegram(`${v.sport} video: ${v.title}\n${v.url || ""}`);
    }
    return;
  }

  if (e.target.closest("[data-close-sheet]")) {
    closeSheet();
    return;
  }

  // Refresh button
  if (e.target.closest("[data-refresh]")) {
    refreshData();
    return;
  }

  // Open saved sheet
  if (e.target.closest("[data-open-saved]")) {
    haptic("light");
    openSheet(renderSavedSheet(state), { type: "saved" });
    return;
  }

  // Navigation shortcuts
  const gotoTab = e.target.closest("[data-goto-tab]");
  if (gotoTab) {
    switchTab(gotoTab.dataset.gotoTab);
    return;
  }
  if (e.target.closest("[data-goto-archive]")) {
    state.footballFilter = "Arxiv";
    switchTab("football", { force: true });
    return;
  }

  // Home sport tile filter
  const homeTile = e.target.closest("[data-home-sport]");
  if (homeTile) {
    state.homeSport = homeTile.dataset.homeSport;
    haptic("selection");
    render();
    return;
  }

  // Fight filters
  const fightFilterBtn = e.target.closest("[data-fight-filter]");
  if (fightFilterBtn) {
    state.fightFilter = fightFilterBtn.dataset.fightFilter;
    haptic("selection");
    render();
    return;
  }

  // Football filters
  const fbFilterBtn = e.target.closest("[data-football-filter]");
  if (fbFilterBtn) {
    state.footballFilter = fbFilterBtn.dataset.footballFilter;
    haptic("selection");
    render();
    return;
  }
  const leagueBtn = e.target.closest("[data-league-filter]");
  if (leagueBtn) {
    state.footballLeague = leagueBtn.dataset.leagueFilter;
    haptic("selection");
    render();
    return;
  }

  // Video & news filters
  const videoFilterBtn = e.target.closest("[data-video-filter]");
  if (videoFilterBtn) {
    state.videoFilter = videoFilterBtn.dataset.videoFilter;
    haptic("selection");
    render();
    return;
  }
  const newsFilterBtn = e.target.closest("[data-news-filter]");
  if (newsFilterBtn) {
    state.newsFilter = newsFilterBtn.dataset.newsFilter;
    haptic("selection");
    render();
    return;
  }

  // Clear search
  if (e.target.closest("[data-clear-search]")) {
    state.search = "";
    render({ preserveSearchFocus: true });
    return;
  }

  // Open Fight Detail Sheet
  const fightCard = e.target.closest("[data-open-fight]");
  if (fightCard) {
    const f = state.fights.find((x) => x.id === fightCard.dataset.openFight);
    if (f) {
      haptic("light");
      openSheet(renderFightDetailSheet(f, state.saved.has(f.id)), { type: "fight", id: f.id });
    }
    return;
  }

  // Open Football Detail Sheet
  const fbCard = e.target.closest("[data-open-football]");
  if (fbCard) {
    const m = state.football.find((x) => x.id === fbCard.dataset.openFootball);
    if (m) {
      haptic("light");
      openSheet(renderFootballDetailSheet(m, state.saved.has(m.id)), { type: "football", id: m.id });
    }
    return;
  }

  // Open News Detail Sheet (or Video Player for video-news items!)
  const newsCard = e.target.closest("[data-open-news]");
  if (newsCard) {
    const n = state.news.find((x) => x.id === newsCard.dataset.openNews);
    if (n) {
      haptic("light");
      if (n.type === "video") {
        openSheet(renderVideoPlayerSheet(n), { type: "video", id: n.id });
      } else {
        const curLen = (Array.isArray(n.body) ? n.body.join(" ") : (n.summary || "")).length;
        const shouldFetchFull = curLen < 280 && Boolean(n.url) && !n.fullLoaded;
        openSheet(renderNewsDetailSheet(n, { loadingFull: shouldFetchFull }), { type: "news", id: n.id });

        if (shouldFetchFull) {
          fetchFullArticle(n).then((full) => {
            n.fullLoaded = true;
            if (full?.paragraphs?.length) {
              n.body = full.paragraphs;
              if (!n.image && full.image) n.image = full.image;
            }
            if (state.openSheet?.type === "news" && state.openSheet.id === n.id) {
              sheetContent.innerHTML = renderNewsDetailSheet(n, { loadingFull: false });
            }
          });
        }
      }
    }
    return;
  }

  // Open Video Player Sheet (in-app playback!)
  const videoCard = e.target.closest("[data-open-video]");
  if (videoCard) {
    const v = state.videos.find((x) => x.id === videoCard.dataset.openVideo);
    if (v) {
      haptic("light");
      openSheet(renderVideoPlayerSheet(v), { type: "video", id: v.id });
    }
  }
});

// Live search input
document.addEventListener("input", (e) => {
  if (e.target.id === "searchInput") {
    state.search = e.target.value;
    render({ preserveSearchFocus: true });
  }
});

// Escape closes modal
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSheet();
});

/* ---------- Bootstrap ---------- */
async function boot() {
  initTelegramApp();
  const tg = getTelegramApp();
  if (tg?.BackButton) {
    tg.BackButton.onClick(() => closeSheet());
  }

  const data = await loadInitialData();
  state.meta = data.meta;
  state.fights = data.fights;
  state.football = data.football;
  state.news = data.news;
  state.videos = data.videos;
  render();

  // Safety net: translate any raw EN/RU news or video titles right in the browser if Worker API was rate-limited
  const needsNewsTr = state.news.some((n) => looksNonUzbek(n.title));
  const needsVidTr = state.videos.some((v) => looksNonUzbek(v.title));
  if (needsNewsTr || needsVidTr) {
    Promise.all([
      needsNewsTr ? translateItemsOnClient(state.news, 28) : false,
      needsVidTr ? translateItemsOnClient(state.videos, 24) : false,
    ]).then(([c1, c2]) => {
      if ((c1 || c2) && sheetBackdrop.hidden && document.activeElement?.id !== "searchInput") {
        render();
      }
    });
  }

  // Keep countdown timers ticking accurately every 60 seconds
  setInterval(() => {
    if (!sheetBackdrop.hidden || document.activeElement?.id === "searchInput") return;
    render();
  }, 60000);
}

boot();
