# AutoCogito

A personal diary and life-metrics console. You write your days in free text and tag as you go. AutoCogito pulls out the people, places, topics, metrics and habits in each entry, then turns them into dashboards, search, maps, a relationship graph, automatic insights and a yearly review.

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

## How tags work

You write normally. When you save, AutoCogito scans the text for five kinds of token, links them to the entry, and leaves the text itself exactly as you wrote it.

```
Had lunch with @Ana and @João-Silva at !Cafe-Luso. #work #food

mood:8 energy:6 sleep:7.5h steps:9200 spent:12,50 workout:run [x]meditate [ ]read
```

| Token       | What it creates | Example | Notes |
| ----------- | --------------- | ------- | ----- |
| `@Name`     | a **person**    | `@Ana`, `@João-Silva` | `-` or `_` stand in for spaces, so `@João-Silva` shows as "João Silva". |
| `!Place`    | a **place**     | `!Home`, `!Cafe-Luso` | Same naming rules as people. Pin it on the map from the place's page. |
| `#tag`      | a **topic**     | `#work`, `#side-project` | Always stored in lowercase. |
| `key:value` | a **metric** value | `mood:8`, `sleep:7.5h`, `workout:run` | Numbers become numeric metrics. A word becomes a text metric. |
| `[x]name`   | a **habit**, done | `[x]meditate` | `[ ]name` (with a space) means you skipped it that day. |

### The rules

**Names: people, places, tags and habits**
- A name is letters (accents included), digits, `-` and `_`. It ends at the first space or punctuation mark, so `@Ana,` and `@Ana.` both mean Ana.
- Matching ignores case. `@ana`, `@Ana` and `@ANA` are the same person, who keeps the spelling from their first mention.
- A token only counts at the start of a word. That means `ana@mail.com`, `Great!` and `issue#4` are left alone.

**Metrics: `key:value`**
- The key is lowercase letters, digits and `_`, starting with a letter: `mood`, `sleepq`, `screen_time`.
- The value has no space after the colon, so prose like `Note: …` is ignored. Times such as `10:30` and links such as `https://…` are ignored too.
- Decimals can use a dot or a comma: `7.5` and `7,5` are the same.
- You can add a unit after the number and it is ignored: `h`, `m`, `min`, `km`, `kg`, `l`, `ml`, `k`, `x`, `%`, `€`, `$`, `£`. So `sleep:7.5h` stores `7.5`.
- A word instead of a number makes a text metric (`workout:run`, `weather:rain`). These are counted rather than charted.
- The first time you use a new key, the metric is created automatically. Rename it, give it a unit or range, make it a slider ("rating"), or pin it to the dashboard in **Settings**.
- If the same key appears twice in one entry, the last value wins.

**Habits: `[x]name` / `[ ]name`**
- `[x]` (or `[X]`) means done and `[ ]` means missed. If a habit isn't mentioned at all, that day counts as "not logged", not as missed.
- The space after the bracket is optional: `[x] read` and `[x]read` both work.

**Connections: why paragraphs matter**
People, places and tags are connected only when they appear in the **same paragraph**. A paragraph is a block of text separated by a blank line. Connections drive the Graph, "Often with" and "Places together" on a person's page, "People here" on a place's page, and the topics shown on both.

```
Coffee with @Ana at !Cafe-Luso #coffee.      ← Ana, Cafe Luso and #coffee are linked

Gym session at !Gym, alone. #fitness         ← Gym and #fitness are linked, Ana is not

mood:7 sleep:8                               ← metrics belong to the whole day
```

So you can write one entry per day and still keep moments apart: start a new paragraph for each moment. Inside a paragraph, sentences don't matter. "Met @Ana. We walked to !Belem." still links Ana and Belem. Counts such as "Cafe Luso · 4" mean the number of entries in which the two share a paragraph.

Metrics, habits and mood work at the **day** level, not per paragraph. "Mood together" on a person's page is the average mood of the days you mentioned them.

**Days and edits**
- You can write several entries on the same day. For charts and insights, a day's metric is the average of that day's values.
- Editing an entry re-scans it. If you remove the last mention of a person, place or tag, it disappears too, unless you added notes or pinned a location for it.

**Where tokens can go**
Anywhere in the text. A common habit is a last "data line" for the numbers, but nothing requires it. The editor's sliders, number fields and habit buttons simply add or update tokens in your text for you.

### Editor helpers
- Tokens are coloured as you type: people red, places blue, tags amber, metrics green, habits violet.
- Typing `@`, `!` or `#` suggests names you've used before. Use ↑ ↓, then Enter or Tab, to insert one.
- `Ctrl+S` saves. `Ctrl+K` opens the command palette from any page.
- Unsaved new entries are kept as a draft in your browser until you save.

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
