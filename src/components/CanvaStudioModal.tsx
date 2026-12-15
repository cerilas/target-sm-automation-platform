"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  LogIn,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import {
  analyzeImageQuality,
  autoPreparePlatformCrops,
  normalizeImageFileForUpload,
} from "@/lib/image-tools";
import type { UploadedPhoto } from "@/lib/types";

interface CanvaStatus {
  configured: boolean;
  connected: boolean;
  clientId?: string;
  userName: string | null;
  redirectUri: string;
  returnUrl: string;
}

interface CanvaDesignItem {
  id: string;
  title: string;
  editUrl: string | null;
  viewUrl: string | null;
  thumbnailUrl: string | null;
  updatedAt: string | null;
}

interface CanvaStudioModalProps {
  open: boolean;
  defaultTitle: string;
  services: string[];
  onClose: () => void;
  onImported: (photo: UploadedPhoto) => void;
}

const CANVA_SIZE_PRESETS = [
  {
    id: "ig-portrait",
    label: "Instagram (4:5)",
    sub: "1080×1350",
    width: 1080,
    height: 1350,
  },
  {
    id: "square",
    label: "Kare (1:1)",
    sub: "1080×1080",
    width: 1080,
    height: 1080,
  },
  {
    id: "landscape",
    label: "LinkedIn / FB (1.91:1)",
    sub: "1200×628",
    width: 1200,
    height: 628,
  },
  {
    id: "story",
    label: "Dikey / Story (9:16)",
    sub: "1080×1920",
    width: 1080,
    height: 1920,
  },
];

