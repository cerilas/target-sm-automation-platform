import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "TARGET TTO · Sosyal Medya Otomasyon Platformu",
  description:
    "Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi kurumsal sosyal medya paylaşım kolaylaştırıcı ve onay platformu.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#fafafa] text-zinc-900">
        <TopNav />
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
        <footer className="border-t border-zinc-200/80 bg-white/60 py-4 text-xs text-zinc-500">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              Gaziantep Üniversitesi · TARGET Teknoloji Transfer Ofisi
            </span>
            <span>Kurumsal Sosyal Medya Kolaylaştırıcı &amp; Otomasyon</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
