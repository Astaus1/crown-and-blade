import type { Metadata } from "next";
import {
  Bodoni_Moda,
  Hanken_Grotesk,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";
import { LanguageProvider } from "@/components/LanguageProvider";
import { LivePingProvider } from "@/components/LivePingProvider";
import { Navbar } from "@/components/Navbar";

const bodoni = Bodoni_Moda({
  variable: "--font-bodoni",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const hanken = Hanken_Grotesk({
  variable: "--font-hanken",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "Crown & Blade Atelier — Stitch Edition",
  description:
    "Atelier Travertine & Bronze edition of Crown & Blade barbershop booking, live pings, owner dashboard, and barber portal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="tr"
      className={`${bodoni.variable} ${hanken.variable} ${jetbrains.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#FDF9F4] text-[#1C1C19] selection:bg-[#894D0D]/20 selection:text-[#1C1C19]">
        <LanguageProvider>
          <LivePingProvider>
            <Navbar />
            <main className="flex-1">{children}</main>
            <footer className="w-full bg-[#F7F3EE] border-t border-[#D8C3B4]/50">
              <div className="max-w-[1360px] mx-auto px-5 lg:px-10 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2">
                    <span className="font-serif text-lg font-semibold tracking-tight text-[#1C1C19] uppercase">
                      CROWN &amp; BLADE
                    </span>
                    <span className="text-[10px] font-mono font-bold tracking-[0.14em] text-[#894D0D] uppercase">
                      • ATELIER
                    </span>
                  </div>
                  <p className="text-xs text-[#524439]">
                    Nişantaşı / Abdi İpekçi Cad. No: 42, Şişli, İstanbul
                  </p>
                  <p className="text-xs text-[#524439]">
                    09:00 — 20:00 • Atelier Travertine &amp; Bronze (Stitch)
                  </p>
                </div>
                <div className="flex flex-col md:items-end gap-1">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#524439]">
                    +90 (212) 345 67 89
                  </span>
                  <p className="text-[11px] text-[#857467]">
                    © 2026 CROWN &amp; BLADE Atelier.
                  </p>
                </div>
              </div>
            </footer>
          </LivePingProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
