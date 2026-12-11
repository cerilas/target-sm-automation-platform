"use client";

import { useEffect, useId, useRef, useState } from "react";
import { LayoutTemplate, Loader2, X } from "lucide-react";
import {
  generateBrandedPosterSet,
  type PosterTheme,
} from "@/lib/brand-studio";
import type { UploadedPhoto } from "@/lib/types";

interface PosterGeneratorModalProps {
  open: boolean;
  defaultCategory: string;
  defaultHeadline: string;
  defaultBody: string;
  defaultFooter: string;
  services: string[];
  onClose: () => void;
  onCreated: (photo: UploadedPhoto) => void;
}

const THEMES: Array<{
  id: PosterTheme;
  label: string;
  swatch: string;
}> = [
  { id: "navy", label: "TARGET Lacivert", swatch: "bg-[#14284B]" },
  { id: "light", label: "Akademik Beyaz", swatch: "bg-white border border-slate-300" },
  { id: "slate", label: "Koyu Antrasit", swatch: "bg-zinc-900" },
];

export function PosterGeneratorModal({
  open,
  defaultCategory,
  defaultHeadline,
  defaultBody,
  defaultFooter,
  services,
  onClose,
  onCreated,
}: PosterGeneratorModalProps) {
  const baseId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [category, setCategory] = useState(defaultCategory);
  const [headline, setHeadline] = useState(defaultHeadline);
  const [body, setBody] = useState(defaultBody);
  const [footerNote, setFooterNote] = useState(defaultFooter);
  const [theme, setTheme] = useState<PosterTheme>("navy");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open) {
      setCategory(defaultCategory || "KURUMSAL DUYURU");
      setHeadline(defaultHeadline || "TARGET TTO Duyurusu");
      setBody(defaultBody || "");
      setFooterNote(
        defaultFooter || "Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi"
      );
      setError(null);
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [open, defaultCategory, defaultHeadline, defaultBody, defaultFooter]);

  const handleGeneratePoster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!headline.trim()) return;

    setCreating(true);
    setError(null);
    try {
      const posterPhoto = await generateBrandedPosterSet({
        category: category.trim(),
        headline: headline.trim(),
        body: body.trim(),
        footerNote: footerNote.trim(),
        theme,
        services:
          services.length > 0
            ? services
            : ["linkedin", "instagram", "facebook"],
      });
      onCreated(posterPhoto);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Afiş oluşturulurken hata oluştu."
      );
    } finally {
      setCreating(false);
    }
  };

  const isDark = theme === "navy" || theme === "slate";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${baseId}-title`}
      onCancel={(e) => {
        e.preventDefault();
        if (!creating) onClose();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
      className="m-auto w-[calc(100%-1.5rem)] max-w-3xl rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/80 bg-slate-50/70">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/10 text-[#14284B]">
            <LayoutTemplate className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h1
              id={`${baseId}-title`}
              className="text-sm sm:text-base font-semibold text-slate-900"
            >
              Otomatik Kurumsal Duyuru Afişi Oluştur
            </h1>
            <p className="text-xs text-slate-500">
              Fotoğraf olmayan duyuru ve çağrılar için tüm mecralara uygun
              afişler otomatik üretilir.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={creating}
          aria-label="Kapat"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleGeneratePoster}>
        <div className="p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start max-h-[78vh] overflow-y-auto">
          {/* Live Poster Preview Card */}
          <div className="md:col-span-5 flex flex-col items-center gap-2">
            <div
              className={`w-full max-w-[290px] aspect-square rounded-2xl border overflow-hidden shadow-md relative flex flex-col justify-between p-5 ${
                theme === "navy"
                  ? "bg-gradient-to-br from-[#0E1D38] to-[#183361] text-white border-[#14284B]"
                  : theme === "slate"
                    ? "bg-gradient-to-br from-zinc-900 to-zinc-800 text-white border-zinc-800"
                    : "bg-gradient-to-br from-white to-slate-100 text-slate-900 border-slate-200"
              }`}
            >
              <div className="absolute top-0 inset-x-0 h-1.5 bg-[#E30613]" />

              <div className="pt-1">
                <span
                  className={`inline-flex rounded-lg px-2 py-1 ${
                    isDark ? "bg-white" : "bg-transparent px-0"
                  }`}
                >
                  <img
                    src="/target-logo.png"
                    alt=""
                    width={96}
                    height={25}
                    className="h-5 w-auto object-contain"
                  />
                </span>
              </div>

              <div className="space-y-2.5 my-auto py-3">
                <span
                  className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                    isDark
                      ? "bg-[#E30613] text-white"
                      : "bg-[#14284B] text-white"
                  }`}
                >
                  {category || "KURUMSAL DUYURU"}
                </span>
                <p className="text-base font-extrabold leading-snug line-clamp-3">
                  {headline || "Başlık burada görünecek"}
                </p>
                <div className="w-8 h-1 rounded bg-[#E30613]" />
                {body && (
                  <p
                    className={`text-[11px] leading-relaxed line-clamp-3 ${
                      isDark ? "text-slate-200" : "text-slate-600"
                    }`}
                  >
                    {body}
                  </p>
                )}
              </div>

              <p
                className={`text-[10px] font-semibold truncate ${
                  isDark ? "text-slate-300" : "text-slate-500"
                }`}
              >
                {footerNote || "Gaziantep Üniversitesi TARGET TTO"}
              </p>
            </div>
            <p className="text-[11px] text-slate-400 text-center">
              Instagram (4:5) ve LinkedIn / Facebook (1.91:1) boyutlarında ayrı
              ayrı üretilir.
            </p>
          </div>

          {/* Form Inputs */}
          <div className="md:col-span-7 space-y-3.5">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor={`${baseId}-theme`}
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Kurumsal Tema
              </label>
              <div className="grid grid-cols-3 gap-2">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTheme(t.id)}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-all ${
                      theme === t.id
                        ? "border-[#14284B] bg-[#14284B]/8 text-[#14284B]"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full shrink-0 ${t.swatch}`}
                    />
                    <span className="truncate">{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor={`${baseId}-cat`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Üst Kategori Etiketi
              </label>
              <input
                id={`${baseId}-cat`}
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Örn: PROJE & ÇAĞRI DUYURUSU"
                className="w-full min-h-9 rounded-xl border border-slate-200 px-3 text-xs sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-head`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Ana Başlık *
              </label>
              <input
                id={`${baseId}-head`}
                type="text"
                required
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Örn: TÜBİTAK 1812 BİGG 2026 Çağrısı Başladı"
                className="w-full min-h-10 rounded-xl border border-slate-200 px-3 text-sm font-medium"
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-body`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Kısa Açıklama / Alt Metin
              </label>
              <textarea
                id={`${baseId}-body`}
                rows={2}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Örn: Teknoloji tabanlı iş fikri olan akademisyen ve girişimciler için son başvuru 30 Aralık."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm resize-y"
              />
            </div>

            <div>
              <label
                htmlFor={`${baseId}-footer`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Alt Bilgi / Konum
              </label>
              <input
                id={`${baseId}-footer`}
                type="text"
                value={footerNote}
                onChange={(e) => setFooterNote(e.target.value)}
                className="w-full min-h-9 rounded-xl border border-slate-200 px-3 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200/80 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            disabled={creating}
            className="min-h-9 px-4 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 min-h-9 px-5 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-white text-xs font-medium cursor-pointer"
          >
            {creating ? (
              <>
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  aria-hidden="true"
                />
                <span>Afişler Üretiliyor…</span>
              </>
            ) : (
              <span>Afişi Oluştur ve Ekle</span>
            )}
          </button>
        </div>
      </form>
    </dialog>
  );
}
