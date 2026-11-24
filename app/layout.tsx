import type { Metadata } from "next";
import { Barlow, Barlow_Condensed, JetBrains_Mono, Shippori_Mincho_B1 } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/hud/Sidebar";
import { TopBar } from "@/components/hud/TopBar";
import { CommandPalette } from "@/components/hud/CommandPalette";

const serif = Shippori_Mincho_B1({ variable: "--font-serif", subsets: ["latin"], weight: ["800"] });
const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600"] });
const barlowCond = Barlow_Condensed({ variable: "--font-barlow-cond", subsets: ["latin"], weight: ["500", "600", "700"] });
const jbm = JetBrains_Mono({ variable: "--font-jbm", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AutoCogto",
  description: "Personal diary and life metrics",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${serif.variable} ${barlow.variable} ${barlowCond.variable} ${jbm.variable} antialiased`}>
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
