import type { Metadata } from "next";
import { Barlow, Barlow_Condensed, Doto, JetBrains_Mono, Noto_Serif_Display } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/hud/Sidebar";
import { TopBar } from "@/components/hud/TopBar";
import { CommandPalette } from "@/components/hud/CommandPalette";

// variable font: weight + width axes give the heavy, compressed title-card serif
const serif = Noto_Serif_Display({ variable: "--font-serif", subsets: ["latin"], axes: ["wdth"] });
const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600"] });
const barlowCond = Barlow_Condensed({ variable: "--font-barlow-cond", subsets: ["latin"], weight: ["500", "600", "700", "800"] });
const jbm = JetBrains_Mono({ variable: "--font-jbm", subsets: ["latin"] });
// dot-matrix readouts; ROND axis rounds the dots
const doto = Doto({ variable: "--font-doto", subsets: ["latin"], axes: ["ROND"] });

export const metadata: Metadata = {
  title: "AutoCogto",
  description: "Personal diary and life metrics",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // font variables live on <html> so the theme tokens defined on :root can resolve them
    <html lang="en" className={`${serif.variable} ${barlow.variable} ${barlowCond.variable} ${jbm.variable} ${doto.variable}`}>
      <body className="antialiased">
        <div className="relative z-10 flex min-h-screen">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar />
            <main className="hud-boot mx-auto w-full max-w-[1400px] flex-1 px-4 pb-16 pt-6 md:px-8">{children}</main>
          </div>
        </div>
        <CommandPalette />
      </body>
    </html>
  );
}
