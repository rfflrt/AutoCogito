# AutoCogito

A personal diary and life-metrics console. You write your days in free text and tag as you go. AutoCogito pulls out the people, places, topics, metrics and habits in each entry, then turns them into dashboards, search, maps, a relationship graph, automatic insights and a yearly review.

Built using Claude.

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
Ana says ~Pedro is moving to Porto.

mood:8 energy:6 sleep:7.5h steps:9200 spent:12,50 workout:run [x]meditate [ ]read
```

| Token       | What it creates | Example | Notes |
| ----------- | --------------- | ------- | ----- |
| `@Name`     | a **person** you were with | `@Ana`, `@João-Silva` | `-` or `_` stand in for spaces, so `@João-Silva` shows as "João Silva". |
| `~Name`     | a **person** you only mentioned | `~Pedro` | Same person as `@Pedro`, but you weren't with them. See below. |
| `!Place`    | a **place**     | `!Home`, `!Cafe-Luso` | Same naming rules as people. Pin it on the map from the place's page. |
| `#tag`      | a **topic**     | `#work`, `#side-project` | Always stored in lowercase. |
| `key:value` | a **metric** value | `mood:8`, `sleep:7.5h`, `workout:run` | Numbers become numeric metrics. A word becomes a text metric. |
| `[x]name`   | a **habit**, done | `[x]meditate` | `[ ]name` (with a space) means you skipped it that day. |

### The rules

**Names: people, places, tags and habits**
- A name is letters (accents included), digits, `-` and `_`. It ends at the first space or punctuation mark, so `@Ana,` and `@Ana.` both mean Ana.
- Matching ignores case. `@ana`, `@Ana` and `@ANA` are the same person, who keeps the spelling from their first mention.
- A token only counts at the start of a word. That means `ana@mail.com`, `Great!` and `issue#4` are left alone.

