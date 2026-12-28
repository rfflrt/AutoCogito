import type { Metadata } from "next";
import { Barlow_Condensed, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/hud/Sidebar";
import { TopBar } from "@/components/hud/TopBar";
import { CommandPalette } from "@/components/hud/CommandPalette";
import { Shortcuts } from "@/components/hud/Shortcuts";
import { cookies } from "next/headers";
import { LockWatch } from "@/components/hud/Lock";
import { totals } from "@/lib/repo";
import { SESSION_COOKIE, checkSession } from "@/lib/session";

const barlowCond = Barlow_Condensed({ variable: "--font-barlow-cond", subsets: ["latin"], weight: ["500", "600", "700", "800"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "AutoCogito",
  description: "Personal diary and life metrics",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // without a session only the unlock screen gets here: no shell, and nothing read from the diary
  if (!checkSession((await cookies()).get(SESSION_COOKIE)?.value)) {
    return (
      <html lang="en" className={`${barlowCond.variable} ${plexMono.variable}`}>
        <body className="antialiased">{children}</body>
      </html>
    );
  }
  const tot = totals();
  return (
    <html lang="en" className={`${barlowCond.variable} ${plexMono.variable}`}>
      <body className="antialiased">
        <TopBar />
        <div className="flex min-h-[calc(100vh-42px)]">
          <Sidebar records={tot.entries} since={tot.first} />
          <div className="flex min-w-0 flex-1 flex-col border-l border-line">
            <main className="hud-boot mx-auto w-full max-w-[1680px] flex-1 px-5 pb-16 pt-7 md:px-8">{children}</main>
            <footer className="sys flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-sig/70 px-5 py-3 text-[10px] text-ink-3 md:px-8">
              <span>AutoCogito / Subject 01</span>
              <span>•</span>
              <span>Private local archive</span>
              <span className="ml-auto text-sig">Readout: live</span>
              <span className="text-sig">/</span>
              <span className="text-sig">v.3.0</span>
            </footer>
          </div>
        </div>
        <CommandPalette />
        <Shortcuts />
        <LockWatch />
      </body>
    </html>
  );
}
