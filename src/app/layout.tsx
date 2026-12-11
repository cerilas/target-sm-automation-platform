import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { TopNav } from "@/components/TopNav";
import { AppFooter } from "@/components/AppFooter";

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
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TARGET TTO",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f8fafc] text-slate-900">
        <TopNav />
        <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 pb-6 sm:pb-8">
          {children}
        </main>
        <AppFooter />
      </body>
    </html>
  );
}
