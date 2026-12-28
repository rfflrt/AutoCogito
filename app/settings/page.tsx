import { statSync } from "node:fs";
import { PageHeader, Panel } from "@/components/hud/Panel";
import { metricDefsInUse, totals } from "@/lib/repo";
import { BACKUP_DIR, DB_PATH, listBackups } from "@/lib/db";
import { MetricEditor, ImportBox } from "./SettingsClient";
import { PasswordBox } from "./PasswordBox";
import { MIN_PASSWORD } from "@/lib/vault";
import { IDLE_MS } from "@/lib/session";

export const dynamic = "force-dynamic";

function dbSize(): string {
  try {
    const bytes = statSync(DB_PATH).size;
    return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
  } catch {
    return "—";
  }
}

export default async function SettingsPage() {
  const defs = metricDefsInUse();
  const tot = totals();
  const backups = listBackups();
  const daily = backups.filter((b) => b.kind === "daily");
  const lastDaily = daily[0]?.file.match(/(\d{4}-\d{2}-\d{2})\.db$/)?.[1];

  return (
    <>
      <PageHeader crumb="System / Configuration" title="Settings" sub="Your definitions. Your data. Your control." />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
        <Panel n={1} title="Metric definitions">
          <MetricEditor defs={defs} />
        </Panel>

        <Panel n={2} title="SCHISM parameters">
          <div className="sys text-[9px] text-ink-2">Assessment window</div>
          <div className="disp mt-1 text-[26px] uppercase text-data">Last 7 days</div>
          <div className="sys mt-4 text-[9px] text-ink-2">Baseline window</div>
          <div className="disp mt-1 text-[26px] uppercase text-data">Previous 30 days</div>
          <dl className="mt-6 grid grid-cols-[64px_1fr] gap-x-3 gap-y-1.5 text-[11px] leading-snug">
            <dt className="text-data">MIND</dt><dd className="text-ink-2">Alert: mood ≤ 4 or 1.5 below baseline. Watch: 0.6 below, or stress ≥ 7.</dd>
            <dt className="text-data">BODY</dt><dd className="text-ink-2">Alert: sleep under 5.5h. Watch: under 6.5h, or no exercise in 7 days.</dd>
            <dt className="text-data">BONDS</dt><dd className="text-ink-2">Alert: no one in 14 days, or people seen down 75% on baseline. Watch: down 50%, or a close person (8+ days in 90) or 2+ regulars overdue.</dd>
          </dl>
          <p className="mt-5 text-[10px] text-ink-3">Consensus is a majority vote. Missing data → no vote.</p>
          <a href="/schism" className="hud-link mt-3 inline-block">See every trigger and what it saw →</a>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 md:grid-cols-3">
        <Panel n={3} title="Import">
          <ImportBox />
        </Panel>
        <Panel n={4} title="Export">
          <h3 className="disp text-[26px] text-ink">Take it with you.</h3>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-2">Full archive.<br />JSON (re-importable) or Markdown.<br />Includes entities and metrics.</p>
          <div className="mt-[3.25rem] grid gap-2">
            <a href="/api/export" className="hud-btn hud-btn-data !justify-start !text-[12px] !font-normal [font-family:var(--font-mono)]">EXPORT ALL DATA / JSON →</a>
            <a href="/api/export?format=md" className="hud-link pt-1">Or Markdown →</a>
          </div>
        </Panel>
        <Panel n={5} title="Backup">
          <h3 className="disp text-[26px] text-ink">Your recovery point.</h3>
          <dl className="sys mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[10px] text-ink">
            <dt>Auto daily</dt><dd className="text-data">/ On · keeps 14</dd>
            <dt>Last snapshot</dt><dd>/ {lastDaily ?? "none yet"}</dd>
            <dt>Snapshots</dt><dd>/ {daily.length} daily{backups.length > daily.length && <> · {backups.length - daily.length} pre-import</>}</dd>
            <dt>Diary size</dt><dd>/ {dbSize()}</dd>
          </dl>
          <p className="mt-3 text-[11px] leading-relaxed text-ink-2">
            Taken before the first change each day, and before any replace-all import. Encrypted with your password, like the download below. To restore, copy a snapshot over your diary file while the app is stopped.
          </p>
          <p className="mt-2 break-all text-[10px] text-ink-3">{BACKUP_DIR}</p>
          <a href="/api/backup" className="hud-link mt-4 inline-block">Download a copy now →</a>
        </Panel>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
      <Panel n={6} title="Privacy + storage">
        <h3 className="title-card text-[30px] text-data">Local-first. Private by design.</h3>
        <p className="mt-3 text-[12px] leading-relaxed text-ink-2">
          Your journal stays on this device, encrypted. No accounts, analytics or AI processing. The survey map is the only feature that loads anything from the internet (map tiles).
          <br />
          {tot.entries.toLocaleString("en-GB")} records · {tot.people} people · {tot.places} places · {tot.words.toLocaleString("en-GB")} words · {dbSize()} used
        </p>
        <p className="mt-3 text-[12px] leading-relaxed text-ink-2">
          The diary file, its search index and its backups are encrypted (SQLCipher 4, AES-256). The password is kept in memory only while a
          session is open: each browser session and each terminal run asks for it, a session ends after {IDLE_MS / 3_600_000}h idle, and when the
          last one ends the diary closes. Any SQLCipher 4 tool opens the file with the same password. There is no recovery without it.
        </p>
        <p className="mt-3 break-all text-[11px] text-ink-3">{DB_PATH}</p>
      </Panel>
      <Panel n={7} title="Password">
        <PasswordBox min={MIN_PASSWORD} />
      </Panel>
      </div>
    </>
  );
}