export function CanvaStudioModal({
  open,
  defaultTitle,
  services,
  onClose,
  onImported,
}: CanvaStudioModalProps) {
  const baseId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const quickFileRef = useRef<HTMLInputElement>(null);

  const [status, setStatus] = useState<CanvaStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [designs, setDesigns] = useState<CanvaDesignItem[]>([]);
  const [loadingDesigns, setLoadingDesigns] = useState(false);
  const [presetId, setPresetId] = useState("ig-portrait");
  const [customTitle, setCustomTitle] = useState<string | null>(null);
  const designTitle =
    customTitle ?? (defaultTitle || "GAÜN TARGET TTO Duyurusu");
  const [creatingDesign, setCreatingDesign] = useState(false);
  const [activeDesign, setActiveDesign] = useState<CanvaDesignItem | null>(
    null
  );
  const [importingId, setImportingId] = useState<string | null>(null);
  const [uploadingFallback, setUploadingFallback] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const importInFlightRef = useRef<Set<string>>(new Set());
  const handledNoncesRef = useRef<Set<string>>(new Set());
  const recentAutoImportRef = useRef<Map<string, number>>(new Map());

  const enrichAndEmitPhoto = useCallback(
    async (rawPhoto: UploadedPhoto) => {
      try {
        const quality = await analyzeImageQuality(rawPhoto.url);
        const platformCrops = await autoPreparePlatformCrops(
          rawPhoto,
          services.length > 0 ? services : ["linkedin", "instagram", "facebook"],
          quality
        );
        onImported({
          ...rawPhoto,
          width: quality.width,
          height: quality.height,
          quality,
          platformCrops,
        });
      } catch {
        onImported(rawPhoto);
      }
      onClose();
    },
    [onClose, onImported, services]
  );

  const fetchDesigns = useCallback(async () => {
    setLoadingDesigns(true);
    try {
      const res = await fetch("/api/canva/designs");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Canva tasarımları yüklenemedi.");
      }
      setDesigns(Array.isArray(data.designs) ? data.designs : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Tasarımlar alınırken hata oluştu."
      );
    } finally {
      setLoadingDesigns(false);
    }
  }, []);

  const refreshCanvaState = useCallback(async () => {
    setLoadingStatus(true);
    setError(null);
    try {
      const res = await fetch("/api/canva/status");
      const data = (await res.json()) as CanvaStatus;
      setStatus(data);
      if (data.connected) {
        await fetchDesigns();
      } else {
        setDesigns([]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Canva bağlantı durumu kontrol edilemedi."
      );
    } finally {
      setLoadingStatus(false);
    }
  }, [fetchDesigns]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (!open) {
      if (dlg.open) dlg.close();
      return;
    }

    if (!dlg.open) dlg.showModal();
    let active = true;
    fetch("/api/canva/status")
      .then((r) => r.json() as Promise<CanvaStatus>)
      .then((data) => {
        if (!active) return;
        setStatus(data);
        setError(null);
        if (data.connected) {
          return fetch("/api/canva/designs")
            .then((r) => r.json())
            .then((d) => {
              if (active && Array.isArray(d?.designs)) {
                setDesigns(d.designs);
              }
            });
        }
        setDesigns([]);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingStatus(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  const handleImportDesign = useCallback(
    async (design: CanvaDesignItem) => {
      if (importInFlightRef.current.has(design.id)) {
        return;
      }
      importInFlightRef.current.add(design.id);
      setImportingId(design.id);
      setError(null);
      try {
        const res = await fetch("/api/canva/export", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            designId: design.id,
            title: design.title,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.photo) {
          throw new Error(data.error || "Tasarım Canva'dan aktarılamadı.");
        }
        await enrichAndEmitPhoto(data.photo as UploadedPhoto);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Tasarım içe aktarılırken hata oluştu."
        );
      } finally {
        importInFlightRef.current.delete(design.id);
        setImportingId(null);
      }
    },
    [enrichAndEmitPhoto]
  );

  useEffect(() => {
    if (!open) return;

    const triggerReturnImport = (
      returnedDesignId?: string | null,
      nonce?: string | null
    ) => {
      if (nonce) {
        if (handledNoncesRef.current.has(nonce)) return;
        handledNoncesRef.current.add(nonce);
      }
      if (returnedDesignId) {
        const now = Date.now();
        const prevTs = recentAutoImportRef.current.get(returnedDesignId) || 0;
        if (now - prevTs < 15_000) return;
        recentAutoImportRef.current.set(returnedDesignId, now);

        void handleImportDesign({
          id: returnedDesignId,
          title: designTitle,
          editUrl: null,
          viewUrl: null,
          thumbnailUrl: null,
          updatedAt: null,
        });
      } else {
        void fetchDesigns();
      }
    };

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel("target-tto-canva");
      bc.onmessage = (ev) => {
        if (ev.data?.type === "canva-design-returned") {
          bc?.postMessage({
            type: "canva-return-ack",
            nonce: ev.data?.nonce || null,
          });
          triggerReturnImport(ev.data?.designId, ev.data?.nonce);
        }
      };
    }

    const onMsg = (ev: MessageEvent) => {
      if (ev.data?.type === "canva-auth-success") {
        void refreshCanvaState();
      } else if (ev.data?.type === "canva-auth-error") {
        setError(ev.data.error || "Canva girişi tamamlanamadı.");
      } else if (ev.data?.type === "canva-design-returned") {
        if (ev.data?.nonce && bc) {
          bc.postMessage({ type: "canva-return-ack", nonce: ev.data.nonce });
        }
        triggerReturnImport(ev.data?.designId, ev.data?.nonce);
      }
    };

    const onFocus = () => {
      if (status?.connected) {
        void fetchDesigns();
      }
    };

    window.addEventListener("message", onMsg);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("message", onMsg);
      window.removeEventListener("focus", onFocus);
      bc?.close();
    };
  }, [
    open,
    designTitle,
    status?.connected,
    refreshCanvaState,
    fetchDesigns,
    handleImportDesign,
  ]);

  const handleDisconnectCanva = async () => {
    await fetch("/api/canva/disconnect", { method: "POST" });
    setActiveDesign(null);
    setDesigns([]);
    await refreshCanvaState();
  };

  const handleCreateAndOpenDesign = async () => {
    const preset =
      CANVA_SIZE_PRESETS.find((p) => p.id === presetId) || CANVA_SIZE_PRESETS[0];
    setCreatingDesign(true);
    setError(null);
    try {
      const res = await fetch("/api/canva/designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: designTitle.trim() || "GAÜN TARGET TTO Tasarımı",
          width: preset.width,
          height: preset.height,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.design) {
        throw new Error(data.error || "Canva tasarımı oluşturulamadı.");
      }
      const created = data.design as CanvaDesignItem;
      setActiveDesign(created);
      setDesigns((prev) => [created, ...prev.filter((d) => d.id !== created.id)]);
      if (created.editUrl) {
        window.open(created.editUrl, "_blank");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Canva tasarımı açılamadı."
      );
    } finally {
      setCreatingDesign(false);
    }
  };

  const handleFallbackUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingFallback(true);
    setError(null);
    try {
      const normalized = await normalizeImageFileForUpload(files[0]);
      const fd = new FormData();
      fd.append("files", normalized);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.photos) || !data.photos[0]) {
        throw new Error(data.error || "Görsel yüklenemedi.");
      }
      await enrichAndEmitPhoto(data.photos[0] as UploadedPhoto);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Görsel yüklenemedi.");
    } finally {
      setUploadingFallback(false);
      if (quickFileRef.current) quickFileRef.current.value = "";
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${baseId}-title`}
      onCancel={(e) => {
        e.preventDefault();
        if (!importingId && !creatingDesign) onClose();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
      className="mt-auto mb-0 sm:m-auto w-full sm:w-[calc(100%-1.5rem)] max-w-3xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200/80 bg-slate-50/70">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-[#00C4CC] to-[#7D2AE8] text-white shadow-2xs">
            <Palette className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h1
              id={`${baseId}-title`}
              className="text-sm sm:text-base font-semibold text-slate-900"
            >
              Canva ile Tasarla (Canva AI Destekli)
            </h1>
            <p className="text-xs text-slate-500">
              Canva hesabınızla giriş yapın, Canva yapay zeka &amp; şablonlarıyla
              tasarlayıp tek tıkla aktarın.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={Boolean(importingId) || creatingDesign}
          aria-label="Kapat"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="p-4 sm:p-5 space-y-4 max-h-[calc(92dvh-8.5rem)] sm:max-h-[75vh] overflow-y-auto overscroll-contain">
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            {error}
          </div>
        )}

        {loadingStatus && !status ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>Canva bağlantı durumu kontrol ediliyor…</span>
          </div>
        ) : status?.connected ? (
          <>
            {/* Connected User Bar */}
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-emerald-900">
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-600 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Canva Bağlı:{" "}
                    <strong>{status.userName || "Canva Hesabı"}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={fetchDesigns}
                    disabled={loadingDesigns}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${loadingDesigns ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    <span>Yenile</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnectCanva}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-red-200 text-[11px] font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" aria-hidden="true" />
                    <span>Çıkış Yap</span>
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-emerald-800/80">
                Canva editörü 403 verirse tarayıcınızda{" "}
                <strong>{status.userName || "bağlı Canva"}</strong> hesabının
                açık olduğundan emin olun; başka hesap için{" "}
                <strong>Çıkış Yap</strong> diyerek bağlanabilirsiniz.
              </p>
            </div>

            {/* Active Open Design Banner */}
            {activeDesign && (
              <div className="rounded-xl border border-[#7D2AE8]/30 bg-gradient-to-r from-[#00C4CC]/10 to-[#7D2AE8]/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-semibold text-slate-900 truncate">
                    Canva Editörü Açık: {activeDesign.title}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    Canva yapay zekası (Magic Studio) ile tasarımınızı
                    tamamladıktan sonra doğrudan buraya aktarın.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeDesign.editUrl && (
                    <a
                      href={activeDesign.editUrl}
                      target="_blank"
                      rel="opener"
                      className="inline-flex items-center gap-1 min-h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Canva&apos;ya Geç</span>
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={importingId === activeDesign.id}
                    onClick={() => handleImportDesign(activeDesign)}
                    className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl bg-[#14284B] hover:bg-[#1C3664] text-white text-xs font-semibold cursor-pointer"
                  >
                    {importingId === activeDesign.id ? (
                      <>
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin"
                          aria-hidden="true"
                        />
                        <span>Aktarılıyor…</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Tasarımı İçe Aktar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Create New Canva Design */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/50">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="w-4 h-4 text-[#7D2AE8]"
                  aria-hidden="true"
                />
                <h2 className="text-xs sm:text-sm font-semibold text-slate-900">
                  Yeni Canva Tasarımı Oluştur
                </h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {CANVA_SIZE_PRESETS.map((p) => {
                  const active = presetId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPresetId(p.id)}
                      className={`text-left px-2.5 py-2 rounded-xl border text-xs transition-all cursor-pointer ${
                        active
                          ? "border-[#14284B] bg-white text-[#14284B] ring-1 ring-[#14284B] font-semibold"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <span className="block truncate">{p.label}</span>
                      <span className="block text-[10px] text-slate-400">
                        {p.sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={designTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="Tasarım başlığı..."
                  aria-label="Canva tasarım başlığı"
                  className="flex-1 min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm"
                />
                <button
                  type="button"
                  disabled={creatingDesign}
                  onClick={handleCreateAndOpenDesign}
                  className="inline-flex items-center justify-center gap-1.5 min-h-10 px-4 rounded-xl bg-gradient-to-r from-[#00A8B5] to-[#7D2AE8] hover:opacity-95 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer shrink-0"
                >
                  {creatingDesign ? (
                    <>
                      <Loader2
                        className="w-4 h-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Açılıyor…</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Canva&apos;da Tasarımı Aç</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Recent Canva Designs */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Son Canva Tasarımlarım ({designs.length})
                </h2>
                <span className="text-[11px] text-slate-400">
                  Boş açılan taslak sayfalar beyaz görünür
                </span>
              </div>

              {loadingDesigns ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Tasarımlarınız yükleniyor…</span>
                </div>
              ) : designs.length === 0 ? (
                <p className="text-xs text-slate-500 rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                  Henüz listelenen Canva tasarımı bulunmuyor. Yukarıdan yeni bir
                  tasarım başlatabilirsiniz.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {designs.map((design) => (
                    <div
                      key={design.id}
                      className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between shadow-2xs"
                    >
                      <div className="aspect-4/3 bg-slate-100 border-b border-slate-200/80 p-1.5 relative overflow-hidden">
                        {design.thumbnailUrl ? (
                          <img
                            src={design.thumbnailUrl}
                            alt={design.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain rounded-lg bg-white shadow-2xs ring-1 ring-slate-200/80"
                          />
                        ) : (
                          <div className="w-full h-full rounded-lg bg-white border border-dashed border-slate-200 flex items-center justify-center text-slate-400">
                            <Palette className="w-6 h-6" aria-hidden="true" />
                          </div>
                        )}
                      </div>
                      <div className="p-2.5 space-y-2">
                        <div>
                          <p className="text-xs font-medium text-slate-900 truncate">
                            {design.title}
                          </p>
                          {design.updatedAt && (
                            <p className="text-[10px] text-slate-400">
                              {new Date(design.updatedAt).toLocaleString(
                                "tr-TR",
                                {
                                  day: "numeric",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                }
                              )}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {design.editUrl && (
                            <a
                              href={design.editUrl}
                              target="_blank"
                              rel="opener"
                              className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <ExternalLink
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                              <span>Düzenle</span>
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={importingId !== null}
                            onClick={() => handleImportDesign(design)}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            {importingId === design.id ? (
                              <Loader2
                                className="w-3 h-3 animate-spin"
                                aria-hidden="true"
                              />
                            ) : (
                              <Download
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {importingId === design.id
                                ? "Alınıyor…"
                                : "Görseli Al"}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : status?.configured ? (
          /* Configured OAuth Keys -> Login with Canva */
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 text-center space-y-4">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-gradient-to-br from-[#00C4CC] to-[#7D2AE8] text-white flex items-center justify-center shadow-sm">
              <Palette className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1 max-w-md mx-auto">
              <h2 className="text-sm font-semibold text-slate-900">
                Canva Hesabınızla Giriş Yapın
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Kendi Canva hesabınıza giriş yaptığınızda tasarımlarınız
                listelenir, Canva Magic Studio / Yapay Zeka ile yeni görseller
                oluşturabilir ve tek tıkla bu paylaşıma aktarabilirsiniz.
              </p>
            </div>
            <a
              href="/api/canva/auth?returnTo=/"
              className="inline-flex items-center gap-2 min-h-10 px-5 rounded-xl bg-gradient-to-r from-[#00A8B5] to-[#7D2AE8] text-white text-xs sm:text-sm font-semibold shadow-sm hover:opacity-95 cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Canva ile Giriş Yap</span>
            </a>
            <p className="text-[11px] text-slate-500 max-w-md mx-auto">
              Not: Canva entegrasyonu taslak durumundayken yalnızca uygulama
              sahibi (<code className="text-slate-700">Collaborators</code>)
              Canva hesabıyla yetkilendirilebilir.
            </p>
          </div>
        ) : (
          /* API Credentials Not Added Yet -> Helpful Connect Guide + Instant Manual Launch */
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#7D2AE8]/25 bg-gradient-to-br from-[#00C4CC]/8 via-white to-[#7D2AE8]/8 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-xs sm:text-sm font-semibold text-slate-900">
                    Canva ile Doğrudan Giriş &amp; Tek Tıkla İçe Aktarım Kurulumu
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Kullanıcıların Canva hesabıyla giriş yapıp tasarımını
                    doğrudan buraya aktarabilmesi için{" "}
                    <strong>Canva Connect Client ID &amp; Secret</strong>{" "}
                    bilgilerini Bağlantılar &amp; Ayarlar ekranına girmeniz
                    yeterlidir.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/settings#canva-connect"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl bg-[#14284B] text-white text-xs font-semibold hover:bg-[#1C3664]"
                >
                  <SlidersHorizontal
                    className="w-3.5 h-3.5"
                    aria-hidden="true"
                  />
                  <span>Ayarlar&apos;dan Canva Bağla</span>
                </Link>
                <a
                  href="https://www.canva.com/developers/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 min-h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Canva Developers Portal</span>
                </a>
              </div>
            </div>

            {/* Instant Workaround Right Now Without API Key */}
            <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-semibold text-slate-900">
                API Bağlamadan Hemen Tasarla &amp; Ekle
              </h3>
              <p className="text-xs text-slate-500">
                Canva&apos;da tasarımınızı veya Canva Yapay Zeka görselinizi
                oluşturup indirdikten sonra aşağıdan doğrudan paylaşımınıza
                ekleyebilirsiniz:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <a
                  href="https://www.canva.com/create/instagram-posts/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800"
                >
                  <span>Instagram Tasarımı Aç</span>
                  <ExternalLink
                    className="w-3.5 h-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                </a>
                <a
                  href="https://www.canva.com/create/linkedin-posts/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800"
                >
                  <span>LinkedIn Tasarımı Aç</span>
                  <ExternalLink
                    className="w-3.5 h-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                </a>
                <a
                  href="https://www.canva.com/ai-image-generator/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800"
                >
                  <span className="inline-flex items-center gap-1">
                    <Sparkles
                      className="w-3.5 h-3.5 text-[#7D2AE8]"
                      aria-hidden="true"
                    />
                    Canva AI (Sihirli Medya)
                  </span>
                  <ExternalLink
                    className="w-3.5 h-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                </a>
              </div>

              <div className="pt-1">
                <input
                  ref={quickFileRef}
                  id={`${baseId}-canva-upload`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.heic,.heif"
                  onChange={(e) => handleFallbackUpload(e.target.files)}
                  className="sr-only"
                />
                <label
                  htmlFor={`${baseId}-canva-upload`}
                  className="flex items-center justify-center gap-2 min-h-10 px-4 rounded-xl border border-dashed border-[#14284B]/35 bg-[#14284B]/5 hover:bg-[#14284B]/10 text-[#14284B] text-xs font-semibold cursor-pointer transition-colors"
                >
                  {uploadingFallback ? (
                    <>
                      <Loader2
                        className="w-4 h-4 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Yükleniyor…</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" aria-hidden="true" />
                      <span>Canva&apos;dan İndirilen Görseli Seç ve Ekle</span>
                    </>
                  )}
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-2 px-4 sm:px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-slate-200/80 bg-slate-50/70">
        <button
          type="button"
          onClick={onClose}
          disabled={Boolean(importingId) || creatingDesign}
          className="min-h-11 sm:min-h-9 px-4 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Kapat
        </button>
      </div>
    </dialog>
  );
}
