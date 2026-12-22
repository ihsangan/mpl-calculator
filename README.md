# MPL Calculator

Standings calculator and playoff probability simulator for [Mobile Legends: Bang Bang](https://www.mobilelegends.com/) Professional League (MPL) Season 18 and MCC Season 8.

Supports **MPL Indonesia**, **MPL Philippines**, **MPL Malaysia**, and **MCC (EECA)**.

**Live site:** [mpl.isan.eu.org](https://mpl.isan.eu.org/)

## Features

- **Live Standings Table** — Auto-calculated standings with W/L record, game differential, and win rate. Includes UPPER / CLINCHED / ELIMINATED badges: a team shows UPPER once its Top 2 (Upper Bracket) probability hits 100%, CLINCHED once it is guaranteed at least a playoff spot, and ELIMINATED once it can no longer qualify.
- **Dual-Model Playoff Probability Simulator** — Monte Carlo simulation engine with two distinct calculation methods:
  - **Standard (50:50)** — Equal odds model for unplayed matches.
  - **ELO-Weighted** — Dynamic team ELO rating calculated from season match performance (base 1500, K=32, 1.2x clean sweep multiplier) with game-by-game Bernoulli Bo3 sampling. Includes interactive ELO rating badges and formula tooltips.
- **Web Worker Architecture** — Simulations execute on a dedicated background thread with automatic debouncing and request cancellation, preventing UI thread blocking even at 1,000,000 iterations (runs above 100,000 ask for confirmation first).
- **Next Match Countdown & Live Badges** — Hero card showing the upcoming match with a live countdown timer (Days, Hours, Minutes, Seconds) and dynamic status badges (`LIVE MATCH`, `TODAY`, `NEXT MATCH`).
- **Interactive Schedule Editor** — Modify match scores to explore "what-if" scenarios. Filter by week or view all matches at once. Displays scheduled match times in the user's local timezone and day dates in group headers. Import/export schedule data as JSON.
- **Multi-League Support** — Switch between MPL ID, PH, MY, and MCC. Each league is accessible via URL (`/id`, `/ph`, `/my`, `/mcc`) with state persisted in localStorage.
- **Tiebreaker System** — Standings are resolved using official MPL tiebreakers: 1. Match wins → 2. Game differential → 3. Head-to-head match wins → 4. Head-to-head game differential.
- **Save as Image** — Export standings and probability tables as PNG images with compact, mobile-friendly rendering.
- **Dark / Light Theme** — System-aware theme toggle with smooth transitions.
- **Liquipedia Auto-Sync** — A Cloudflare Worker cron trigger fetches match schedules, dates, and scores from [Liquipedia](https://liquipedia.net/mobilelegends/) via the OpenAPI v3 and stores them in Cloudflare D1. No committed data files, no CI commits.

## Tech Stack

| Layer        | Technology                                      |
| :----------- | :---------------------------------------------- |
| Framework    | React 19 + TypeScript                           |
| Build        | Vite 7                                          |
| Styling      | Tailwind CSS 4                                  |
| UI           | shadcn/ui (Radix UI primitives)                 |
| Concurrency  | Web Worker (`simulation.worker.ts`)             |
| Image Export | html2canvas-pro (lazy-loaded)                   |
| API + Data   | Cloudflare Worker + D1 (`worker/`)              |
| Data Sync    | Liquipedia OpenAPI v3 via Worker cron trigger   |
| CI/CD        | GitHub Actions (verify on push/PR, deploy main) |
| Deployment   | Cloudflare Workers (static assets)              |

## Project Structure

```
├── src/
│   ├── App.tsx                    # Main application with routing and state
│   ├── leagues.ts                 # Static league config (ID, PH, MY, MCC)
│   ├── teams.ts                   # Team definitions with logos
│   ├── components/
│   │   ├── header.tsx             # League selector and theme toggle
│   │   ├── footer.tsx             # Liquipedia attribution
│   │   ├── standings/             # Standings table component
│   │   ├── probabilities/         # Playoff odds simulator component with ELO controls
│   │   ├── schedule/              # Schedule editor, match cards, and next match countdown
│   │   └── ui/                    # shadcn/ui base components
│   ├── hooks/
│   │   ├── use-schedules.ts       # Loads schedules from GET /api/schedule
│   │   ├── use-simulation.ts      # Web Worker simulation hook (debouncing + cancellation)
│   │   ├── use-liquipedia-sync.ts # In-app MediaWiki sync (poll/abort/pending-merge)
│   │   └── use-save-as-image.ts   # Image export hook (html2canvas-pro)
│   ├── lib/
│   │   ├── standings.ts           # Standings calculation engine & tiebreakers
│   │   ├── simulation.ts          # Monte Carlo simulation engine (Standard & ELO)
│   │   ├── elo.ts                 # Dynamic ELO calculation & Bo3 Bernoulli simulation
│   │   ├── mediawiki.ts           # MediaWiki wikitext parser for the in-app sync
│   │   └── date-utils.ts          # Localized date/time & live countdown utilities
│   ├── workers/
│   │   └── simulation.worker.ts   # Background Web Worker for Monte Carlo computation
│   └── types/
│       └── index.ts               # Shared TypeScript interfaces
├── worker/
│   ├── index.ts                   # Worker entry: /api routes + cron trigger
│   ├── parse.ts                   # Liquipedia OpenAPI parsing (pure, no node:*)
│   ├── sync.ts                    # Fetch → build → replace per league
│   └── db.ts                      # D1 reads and atomic league replace
├── migrations/
│   └── 0001_init.sql              # leagues + matches tables
├── scripts/trigger-sync.ts         # `pnpm sync` → POST /api/sync
├── wrangler.jsonc                  # Worker, assets, D1 binding, cron
└── .github/workflows/
    └── ci.yml                     # Verify on push/PR, deploy on main
```

## Getting Started

### Prerequisites

- **Node.js** ≥ 22
- **pnpm** ≥ 9

### Install & Run

```bash
# Install dependencies
pnpm install

# Start the UI dev server (proxies /api to 127.0.0.1:8787)
pnpm dev

# Start the Worker API + D1 in a second terminal
pnpm dev:api

# Type check
pnpm typecheck

# Lint
pnpm lint

# Production build
pnpm build

# Production build with sourcemaps (opt-in; not shipped by default)
BUILD_SOURCEMAP=true pnpm build
```

Schedules are fetched from `GET /api/schedule` at runtime, so the UI needs the
Worker running. `pnpm dev` alone shows the retry screen.

## Data Sync

Match schedules, dates, and scores are sourced from the official
[Liquipedia OpenAPI v3](https://api.liquipedia.net/) (JSON API) and stored in
Cloudflare D1. There are no committed data files.

A Cloudflare Worker cron trigger (`19 9,11,13,15 * * 1,6,7` in `wrangler.jsonc`)
fetches all four league pages in a single batch request using `OR` conditions,
normalizes team names, and replaces each league's rows in D1 atomically.

> The cron trigger is currently **paused** (`"crons": []`) because no league is
> in season. Schedules are frozen at the final state of Season 18 / MCC Season 8.
> See [Resuming the cron trigger](#resuming-the-cron-trigger) to turn it back on.

### Resuming the cron trigger

The schedule lives in `wrangler.jsonc` under `triggers.crons`, so resuming is a
normal deploy — no Cloudflare dashboard work.

1. Uncomment the schedule in `wrangler.jsonc`:

   ```jsonc
   "triggers": {
     // Cloudflare numbers weekdays 1-7 with 1 = Sunday (not POSIX 0-6), so
     // match days are 1 (Sun), 6 (Fri), 7 (Sat).
     "crons": ["19 9,11,13,15 * * 1,6,7"]
   },
   ```

2. Push to `main`. CI applies the D1 migrations and runs `wrangler deploy`,
   which registers the trigger:

   ```bash
   git commit -am "chore: resume the schedule sync cron"
   git push origin main
   ```

3. Confirm the trigger is registered:

   ```bash
   curl -s "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts/mpl-calc/schedules" \
     -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN"
   ```

   Expected: `{"schedules":[{"cron":"19 9,11,13,15 * * 1,6,7", ...}]}`.

Pausing again is the reverse: set `"crons": []` and push. Deploying an empty
array removes the triggers; it does not leave the previous ones in place. Note
that `wrangler` cannot run on this Android/Termux machine — the deploy has to go
through CI.

To refresh the data once while the cron is paused, run `pnpm sync` (needs
`SYNC_URL` and `SYNC_TOKEN` in `.env`).

### Environment Variables

| Variable                 | Where                             | Purpose                           |
| :----------------------- | :-------------------------------- | :-------------------------------- |
| `LIQUIPEDIA_API_KEY`     | Worker secret                     | Liquipedia OpenAPI access         |
| `SYNC_TOKEN`             | Worker secret                     | Bearer token for `POST /api/sync` |
| `SYNC_URL`, `SYNC_TOKEN` | local `.env`, used by `pnpm sync` | Manual trigger from a terminal    |

```bash
npx --yes wrangler@4.171.1 secret put LIQUIPEDIA_API_KEY
npx --yes wrangler@4.171.1 secret put SYNC_TOKEN
```

### Manual Sync

```bash
# Triggers POST /api/sync on SYNC_URL with SYNC_TOKEN (current season)
pnpm sync

# Backfill/refresh a historical split (2026-1 = Season 17 / MCC Season 7)
pnpm sync -- --split=2026-1
```

Output lists each league's match count and detected current week.

### Historical seasons

Season 17 (MPL ID/PH/MY Season 17 + MCC Season 7) is stored beside the current
Season 18 (MPL Season 18 + MCC Season 8). The server-side season number is the
MPL season; MCC is one behind (17 = MCC S7, 18 = MCC S8).

The UI has a season selector above the league selector, labelled **2026 Split 1**
(season 17) and **2026 Split 2** (season 18); the choice persists in
`localStorage["mpl-season"]` and is mirrored into `?season=17` in the URL for
non-current seasons. All season reads default to 18, so existing callers keep
working.

Backfill a historical split against a deployed Worker with:

```bash
pnpm sync -- --split=2026-1
```

That calls `POST /api/sync?split=2026-1`; the Worker fetches the Season 17 /
MCC Season 7 pages from Liquipedia and replaces the `(league, season)` rows in
D1. Split slugs map `2026-1` -> season 17 and `2026-2` -> season 18; the sync
route also still accepts `?season=17`, and omitting both syncs the current
season. The cron only refreshes the current season.

### API

| Method | Path                    | Notes                                            |
| :----- | :---------------------- | :----------------------------------------------- |
| `GET`  | `/api/schedule`         | All leagues, keyed `ID`/`PH`/`MY`/`MCC`          |
| `GET`  | `/api/schedule/:league` | One league (`id`, `ph`, `my`, `mcc`)             |
| `POST` | `/api/sync`             | Refresh from Liquipedia (Bearer `SYNC_TOKEN`)    |
| `GET`  | `/api/unblock`          | Copy of Liquipedia's unblock page (`text/plain`) |
| `GET`  | `/api/health`           | `{ ok, leagues, seasons }`                       |

`season=17` selects the historical season on schedule routes; `split=2026-1`
(alias for `season=17` on `/api/sync`). Defaults to the current season (18);
unknown values answer 404. The edge-cache key includes the season, so seasons
never share an entry.

`/api/schedules` (plural) is accepted as an alias of `/api/schedule` for older
clients; both share one edge-cache entry.

Schedule responses are cached at the Cloudflare edge for 5 minutes via the Cache
API, because Worker-generated responses are not cached by the CDN automatically.
The cache key carries the schedule version (`MAX(synced_at)`), so a sync makes
every origin read fresh entries immediately without deleting anything. The
browser caches for 60 seconds, and `/api/schedule` is preloaded with the HTML.

### When Liquipedia rate limits the Worker

Liquipedia answers a blocked IP with a CAPTCHA page instead of data, and tells
server IPs to request an unblock URL from `https://liquipedia.net/token/generate`.
Because the Worker's egress IP is the blocked one, `GET /api/unblock` makes that
request from the Worker and returns the reply verbatim as `text/plain`:

```bash
curl https://mpl.isan.eu.org/api/unblock
# https://liquipedia.net/unblock/<token>?r=...   ← open in a browser
```

The reply is either an unblock URL or `This IP address is not blocked.`; the
upstream status code and body are passed through unchanged, with
`Cache-Control: no-store` and `X-Content-Type-Options: nosniff` because it is
third-party content. `POST /api/sync` answers `429` with
`{"unblock":"/api/unblock"}` when the upstream call is rate limited, and the cron
logs the same pointer.

### In-app Live Sync

The **Live Sync** button in the schedule editor scrapes the public MediaWiki
`api.php` wikitext (`src/lib/mediawiki.ts` + `src/hooks/use-liquipedia-sync.ts`)
and is independent of the Worker's OpenAPI sync. It has its own `TEAM_MAP` and
stages changes in `pendingUpdate` when the user has unsaved score edits.

### Deployment

A [CI workflow](.github/workflows/ci.yml) runs `pnpm typecheck`, `pnpm lint`, and
`pnpm build` on every push to `main`/`dev` and on every pull request. On `main`
it then applies the D1 migrations and runs `npx wrangler deploy`.

Required repository secrets: `CLOUDFLARE_API_TOKEN` (Workers Scripts + D1 edit),
`CLOUDFLARE_ACCOUNT_ID`, plus the Worker secrets above.

### Sync Rules

- Only **completed Bo3 matches** (where one team has reached 2 wins) are recorded. In-progress matches (`1-0`, `0-1`, `1-1`) remain `0-0` until decided.
- Match date and time are parsed in ISO UTC format and stored on each match object.
- `LAST_UPDATED` is set to the latest played match timestamp, or the previous value, or current UTC time.
- `CURRENT_WEEK` is auto-detected as the first week containing an unplayed non-postponed match. Once every match is played, it falls back to the final week of the schedule.
- Unplayed matches dated more than 7 days from their week's median date are marked `postponed` and skipped when detecting the current week.
- Live sync verifies that a match ID still refers to the same fixture before applying a score. IDs are positional (`w{week}d{day}m{index}`), so if upstream reorders or reschedules matches the sync reports a conflict and applies nothing, rather than crediting a score to the wrong teams.

## License

Data provided by [Liquipedia](https://liquipedia.net/commons/Liquipedia:Copyrights) under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
