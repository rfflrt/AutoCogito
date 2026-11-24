import Link from "next/link";
import { PageHeader } from "@/components/hud/Panel";

export default function NotFound() {
  return (
    <>
      <PageHeader crumb="Error / 404" title="Signal lost" sub="Nothing is recorded at this address. It may have been renamed or removed." />
      <div className="hud-panel flex flex-wrap items-center gap-6 px-5 py-6">
        <span lang="ja" className="text-[34px] font-bold tracking-[0.1em] text-bad" style={{ textShadow: "0 0 14px rgb(255 59 59 / 0.6)" }}>不明</span>
        <p className="min-w-0 flex-1 text-[13px] text-ink-2">The page, person or place you asked for is not in your archive.</p>
        <Link href="/" className="hud-btn">Return to dashboard</Link>
      </div>
    </>
  );
}
