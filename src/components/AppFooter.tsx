"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";

export function AppFooter() {
  const pathname = usePathname();
  const isLoginPage = pathname === "/login";

  return (
    <footer
      className={`border-t border-slate-200/80 bg-white py-4 text-xs text-slate-500 ${
        isLoginPage ? "" : "pb-24 sm:pb-4"
      }`}
    >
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

        {!isLoginPage && (
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 text-slate-500 hover:text-[#14284B] font-medium transition-colors"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Bağlantılar &amp; Ayarlar</span>
          </Link>
        )}
      </div>
    </footer>
  );
}
