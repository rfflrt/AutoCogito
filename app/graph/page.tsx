import { Empty, PageHeader } from "@/components/hud/Panel";
import { graphData } from "@/lib/repo";
import { NetworkGraph } from "./NetworkGraph";

export const dynamic = "force-dynamic";

export default async function GraphPage() {
  const data = graphData();
  return (
    <>
      <PageHeader crumb="Network / Co-occurrence" title="Graph" sub="Every connection begins with a shared moment." />
      {data.nodes.length === 0 ? (
        <Empty href="/write" cta="Write an entry">Mention @people, !places and #topics to grow the graph.</Empty>
      ) : (
        <NetworkGraph data={data} />
      )}
    </>
  );
}
