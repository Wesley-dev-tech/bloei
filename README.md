# Bloei

A personal diary as an installable web app (PWA). Meals, drinks, supplements and weight, kept calmly and without judgement: no calorie counting, no red numbers, no warnings when the weight goes up. Bloei is the motivator that keeps you going, with encouraging sentences and badges instead.

All diary data stays on the device. There is no account and no server for diary data. The interface is in Dutch.

**[Open the live demo](https://bloei-demo.vercel.app)**

![The Today screen of the Bloei demo on desktop, with the day summary and the weather card](docs/screenshot.webp)

## What's in the app

- **Vandaag (Today):** a greeting for the time of day, the day at a glance (meals, drinks, day goal and supplements), an encouraging sentence that follows your day and the weather, the badges you just earned and the ones that are close, and your week.
- **Dagboek (Diary):** per day, week or month. Six meal moments with time and free text, drinks, supplements and a note. A calendar sheet in the header brings you back to today.
- **Drinken (Drinks):** a fixed set of drinks (water, tea, coffee, juice, soft drinks, chocolate milk, beer, wine, bubbles, cocktail and more), plus drinks of your own. Every drink counts towards the day goal, and the amounts can be changed.
- **Supplementen (Supplements):** a list per moment of the day, with a schedule, start and end date and a card per supplement. Injections are planned and ticked off like the rest. The list can be exported to a file and imported again.
- **Gewicht (Weight):** one weigh-in a week on a chosen day, a chart and an optional goal weight.
- **Weather:** the weather of your location on the Today screen, with a seven-day outlook and the official warnings of the KMI (yellow, orange, red). The card looks ahead like the weather app on iPhone: the next sunrise or sunset, and when the rain starts. On a phone a one-line weather bar sits under the date.
- **Badges:** 126 badges for what you keep up. Birthdays and public holidays come back every year, with fireworks on New Year's Day.
- **Reports:** a PDF of a chosen period, with only what you pick. You decide whether and with whom it is shared.
- **Reminders:** a notification at the times you choose: the diary up to twice a day, meals and supplements up to three times, drinks up to four times.
- **Lock:** a PIN code, or Face ID or a fingerprint through a passkey.
- **Guided tours and how-to guides** on every screen, and a "Nieuw in Bloei" sheet after every update.
- **Three themes:** Poeder (light), Salie (pastel) and Nacht (dark), plus "auto", which follows the device.

Bloei runs on iPhone, iPad, Android and desktop. On a phone the navigation is a tab bar; from 960 px it becomes a sidebar.

## Built with

- HTML, CSS and plain JavaScript (ES modules, no framework)
- [Vite](https://vite.dev/) for development and the build, with [vite-plugin-pwa](https://vite-pwa-org.netlify.app/) for the service worker and manifest
- IndexedDB through [Dexie](https://dexie.org/) for all diary data
- [Bootstrap](https://getbootstrap.com/) (reboot, grid and utilities only)
- PDF reports written in the app itself, with [fflate](https://github.com/101arrowz/fflate) for compression
- Font Awesome Free icons as local SVG files, and the fonts Cormorant Garamond and Jost, bundled locally
- [Open-Meteo](https://open-meteo.com/) for the weather, and the KMI warnings via [MeteoAlarm](https://meteoalarm.org/) through a small Vercel function (`api/kmi.js`)
- Web push through a small Cloudflare Worker for the reminders (`worker/`)
- A strict Content-Security-Policy with Trusted Types
- [Vitest](https://vitest.dev/) and [Playwright](https://playwright.dev/) for the tests
- Hosted on [Vercel](https://vercel.com/)

## Run it locally

You need Node.js and npm (developed with Node 26).

```bash
git clone https://github.com/Wesley-dev-tech/bloei.git
cd bloei
npm install
npm run dev
```

Other scripts:

```bash
npm run build       # production build in dist/
npm run preview     # serves the built app
npm run dev:demo    # the demo version on http://localhost:5230
npm run build:demo  # demo build in dist-demo/
npm test            # Vitest
npm run e2e         # Playwright screen tests (also e2e:demo, e2e:push and e2e:alles)
npm run test:alles  # Vitest and the three Playwright rounds, fails on one red or skipped test
```

The same code builds two versions: the real app, and the demo (`VITE_DEMO=true`) with its own database, sample data and sample weather, no lock, no reminders and no requests to any service. The demo never touches real data. All variables are explained in `.env.example`; copy it to `.env` for a local build of the real version. Without the reminder service the app works as usual, only without reminders.

## Project structure

```text
index.html            Entry point of the app
src/
  main.js             Startup order: theme, database, lock, app, service worker
  app.js              Hash router and the shell
  teksten.js          All texts of the app
  schermen/           The screens: Vandaag, Dagboek, Drinken, Supplementen, Gewicht, Algemeen, Delen, Welkom
  data/               Storage with Dexie, the weather, the KMI warnings and the list of changes per version
  logica/             Rules without a screen: badges, streaks, drinks, weather, motivation
  ui/                 Shared parts, charts, calendars, the weather card and the PDF report
  vergrendeling/      PIN code, passkey and the lock screen
  meldingen/          The reminders
  uitleg/             Guided tours and how-to guides
  thema/, stijl/      Themes and CSS
  demo/               Sample data and the demo bar
api/kmi.js            Vercel function that passes on the KMI warnings
worker/               The reminder service (Cloudflare Worker), see worker/README.md
bloei-huisstijl/      House style: tokens, logo, app icons and splash screens
scripts/              Icons, fonts, the Open Graph image and the Content-Security-Policy
tests/                Vitest (logica, ui, pwa, worker) and Playwright (e2e)
```

Publishing, deploying the reminder service and installing on iPhone and iPad are described in `HANDLEIDING-PUBLICEREN.md` (in Dutch).

## Privacy

Diary data lives in IndexedDB on the device and never leaves it: no account, no analytics, no backup. If the app is removed or the browser data is cleared, the data is gone. Only these requests leave the device:

- **Weather:** the position of the device, in one request to Open-Meteo. The last position is kept on the device, rounded to about one kilometre.
- **KMI warnings:** the warnings of all of Belgium, asked without a location. The device picks the ones for its own province.
- **Reminders:** only when switched on. The reminder service stores the push address of the device and the chosen times, nothing from the diary. The text of the notification is chosen on the device.

The lock keeps others out and hides the content while it is closed, but it does not encrypt the data.

## How it was made

I made the decisions and approved every step. An AI team lead (Claude Fable 5.2) planned the work and spread it over a team of AI agents and a tester. Nothing was committed or published without my approval.

## Third-party licences

| Package | Version | Licence | Used for |
| --- | --- | --- | --- |
| Dexie | 4.4.7 | Apache-2.0 | database on top of IndexedDB |
| Bootstrap | 5.3.9 | MIT | only reboot, grid and utilities CSS |
| fflate | 0.8.3 | MIT | compression for the PDF report |
| Font Awesome Free | 6.7.2 | icons CC BY 4.0, fonts SIL OFL 1.1, code MIT | icons (SVG files in `src/iconen/`) |
| Cormorant Garamond | 5.3.0 | SIL OFL 1.1 | titles and large figures |
| Jost | 5.3.0 | SIL OFL 1.1 | all other text |
| vite-plugin-pwa | 2.0.0 | MIT | build time only |

Font Awesome Free 6.7.2 by Fonticons, Inc. (https://fontawesome.com), icons under CC BY 4.0; the SVG files carry the notice in their comment. Cormorant Garamond: Copyright 2015 The Cormorant Project Authors. Jost: Copyright 2020 The Jost Project Authors. Weather data by [Open-Meteo.com](https://open-meteo.com/) (CC BY 4.0). Warnings by the KMI via MeteoAlarm.

## Rights

© 2026 Wesley Bogaerts. All rights reserved. The source can be read here, but it is not open source: nobody may use, copy or distribute it without my permission (`UNLICENSED`, see `package.json`). The licences of the libraries, fonts and icons above still apply to those parts.

## Author

Wesley Bogaerts, Full Stack & AI automation student at SyntraPXL.
See more of my work in my [portfolio](https://wesley-dev-tech.github.io/).
