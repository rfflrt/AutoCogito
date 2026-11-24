import type { Metadata } from "next";
import { JetBrains_Mono, Orbitron, Rajdhani } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/hud/Sidebar";
import { CommandPalette } from "@/components/hud/CommandPalette";
import { TopBar } from "@/components/hud/TopBar";

const orbitron = Orbitron({ variable: "--font-orbitron", subsets: ["latin"] });
const rajdhani = Rajdhani({ variable: "--font-rajdhani", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const jbm = JetBrains_Mono({ variable: "--font-jbm", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AutoCogto",
  description: "Personal diary and life metrics",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${orbitron.variable} ${rajdhani.variable} ${jbm.variable} antialiased`}>
        <div className="relative z-10 flex min-h-screen">
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar />
            <main className="hud-boot mx-auto w-full max-w-[1400px] flex-1 px-4 pb-16 pt-4 md:px-8">{children}</main>
          </div>
        </div>
        <CommandPalette />
      </body>
    </html>
  );
}
