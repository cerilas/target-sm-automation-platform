"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Bold, Italic, LayoutTemplate, Loader2, Underline, X } from "lucide-react";
import {
  CATEGORY_ICONS,
  type CategoryIconId,
  generateBrandedPosterSet,
  parseRichSegments,
  type PosterTemplateId,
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

const TEMPLATES: Array<{
  id: PosterTemplateId;
  label: string;
  subtitle: string;
  previewClass: string;
}> = [
  {
    id: "editorial",
    label: "Modern Editorial",
    subtitle: "Beyaz, ince çerçeveli",
    previewClass: "bg-white border-slate-300",
  },
  {
    id: "executive",
    label: "TARGET Lacivert",
    subtitle: "Kurumsal tam zemin",
    previewClass: "bg-[#14284B] border-[#14284B]",
  },
  {
    id: "split",
    label: "İki Bölmeli Akış",
    subtitle: "Sol şerit + temiz alan",
    previewClass:
      "bg-[linear-gradient(90deg,#14284B_32%,#E30613_32%,#E30613_36%,#FFFFFF_36%)] border-slate-300",
  },
  {
    id: "spotlight",
    label: "Vurgu & Alıntı",
    subtitle: "Koyu antrasit + şerit",
    previewClass: "bg-slate-900 border-slate-800",
  },
];

function CategorySvgIcon({
  iconId,
  className = "w-3 h-3",
}: {
  iconId: CategoryIconId;
  className?: string;
}) {
  if (iconId === "none") return null;
  const spec = CATEGORY_ICONS.find((i) => i.id === iconId);
  if (!spec || !spec.svgBody) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: spec.svgBody }}
    />
  );
}

