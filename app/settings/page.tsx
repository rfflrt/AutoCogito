import { PageHeader, Panel } from "@/components/hud/Panel";
import { metricDefsInUse, totals } from "@/lib/repo";
import { DB_PATH } from "@/lib/db";
import { MetricEditor, ImportBox } from "./SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const defs = metricDefsInUse();
  const tot = totals();
  return (
    <>
      <PageHeader title="Settings" sub="Metric definitions, data export and backups." />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Metrics" kicker="CFG">
          <p className="mb-3 text-sm text-ink-2">
            Any <span className="font-mono text-tok-metric">key:value</span> you write creates a metric automatically. Here you can set labels, units, ranges and which ones are pinned to the dashboard.
            &quot;Rating&quot; metrics get a slider in the editor.
          </p>
          <MetricEditor defs={defs} />
        </Panel>
        <div className="space-y-4">
          <Panel title="Data" kicker="DB">
            <dl className="mb-4 grid grid-cols-2 gap-2 font-mono text-xs">
              <dt className="text-ink-3">entries</dt><dd className="text-ink">{tot.entries}</dd>
              <dt className="text-ink-3">people</dt><dd className="text-ink">{tot.people}</dd>
              <dt className="text-ink-3">places</dt><dd className="text-ink">{tot.places}</dd>
              <dt className="text-ink-3">words</dt><dd className="text-ink">{tot.words.toLocaleString("en-GB")}</dd>
              <dt className="text-ink-3">file</dt><dd className="break-all text-ink-2">{DB_PATH}</dd>
            </dl>
            <div className="flex flex-wrap gap-2">
              <a href="/api/export" className="hud-btn hud-btn-blue">Export JSON</a>
              <a href="/api/export?format=md" className="hud-btn hud-btn-blue">Export Markdown</a>
              <a href="/api/backup" className="hud-btn">Backup .db</a>
            </div>
          </Panel>
          <Panel title="Import" kicker="IN">
            <ImportBox />
          </Panel>
        </div>
      </div>
    </>
  );
}
