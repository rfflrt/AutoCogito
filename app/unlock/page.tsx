import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { Mark } from "@/components/hud/Sidebar";
import { SESSION_COOKIE, checkSession } from "@/lib/session";
import { MIN_PASSWORD, vaultState } from "@/lib/vault";
import { UnlockForm } from "./UnlockForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "AutoCogito / Locked" };

/** Only same-site paths, so ?next= cannot send you elsewhere. */
const safeNext = (n?: string) =>
  !n || !n.startsWith("/") || n.startsWith("//") || n.includes("\\") || n === "/unlock" || n.startsWith("/unlock?") ? "/" : n;

export default async function UnlockPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const to = safeNext(next);
  const state = vaultState();
  if (state !== "new" && checkSession((await cookies()).get(SESSION_COOKIE)?.value)) redirect(to);

  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <div className="hud-panel w-full max-w-[420px] p-8">
        <div className="flex items-center gap-3">
          <Mark size={42} color="#ff6a3d" />
          <span className="leading-none">
            <span className="sys block text-[11px] tracking-[0.5em] text-ink-2">Auto</span>
            <span className="disp mt-1 block text-[28px] uppercase tracking-[0.06em] text-sig neon-text">Cogito</span>
          </span>
        </div>
        <div className="sys mt-3 border-b border-sig pb-3 text-[10px] text-ink-3">
          <span lang="ja">{state === "new" ? "暗号化" : "施錠中"}</span> / {state === "new" ? "Encrypt the archive" : "Archive locked"}
        </div>
        <UnlockForm mode={state === "new" ? "setup" : "unlock"} next={to} min={MIN_PASSWORD} />
      </div>
    </main>
  );
}
