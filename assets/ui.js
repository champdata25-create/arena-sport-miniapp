/**
 * ARENA Sport — UI Component Renderers (White & Blue Glassmorphic System)
 */

import {
  escapeHtml,
  formatDateUz,
  formatGroupDateHeader,
  formatRelativeTime,
  formatShortCountdown,
  formatShortResult,
  formatTimeUz,
  getCountdownInfo,
  getDateKey,
  getTelegramUser,
  initialsFromName,
  parseRecord,
  sportClass,
  sportIconSvg,
} from "./utils.js";

const ICON_CALENDAR = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="17" rx="3"/><path d="M16 2.5v4M8 2.5v4M3 9.5h18"/></svg>`;
const ICON_REFRESH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`;
const ICON_SEARCH = `<svg class="search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>`;
const ICON_BOOKMARK = (filled) => `<svg viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18l-6-3.8L6 22V4z"/></svg>`;
const ICON_PLAY = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5L8 5.5z"/></svg>`;
const ICON_CLOSE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg>`;
const ICON_GLOBE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18"/></svg>`;
const ICON_SHARE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>`;
const ICON_NEWS_SM = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v14a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2V5z"/><path d="M8 8h5M8 12h5M8 16h3"/></svg>`;

function renderTeamBadge(team) {
  if (team?.logo) {
    return `<div class="team-badge has-logo"><img src="${escapeHtml(team.logo)}" alt="${escapeHtml(team.short)}" loading="lazy" onerror="this.parentElement.classList.remove('has-logo');this.parentElement.style.background='${escapeHtml(team.color || "#1e4fa3")}';this.parentElement.textContent='${escapeHtml(team.short || "FC")}'" /></div>`;
  }
  return `<div class="team-badge" style="background:${escapeHtml(team?.color || "#1e4fa3")}">${escapeHtml(team?.short || "FC")}</div>`;
}

function renderFighterAvatar(fighter, sideClass = "", large = false) {
  const initials = initialsFromName(fighter?.name || "");
  const cls = `fighter-avatar ${sideClass} ${large ? "lg" : ""}`;
  if (fighter?.photo) {
    return `<div class="${cls} has-photo"><img src="${escapeHtml(fighter.photo)}" alt="${escapeHtml(fighter.name || "")}" loading="lazy" onerror="this.parentElement.classList.remove('has-photo');this.parentElement.textContent='${escapeHtml(initials)}'" /></div>`;
  }
  return `<div class="${cls}">${escapeHtml(initials)}</div>`;
}

