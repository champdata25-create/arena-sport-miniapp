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
    if (Math.abs(diffMs) > 3 * 3600000) {
      return { text: "Natija kutilmoqda", cls: "pending" };
    }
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
  // All sports — Championship Trophy Emblem
  if (s === "hammasi" || s === "all") {
    return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3h12v2h2.5a1 1 0 0 1 1 1v2.5A4.5 4.5 0 0 1 17 13h-.35A5.01 5.01 0 0 1 13 16.9V19h3.5a1 1 0 1 1 0 2h-9a1 1 0 1 1 0-2H11v-2.1A5.01 5.01 0 0 1 7.35 13H7A4.5 4.5 0 0 1 2.5 8.5V6a1 1 0 0 1 1-1H6V3zm0 4H4.5v1.5A2.5 2.5 0 0 0 7 11V7H6zm12 0h-1v4a2.5 2.5 0 0 0 2.5-2.5V7H18z"/></svg>`;
  }
  // Boxing — Bold sculpted Boxing Glove Emblem
  if (s.includes("boks") || s.includes("box")) {
    return `<svg viewBox="0 0 28 24" fill="currentColor" aria-hidden="true"><path d="M22.2 10.6c0-3.9-2.8-6.6-6.9-6.6H9.8C6.6 4 4.2 6.2 4.2 9.4v1.8c0 .5.3.9.8.9h1.2V9.3c0-1 .8-1.8 1.8-1.8s1.8.8 1.8 1.8v3.9c0 1.4 1.1 2.5 2.5 2.5h4.3c3.3 0 5.6-2 5.6-5.1z"/><path d="M7.6 17.2h10.8c.7 0 1.2.5 1.2 1.2v1.9c0 .7-.5 1.2-1.2 1.2H7.6c-.7 0-1.2-.5-1.2-1.2v-1.9c0-.7.5-1.2 1.2-1.2z"/><rect x="11.4" y="18.6" width="3.2" height="1.5" rx=".75" fill="#fff" opacity=".82"/></svg>`;
  }
  // UFC — Official-style bold italic geometric wordmark
  if (s.includes("ufc")) {
    return `<svg viewBox="0 0 44 20" fill="currentColor" aria-hidden="true"><path d="M4.2 3h3.9L6.4 12.1c-.2 1.1.3 1.7 1.5 1.7h1.6c1.2 0 1.9-.6 2.1-1.7L13.3 3h3.9l-1.9 9.9c-.6 3-2.6 4.4-5.9 4.4H6.5c-3.3 0-4.9-1.4-4.3-4.4L4.2 3z"/><path d="M19.8 3h11.3l-.6 3.2h-7.4l-.5 2.5h6.5l-.6 3.1h-6.5L21 17h-3.9L19.8 3z"/><path d="M37.4 3h5.1l-.7 3.5h-4.1c-1.5 0-2.4.9-2.8 2.9l-.2 1c-.4 2 .2 3.1 1.7 3.1h4.2l-.7 3.5h-4.9c-3.6 0-5.1-2-4.3-6.1l.4-2C32 4.9 34 3 37.4 3z"/></svg>`;
  }
  // MMA — Bold athletic Shield Crest
  if (s.includes("mma")) {
    return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2L4 5.4v5.3c0 5.3 3.4 9.7 8 11.3 4.6-1.6 8-6 8-11.3V5.4L12 2zm3.7 8.4l-4.5 4.5a1 1 0 0 1-1.4 0L7.3 12.4a1 1 0 0 1 1.4-1.4l1.8 1.8 3.8-3.8a1 1 0 1 1 1.4 1.4z"/></svg>`;
  }
  // Football — Crisp Solid Classic Soccer Ball Emblem (matches trophy, glove & UFC!)
  return `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 2.05c1.1 0 2.15.22 3.1.63l-.92 2.48-2.18 1.56-2.18-1.56-.92-2.48c.95-.41 2-.63 3.1-.63zM4.45 9.35l2.58.78.83 2.55-1.58 2.15-2.66-.07a7.95 7.95 0 0 1 .83-5.41zm15.1 0c.52 1 .82 2.13.82 3.33 0 .7-.1 1.38-.28 2.02l-2.62.12-1.58-2.15.83-2.55 2.83-.77zM12 10.1l2.15 1.56-.82 2.52h-2.66l-.82-2.52L12 10.1zm-4.18 6.4l2.06-.02 1.24 2.38-2.25 1.13a7.98 7.98 0 0 1-2.55-1.78l1.5-1.71zm8.36 0l1.5 1.71a7.98 7.98 0 0 1-2.55 1.78l-2.25-1.13 1.24-2.38 2.06.02z"/></svg>`;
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
