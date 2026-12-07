# Quincy website

The site for Quincy at meetquincy.com, built with Astro. The page itself is prebuilt; a small Node server alongside it runs the beta waitlist. Settings you'll want to change are in `site.config.mjs`.

## 1. Run it locally

You need Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:4321. Sign-ups you make locally are saved to `data/waitlist.json`.

## 2. Hosting on Railway

Railway builds and runs the site from this repo every time you push to `main` (`railway.json` sets the start command and a health check at `/api/health`, so a broken build never replaces a working one).

**Add a database, or sign-ups are lost on every deploy.** Without one, the waitlist is saved to a file that Railway wipes each time it redeploys.

1. In your Railway project: **Create → Database → PostgreSQL**.
2. Open the website service → **Variables** → **New variable** → add a reference: `DATABASE_URL` = `${{Postgres.DATABASE_URL}}`.
3. Add `ADMIN_KEY` with any long random password. You'll use it to download the list.
4. Redeploy. `https://meetquincy.com/api/health` should say `"storage":"postgres"`.

Other optional variables:

| Variable | What it does |
| --- | --- |
| `QUINCY_WEBHOOK_URL` | Each new sign-up is POSTed here as JSON (`event`, `name`, `phone`, `device`, `firstJob`, `position`, `total`, `referredBy`, `joinedAt`), so Quincy can message them on WhatsApp straight away. |
| `QUINCY_WEBHOOK_SECRET` | Sent as `Authorization: Bearer …` with each webhook so Quincy knows it's really the site. |
| `JOIN_RATE_LIMIT` | Sign-ups allowed per IP address every 10 minutes. Default 6. |

## 3. The waitlist

Every "Join the beta" button opens a WhatsApp-style chat with Quincy (`src/components/JoinChat.astro`). It asks for a first name, WhatsApp number, iPhone or Android, and the first thing they'd hand Quincy, then asks permission to message them. They get:

- **Their place in the queue** and a **q card**: a 1080 × 1350 image with their number on the sky of the hour they joined. They can save or share it.
- **Three golden tickets**: a link like `meetquincy.com/?t=K7Q2MX`. Each friend who joins with it moves both of them 25% closer to the front.
- The header button changes to "You're #24" on that device, and reopening the chat shows their current place.

If someone types a number that's already in the queue, they're only told that number's place. Nobody else's name, card or tickets are ever shown.

**See the list:** open `https://meetquincy.com/api/admin/export?key=YOUR_ADMIN_KEY` to download a CSV in queue order.

**Let people in:** set `invited_at` for them in Railway's database view (or run `UPDATE members SET invited_at = now() WHERE phone = '+447700900123';`). Invited people leave the queue and everyone behind them moves up.

**Quincy's own WhatsApp number:** put it in `site.config.mjs` → `quincyWhatsApp` and the chat also offers "Or just message me on WhatsApp".

## 4. Quincy's voice on the personality lines

Each line in the "Sharp, warm and a little bit cheeky" section gets a play button once there's a recording of Quincy saying it. Save each clip as an MP3 in `public/voice/` with these names, then push:

| File | Line |
| --- | --- |
| `sharp-1.mp3` | That's the third reminder. Want me to just draft it? |
| `sharp-2.mp3` | Three new emails, none urgent. I'll bring them up at breakfast. |
| `sharp-3.mp3` | You asked me to always let you check those first. Here's the draft, it's two lines. |
| `warm-1.mp3` | One test, not the whole year. Want me to find the mark scheme so you can see where the marks went? |
| `warm-2.mp3` | Mum's birthday is Sunday. I'll remind you tomorrow to grab a card. |
| `warm-3.mp3` | You're not. Only three things are due this week. Want me to plan them around your lessons? |
| `cheeky-1.mp3` | Jollibee again? Respect. It's in the basket. |
| `cheeky-2.mp3` | You're free until 2. Gym? You did say this week. |
| `cheeky-3.mp3` | Lights off. Wake-up call at 7:50. Don't make me ring twice. |

Lines without a clip just show the q.

## 5. Add the demo video (when it's ready)

Upload the clip to YouTube as unlisted and put the ID (the part after `watch?v=`) in `demoYouTubeId`. A "Watch Quincy work" section appears under the hero. Nothing loads from YouTube until someone presses play.

## How the page works

- **Hero:** a looping day with Quincy in WhatsApp: 07:50 wake-up call and briefing, 11:30 an inbox reply drafted unprompted, 12:28 lunch, 15:40 screen to calendar and printer, 17:35 a friend's message turned into cinema tickets, 23:00 lights off. The page's sky follows the time, and the progress bars under the phone jump between moments.
- **One voice for everything:** requests type out, the apps and devices Quincy uses light up in order, and Quincy replies. Tap any icon for an example.
- **It speaks first:** a scroll-driven section. As you scroll, the sky moves through the day and Quincy's notifications stack up on a lock screen.
- **How it works:** the headline is the control. One voice note plays through listens, plans, asks first and remembers.
- With reduced motion turned on, nothing plays on its own.

## Editing copy

- Hero moments, chat messages and sky colours: the `scenes` and `reelChat` lists at the top of `src/pages/index.astro` (timings are in the `scenes` list in the script near the bottom)
- Requests on the tools board: `asks` at the top of `src/pages/index.astro`
- How it works: `howChat`, `heard`, `plan` and `knows` at the top of `src/pages/index.astro`
- Personality lines: `traits` at the top of `src/pages/index.astro`
- "It speaks first" notifications: `src/data/proactive.mjs`
- Founder note and FAQ: `src/pages/index.astro` (FAQ answers are in the `faqs` list at the top)
- The sign-up chat's wording: `src/components/JoinChat.astro`
- Colours, type, buttons, the phone, WhatsApp and lock screen styling: `src/styles/site.css`
- Share image: `public/og.png` (1200 × 630)

## Logo

The logo is the word "quincy" in Newsreader italic (weight 520), set as live text, so the header and footer need no image files. The profile picture is a white italic "q" on the ink colour `#231a29`. `public/favicon.svg` has that q drawn as an outline, so it doesn't need the font, and `public/apple-touch-icon.png` is a 180 × 180 copy of it.
