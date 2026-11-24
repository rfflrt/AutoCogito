import { exportAll, exportMarkdown } from "@/lib/repo";
import { today } from "@/lib/dates";

export async function GET(req: Request) {
  const format = new URL(req.url).searchParams.get("format");
  if (format === "md") {
    return new Response(exportMarkdown(), {
      headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="autocogito-${today()}.md"` },
    });
  }
  return new Response(JSON.stringify(exportAll(), null, 2), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="autocogito-${today()}.json"` },
  });
}
