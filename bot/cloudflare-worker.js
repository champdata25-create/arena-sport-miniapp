/**
 * Optional 24/7 FREE Telegram Bot (Cloudflare Workers webhook)
 * Env variables required on Cloudflare Worker:
 *   BOT_TOKEN   = Telegram Bot token from @BotFather
 *   MINIAPP_URL = Your GitHub Pages URL (e.g. https://username.github.io/arena-sport-miniapp/)
 *
 * After deploying Worker, set webhook once in browser:
 *   https://api.telegram.org/bot<BOT_TOKEN>/setWebhook?url=<YOUR_WORKER_URL>
 */

export default {
  async fetch(request, env) {
    if (request.method !== "POST") {
      return new Response("ARENA Sport Bot is running 24/7!", { status: 200 });
    }

    const update = await request.json();
    const message = update?.message;
    if (!message?.chat?.id) return new Response("OK", { status: 200 });

    const chatId = message.chat.id;
    const text = (message.text || "").trim();

    if (text.startsWith("/start") || text.startsWith("/app")) {
      const payload = {
        chat_id: chatId,
        text:
          "🏆 *ARENA Sport* ga xush kelibsiz!\n\n" +
          "Bu yerda *Boks, UFC, MMA va Futbol* bo'yicha:\n" +
          "• Yaqin jang va o'yinlarning O'zbekiston vaqtlari\n" +
          "• Bo'lib o'tgan o'yin va janglar natijalari\n" +
          "• Video sharhlar va sport yangiliklari\n\n" +
          "Ilovani ochish uchun pastdagi tugmani bosing 👇",
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: "🚀 ARENA Mini App ni ochish",
                web_app: { url: env.MINIAPP_URL },
              },
            ],
          ],
        },
      };

      await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    }

    return new Response("OK", { status: 200 });
  },
};