**Seen or mentioned: `@Name` / `~Name`**
- Use `@Ana` when you were with Ana (in person, a call, anything you count as time together). Use `~Ana` when you only talk or write about her.
- Both link to the same person. A mention shows up on her page, in search, in the timeline filter, in "Often with" and in the Graph. On the Graph, a link drawn only from `~` mentions is dashed.
- Only `@` counts as time together: mood together, last seen, the "haven't seen in a while" reminders, "Days with X" insights, the social battery, "Seen this week", and top people on the dashboard and the yearly review.
- If an entry has both `@Ana` and `~Ana`, Ana counts as seen that day.
- `~` needs a letter right after it, so `~30 min` and `~5km` stay plain text.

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
- An optional title field sits above the text. It is saved as a `# Title` first line; entries without one use their first sentence as the title.
- Tokens are coloured as you type: people green, places amber, topics coral, metrics and habits pale green.
- Typing `@`, `!` or `#` suggests names you've used before. Use ↑ ↓, then Enter or Tab, to insert one.
- Sliders, number fields and habit toggles write the matching tokens into your text.
- Unsaved new entries are kept as a draft in your browser until you commit them. Edits to an existing entry save themselves a moment after you stop typing.
- The Collections panel files the entry into a collection by hand (entries inside a collection's date range join automatically).

## Keyboard

| Keys | Action |
| --- | --- |
| `G` then `D` `W` `T` `C` `O` `S` `P` `L` `M` `I` `G` `Y` `,` | Go to Dashboard, Write, Timeline, Calendar, Collections, Search, People, Places, Metrics, Insights, Graph, Year review, Settings |
| `N` | New entry |
| `/` | Search |
| `Ctrl+K` | Command palette |
| `Ctrl+S` | Commit the entry (in Write) |
| `?` | Show all shortcuts |

Shortcuts are ignored while you type in a field.

## Pages

- **Dashboard**: today's date, log streak and time left to log today; the SCHISM tri-core assessment (Mind, Body, Bonds each vote approve, hold or reject on the last 7 days against your 30-day baseline); a sync monitor of mood, energy, sleep and stress; today's entries; habit compliance; a memory from the archive.
- **Write**: the editor, with detected entities, ratings, numbers and habit check beside it.
- **Timeline / Calendar**: entries by month (filterable by person, place, topic, collection and dates), or the calendar: a mood-tinted month grid, or a week view with each day's mood, metrics, habits and entries side by side plus a week summary.
- **Collections**: named groups of entries for trips, projects or seasons. A collection holds hand-picked entries and, optionally, every entry in a date range; its page shows mood across it, who and where, topics and the entries.
- **Search**: full-text search (SQLite FTS5; ignores accents, matches word prefixes) with person, place, topic and date filters.
- **People / Places**: rename anyone, or merge duplicates by renaming one to the other's name: every past entry is rewritten (`@ana-lu` → `@Ana`) and notes and pins carry over. An index with mention counts and 6-month signals, and a file for each one: mentions or visits per month, who and where they go with, shared topics, mood together, notes. Places have a schematic map (no network) and an optional street map for pinning.
- **Metrics**: a card per metric with its baseline and, if you set a target in Settings (at least, or at most for lower-is-better metrics), a target line and the share of days on target; a detail view with daily values, weekday pattern and a scatter against another metric, and 60-day habit telemetry with streaks.
- **Insights**: sleep vs next-day mood, yesterday-to-today effects, habits, people, places, topics and weekdays versus mood, a correlation matrix, mood distribution, social battery, 30-day momentum, best and worst days with what they share, habit × weekday, writing and streaks, and a ranked log of every pattern found. These are associations, not causes.
- **Graph**: the network of people, places and topics that share paragraphs.
- **Year review**: days logged, a 365-day mood matrix, mood by month, highlights, top people, places and topics, habits kept.
- **Settings**: metric definitions and targets, SCHISM rules, import, export, backups.

## Privacy and safety

- **Local only.** `npm run dev` and `npm start` listen on `127.0.0.1`, so other machines on your network cannot reach the diary. A request guard (`middleware.ts`) also refuses requests addressed to any other host name (which blocks DNS-rebinding attacks) and refuses writes sent by other websites. To allow an extra host name you trust, set `AUTOCOGITO_HOSTS=name1,name2`.
- **Automatic backups.** Before the first change of each day, a snapshot of the diary is written to `data/backups/` (the last 14 are kept). A replace-all import always takes an extra snapshot first (the last 5 are kept). To restore, stop the app and copy a snapshot over `data/diary.db`. Set `AUTOCOGITO_NO_BACKUP=1` to turn this off.
- The only network request the app ever makes is for map tiles, when you open the street map on Places or pin a place.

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

## Terminal client

`scripts/autocogito-tui.py` is a curses writing terminal for the diary (Python 3 standard library only).
It talks to the running server through the same `/api/entries` API the site uses.

```sh
alias cogito="python3 ~/diary/scripts/autocogito-tui.py"
cogito            # today's entry (or a new one)
cogito ontem      # another day: YYYY-MM-DD, DD/MM, ontem, -3, +1
cogito -d         # day list: every day, empty ones included, with month totals and streak
cogito -a         # entry list, with search
cogito -q …       # skip the opening animation (or AUTOCOGITO_RAPIDO=1)
```

In the editor: `^S` save · `^D` change date · `^O` day list · `^E` entry list (`←`/`→` switch tabs) · `^Z`/`^Y` undo/redo · `^Q` quit.
On a terminal at least 98 columns wide the editor shows a METRICS panel beside the text: ratings as a tally
(`▰▰▰▰▰▱▱▱▱▱`), numbers as a bar with the target marked `┊`, the last 7 days as a sparkline, coloured green,
yellow or red against the target and direction you set in Settings, and pinned metrics you haven't written yet.
`^P` focuses the panel: `↑`/`↓` pick a metric (its scale, target and step show under it), `←`/`→` step it,
`0`–`9` set a rating (`0` = 10), `⏎` types a value, `⌫` clears it, `ESC` returns to the text.
`x` hides the selected metric and `a` opens the chooser: every metric with `■` (shown) or `□`, `space` toggles,
`J`/`K` reorder, `r` goes back to the default (the metrics pinned on the site). The choice is saved in
`~/.config/autocogito/cogito.json` and changes nothing on the site. A metric written in the text shows even if hidden. Changes are written
into the text the same way the site's controls do (replace the last `key:value`, or append to the trailing data line).
Below the metrics, PEOPLE · PLACES lists everyone and everywhere the text mentions: the last 14 days as a strip
(`●` with them, `○` only mentioned), how many days in total and how long since the previous time (amber after
30 days). A name the diary doesn't know yet shows `nova`, with the closest known name under it if it looks like a typo.
The day list shows the first pinned metric per day and its monthly average.

It saves on every pause. If the server is down, or the entry was changed on the site in the meantime,
the text goes to a draft in `~/.local/share/autocogito/rascunhos/` instead of overwriting anything;
reopening the day resends it, and `^S` a second time resolves a conflict by overwriting.
Set `AUTOCOGITO_URL` to point it at another address.
