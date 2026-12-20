"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CheckCircle2,
  LogOut,
  Mail,
  PenSquare,
  SlidersHorizontal,
} from "lucide-react";

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === "/login";
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (isLoginPage) return;

    let active = true;
    const refreshPending = () => {
      fetch("/api/posts?status=pending_approval")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (active && data?.posts) {
            setPendingCount(data.posts.length);
          }
        })
        .catch(() => {});
    };

    refreshPending();
    window.addEventListener("target-posts-updated", refreshPending);
    return () => {
      active = false;
      window.removeEventListener("target-posts-updated", refreshPending);
    };
  }, [pathname, isLoginPage]);

  if (isLoginPage) {
    return null;
  }

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.replace("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const navItems = [
    {
      href: "/",
      label: "Yeni Paylaşım",
      icon: PenSquare,
      active: pathname === "/",
    },
    {
      href: "/posts",
      label: "Onay & Paylaşımlar",
      icon: CheckCircle2,
      active: pathname.startsWith("/posts"),
      badge: pendingCount > 0 ? pendingCount : undefined,
    },
    {
      href: "/mailing",
      label: "Toplu E-Posta",
      icon: Mail,
      active: pathname.startsWith("/mailing"),
    },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 h-14 sm:h-16 border-b border-slate-200/90 bg-white/95 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="max-w-6xl mx-auto h-full px-3.5 sm:px-6 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-3 text-slate-900 no-underline shrink-0 group"
          >
            <img
              src="/target-logo.png"
              alt="GAÜN TARGET Teknoloji Transfer Ofisi"
              width={156}
              height={41}
              fetchPriority="high"
              className="h-7 sm:h-9 w-auto object-contain"
            />
          </Link>

          <div className="flex items-center gap-1 sm:gap-2">
            <nav aria-label="Ana menü" className="hidden sm:block">
              <ul className="flex items-center gap-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={item.active ? "page" : undefined}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium transition-all ${
                          item.active
                            ? "bg-[#14284B] text-white shadow-2xs"
                            : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/90"
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                        {item.badge !== undefined && (
                          <span
                            className={`ml-0.5 inline-flex items-center justify-center min-w-4 h-4 px-1.5 rounded-full text-[11px] font-semibold ${
                              item.active
                                ? "bg-white text-[#14284B]"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <button
              type="button"
              disabled={loggingOut}
              onClick={handleLogout}
              aria-label="Çıkış Yap"
              title="Çıkış Yap"
              className="inline-flex items-center justify-center gap-1.5 min-h-10 min-w-10 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium text-slate-500 hover:text-red-700 hover:bg-red-50 active:scale-95 transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Çıkış</span>
            </button>
          </div>
        </div>
      </header>

      {/* Native Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobil alt menü"
        className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-lg pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
      >
        <ul className="grid grid-cols-4 h-15">
          {[
            {
              href: "/",
              label: "Oluştur",
              icon: PenSquare,
              active: pathname === "/",
            },
            {
              href: "/posts",
              label: "Paylaşımlar",
              icon: CheckCircle2,
              active: pathname.startsWith("/posts"),
              badge: pendingCount > 0 ? pendingCount : undefined,
            },
            {
              href: "/mailing",
              label: "E-Posta",
              icon: Mail,
              active: pathname.startsWith("/mailing"),
            },
            {
              href: "/settings",
              label: "Ayarlar",
              icon: SlidersHorizontal,
              active: pathname.startsWith("/settings"),
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.href} className="h-full">
                <Link
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={`relative h-full flex flex-col items-center justify-center gap-1 text-[11px] font-medium active:scale-95 transition-transform ${
                    item.active ? "text-[#14284B]" : "text-slate-500"
                  }`}
                >
                  {item.active && (
                    <span className="absolute top-0 inset-x-6 h-0.5 rounded-full bg-[#14284B]" />
                  )}
                  <span className="relative">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                    {item.badge !== undefined && (
                      <span className="absolute -top-1.5 -right-2.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full bg-[#E30613] text-white text-[10px] font-bold">
                        {item.badge}
                      </span>
                    )}
                  </span>
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
