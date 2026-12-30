/**
 * ARENA Sport — Utilities (Asia/Tashkent UTC+5, Uzbek dates, Telegram SDK helpers)
 */

const UZ_MONTHS = [
  "yanvar", "fevral", "mart", "aprel", "may", "iyun",
  "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
];

const UZ_WEEKDAYS = [
  "yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba",
];

const TASHKENT_TZ = "Asia/Tashkent";

export function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getTashkentParts(dateInput) {
  const date = typeof dateInput === "string" || typeof dateInput === "number"
    ? new Date(dateInput)
    : dateInput;
  if (Number.isNaN(date.getTime())) return null;

  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: TASHKENT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  });

  const parts = {};
  for (const p of fmt.formatToParts(date)) {
    parts[p.type] = p.value;
  }

  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const year = Number(parts.year);
  const month = Number(parts.month); // 1..12
  const day = Number(parts.day);
  const hour = parts.hour === "24" ? "00" : parts.hour;
  const minute = parts.minute;
  const weekday = weekdayMap[parts.weekday] ?? 0;

  return { year, month, day, hour, minute, weekday, dateKey: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` };
}

export function getDateKey(iso) {
  return getTashkentParts(iso)?.dateKey || "";
}

export function formatTimeUz(iso) {
  const p = getTashkentParts(iso);
  if (!p) return "--:--";
  return `${p.hour}:${p.minute}`;
}

export function formatDateUz(iso, includeYearIfDifferent = true) {
  const p = getTashkentParts(iso);
  if (!p) return "Sana noma'lum";
  const nowP = getTashkentParts(new Date());
  const yr = includeYearIfDifferent && nowP && p.year !== nowP.year ? ` ${p.year}` : "";
  return `${p.day}-${UZ_MONTHS[p.month - 1]}${yr}, ${UZ_WEEKDAYS[p.weekday]}`;
}

export function formatGroupDateHeader(iso) {
  const p = getTashkentParts(iso);
  if (!p) return "";
  const now = new Date();
  const todayKey = getDateKey(now);
  const tomorrowKey = getDateKey(new Date(now.getTime() + 86400000));
  const yesterdayKey = getDateKey(new Date(now.getTime() - 86400000));
  const base = formatDateUz(iso, true);

  if (p.dateKey === todayKey) return `Bugun • ${base}`;
  if (p.dateKey === tomorrowKey) return `Ertaga • ${base}`;
  if (p.dateKey === yesterdayKey) return `Kecha • ${base}`;
  return base;
}

export function getCountdownInfo(iso, status) {
  if (status === "live") return { text: "Jonli", cls: "live" };
  if (status === "finished") return { text: "Tugadi", cls: "finished" };
  if (status === "pending") return { text: "Natija kutilmoqda", cls: "pending" };

  const targetMs = Date.parse(iso);
  if (!Number.isFinite(targetMs)) return { text: "Tez kunda", cls: "countdown" };
  const nowMs = Date.now();
  const diffMs = targetMs - nowMs;

  const todayKey = getDateKey(nowMs);
  const targetKey = getDateKey(targetMs);

  if (diffMs <= 0) {
    return { text: "Boshlanmoqda", cls: "today" };
  }

  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;

  if (days >= 1) {
    if (targetKey === todayKey) return { text: "Bugun", cls: "today" };
    return { text: `${days} kun qoldi`, cls: "countdown" };
  }
  if (targetKey === todayKey && hours >= 6) {
    return { text: "Bugun", cls: "today" };
  }
  if (hours > 0) {
    return { text: `${hours} soat ${mins} daqiqa qoldi`, cls: "today" };
  }
  return { text: `${Math.max(1, mins)} daqiqa qoldi`, cls: "today" };
}

export function formatShortCountdown(iso, status) {
  if (status === "live") return "JONLI";
  if (status === "finished") return "Tugadi";
  if (status === "pending") return "Kutilmoqda";
  const targetMs = Date.parse(iso);
  if (!Number.isFinite(targetMs)) return "TBA";
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) return "Hozir";
  const totalMins = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMins / 1440);
  const hours = Math.floor((totalMins % 1440) / 60);
  const mins = totalMins % 60;
  if (days > 0) return `${days}k ${hours}s`;
  if (hours > 0) return `${hours}s ${mins}d`;
  return `${Math.max(1, mins)} daq`;
}

export function formatRelativeTime(iso) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  const diff = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diff < 2) return "Hozirgina";
  if (diff < 60) return `${diff} daqiqa oldin`;
  const hrs = Math.floor(diff / 60);
  if (hrs < 24) return `${hrs} soat oldin`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days} kun oldin`;
  return formatDateUz(iso, false);
}

