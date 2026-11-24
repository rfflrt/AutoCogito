import { Empty, PageHeader, Panel } from "@/components/hud/Panel";
import { graphData } from "@/lib/repo";
import { NetworkGraph } from "./NetworkGraph";

export const dynamic = "force-dynamic";

export default async function GraphPage() {
  const data = graphData();
  return (
    <>
      <PageHeader title="Graph" sub="Your social and spatial network. A line joins two people, or a person and a place, when they appear in the same paragraph. Click a node to open it." />
      {data.nodes.length === 0 ? (
        <Empty href="/write" cta="Write an entry">Mention @people and !places to grow the graph.</Empty>
      ) : (
        <Panel title={`${data.nodes.length} nodes · ${data.links.length} links`} kicker="NET" bodyClass="p-0">
          <NetworkGraph data={data} />
          <div className="flex gap-4 border-t border-line px-4 py-2 font-mono text-[11px] text-ink-2">
            <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[#3b74e8]" /> person</span>
            <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[#e03a4a]" /> place</span>
            <span className="text-ink-3">node size = entries · line width = entries where they share a paragraph</span>
          </div>
        </Panel>
      )}
    </>
  );
}
