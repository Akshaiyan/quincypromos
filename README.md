# Quincy website

One-page site for Quincy, built with Astro. Everything you need to change is in `site.config.mjs`.

## 1. Run it locally

You need Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:4321.

## 2. Set up the waitlist (Tally, free)

1. Create a form at tally.so called "Join the Quincy beta". Suggested fields:
   - Email (required)
   - First name
   - Which phone do you use? (iPhone / Android)
   - What would you hand Quincy first? (optional, short answer)
2. Publish it and copy the share link, e.g. `https://tally.so/r/w7Ab3x`.
3. Put the ID in `site.config.mjs`: `tallyFormId: 'w7Ab3x'`.

Every "Join the beta" button then opens the form in a popup. If JavaScript is off, the button links to the Tally page instead.
In Tally, connect the form to a Google Sheet (Integrations) so the list lands somewhere you own.

## 3. Add the demo (when it's ready)

Upload the clip to YouTube as unlisted and put the ID (the part after `watch?v=`) in `demoYouTubeId`.
A "Watch Quincy work" section appears under the hero. Nothing loads from YouTube until someone presses play.

## 4. Deploy (Cloudflare Pages, free and fine for commercial use)

1. Push this folder to a GitHub repo.
2. In Cloudflare: Workers & Pages → Create → Pages → Connect to Git → pick the repo.
3. Framework preset: **Astro**. Build command: `npm run build`. Output directory: `dist`.
4. Deploy, then add your domain under Custom domains.
5. Put the domain in `site.config.mjs` → `url`, commit, and it redeploys. This makes the share image and canonical link point at the right place.

The `.nvmrc` file tells the build to use Node 22. Netlify works the same way if you prefer it (same build command and folder).

## How the page works

- **Hero:** a looping day with Quincy in WhatsApp: 07:50 wake-up call and briefing, 11:30 an inbox reply drafted unprompted, 12:28 lunch, 15:40 screen to calendar and printer, 17:35 a friend's message turned into cinema tickets, 23:00 lights off. The page's sky follows the time, and the progress bars under the phone jump between moments.
- **It speaks first:** a scroll-driven section. As you scroll, the sky moves through the day and Quincy's notifications stack up on a lock screen.
- With reduced motion turned on, nothing plays on its own; the hero shows a still moment and the bars switch between them.

## Editing copy

- Hero moments, chat messages and sky colours: the `scenes` and `reelChat` lists at the top of `src/pages/index.astro` (timings are in the `scenes` list in the script near the bottom)
- "It speaks first" notifications: `src/data/proactive.mjs`
- Founder note and FAQ: `src/pages/index.astro` (FAQ answers are in the `faqs` list at the top)
- Colours, type, buttons, the phone, WhatsApp and lock screen styling: `src/styles/site.css`
- Share image: `public/og.png` (1200 × 630)

## Logo

The logo is the word "quincy" in Newsreader italic (weight 520), set as live text, so the header and footer need no image files. The profile picture is a white italic "q" on the ink colour `#231a29`. `public/favicon.svg` has that q drawn as an outline, so it doesn't need the font, and `public/apple-touch-icon.png` is a 180 × 180 copy of it.