export function renderFightCard(fight, isSaved) {
  const sClass = sportClass(fight.sport);
  const cd = getCountdownInfo(fight.date, fight.status);
  const isFinished = fight.status === "finished";
  const isLive = fight.status === "live";

  const shortResult = formatShortResult(fight.resultMethod);
  const centerHtml = isFinished
    ? `<div class="vs-label">NATIJA</div>
       <div class="fight-result-pill">${escapeHtml(shortResult)}</div>
       <div class="fight-tz-note">${escapeHtml(formatTimeUz(fight.date))} • UZ</div>`
    : fight.timeTba
    ? `<div class="vs-label">VS</div>
       <div class="fight-time-tba">${escapeHtml(fight.timeNote || "Vaqti e'lon qilinmagan")}</div>`
    : `<div class="vs-label">${isLive ? "JONLI" : "VS"}</div>
       <div class="fight-time-big">${escapeHtml(formatTimeUz(fight.date))}</div>
       <div class="fight-tz-note">O'zbekiston vaqti<br/>${escapeHtml(fight.timeNote || "karta boshlanishi")}</div>`;

  return `
    <article class="arena-card ${isLive ? "is-live" : ""} ${isFinished ? "is-finished" : ""}" data-open-fight="${escapeHtml(fight.id)}">
      <div class="card-top-row compact">
        <div class="card-top-left">
          <span class="sport-badge ${sClass}">${escapeHtml(fight.sport)}</span>
        </div>
        <div class="card-top-right">
          <span class="status-pill ${cd.cls}">${escapeHtml(cd.text)}</span>
          <button class="bookmark-btn ${isSaved ? "saved" : ""}" type="button" data-bookmark="${escapeHtml(fight.id)}" aria-label="Saqlash">
            ${ICON_BOOKMARK(isSaved)}
          </button>
        </div>
      </div>
      <div class="card-date-strip">
        <span class="date-strip-ico">${ICON_CALENDAR}</span>
        <span>${escapeHtml(formatDateUz(fight.date))}</span>
      </div>

      <div class="fight-matchup">
        <div class="fighter-col">
          ${renderFighterAvatar(fight.fighterA, "side-a")}
          <div class="fighter-name ${fight.winner === "A" ? "winner" : ""}">${escapeHtml(fight.fighterA?.name || "")}</div>
          ${fight.fighterA?.record ? `<span class="fighter-record">${escapeHtml(fight.fighterA.record)}</span>` : ""}
          ${fight.winner === "A" ? `<div><span class="fighter-winner-tag">G'olib</span></div>` : ""}
        </div>

        <div class="fight-center">${centerHtml}</div>

        <div class="fighter-col">
          ${renderFighterAvatar(fight.fighterB, "side-b")}
          <div class="fighter-name ${fight.winner === "B" ? "winner" : ""}">${escapeHtml(fight.fighterB?.name || "")}</div>
          ${fight.fighterB?.record ? `<span class="fighter-record">${escapeHtml(fight.fighterB.record)}</span>` : ""}
          ${fight.winner === "B" ? `<div><span class="fighter-winner-tag">G'olib</span></div>` : ""}
        </div>
      </div>

      <div class="fight-meta">
        ${fight.weightTitle ? `<div class="fight-title-label">${escapeHtml(fight.weightTitle)}</div>` : ""}
        ${fight.venue ? `<div class="fight-venue">${escapeHtml(fight.venue)}</div>` : ""}
        ${fight.sourceUrl ? `<a class="fight-source-link" href="${escapeHtml(fight.sourceUrl)}" data-external-link="${escapeHtml(fight.sourceUrl)}">Manba: ${escapeHtml(fight.sourceLabel || "rasmiy sayt")}</a>` : ""}
      </div>
    </article>
  `;
}

export function renderFootballCard(match, isSaved) {
  const isFinished = match.status === "finished";
  const isLive = match.status === "live";
  const cd = isLive
    ? { text: match.statusText || "Jonli", cls: "live" }
    : getCountdownInfo(match.date, match.status);

  const showScore = isFinished || isLive;
  const shortDay = (() => {
    const todayK = getDateKey(new Date());
    const tomK = getDateKey(new Date(Date.now() + 86400000));
    const yestK = getDateKey(new Date(Date.now() - 86400000));
    const k = getDateKey(match.date);
    if (k === todayK) return "Bugun";
    if (k === tomK) return "Ertaga";
    if (k === yestK) return "Kecha";
    return formatDateUz(match.date, false).split(",")[0];
  })();

  const centerHtml = showScore
    ? `<div class="match-score ${isLive ? "live" : ""}">${match.home?.score ?? 0} : ${match.away?.score ?? 0}</div>
       <div class="match-sub-note">${isLive ? "Jonli hisob" : `${escapeHtml(shortDay)} • Yakuniy`}</div>`
    : `<div class="match-day-chip">${escapeHtml(shortDay)}</div>
       <div class="match-time">${escapeHtml(formatTimeUz(match.date))}</div>
       <div class="match-sub-note">O'zbekiston vaqti</div>`;

  const hasScorers = (match.scorersHome?.length || 0) + (match.scorersAway?.length || 0) > 0;
  const scorersHtml = showScore
    ? `<div class="match-scorers-row">
         ${hasScorers
           ? `<div class="scorers-left">${(match.scorersHome || []).map((s) => `<span class="goal-chip">● ${escapeHtml(s)}</span>`).join("")}</div>
              <div class="scorers-right">${(match.scorersAway || []).map((s) => `<span class="goal-chip">${escapeHtml(s)} ●</span>`).join("")}</div>`
           : `<div class="scorers-empty">Gol mualliflari kiritilmagan</div>`}
       </div>`
    : "";

  return `
    <article class="arena-card ${isLive ? "is-live" : ""} ${isFinished ? "is-finished" : ""}" data-open-football="${escapeHtml(match.id)}">
      <div class="card-top-row compact">
        <div class="card-top-left">
          <span class="sport-badge futbol">${escapeHtml(match.league || "Futbol")}</span>
        </div>
        <div class="card-top-right">
          <span class="status-pill ${cd.cls}">${escapeHtml(cd.text)}</span>
          <button class="bookmark-btn ${isSaved ? "saved" : ""}" type="button" data-bookmark="${escapeHtml(match.id)}" aria-label="Saqlash">
            ${ICON_BOOKMARK(isSaved)}
          </button>
        </div>
      </div>
      <div class="card-date-strip">
        <span class="date-strip-ico">${ICON_CALENDAR}</span>
        <span>${escapeHtml(formatDateUz(match.date, false))}${isFinished ? ` • ${escapeHtml(formatTimeUz(match.date))}` : ""}</span>
      </div>

      <div class="match-body">
        <div class="team-col">
          ${renderTeamBadge(match.home)}
          <div class="team-name">${escapeHtml(match.home?.name || "")}</div>
        </div>

        <div class="match-center">${centerHtml}</div>

        <div class="team-col">
          ${renderTeamBadge(match.away)}
          <div class="team-name">${escapeHtml(match.away?.name || "")}</div>
        </div>
      </div>

      ${scorersHtml}
    </article>
  `;
}

export function renderGroupedFootball(matches, savedSet) {
  if (!matches.length) {
    return `<div class="empty-state">
      <div class="empty-state-icon">${sportIconSvg("Futbol")}</div>
      <h3>O'yinlar topilmadi</h3>
      <p>Boshqa filtr yoki ligani tanlab ko'ring.</p>
    </div>`;
  }

  const groups = new Map();
  for (const m of matches) {
    const key = getDateKey(m.date);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }

  return Array.from(groups.values())
    .map((list) => {
      const header = formatGroupDateHeader(list[0].date);
      return `<div class="date-group-header">${escapeHtml(header)}</div>` +
        list.map((m) => renderFootballCard(m, savedSet.has(m.id))).join("");
    })
    .join("");
}

