import { statSync } from "node:fs";
import { PageHeader, Panel } from "@/components/hud/Panel";
import { metricDefsInUse, totals } from "@/lib/repo";
import { DB_PATH } from "@/lib/db";
import { MetricEditor, ImportBox } from "./SettingsClient";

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

  return (
    <>
      <PageHeader crumb="System / Configuration" title="Settings" sub="Your definitions. Your data. Your control." />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
        <Panel n={1} title="Metric definitions">
          <MetricEditor defs={defs} />
        </Panel>

        <Panel n={2} title="MAGI parameters">
          <div className="sys text-[9px] text-ink-2">Assessment window</div>
          <div className="disp mt-1 text-[26px] uppercase text-data">Last 7 days</div>
          <div className="sys mt-4 text-[9px] text-ink-2">Baseline window</div>
          <div className="disp mt-1 text-[26px] uppercase text-data">Previous 30 days</div>
          <dl className="mt-6 grid grid-cols-[64px_1fr] gap-x-3 gap-y-1.5 text-[11px] leading-snug">
            <dt className="text-data">MIND</dt><dd className="text-ink-2">Alert: mood ≤ 4 or 1.5 below baseline. Watch: 0.6 below, or stress ≥ 7.</dd>
            <dt className="text-data">BODY</dt><dd className="text-ink-2">Alert: sleep under 5.5h. Watch: under 6.5h, or no exercise in 7 days.</dd>
            <dt className="text-data">BONDS</dt><dd className="text-ink-2">Alert: no one in 14 days. Watch: no one this week, or someone overdue.</dd>
          </dl>
          <p className="mt-5 text-[10px] text-ink-3">Consensus is a majority vote. Missing data → no vote.</p>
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
            <dt>Local disk</dt><dd>/ {dbSize()}</dd>
            <dt>Format</dt><dd>/ SQLite .db</dd>
          </dl>
          <p className="mt-2 text-[12px] leading-relaxed text-ink-2">A byte-for-byte copy of your diary file.</p>
          <a href="/api/backup" className="hud-link mt-6 inline-block">Back up now →</a>
        </Panel>
      </div>

      <Panel n={6} title="Privacy + storage" className="mt-5">
        <h3 className="title-card text-[30px] text-data">Local-first. Private by design.</h3>
        <p className="mt-3 text-[12px] leading-relaxed text-ink-2">
          Your journal stays on this device. No accounts, analytics or AI processing. The survey map is the only feature that loads anything from the internet (map tiles).
          <br />
          {tot.entries.toLocaleString("en-GB")} records · {tot.people} people · {tot.places} places · {tot.words.toLocaleString("en-GB")} words · {dbSize()} used
        </p>
        <p className="mt-3 break-all text-[11px] text-ink-3">{DB_PATH}</p>
      </Panel>
    </>
  );
}
