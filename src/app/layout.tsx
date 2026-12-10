import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { SlidersHorizontal } from "lucide-react";
import "./globals.css";
import { TopNav } from "@/components/TopNav";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: "GAÜN TARGET TTO · Kurumsal Sosyal Medya Platformu",
  description:
    "Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi kurumsal sosyal medya paylaşım ve onay platformu.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f8fafc] text-slate-900">
        <TopNav />
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
        <footer className="border-t border-slate-200/80 bg-white py-4 text-xs text-slate-500">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/target-logo.png"
                alt="GAÜN TARGET TTO"
                width={108}
                height={28}
                className="h-5 w-auto object-contain opacity-90"
              />
              <span className="text-slate-300" aria-hidden="true">
                |
              </span>
              <span>Gaziantep Üniversitesi · Teknoloji Transfer Ofisi</span>
            </div>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-[#14284B] font-medium transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bağlantılar &amp; Ayarlar</span>
            </Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
