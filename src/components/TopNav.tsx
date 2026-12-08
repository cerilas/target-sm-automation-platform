"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CheckCircle2, PenSquare, SlidersHorizontal } from "lucide-react";

export function TopNav() {
  const pathname = usePathname();
  const [pendingCount, setPendingCount] = useState<number>(0);

  useEffect(() => {
    let active = true;
    fetch("/api/posts?status=pending_approval")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.posts) {
          setPendingCount(data.posts.length);
        }
      })
      .catch(() => {});

    const handler = () => {
      fetch("/api/posts?status=pending_approval")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (active && data?.posts) {
            setPendingCount(data.posts.length);
          }
        })
        .catch(() => {});
    };

    window.addEventListener("target-posts-updated", handler);
    return () => {
      active = false;
      window.removeEventListener("target-posts-updated", handler);
    };
  }, [pathname]);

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
      href: "/settings",
      label: "Bağlantılar & Ayarlar",
      icon: SlidersHorizontal,
      active: pathname.startsWith("/settings"),
    },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 border-b border-zinc-200 bg-white/90 backdrop-blur-md">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-zinc-900 no-underline shrink-0"
        >
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-zinc-900 text-white text-xs font-semibold tracking-tight">
            T
          </span>
          <div className="flex items-baseline gap-2">
            <span className="font-semibold text-sm tracking-tight">
              TARGET TTO
            </span>
            <span className="hidden md:inline text-xs text-zinc-400 font-normal">
              Gaziantep Üniversitesi
            </span>
          </div>
        </Link>

        <nav aria-label="Ana menü">
          <ul className="flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={item.active ? "page" : undefined}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                      item.active
                        ? "bg-zinc-900 text-white"
                        : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`ml-0.5 inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full text-[11px] font-semibold ${
                          item.active
                            ? "bg-white text-zinc-900"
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
      </div>
    </header>
  );
}