export function renderHomeView(state) {
  const user = getTelegramUser();
  const upcomingFights = state.fights
    .filter((f) => f.status !== "finished")
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const finishedFights = state.fights
    .filter((f) => f.status === "finished")
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const nowCutoffMs = Date.now() - 2.5 * 3600000;
  const liveOrUpcomingFootball = state.football
    .filter((m) => m.status === "live" || (m.status === "scheduled" && Date.parse(m.date) >= nowCutoffMs))
    .sort((a, b) => {
      if (a.status === "live" && b.status !== "live") return -1;
      if (b.status === "live" && a.status !== "live") return 1;
      return Date.parse(a.date) - Date.parse(b.date);
    });

  const finishedFootball = state.football
    .filter((m) => m.status === "finished")
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const spotCandidates =
    state.homeSport === "Futbol"
      ? liveOrUpcomingFootball
      : state.homeSport === "Hammasi"
      ? [...upcomingFights.filter((f) => f.featured), ...liveOrUpcomingFootball.filter((m) => m.status === "live"), ...upcomingFights]
      : upcomingFights.filter((f) => f.sport === state.homeSport);

  const spotItem = spotCandidates[0] || upcomingFights[0] || liveOrUpcomingFootball[0] || null;
  const isSpotFootball = spotItem && Boolean(spotItem.home);

  const syncLabel = state.meta?.mode === "live"
    ? `Jonli • ${formatRelativeTime(state.meta.updatedAt)}`
    : `Yangilangan • ${formatRelativeTime(state.meta?.updatedAt || new Date().toISOString())}`;

  const spotlightHtml = spotItem
    ? isSpotFootball
      ? `
        <div class="hero-spotlight-card">
          <div class="spotlight-badge-row">
            <span class="spotlight-event-name"><span class="inline-svg">${sportIconSvg("Futbol")}</span>${escapeHtml(spotItem.league)}</span>
            <span class="status-pill ${spotItem.status === "live" ? "live" : "today"}">${escapeHtml(spotItem.status === "live" ? (spotItem.statusText || "Jonli") : formatShortCountdown(spotItem.date, spotItem.status))}</span>
          </div>
          <div class="spotlight-matchup-text">${escapeHtml(spotItem.home.name)} vs ${escapeHtml(spotItem.away.name)}</div>
          <div class="spotlight-stats">
            <div>
              <div class="spotlight-stat-val blue">${spotItem.status === "live" ? `${spotItem.home.score} : ${spotItem.away.score}` : escapeHtml(formatTimeUz(spotItem.date))}</div>
              <div class="spotlight-stat-lbl">${spotItem.status === "live" ? "Jonli hisob" : "UZ vaqti"}</div>
            </div>
            <div class="spotlight-divider"></div>
            <div>
              <div class="spotlight-stat-val">${escapeHtml(formatDateUz(spotItem.date, false).split(",")[0])}</div>
              <div class="spotlight-stat-lbl">O'yin sanasi</div>
            </div>
          </div>
          <button class="btn-cta-pill" type="button" data-open-football="${escapeHtml(spotItem.id)}">
            <span class="btn-cta-icon">${sportIconSvg("Futbol")}</span>
            <span>O'yin tafsilotlari</span>
            <span class="btn-cta-chevrons">&raquo;</span>
          </button>
        </div>`
      : `
        <div class="hero-spotlight-card">
          <div class="spotlight-badge-row">
            <span class="spotlight-event-name"><span class="inline-svg">${sportIconSvg(spotItem.sport)}</span>${escapeHtml(spotItem.league || spotItem.sport)}</span>
            <span class="status-pill ${spotItem.status === "live" ? "live" : "today"}">${escapeHtml(getCountdownInfo(spotItem.date, spotItem.status).text)}</span>
          </div>
          <div class="spotlight-matchup-text">${escapeHtml(spotItem.fighterA.name)} vs ${escapeHtml(spotItem.fighterB.name)}</div>
          <div class="spotlight-stats">
            <div>
              <div class="spotlight-stat-val blue">${spotItem.timeTba ? "TBA" : escapeHtml(formatTimeUz(spotItem.date))}</div>
              <div class="spotlight-stat-lbl">O'zbekiston vaqti</div>
            </div>
            <div class="spotlight-divider"></div>
            <div>
              <div class="spotlight-stat-val">${escapeHtml(formatShortCountdown(spotItem.date, spotItem.status))}</div>
              <div class="spotlight-stat-lbl">Qolgan vaqt</div>
            </div>
          </div>
          <button class="btn-cta-pill" type="button" data-open-fight="${escapeHtml(spotItem.id)}">
            <span class="btn-cta-icon">${sportIconSvg(spotItem.sport)}</span>
            <span>Jang tafsilotlari</span>
            <span class="btn-cta-chevrons">&raquo;</span>
          </button>
        </div>`
    : "";

  const tiles = [
    { key: "Hammasi", label: "Hammasi" },
    { key: "Boks", label: "Boks" },
    { key: "UFC", label: "UFC" },
    { key: "Futbol", label: "Futbol" },
  ];

  const filteredUpcomingFights =
    state.homeSport === "Hammasi" || state.homeSport === "Futbol"
      ? upcomingFights.slice(0, 4)
      : upcomingFights.filter((f) => f.sport === state.homeSport).slice(0, 5);

  const miniStripItems = [
    ...upcomingFights.slice(0, 4).map((f) => ({
      type: "fight",
      id: f.id,
      ribbon: formatDateUz(f.date, false).split(",")[0],
      sport: f.sport,
      photo: f.fighterA?.photo || null,
      title: `${f.fighterA.name} vs ${f.fighterB.name}`,
      sub: f.timeTba ? f.sport : `${f.sport} • ${formatTimeUz(f.date)}`,
    })),
    ...liveOrUpcomingFootball.slice(0, 3).map((m) => ({
      type: "football",
      id: m.id,
      ribbon: m.status === "live" ? "JONLI" : formatDateUz(m.date, false).split(",")[0],
      sport: "Futbol",
      photo: m.home?.logo || null,
      title: `${m.home.name} - ${m.away.name}`,
      sub: m.status === "live" ? `${m.home.score}:${m.away.score}` : formatTimeUz(m.date),
    })),
  ].slice(0, 6);

  return `
    <section class="hero-section">
      <div class="hero-top-row">
        <div class="user-chip">
          <div class="user-avatar">${escapeHtml(user.initials)}</div>
          <div class="user-greeting">
            <div class="user-greeting-sub">Xush kelibsiz,</div>
            <div class="user-greeting-name">${escapeHtml(user.name)}</div>
          </div>
        </div>
        <div class="hero-actions">
          <button class="saved-badge-btn" type="button" data-open-saved="1" aria-label="Saqlanganlar">
            ${ICON_BOOKMARK(state.saved.size > 0)}
            <span>${state.saved.size}</span>
          </button>
          <button class="glass-icon-btn ${state.refreshing ? "spinning" : ""}" type="button" data-refresh="1" aria-label="Yangilash">
            ${ICON_REFRESH}
          </button>
        </div>
      </div>

      <div class="hero-sport-tiles">
        ${tiles
          .map(
            (t) => `
          <button class="sport-tile ${state.homeSport === t.key ? "active" : ""}" type="button" data-home-sport="${t.key}">
            <span class="sport-tile-icon">${sportIconSvg(t.key)}</span>
            <span class="sport-tile-label">${t.label}</span>
          </button>`
          )
          .join("")}
      </div>

      <div class="hero-headline-row">
        <div>
          <div class="hero-brand-kicker"><span class="hero-live-dot"></span> SPORT ARENA • 24/7</div>
          <h1 class="hero-title">${state.homeSport === "Futbol" ? "Futbol Markazi" : state.homeSport === "Hammasi" ? "Yaqin Voqealar" : `${escapeHtml(state.homeSport)} Arenasi`}</h1>
          <p class="hero-subtitle">${escapeHtml(syncLabel)}</p>
        </div>
      </div>

      ${spotlightHtml}
    </section>

    <section class="content-section">
      <div class="section-header">
        <h2 class="section-title">Tezkor taqvim</h2>
        <button class="section-link-btn" type="button" data-goto-tab="fights">Hammasi &raquo;</button>
      </div>
    </section>
    <div class="horizontal-strip">
      ${miniStripItems
        .map(
          (item) => `
        <div class="mini-event-card" ${item.type === "fight" ? `data-open-fight="${escapeHtml(item.id)}"` : `data-open-football="${escapeHtml(item.id)}"`}>
          <div class="mini-card-ribbon">${escapeHtml(item.ribbon)}</div>
          <div class="mini-card-body">
            <div class="mini-card-circle ${item.photo ? "has-photo" : ""}">
              ${item.photo
                ? `<img src="${escapeHtml(item.photo)}" alt="" loading="lazy" onerror="this.parentElement.classList.remove('has-photo');this.parentElement.innerHTML='${escapeHtml(sportIconSvg(item.sport))}'" />`
                : sportIconSvg(item.sport)}
            </div>
            <div class="mini-card-title">${escapeHtml(item.title)}</div>
            <div class="mini-card-sub">${escapeHtml(item.sub)}</div>
          </div>
        </div>`
        )
        .join("")}
    </div>

    ${state.homeSport !== "Futbol" ? `
    <section class="content-section">
      <div class="section-header">
        <h2 class="section-title">Yaqin janglar</h2>
        <button class="section-link-btn" type="button" data-goto-tab="fights">Barchasi &raquo;</button>
      </div>
      <div class="cards-stack no-pad">
        ${filteredUpcomingFights.length
          ? filteredUpcomingFights.map((f) => renderFightCard(f, state.saved.has(f.id))).join("")
          : `<div class="empty-state" style="margin:0"><p>Bu tur bo'yicha yaqin janglar yo'q.</p></div>`}
      </div>
    </section>` : ""}

    ${(state.homeSport === "Hammasi" || state.homeSport === "Futbol") ? `
    <section class="content-section">
      <div class="section-header">
        <h2 class="section-title">Futbol o'yinlari</h2>
        <button class="section-link-btn" type="button" data-goto-tab="football">Jadval &raquo;</button>
      </div>
      <div class="cards-stack no-pad">
        ${liveOrUpcomingFootball.slice(0, 3).map((m) => renderFootballCard(m, state.saved.has(m.id))).join("")}
      </div>
    </section>` : ""}

    <section class="content-section pb-12">
      <div class="section-header">
        <h2 class="section-title">So'nggi natijalar</h2>
        <button class="section-link-btn" type="button" data-goto-archive="1">Arxiv &raquo;</button>
      </div>
      <div class="cards-stack no-pad">
        ${finishedFootball.slice(0, 2).map((m) => renderFootballCard(m, state.saved.has(m.id))).join("")}
        ${finishedFights.slice(0, 2).map((f) => renderFightCard(f, state.saved.has(f.id))).join("")}
      </div>
    </section>
  `;
}