function RichBodyPreview({
  text,
  className,
}: {
  text: string;
  className: string;
}) {
  const lines = text.split(/\r?\n/);
  return (
    <p className={className}>
      {lines.map((line, li) => (
        <span key={li}>
          {parseRichSegments(line).map((seg, si) => {
            if (seg.bold && seg.italic) {
              return (
                <strong key={si} className="font-bold italic">
                  {seg.text}
                </strong>
              );
            }
            if (seg.bold) {
              return (
                <strong key={si} className="font-bold">
                  {seg.text}
                </strong>
              );
            }
            if (seg.italic) {
              return (
                <em key={si} className="italic">
                  {seg.text}
                </em>
              );
            }
            if (seg.underline) {
              return (
                <span key={si} className="underline underline-offset-2">
                  {seg.text}
                </span>
              );
            }
            return <span key={si}>{seg.text}</span>;
          })}
          {li < lines.length - 1 && <br />}
        </span>
      ))}
    </p>
  );
}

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
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  const applyBodyFormat = (marker: "**" | "*" | "__", placeholder: string) => {
    const el = bodyTextareaRef.current;
    if (!el) return;
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end);
    const mLen = marker.length;

    let nextValue: string;
    let nextStart: number;
    let nextEnd: number;

    if (
      selected.length > mLen * 2 &&
      selected.startsWith(marker) &&
      selected.endsWith(marker)
    ) {
      // Unwrap if already wrapped
      const inner = selected.slice(mLen, -mLen);
      nextValue = body.slice(0, start) + inner + body.slice(end);
      nextStart = start;
      nextEnd = start + inner.length;
    } else if (selected.length > 0) {
      nextValue =
        body.slice(0, start) + `${marker}${selected}${marker}` + body.slice(end);
      nextStart = start + mLen;
      nextEnd = end + mLen;
    } else {
      nextValue =
        body.slice(0, start) +
        `${marker}${placeholder}${marker}` +
        body.slice(end);
      nextStart = start + mLen;
      nextEnd = start + mLen + placeholder.length;
    }

    setBody(nextValue);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextStart, nextEnd);
    });
  };

  const [category, setCategory] = useState(defaultCategory);
  const [categoryIcon, setCategoryIcon] = useState<CategoryIconId>("megaphone");
  const [headline, setHeadline] = useState(defaultHeadline);
  const [body, setBody] = useState(defaultBody);
  const [footerNote, setFooterNote] = useState(defaultFooter);
  const [template, setTemplate] = useState<PosterTemplateId>("editorial");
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
        categoryIcon,
        headline: headline.trim(),
        body: body.trim(),
        footerNote: footerNote.trim(),
        template,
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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${baseId}-title`}
      onCancel={(e) => {
        e.preventDefault();
        if (!creating) onClose();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
      className="mt-auto mb-0 sm:m-auto w-full sm:w-[calc(100%-1.5rem)] max-w-3xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl overflow-hidden open:flex flex-col"
    >
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200/80 bg-slate-50/70 shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/10 text-[#14284B]">
            <LayoutTemplate className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h1
              id={`${baseId}-title`}
              className="text-sm sm:text-base font-semibold text-slate-900"
            >
              Kurumsal Duyuru Afişi Oluştur
            </h1>
            <p className="text-xs text-slate-500">
              4 minimalist şablondan birini seçin; tüm mecralara uygun afişler
              otomatik hazırlanır.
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

      <form onSubmit={handleGeneratePoster} className="flex flex-col min-h-0 flex-1">
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-start flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {/* Live Poster Preview Card */}
          <div className="md:col-span-5 flex flex-col items-center gap-2">
            {template === "editorial" && (
              <div className="w-full max-w-[235px] sm:max-w-[290px] aspect-square rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-md relative flex flex-col justify-between p-4 sm:p-5">
                <img
                  src="/gaun-logo.png"
                  alt=""
                  width={180}
                  height={180}
                  className="pointer-events-none select-none absolute -bottom-7 -right-7 w-40 h-40 object-contain opacity-[0.065] -rotate-12 z-0"
                />
                <div className="absolute inset-2.5 rounded-xl border border-slate-200 pointer-events-none" />
                <div className="absolute top-2.5 left-2.5 right-2.5 h-1 flex rounded-t-xl overflow-hidden">
                  <div className="w-4/5 bg-[#14284B]" />
                  <div className="w-1/5 bg-[#E30613]" />
                </div>

                <div className="pt-2 flex items-center justify-between gap-2 relative z-10">
                  <img
                    src="/target-logo.png"
                    alt=""
                    width={92}
                    height={24}
                    className="h-4.5 w-auto object-contain"
                  />
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 text-[#DC2626] text-[9px] font-bold uppercase max-w-[140px]">
                    <CategorySvgIcon iconId={categoryIcon} className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">{category || "DUYURU"}</span>
                  </span>
                </div>

                <div className="space-y-2 my-auto py-2 relative z-10">
                  <p className="text-[15px] font-extrabold text-slate-900 leading-snug line-clamp-3">
                    {headline || "Başlık burada görünecek"}
                  </p>
                  <div className="h-px bg-slate-200" />
                  {body && (
                    <RichBodyPreview
                      text={body}
                      className="text-[11px] text-slate-600 leading-relaxed line-clamp-3"
                    />
                  )}
                </div>

                <p className="text-[10px] font-semibold text-slate-500 truncate relative z-10 bg-slate-50 -mx-2.5 px-2.5 py-1 rounded">
                  {footerNote || "Gaziantep Üniversitesi TARGET TTO"}
                </p>
              </div>
            )}

            {template === "split" && (
              <div className="w-full max-w-[235px] sm:max-w-[290px] aspect-square rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-md flex">
                <div className="w-[26%] bg-gradient-to-b from-[#0E1D38] to-[#183361] p-2.5 flex flex-col justify-between">
                  <img
                    src="/target-logo-white.png"
                    alt=""
                    width={70}
                    height={18}
                    className="w-full h-auto object-contain"
                  />
                </div>
                <div className="w-1 bg-[#E30613]" />
                <div className="flex-1 p-4 flex flex-col justify-between min-w-0 relative overflow-hidden">
                  <img
                    src="/gaun-logo.png"
                    alt=""
                    width={160}
                    height={160}
                    className="pointer-events-none select-none absolute -bottom-6 -right-6 w-36 h-36 object-contain opacity-[0.065] -rotate-12 z-0"
                  />
                  <div className="space-y-2 my-auto relative z-10">
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#E30613] max-w-full">
                      <CategorySvgIcon iconId={categoryIcon} className="w-2.5 h-2.5 shrink-0" />
                      <span className="truncate">{category || "KURUMSAL DUYURU"}</span>
                    </span>
                    <p className="text-sm font-extrabold text-slate-900 leading-snug line-clamp-4">
                      {headline || "Başlık burada görünecek"}
                    </p>
                    {body && (
                      <RichBodyPreview
                        text={body}
                        className="text-[10px] text-slate-600 leading-relaxed line-clamp-3"
                      />
                    )}
                  </div>
                  <p className="text-[9px] font-semibold text-slate-500 truncate relative z-10">
                    {footerNote || "GAÜN TARGET TTO"}
                  </p>
                </div>
              </div>
            )}

            {template === "spotlight" && (
              <div className="w-full max-w-[235px] sm:max-w-[290px] aspect-square rounded-2xl border border-slate-800 bg-gradient-to-br from-[#111827] to-[#1E293B] text-white overflow-hidden shadow-md relative flex flex-col justify-between p-4 sm:p-5">
                <img
                  src="/gaun-logo-white.png"
                  alt=""
                  width={180}
                  height={180}
                  className="pointer-events-none select-none absolute -bottom-7 -right-7 w-40 h-40 object-contain opacity-[0.075] -rotate-12 z-0"
                />
                <div className="absolute inset-2.5 rounded-xl border border-white/10 pointer-events-none" />
                <div className="pt-1 relative z-10">
                  <img
                    src="/target-logo-white.png"
                    alt=""
                    width={96}
                    height={25}
                    className="h-5 w-auto object-contain"
                  />
                </div>

                <div className="space-y-2 my-auto py-2 relative z-10">
                  <div className="flex items-center gap-1.5">
                    {categoryIcon !== "none" ? (
                      <CategorySvgIcon
                        iconId={categoryIcon}
                        className="w-3 h-3 text-[#E30613] shrink-0"
                      />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[#E30613] shrink-0" />
                    )}
                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-200 truncate">
                      {category || "KURUMSAL DUYURU"}
                    </span>
                  </div>
                  <div className="border-l-4 border-[#E30613] pl-3 space-y-1.5">
                    <p className="text-[15px] font-extrabold leading-snug line-clamp-3">
                      {headline || "Başlık burada görünecek"}
                    </p>
                    {body && (
                      <RichBodyPreview
                        text={body}
                        className="text-[10px] text-slate-300 leading-relaxed line-clamp-3"
                      />
                    )}
                  </div>
                </div>

                <p className="text-[10px] font-semibold text-slate-400 truncate relative z-10">
                  {footerNote || "Gaziantep Üniversitesi TARGET TTO"}
                </p>
              </div>
            )}

            {template === "executive" && (
              <div className="w-full max-w-[235px] sm:max-w-[290px] aspect-square rounded-2xl border border-[#14284B] bg-gradient-to-br from-[#0D1B35] to-[#183361] text-white overflow-hidden shadow-md relative flex flex-col justify-between p-4 sm:p-5">
                <img
                  src="/gaun-logo-white.png"
                  alt=""
                  width={180}
                  height={180}
                  className="pointer-events-none select-none absolute -bottom-7 -right-7 w-40 h-40 object-contain opacity-[0.075] -rotate-12 z-0"
                />
                <div className="absolute top-0 inset-x-0 h-1.5 bg-[#E30613]" />

                <div className="pt-1 relative z-10">
                  <img
                    src="/target-logo-white.png"
                    alt=""
                    width={100}
                    height={26}
                    className="h-5 w-auto object-contain"
                  />
                </div>

                <div className="space-y-2.5 my-auto py-3 relative z-10">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#E30613] text-white max-w-full">
                    <CategorySvgIcon iconId={categoryIcon} className="w-3 h-3 shrink-0" />
                    <span className="truncate">{category || "KURUMSAL DUYURU"}</span>
                  </span>
                  <p className="text-base font-extrabold leading-snug line-clamp-3">
                    {headline || "Başlık burada görünecek"}
                  </p>
                  <div className="w-8 h-1 rounded bg-[#E30613]" />
                  {body && (
                    <RichBodyPreview
                      text={body}
                      className="text-[11px] leading-relaxed line-clamp-3 text-slate-200"
                    />
                  )}
                </div>

                <p className="text-[10px] font-semibold truncate text-slate-300 relative z-10">
                  {footerNote || "Gaziantep Üniversitesi TARGET TTO"}
                </p>
              </div>
            )}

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
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Minimalist Tasarım Şablonu
              </span>
              <div className="grid grid-cols-2 gap-2">
                {TEMPLATES.map((t) => {
                  const active = template === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTemplate(t.id)}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left cursor-pointer transition-all ${
                        active
                          ? "border-[#14284B] bg-[#14284B]/8 text-[#14284B] ring-1 ring-[#14284B]"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-md border shrink-0 ${t.previewClass}`}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold truncate">
                          {t.label}
                        </span>
                        <span className="block text-[10px] text-slate-400 truncate">
                          {t.subtitle}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor={`${baseId}-cat`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Üst Kategori Etiketi & İkon
              </label>
              <input
                id={`${baseId}-cat`}
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Örn: PROJE & ÇAĞRI DUYURUSU"
                className="w-full min-h-9 rounded-xl border border-slate-200 px-3 text-xs sm:text-sm"
              />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {CATEGORY_ICONS.map((ic) => {
                  const active = categoryIcon === ic.id;
                  return (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => setCategoryIcon(ic.id)}
                      title={ic.label}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium cursor-pointer transition-all ${
                        active
                          ? "border-[#14284B] bg-[#14284B] text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                      }`}
                    >
                      {ic.id === "none" ? (
                        <span className="text-[10px]">Yok</span>
                      ) : (
                        <>
                          <CategorySvgIcon iconId={ic.id} className="w-3 h-3" />
                          <span>{ic.label}</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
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
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label
                  htmlFor={`${baseId}-body`}
                  className="block text-xs font-medium text-slate-700"
                >
                  Kısa Açıklama / Alt Metin
                </label>
                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => applyBodyFormat("**", "kalın metin")}
                    title="Kalın (**metin** · Ctrl/Cmd+B)"
                    className="inline-flex items-center justify-center w-6 h-6 rounded text-slate-700 hover:bg-white hover:text-[#14284B] cursor-pointer transition-colors"
                  >
                    <Bold className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBodyFormat("*", "italik metin")}
                    title="İtalik (*metin* · Ctrl/Cmd+I)"
                    className="inline-flex items-center justify-center w-6 h-6 rounded text-slate-700 hover:bg-white hover:text-[#14284B] cursor-pointer transition-colors"
                  >
                    <Italic className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBodyFormat("__", "altı çizili")}
                    title="Altı Çizili (__metin__ · Ctrl/Cmd+U)"
                    className="inline-flex items-center justify-center w-6 h-6 rounded text-slate-700 hover:bg-white hover:text-[#14284B] cursor-pointer transition-colors"
                  >
                    <Underline className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <textarea
                ref={bodyTextareaRef}
                id={`${baseId}-body`}
                rows={3}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={(e) => {
                  if (!(e.metaKey || e.ctrlKey)) return;
                  const k = e.key.toLowerCase();
                  if (k === "b") {
                    e.preventDefault();
                    applyBodyFormat("**", "kalın metin");
                  } else if (k === "i") {
                    e.preventDefault();
                    applyBodyFormat("*", "italik metin");
                  } else if (k === "u") {
                    e.preventDefault();
                    applyBodyFormat("__", "altı çizili");
                  }
                }}
                placeholder="Örn: Başvurular **30 Aralık** tarihine kadar *çevrimiçi* olarak alınacaktır."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm resize-y"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Metni seçip araç çubuğunu kullanın veya{" "}
                <code className="text-slate-600">**kalın**</code>,{" "}
                <code className="text-slate-600">*italik*</code>,{" "}
                <code className="text-slate-600">__altı çizili__</code> yazın.
              </p>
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

        <div className="flex items-center justify-end gap-2 px-4 sm:px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-slate-200/80 bg-slate-50/70 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={creating}
            className="min-h-11 sm:min-h-9 px-4 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center gap-2 flex-1 sm:flex-initial min-h-11 sm:min-h-9 px-5 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-white text-xs font-medium cursor-pointer"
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