export function parseRecord(recordStr = "") {
  const m = String(recordStr).match(/(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?/);
  if (!m) return { wins: 0, losses: 0, draws: 0, total: 0, winRate: 0 };
  const wins = Number(m[1]) || 0;
  const losses = Number(m[2]) || 0;
  const draws = Number(m[3]) || 0;
  const total = wins + losses + draws;
  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
  return { wins, losses, draws, total, winRate };
}

export function formatShortResult(rawText = "") {
  const raw = String(rawText || "").trim();
  if (!raw || /^final$/i.test(raw) || /^full\s*time$/i.test(raw)) return "Yakunlandi";
  if (raw.length <= 28) return raw;

  const first = raw.split(/(?<=[.!?])\s+/)[0] || raw;
  const low = first.toLowerCase();
  const numM = first.match(/\b(?:round|rd|r)\s*\.?\s*(\d{1,2})\b/i);
  const ordM = first.match(/\b(\d{1,2})(?:st|nd|rd|th)[\s-]*round\b/i);
  const wMap = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12 };
  const wordM = first.match(/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth)[\s-]*round\b/i);
  const rnd = numM ? numM[1] : ordM ? ordM[1] : wordM ? wMap[wordM[1].toLowerCase()] : null;
  const rTxt = rnd ? ` • ${rnd}-raund` : "";

  if (/\b(draw|durang)\b/i.test(low)) return "Durang";
  if (/\bno contest\b/i.test(low)) return "No Contest";
  if (/\btko\b|technical knockout/i.test(low)) return `TKO${rTxt}`;
  if (/\bko\b|knockout|knocked out/i.test(low)) return `KO${rTxt}`;
  if (/\bsub\b|submission|submitted/i.test(low)) return `Sub${rTxt}`;
  if (/unanimous decision|\bud\b/i.test(low)) return "Qaror (UD)";
  if (/split decision|\bsd\b/i.test(low)) return "Qaror (SD)";
  if (/majority decision|\bmd\b/i.test(low)) return "Qaror (MD)";
  if (/decision|outpointed|points/i.test(low)) return "Ochkolar qarori";
  return "Yakunlandi";
}

export const BOT_URL = "https://t.me/managersport_uzbot";

export function initialsFromName(name = "") {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  return (parts[0] || "AR").slice(0, 2).toUpperCase();
}

export function sportIconSvg(sport = "") {
  const s = String(sport || "").toLowerCase();
  // All sports / trophy grid
  if (s === "hammasi" || s === "all") {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>`;
  }
  // Boxing glove silhouette (sleek athletic vector)
  if (s.includes("boks") || s.includes("box")) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V8a5 5 0 0 0-5-5H9a4 4 0 0 0-4 4v5a6 6 0 0 0 6 6h2a5 5 0 0 0 5-5v-2z"/><path d="M5 10.5a2 2 0 0 1 2-2h1v4H7a2 2 0 0 1-2-2z"/><path d="M8 18v2.5a.5.5 0 0 0 .5.5h7a.5.5 0 0 0 .5-.5V18"/><path d="M11 8h4"/></svg>`;
  }
  // UFC / Octagon crest
  if (s.includes("ufc")) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="8.2 2.5 15.8 2.5 21.5 8.2 21.5 15.8 15.8 21.5 8.2 21.5 2.5 15.8 2.5 8.2"/><path d="M8 9.5v3a4 4 0 0 0 8 0v-3"/><path d="M12 16.5V19"/></svg>`;
  }
  // MMA crossed gloves / shield
  if (s.includes("mma")) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l8 3.5v5.5c0 5-3.4 8.8-8 10-4.6-1.2-8-5-8-10V6l8-3.5z"/><path d="M9 9.5l6 6M15 9.5l-6 6"/></svg>`;
  }
  // Football / Soccer ball
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5l3.7 2.7-1.4 4.3H9.7l-1.4-4.3L12 7.5z"/><path d="M12 3v4.5M20.6 9.3l-4.9.9M17.3 19.3l-3-4.8M6.7 19.3l3-4.8M3.4 9.3l4.9.9"/></svg>`;
}

export function sportClass(sport = "") {
  const s = sport.toLowerCase();
  if (s.includes("ufc")) return "ufc";
  if (s.includes("boks") || s.includes("box")) return "boks";
  if (s.includes("mma")) return "mma";
  return "futbol";
}

export function sportEmoji(sport = "") {
  const s = sport.toLowerCase();
  if (s.includes("ufc")) return "🥋";
  if (s.includes("boks") || s.includes("box")) return "🥊";
  if (s.includes("mma")) return "⚔️";
  return "⚽";
}

/* ---------- Telegram WebApp SDK Helpers ---------- */
export function getTelegramApp() {
  return window.Telegram?.WebApp || null;
}

export function initTelegramApp() {
  const tg = getTelegramApp();
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    if (tg.setHeaderColor) tg.setHeaderColor("#0f508c");
    if (tg.setBackgroundColor) tg.setBackgroundColor("#edf4fb");
    if (tg.enableClosingConfirmation) tg.enableClosingConfirmation();
  } catch {
    // Graceful no-op outside Telegram
  }
}

export function getTelegramUser() {
  const tg = getTelegramApp();
  const user = tg?.initDataUnsafe?.user;
  if (user?.first_name) {
    return {
      name: [user.first_name, user.last_name].filter(Boolean).join(" "),
      initials: (user.first_name[0] + (user.last_name?.[0] || "")).toUpperCase(),
      photoUrl: user.photo_url || null,
    };
  }
  return {
    name: "Sport muxlisi",
    initials: "AR",
    photoUrl: null,
  };
}

export function haptic(type = "selection") {
  const tg = getTelegramApp();
  try {
    if (!tg?.HapticFeedback) return;
    if (type === "selection") tg.HapticFeedback.selectionChanged();
    else tg.HapticFeedback.impactOccurred(type);
  } catch {
    // ignore
  }
}

export function openExternalUrl(url) {
  if (!url) return;
  const tg = getTelegramApp();
  try {
    if (tg?.openLink) {
      tg.openLink(url);
      return;
    }
  } catch {
    // fallback below
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

export function shareToTelegram(text) {
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(BOT_URL)}&text=${encodeURIComponent(text)}`;
  const tg = getTelegramApp();
  try {
    if (tg?.openTelegramLink) {
      tg.openTelegramLink(shareUrl);
      return;
    }
  } catch {
    // fallback
  }
  window.open(shareUrl, "_blank", "noopener,noreferrer");
}
