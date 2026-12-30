/**
 * Simple polling Telegram Bot launcher (Node.js 20+, zero dependencies)
 * Usage:
 *   BOT_TOKEN=123:abc MINIAPP_URL=https://username.github.io/arena-sport-miniapp/ node bot/bot.mjs
 */

const BOT_TOKEN = process.env.BOT_TOKEN;
const MINIAPP_URL = process.env.MINIAPP_URL;

if (!BOT_TOKEN || !MINIAPP_URL) {
  console.error("Iltimos BOT_TOKEN va MINIAPP_URL muhit o'zgaruvchilarini kiriting!");
  process.exit(1);
}

const API = `https://api.telegram.org/bot${BOT_TOKEN}`;
let offset = 0;

async function poll() {
  try {
    const res = await fetch(`${API}/getUpdates?timeout=30&offset=${offset}`);
    const data = await res.json();
    for (const upd of data.result || []) {
      offset = upd.update_id + 1;
      const msg = upd.message;
      if (!msg?.chat?.id) continue;
      if ((msg.text || "").startsWith("/start")) {
        await fetch(`${API}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: msg.chat.id,
            text: "🏆 *ARENA Sport* — Boks, UFC, MMA va Futbol janglari hamda o'yinlari!\nIlovani ochish uchun tugmani bosing 👇",
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [[{ text: "🚀 Ilovani ochish", web_app: { url: MINIAPP_URL } }]],
            },
          }),
        });
      }
    }
  } catch (err) {
    console.error("Polling error:", err.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
  setImmediate(poll);
}

console.log("ARENA Sport Telegram bot ishga tushdi...");
poll();
