"use client";

import { useId, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, LogIn } from "lucide-react";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const baseId = useId();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rawNext = searchParams.get("next") || "/";
  const safeNext =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Giriş yapılamadı.");
        setLoading(false);
        return;
      }

      window.dispatchEvent(new Event("target-posts-updated"));
      router.replace(safeNext);
      router.refresh();
    } catch {
      setError("Bağlantı kurulamadı. Lütfen tekrar deneyin.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-11rem)] flex items-center justify-center px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-3 text-center">
          <img
            src="/target-logo.png"
            alt="GAÜN TARGET Teknoloji Transfer Ofisi"
            width={180}
            height={47}
            fetchPriority="high"
            className="h-10 w-auto object-contain mx-auto"
          />
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900">
              Kurumsal Sosyal Medya Paneli
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Devam etmek için yetkili hesabınızla giriş yapın.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={`${baseId}-username`}
              className="block text-xs font-medium text-slate-700"
            >
              Kullanıcı Adı
            </label>
            <input
              id={`${baseId}-username`}
              name="username"
              type="text"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className="w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14284B] shadow-2xs"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`${baseId}-password`}
              className="block text-xs font-medium text-slate-700"
            >
              Şifre
            </label>
            <div className="relative flex items-center">
              <input
                id={`${baseId}-password`}
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full min-h-11 rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14284B] shadow-2xs"
              />
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={
                  showPassword ? "Şifreyi gizle" : "Şifreyi göster"
                }
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2.5 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-white text-sm font-medium transition-colors shadow-2xs cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2
                  className="w-4 h-4 animate-spin"
                  aria-hidden="true"
                />
                <span>Giriş yapılıyor…</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Giriş Yap</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
