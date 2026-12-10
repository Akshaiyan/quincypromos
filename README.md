# Quincy website

The site for Quincy at meetquincy.com, built with Astro. The page itself is prebuilt; a small Node server alongside it saves beta sign-ups. Settings you'll want to change are in `site.config.mjs`.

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
| `RESEND_API_KEY` | Turns on the welcome email. Get a key from resend.com after verifying your domain there (step below). |
| `EMAIL_FROM` | Who the welcome email is from, e.g. `Akshaiyan at Quincy <hello@meetquincy.com>`. Must be on the domain you verified in Resend. |
| `EMAIL_REPLY_TO` | Optional. Where replies to the welcome email go, if not the From address. |
| `QUINCY_WEBHOOK_URL` | Each new sign-up is POSTed here as JSON (`event`, `email`, `name`, `source`, `memberNo`, `founding`, `joinedAt`). |
| `QUINCY_WEBHOOK_SECRET` | Sent as `Authorization: Bearer …` with each webhook so Quincy knows it's really the site. |
| `JOIN_RATE_LIMIT` | Sign-ups allowed per IP address every 10 minutes. Default 6. |

## 3. Signing up

There are two sign-up forms: one in the hero, so people arriving from a video can join without scrolling, and one at the bottom (`src/components/HeroSignup.astro` and `src/components/CallSignup.astro`). Both ask for an email only. Every "Get my invite" button scrolls to the bottom one.

- **Consent:** joining means we'll email them about their invite. A separate, unticked box ("Also email me occasional Quincy news") records marketing consent; it shows as `news_opt_in` in the export. Only email news to people with `yes`.
- **Welcome email:** sent the moment someone joins, from `src/lib/email.ts`. It never promises a call and never shows numbers. It asks them to reply with the first errand they'd hand Quincy. Someone already on the list doesn't get a second one.
- **After joining**, people see "You're on the list", one optional question ("What's the first errand you'd hand Quincy?": a phone call, food order, booking, email or something else) and a button that opens their phone's share sheet. Their answer is saved as `first_errand`.
- On that device the header button changes to "You're in", and both forms show their status.

**Turn on the welcome email (about 10 minutes):**

1. Sign up at resend.com and add the domain `meetquincy.com`. Resend shows a few DNS records; add them where the domain's DNS is managed and wait for Resend to say "Verified".
2. Create an API key in Resend.
3. In Railway → the website service → **Variables**, add `RESEND_API_KEY` (the key) and `EMAIL_FROM`, e.g. `Akshaiyan at Quincy <hello@meetquincy.com>`. Add `EMAIL_REPLY_TO` if replies should go to a different inbox.
4. Redeploy and sign up with your own email to check it arrives. Until these are set, sign-ups still work; the page just doesn't mention the welcome email.

**Links for bios and captions:** use these instead of the bare domain, so every sign-up records where it came from:

| Link | Records |
| --- | --- |
| `meetquincy.com/tt` | TikTok |
| `meetquincy.com/ig` | Instagram |
| `meetquincy.com/yt` | YouTube |
| `meetquincy.com/x` | X |
| `meetquincy.com/li` | LinkedIn |

Add `?v=` to tag one video, e.g. `meetquincy.com/tt?v=dentist-call`. The source is saved with each sign-up (`source` in the export), so you can count sign-ups per video.

**See the list:** open `https://meetquincy.com/api/admin/export?key=YOUR_ADMIN_KEY` to download a CSV in the order people joined, with `news_opt_in`, `first_errand`, `source` and which form they used.

**Mark someone as invited:** set `invited_at` for them in Railway's database view (or run `UPDATE members SET invited_at = now() WHERE email = 'them@example.com';`). Their status then says their spot is open.

**Quincy's own WhatsApp number:** put it in `site.config.mjs` → `quincyWhatsApp` if you want it shown.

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
- The sign-up at the bottom: `src/components/CallSignup.astro`
- Colours, type, buttons, the phone, WhatsApp and lock screen styling: `src/styles/site.css`
- Share image: `public/og.png` (1200 × 630)

## Logo

The logo is the word "quincy" in Newsreader italic (weight 520), set as live text, so the header and footer need no image files. The profile picture is a white italic "q" on the ink colour `#231a29`. `public/favicon.svg` has that q drawn as an outline, so it doesn't need the font, and `public/apple-touch-icon.png` is a 180 × 180 copy of it.