function renderSubHeader({ title, meta, refreshing, searchValue, searchPlaceholder, filterHtml, extraFilterHtml = "" }) {
  return `
    <header class="page-header">
      <div class="brand-bar">
        <div class="brand-wordmark"><span class="brand-dot"></span>SPORT ARENA</div>
        <div class="header-right-actions">
          <span class="sync-meta-pill">
            <span class="sync-dot ${meta?.mode === "live" ? "" : "seed"}"></span>
            ${meta?.mode === "live" ? "Live 24/7" : "Tayyor jadval"}
          </span>
          <button class="icon-btn-light ${refreshing ? "spinning" : ""}" type="button" data-refresh="1" aria-label="Yangilash">
            ${ICON_REFRESH}
          </button>
        </div>
      </div>

      <div class="page-title-row">
        <h1 class="page-title">${escapeHtml(title)}</h1>
      </div>

      ${searchPlaceholder ? `
        <div class="search-box">
          ${ICON_SEARCH}
          <input type="text" id="searchInput" placeholder="${escapeHtml(searchPlaceholder)}" value="${escapeHtml(searchValue || "")}" autocomplete="off" />
          ${searchValue ? `<button class="search-clear-btn" type="button" data-clear-search="1" aria-label="Tozalash">&times;</button>` : ""}
        </div>` : ""}

      <div class="filter-pills">${filterHtml}</div>
      ${extraFilterHtml ? `<div class="filter-pills league-pills">${extraFilterHtml}</div>` : ""}
    </header>
  `;
}

