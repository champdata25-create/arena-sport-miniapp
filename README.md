# ARENA Sport — Telegram Mini App (Oq-Ko'k Dizayn, 24/7 Bepul GitHub Server)

**Boks, UFC, MMA va Futbol** bo'yicha yaqin jang/o'yinlar vaqtlari (`O'zbekiston vaqti UTC+5`) hamda bo'lib o'tgan natijalarni ko'rsatib turuvchi **24/7 bepul** ishlaydigan Telegram Mini App.

---

## ✨ Imkoniyatlari

- **Oq-ko'k glassmorphic sport dizayni**: yorqin ko'k hero banner, yumaloq oq kartalar, suzuvchi shaffof pastki menyu (`Bosh`, `Janglar`, `Futbol`, `Video`, `Yangilik`).
- **Janglar bo'limi**: `Hammasi`, `UFC`, `Boks`, `MMA`, `Arxiv` filtrlari, jangchilar rekordlari, g'alabalar foizi (Tale of the Tape), raund/usul natijalari, arena va rasmiy manba havolalari.
- **Futbol bo'limi**: `Hammasi`, `Natijalar`, `Jadval`, `Arxiv` filtrlari + ligalar bo'yicha tezkor filtr (`Premier League`, `La Liga`, `Serie A`, `Champions League`, `Bundesliga`, `Ligue 1`), jonli hisob, gol mualliflari.
- **Avtomatik 24/7 yangilanish**: GitHub Actions har **30 daqiqada** ESPN Public API va TheSportsDB'dan yangi jadval va natijalarni olib `data/events.json` va `data/news.json` fayllarini yangilab turadi.
- **Qo'lda jang qo'shish**: `data/manual-events.json` fayliga o'zingiz xohlagan o'zbek bokschilari yoki maxsus janglarni qo'shishingiz mumkin — GitHub Actions ularni o'chirmasdan saqlab qoladi!
- **Telegram WebApp integratsiyasi**: foydalanuvchi ismi/avatari, haptic tebranish, saqlangan eslatmalar (`localStorage`), Telegramda ulashish tugmasi, BackButton qo'llab-quvvatlashi.

---

## 🚀 3 Daqiqada 24/7 GitHub Pages + Telegram'ga Joylashtirish

### 1. GitHub'da yangi repository oching
1. [github.com](https://github.com) ga kiring → **New repository** bosing.
2. Nomini masalan `arena-sport-miniapp` qilib, **Public** qoldiring va **Create repository** bosing.
3. Ushbu papkadagi barcha fayllarni GitHub'ga yuklang:
   ```bash
   git init
   git add .
   git commit -m "Initial ARENA Sport Mini App"
   git branch -M main
   git remote add origin https://github.com/<SIZNING_USERNAME>/arena-sport-miniapp.git
   git push -u origin main
   ```

### 2. GitHub Pages'ni yoqing (24/7 bepul HTTPS hosting)
1. Repository ichida **Settings → Pages** bo'limiga kiring.
2. **Build and deployment → Source** qismidan **GitHub Actions** ni tanlang.
3. Bir daqiqada saytingiz quyidagi HTTPS manzilda 24/7 ishga tushadi:
   `https://<SIZNING_USERNAME>.github.io/arena-sport-miniapp/`

### 3. GitHub Actions ruxsatini yoqing (avto-yangilanish uchun)
1. **Settings → Actions → General** bo'limiga o'ting.
2. **Workflow permissions** qismida **Read and write permissions** ni tanlang → **Save**.
3. **Actions → Update Live Sports Data 24/7 → Run workflow** tugmasini bir marta bosib tekshiring — shundan keyin har 30 daqiqada ma'lumotlar avtomatik yangilanib turadi!

### 4. Telegram Botga Mini App qilib ulash (`@BotFather`)
1. Telegramda `@BotFather` ga kiring → `/newbot` buyrug'i bilan yangi bot yarating va `BOT_TOKEN` oling.
2. `/mybots` → botingiz → **Bot Settings → Menu Button → Configure menu button**.
3. URL sifatida GitHub Pages manzilingizni kiriting:
   `https://<SIZNING_USERNAME>.github.io/arena-sport-miniapp/`
4. Tugma nomi: `🏆 ARENA Sport`.
5. (Ixtiyoriy) `/start` bosganda chiroyli tugma yuborishi uchun `bot/cloudflare-worker.js` faylini bepul **Cloudflare Workers** ga joylashtirishingiz mumkin.

---

## 📁 Fayl tuzilmasi

- `index.html` — Mini App kirish sahifasi
- `assets/styles.css` — Oq-ko'k glassmorphic dizayn tizimi
- `assets/app.js` — Asosiy mantiq, filtrlar, qidiruv, saqlanganlar
- `assets/ui.js` — Kartalar va pastki modal oynalar (bottom sheet)
- `assets/api.js` — GitHub JSON va jonli ESPN ma'lumot yuklagich
- `assets/utils.js` — O'zbekiston vaqti (`Asia/Tashkent`), sana va Telegram SDK
- `scripts/update-data.mjs` — 24/7 avtomatik API ma'lumot yig'uvchi (Node.js 20+)
- `data/events.json` — Boks, UFC, MMA va Futbol ma'lumotlari
- `data/manual-events.json` — Qo'lda qo'shiladigan maxsus janglar
- `data/news.json` va `data/videos.json` — Yangiliklar va videolar
- `.github/workflows/` — GitHub Pages deploy va har 30 daqiqalik cron avto-yangilanish
- `bot/` — Ixtiyoriy Telegram bot (`cloudflare-worker.js` va `bot.mjs`)
