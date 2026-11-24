# AutoCogto

A personal diary and life-metrics HUD. You write your days in free text and tag as you go. AutoCogto pulls out the people, places, topics, metrics and habits in each entry, then turns them into dashboards, search, maps, a relationship graph, automatic insights and a yearly review.

Everything runs locally. Your diary is a single SQLite file on your machine and is never committed or sent anywhere.

## Quick start

```bash
npm install
npm run dev            # http://localhost:3000 – your real diary (data/diary.db)
```

To see it with ~5 months of fake data first:

```bash
npm run seed:demo      # creates data/demo.db (never touches diary.db)
npm run dev:demo       # http://localhost:3000 running on the demo data
```

## Writing syntax

```
Had lunch with @Ana and @João-Silva at !Cafe-Luso. #work #food

mood:8 energy:6 sleep:7.5h steps:9200 spent:12,50 [x]meditate [ ]read
```

| Token          | Meaning                                   |
| -------------- | ----------------------------------------- |
| `@Name`        | person (`-` for spaces: `@João-Silva`)    |
| `!Place`       | place                                     |
| `#tag`         | topic                                     |
| `key:value`    | metric: numeric (`sleep:7.5h`) or text (`workout:run`) |
| `[x]habit`     | habit done · `[ ]habit` = missed          |

Any new `key:value` creates a metric automatically. You can change labels, units, ranges, rating sliders and which metrics are pinned in **Settings**.

The editor highlights tokens as you type, autocompletes `@`, `!` and `#`, and has sliders, number fields and habit toggles that write the tokens for you. Save with `Ctrl+S`. `Ctrl+K` opens the command palette from anywhere.

## Pages

- **Dashboard**: streaks, pinned metrics with sparklines, a year heatmap (activity or mood), top insights, who and where you've been lately, people to reconnect with, a habit grid, and "on this day" / flashback.
- **Write**: the editor.
- **Timeline / Calendar**: browse entries by month, or day by day, filtered by person, place, tag or date.
- **Search**: full-text search (SQLite FTS5; ignores accents, matches word prefixes) plus filters.
- **People / Places**: profiles with mention counts, first and last seen, mood together, who they show up with, notes, and a map (click to pin a place).
- **Metrics**: per-metric time series with a 7-day average, weekday pattern, correlation scatter between two metrics, habit completion and streaks.
- **Insights**: automatic patterns, such as metrics that move together, yesterday-to-today effects, habits, people, places and weekdays versus mood. These are associations, not causes.
- **Graph**: a force-directed network of the people and places that appear together.
- **Year review**: totals, year in pixels, top people, places and topics, best month, peak day.
- **Settings**: metric definitions, export as JSON or Markdown, `.db` backup, JSON import (merge or replace).

## Stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · better-sqlite3 + FTS5 · Recharts · Leaflet (OpenStreetMap) · react-force-graph · Framer Motion · Vitest.

Key files: `lib/parser.ts` (token syntax), `lib/repo.ts` (all queries), `lib/insights.ts` (correlations), `components/hud/*` (HUD UI kit), `app/*` (pages and API routes).

## Scripts

| Command             | What it does                          |
| ------------------- | ------------------------------------- |
| `npm run dev`       | dev server on `data/diary.db`         |
| `npm run dev:demo`  | dev server on `data/demo.db`          |
| `npm run seed:demo` | regenerate the demo database          |
| `npm test`          | parser unit tests                     |
| `npm run typecheck` | TypeScript check                      |
| `npm run build && npm start` | production build              |

Set `DIARY_DB=/path/to/file.db` to use any other database file.