export function renderFightsView(state) {
  const filters = ["Hammasi", "UFC", "Boks", "MMA", "Arxiv"];
  const q = state.search.trim().toLowerCase();

  let list = state.fights.filter((f) => {
    if (state.fightFilter === "Arxiv") return f.status === "finished";
    if (state.fightFilter === "Hammasi") return f.status !== "finished";
    return f.status !== "finished" && f.sport === state.fightFilter;
  });

  if (q) {
    list = list.filter((f) =>
      `${f.fighterA?.name} ${f.fighterB?.name} ${f.eventTitle} ${f.weightTitle} ${f.sport} ${f.venue}`
        .toLowerCase()
        .includes(q)
    );
  }

  list.sort((a, b) =>
    state.fightFilter === "Arxiv"
      ? Date.parse(b.date) - Date.parse(a.date)
      : Date.parse(a.date) - Date.parse(b.date)
  );

  const filterHtml = filters
    .map(
      (f) => `<button class="pill-btn ${state.fightFilter === f ? "active" : ""}" type="button" data-fight-filter="${f}">${f}</button>`
    )
    .join("");

  return `
    ${renderSubHeader({
      title: state.fightFilter === "Arxiv" ? "Janglar arxivi" : "Yaqin janglar",
      meta: state.meta,
      refreshing: state.refreshing,
      searchValue: state.search,
      searchPlaceholder: "Jangchi, UFC, Boks yoki turnir qidiring...",
      filterHtml,
    })}
    <div class="cards-stack mt-12">
      ${list.length
        ? list.map((f) => renderFightCard(f, state.saved.has(f.id))).join("")
        : `<div class="empty-state">
            <div class="empty-state-icon">${sportIconSvg("Boks")}</div>
            <h3>Janglar topilmadi</h3>
            <p>Boshqa filtrni tanlang yoki qidiruv so'zini o'zgartiring.</p>
          </div>`}
    </div>
  `;
}

export function renderFootballView(state) {
  const filters = ["Hammasi", "Natijalar", "Jadval", "Arxiv"];
  const leagues = ["Barcha ligalar", ...Array.from(new Set(state.football.map((m) => m.league).filter(Boolean)))];
  const q = state.search.trim().toLowerCase();

  let list = state.football.filter((m) => {
    if (state.footballLeague !== "Barcha ligalar" && m.league !== state.footballLeague) return false;
    if (state.footballFilter === "Natijalar") return m.status === "live" || m.status === "finished" || m.status === "pending";
    if (state.footballFilter === "Jadval") return m.status === "scheduled" || m.status === "live";
    if (state.footballFilter === "Arxiv") return m.status === "finished";
    return true;
  });

  if (q) {
    list = list.filter((m) =>
      `${m.home?.name} ${m.away?.name} ${m.league} ${m.venue}`.toLowerCase().includes(q)
    );
  }

  list.sort((a, b) =>
    state.footballFilter === "Arxiv" || state.footballFilter === "Natijalar"
      ? Date.parse(b.date) - Date.parse(a.date)
      : Date.parse(a.date) - Date.parse(b.date)
  );

  const filterHtml = filters
    .map(
      (f) => `<button class="pill-btn ${state.footballFilter === f ? "active" : ""}" type="button" data-football-filter="${f}">${f}</button>`
    )
    .join("");

  const leagueHtml = leagues
    .map(
      (l) => `<button class="league-pill-btn ${state.footballLeague === l ? "active" : ""}" type="button" data-league-filter="${escapeHtml(l)}">${escapeHtml(l)}</button>`
    )
    .join("");

  return `
    ${renderSubHeader({
      title: "Futbol",
      meta: state.meta,
      refreshing: state.refreshing,
      searchValue: state.search,
      searchPlaceholder: "Jamoa yoki liga qidiring...",
      filterHtml,
      extraFilterHtml: leagueHtml,
    })}
    <div class="cards-stack mt-12">
      ${renderGroupedFootball(list, state.saved)}
    </div>
  `;
}

export function renderVideoView(state) {
  const filters = ["Hammasi", "UFC", "Boks", "MMA", "Futbol"];
  const list = state.videos.filter((v) => state.videoFilter === "Hammasi" || v.sport === state.videoFilter);
  const filterHtml = filters
    .map(
      (f) => `<button class="pill-btn ${state.videoFilter === f ? "active" : ""}" type="button" data-video-filter="${f}">${f}</button>`
    )
    .join("");

  return `
    ${renderSubHeader({
      title: "Video va sharhlar",
      meta: state.meta,
      refreshing: state.refreshing,
      filterHtml,
    })}
    <div class="cards-stack mt-12">
      ${list.length
        ? list
            .map(
              (v) => `
          <article class="video-card" data-open-video="${escapeHtml(v.id)}">
            <div class="video-thumb ${sportClass(v.sport)}">
              ${v.thumbnail ? `<img class="video-thumb-img" src="${escapeHtml(v.thumbnail)}" alt="" loading="lazy" onerror="this.style.display='none'" />` : ""}
              <div class="video-thumb-overlay"></div>
              <div class="video-thumb-top">
                <span class="sport-badge ${sportClass(v.sport)}">${escapeHtml(v.sport)}</span>
                <span class="status-pill" style="background:rgba(255,255,255,0.92);color:#0f3f72">${escapeHtml(v.tag || "Video")}</span>
              </div>
              <div class="video-play-btn">${ICON_PLAY}</div>
              ${v.duration ? `<span class="video-duration">${escapeHtml(v.duration)}</span>` : v.date ? `<span class="video-duration">${escapeHtml(formatRelativeTime(v.date))}</span>` : ""}
            </div>
            <div class="video-info">
              <h3 class="video-title">${escapeHtml(v.title)}</h3>
              <div class="video-meta">
                <span>${escapeHtml(v.channel || "ARENA")}</span>
                <span>${v.views ? `${escapeHtml(v.views)} ko'rish` : escapeHtml(formatRelativeTime(v.date))}</span>
              </div>
            </div>
          </article>`
            )
            .join("")
        : `<div class="empty-state"><div class="empty-state-icon">${ICON_PLAY}</div><h3>Videolar topilmadi</h3></div>`}
    </div>
  `;
}

export function renderNewsView(state) {
  const filters = ["Hammasi", "UFC", "Boks", "MMA", "Futbol", "Video"];
  const list = state.news.filter((n) => {
    if (state.newsFilter === "Hammasi") return true;
    if (state.newsFilter === "Video") return n.type === "video";
    return n.sport === state.newsFilter;
  });
  const filterHtml = filters
    .map(
      (f) => `<button class="pill-btn ${state.newsFilter === f ? "active" : ""}" type="button" data-news-filter="${f}">${f}</button>`
    )
    .join("");

  return `
    ${renderSubHeader({
      title: "Sport yangiliklari",
      meta: state.meta,
      refreshing: state.refreshing,
      filterHtml,
    })}
    <div class="cards-stack mt-12">
      ${list.length
        ? list
            .map((n) => {
              const isVid = n.type === "video";
              return `
          <article class="news-card ${isVid ? "is-video-news" : ""}" data-open-news="${escapeHtml(n.id)}">
            <div class="news-icon-box ${isVid ? "has-vid" : ""}">
              ${n.image
                ? `<img src="${escapeHtml(n.image)}" alt="" loading="lazy" onerror="this.parentElement.innerHTML='${escapeHtml(ICON_NEWS_SM)}'" />`
                : sportIconSvg(n.sport)}
              ${isVid ? `<span class="news-vid-play">${ICON_PLAY}</span>` : ""}
            </div>
            <div class="news-body">
              <div class="news-top-row">
                <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
                  <span class="sport-badge ${sportClass(n.sport)}">${escapeHtml(n.sport)}</span>
                  ${isVid ? `<span class="vid-chip">VIDEO</span>` : `<span class="uz-chip">UZ</span>`}
                </div>
                <span class="card-date-text">${escapeHtml(formatRelativeTime(n.date))}</span>
              </div>
              <h3 class="news-title">${escapeHtml(n.title)}</h3>
              ${n.summary ? `<p class="news-summary">${escapeHtml(n.summary)}</p>` : ""}
              <span class="news-source">${escapeHtml(n.source || "ARENA")} &raquo;</span>
            </div>
          </article>`;
            })
            .join("")
        : `<div class="empty-state"><div class="empty-state-icon">${ICON_NEWS_SM}</div><h3>Yangiliklar topilmadi</h3></div>`}
    </div>
  `;
}

/* ---------- Detail Bottom Sheets ---------- */
export function renderFightDetailSheet(fight, isSaved) {
  const recA = parseRecord(fight.fighterA?.record);
  const recB = parseRecord(fight.fighterB?.record);
  const totalWins = recA.wins + recB.wins;
  const pctA = totalWins > 0 ? Math.round((recA.wins / totalWins) * 100) : 50;
  const pctB = 100 - pctA;

  const badgeText = !fight.league || fight.league.toLowerCase() === fight.sport.toLowerCase()
    ? fight.sport
    : fight.league.toLowerCase().startsWith(fight.sport.toLowerCase())
    ? fight.league
    : `${fight.sport} • ${fight.league}`;

  return `
    <div class="sheet-hero-box">
      <span class="sport-badge" style="background:rgba(255,255,255,0.22);color:#fff">${escapeHtml(badgeText)}</span>
      <div class="sheet-fighters-row">
        ${renderFighterAvatar(fight.fighterA, "side-a", true)}
        <span class="sheet-vs-badge">VS</span>
        ${renderFighterAvatar(fight.fighterB, "side-b", true)}
      </div>
      <h2 class="sheet-hero-title" id="sheetTitle">${escapeHtml(fight.fighterA?.name)} vs ${escapeHtml(fight.fighterB?.name)}</h2>
      <div class="sheet-hero-sub">${escapeHtml(fight.weightTitle || "")}</div>
    </div>

    <div class="sheet-stat-grid">
      <div class="sheet-stat-box">
        <strong>${fight.timeTba ? "TBA" : escapeHtml(formatTimeUz(fight.date))}</strong>
        <span>UZ vaqti</span>
      </div>
      <div class="sheet-stat-box">
        <strong>${escapeHtml(formatDateUz(fight.date, false).split(",")[0])}</strong>
        <span>Sana</span>
      </div>
      <div class="sheet-stat-box">
        <strong>${fight.status === "finished" ? "Tugadi" : escapeHtml(formatShortCountdown(fight.date, fight.status))}</strong>
        <span>${fight.status === "finished" ? "Holat" : "Qoldi"}</span>
      </div>
    </div>

    ${fight.status === "finished" ? `
      <div class="sheet-info-item mb-6" style="background:var(--teal-100);border-color:#a5e5df">
        <span style="color:var(--teal-700)">Yakuniy natija</span>
        <strong style="color:var(--teal-700)">${escapeHtml(fight.winner === "A" ? `${fight.fighterA.name} g'olib • ` : fight.winner === "B" ? `${fight.fighterB.name} g'olib • ` : "")}${escapeHtml(formatShortResult(fight.resultMethod))}</strong>
      </div>
      ${fight.resultDetails ? `<div class="sheet-result-note">${escapeHtml(fight.resultDetails)}</div>` : ""}` : ""}

    ${(recA.total > 0 || recB.total > 0) ? `
      <div class="tape-row">
        <div class="tape-labels">
          <span>${escapeHtml(fight.fighterA?.name)} (${recA.wins} g'alaba • ${recA.winRate}%)</span>
          <span>${escapeHtml(fight.fighterB?.name)} (${recB.wins} g'alaba • ${recB.winRate}%)</span>
        </div>
        <div class="tape-bar">
          <div class="tape-bar-a" style="width:${pctA}%"></div>
          <div class="tape-bar-b" style="width:${pctB}%"></div>
        </div>
      </div>` : ""}

    <div class="sheet-info-list">
      <div class="sheet-info-item"><span>To'liq sana</span><strong>${escapeHtml(formatDateUz(fight.date, true))}</strong></div>
      <div class="sheet-info-item"><span>Arena va translyatsiya</span><strong>${escapeHtml(fight.venue || "E'lon qilinmagan")}</strong></div>
      <div class="sheet-info-item"><span>Rekordlar</span><strong>${escapeHtml(fight.fighterA?.record || "—")} vs ${escapeHtml(fight.fighterB?.record || "—")}</strong></div>
    </div>

    <div class="sheet-actions-row">
      <button class="btn-secondary-pill ${isSaved ? "saved" : ""}" type="button" data-sheet-bookmark="${escapeHtml(fight.id)}">
        ${isSaved ? "✓ Saqlangan" : "Saqlash"}
      </button>
      <button class="btn-secondary-pill" type="button" data-share-fight="${escapeHtml(fight.id)}">
        <span class="btn-inline-ico">${ICON_SHARE}</span> Ulashish
      </button>
    </div>

    ${fight.sourceUrl ? `
      <button class="btn-cta-pill" type="button" data-external-link="${escapeHtml(fight.sourceUrl)}">
        <span class="btn-cta-icon">${ICON_GLOBE}</span>
        <span>Manbani ochish (${escapeHtml(fight.sourceLabel || "web")})</span>
        <span class="btn-cta-chevrons">&raquo;</span>
      </button>` : ""}
  `;
}

export function renderFootballDetailSheet(match, isSaved) {
  const showScore = match.status === "finished" || match.status === "live";
  return `
    <div class="sheet-hero-box">
      <span class="sport-badge" style="background:rgba(255,255,255,0.22);color:#fff">${escapeHtml(match.league)}</span>
      <div class="sheet-fighters-row">
        ${renderTeamBadge(match.home)}
        <span class="sheet-vs-badge">${showScore ? `${match.home.score ?? 0}:${match.away.score ?? 0}` : "VS"}</span>
        ${renderTeamBadge(match.away)}
      </div>
      <h2 class="sheet-hero-title" id="sheetTitle">${escapeHtml(match.home.name)} vs ${escapeHtml(match.away.name)}</h2>
      <div class="sheet-hero-sub">${showScore ? `Hisob: ${match.home.score ?? 0} : ${match.away.score ?? 0}` : `${escapeHtml(formatDateUz(match.date, true))} • ${escapeHtml(formatTimeUz(match.date))} (UZ)`}</div>
    </div>

    <div class="sheet-stat-grid">
      <div class="sheet-stat-box">
        <strong>${showScore ? `${match.home.score ?? 0} : ${match.away.score ?? 0}` : escapeHtml(formatTimeUz(match.date))}</strong>
        <span>${showScore ? "Hisob" : "Boshlanish"}</span>
      </div>
      <div class="sheet-stat-box">
        <strong>${escapeHtml(formatDateUz(match.date, false).split(",")[0])}</strong>
        <span>Sana</span>
      </div>
      <div class="sheet-stat-box">
        <strong>${escapeHtml(getCountdownInfo(match.date, match.status).text)}</strong>
        <span>Holat</span>
      </div>
    </div>

    ${showScore ? `
      <div class="sheet-info-list">
        <div class="sheet-info-item"><span>${escapeHtml(match.home.name)} gollari</span><strong>${(match.scorersHome || []).length ? escapeHtml(match.scorersHome.join(", ")) : "—"}</strong></div>
        <div class="sheet-info-item"><span>${escapeHtml(match.away.name)} gollari</span><strong>${(match.scorersAway || []).length ? escapeHtml(match.scorersAway.join(", ")) : "—"}</strong></div>
      </div>` : ""}

    <div class="sheet-info-list">
      <div class="sheet-info-item"><span>Liga</span><strong>${escapeHtml(match.league)}</strong></div>
      <div class="sheet-info-item"><span>Stadion</span><strong>${escapeHtml(match.venue || "Noma'lum")}</strong></div>
      <div class="sheet-info-item"><span>O'zbekiston vaqti</span><strong>${escapeHtml(formatTimeUz(match.date))}</strong></div>
    </div>

    <div class="sheet-actions-row">
      <button class="btn-secondary-pill ${isSaved ? "saved" : ""}" type="button" data-sheet-bookmark="${escapeHtml(match.id)}">
        ${isSaved ? "✓ Saqlangan" : "Saqlash"}
      </button>
      <button class="btn-secondary-pill" type="button" data-share-football="${escapeHtml(match.id)}">
        <span class="btn-inline-ico">${ICON_SHARE}</span> Ulashish
      </button>
    </div>

    ${match.sourceUrl ? `
      <button class="btn-cta-pill" type="button" data-external-link="${escapeHtml(match.sourceUrl)}">
        <span class="btn-cta-icon">${ICON_GLOBE}</span>
        <span>Batafsil ma'lumot (ESPN)</span>
        <span class="btn-cta-chevrons">&raquo;</span>
      </button>` : ""}
  `;
}

export function renderNewsDetailSheet(item, { loadingFull = false } = {}) {
  const paragraphs = Array.isArray(item.body) && item.body.length > 0
    ? item.body
    : item.summary
    ? [item.summary]
    : ["Yangilik matni tez orada yangilanadi."];

  const totalChars = paragraphs.join(" ").length;
  const needsSourceLink = !loadingFull && totalChars < 240 && item.url && !item.url.includes("t.me/");

  return `
    <div class="sheet-hero-box">
      <div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap">
        <span class="sport-badge" style="background:rgba(255,255,255,0.22);color:#fff">${escapeHtml(item.sport)} • ${escapeHtml(item.source || "SPORT ARENA")}</span>
        <span class="sport-badge" style="background:#ffffff;color:#0f3f72">O'zbekcha</span>
      </div>
      <h2 class="sheet-hero-title" id="sheetTitle" style="font-size:16.5px;line-height:1.35">${escapeHtml(item.title)}</h2>
      <div class="sheet-hero-sub">${escapeHtml(formatDateUz(item.date, true))}</div>
    </div>

    ${item.image ? `
      <div class="sheet-news-img-wrap">
        <img class="sheet-news-img" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.parentElement.style.display='none'" />
      </div>` : ""}

    <div class="sheet-news-article" id="newsArticleBody">
      ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
      ${loadingFull ? `<div class="article-loading-bar"><span class="article-spinner"></span>To'liq maqola yuklanmoqda...</div>` : ""}
    </div>

    <div class="${needsSourceLink ? "sheet-actions-row" : "sheet-actions-single"}">
      <button class="btn-secondary-pill" style="width:100%" type="button" data-share-news="${escapeHtml(item.id)}">
        <span class="btn-inline-ico">${ICON_SHARE}</span> Ulashish
      </button>
      ${needsSourceLink ? `
        <button class="btn-secondary-pill" type="button" data-external-link="${escapeHtml(item.url)}">
          <span class="btn-inline-ico">${ICON_GLOBE}</span> To'liq manba
        </button>` : ""}
    </div>

    <button class="btn-cta-pill" type="button" data-close-sheet="1">
      <span class="btn-cta-icon">${ICON_CLOSE}</span>
      <span>Yopish</span>
      <span class="btn-cta-chevrons">&times;</span>
    </button>
  `;
}

export function renderVideoPlayerSheet(video) {
  const embedSrc = video.videoId
    ? `https://www.youtube.com/embed/${encodeURIComponent(video.videoId)}?rel=0&modestbranding=1&playsinline=1`
    : (video.embedUrl || "");

  return `
    <div class="sheet-hero-box" style="padding:12px 14px">
      <span class="sport-badge" style="background:rgba(255,255,255,0.22);color:#fff">${escapeHtml(video.sport)} • ${escapeHtml(video.channel || video.source || "ARENA")}</span>
      <h2 class="sheet-hero-title" id="sheetTitle" style="font-size:15px;line-height:1.32">${escapeHtml(video.title)}</h2>
      <div class="sheet-hero-sub">${[video.views ? `${video.views} ko'rish` : "", formatRelativeTime(video.date)].filter(Boolean).join(" • ")}</div>
    </div>

    ${embedSrc ? `
      <div class="video-player-wrap">
        <iframe
          src="${escapeHtml(embedSrc)}"
          title="${escapeHtml(video.title)}"
          frameborder="0"
          referrerpolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowfullscreen
        ></iframe>
      </div>
      <p class="video-hint">Agar video ichki oynada ochilmasa, pastdagi <strong>YouTube'da ochish</strong> tugmasidan foydalaning.</p>` : ""}

    <div class="sheet-actions-row">
      <button class="btn-secondary-pill" type="button" data-share-video="${escapeHtml(video.id)}">
        <span class="btn-inline-ico">${ICON_SHARE}</span> Ulashish
      </button>
      ${video.url ? `
        <button class="btn-secondary-pill" type="button" data-external-link="${escapeHtml(video.url)}">
          <span class="btn-inline-ico">${ICON_GLOBE}</span> YouTube'da ochish
        </button>` : ""}
    </div>

    <button class="btn-cta-pill" type="button" data-close-sheet="1">
      <span class="btn-cta-icon">${ICON_CLOSE}</span>
      <span>Yopish</span>
      <span class="btn-cta-chevrons">&times;</span>
    </button>
  `;
}

export function renderSavedSheet(state) {
  const savedFights = state.fights.filter((f) => state.saved.has(f.id));
  const savedMatches = state.football.filter((m) => state.saved.has(m.id));
  const total = savedFights.length + savedMatches.length;

  if (!total) {
    return `
      <div class="sheet-hero-box">
        <h2 class="sheet-hero-title" id="sheetTitle">Saqlangan voqealar</h2>
        <div class="sheet-hero-sub">Hozircha saqlangan jang yoki o'yin yo'q</div>
      </div>
      <p style="text-align:center;font-size:13.5px;color:var(--text-secondary);margin:12px 0 8px">
        Istalgan karta burchagidagi belgini bosib o'zingizga eslatma sifatida saqlab qo'ying!
      </p>
    `;
  }

  return `
    <div class="sheet-hero-box">
      <h2 class="sheet-hero-title" id="sheetTitle">Saqlangan voqealar (${total})</h2>
      <div class="sheet-hero-sub">O'tkazib yubormaslik uchun tanlangan jang va o'yinlar</div>
    </div>
    <div class="cards-stack no-pad">
      ${savedFights.map((f) => renderFightCard(f, true)).join("")}
      ${savedMatches.map((m) => renderFootballCard(m, true)).join("")}
    </div>
  `;
}
