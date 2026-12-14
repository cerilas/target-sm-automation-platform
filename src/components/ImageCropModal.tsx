"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Crop,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  CROP_PRESETS,
  getRecommendedRatioForService,
  renderCroppedBlob,
  uploadBlobAsPhoto,
} from "@/lib/image-tools";
import {
  getServiceMeta,
  type PlatformCropInfo,
  type UploadedPhoto,
} from "@/lib/types";

interface CropDraftState {
  ratioId: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
  enhance: boolean;
  brandFrameEnabled: boolean;
  frameHeadline: string;
  frameSubline: string;
  dirty: boolean;
}

interface ImageCropModalProps {
  photo: UploadedPhoto | null;
  services: string[];
  initialService?: string;
  defaultFrameHeadline?: string;
  defaultFrameSubline?: string;
  onClose: () => void;
  onSave: (updatedPhoto: UploadedPhoto) => void;
}

export function ImageCropModal({
  photo,
  services,
  initialService,
  defaultFrameHeadline = "",
  defaultFrameSubline = "",
  onClose,
  onSave,
}: ImageCropModalProps) {
  const baseId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  const activeServices =
    services.length > 0 ? services : ["linkedin", "instagram", "facebook"];

  const [selectedService, setSelectedService] = useState<string>(
    initialService && activeServices.includes(initialService)
      ? initialService
      : activeServices[0]
  );

  const [drafts, setDrafts] = useState<Record<string, CropDraftState>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    baseOX: number;
    baseOY: number;
  }>({
    dragging: false,
    startX: 0,
    startY: 0,
    baseOX: 0,
    baseOY: 0,
  });

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;

    if (photo) {
      const naturalRatio =
        photo.quality?.aspectRatio ||
        (photo.width && photo.height ? photo.width / photo.height : 1.5);

      const existingValues = Object.values(photo.platformCrops || {});
      const fallbackFramed = existingValues.find((c) => c.brandFrameEnabled);

      const initialDrafts: Record<string, CropDraftState> = {};
      for (const svc of activeServices) {
        const existingCrop = photo.platformCrops?.[svc];
        const recommended = getRecommendedRatioForService(svc, naturalRatio);
        initialDrafts[svc] = {
          ratioId: existingCrop?.ratioId || recommended.id,
          zoom: existingCrop?.zoom ?? 1,
          offsetX: existingCrop?.offsetX ?? 0,
          offsetY: existingCrop?.offsetY ?? (naturalRatio < 1 ? -0.25 : 0),
          enhance:
            existingCrop?.enhanced ??
            (photo.quality ? photo.quality.brightness < 55 : false),
          brandFrameEnabled: existingCrop
            ? Boolean(existingCrop.brandFrameEnabled)
            : Boolean(fallbackFramed),
          frameHeadline:
            existingCrop?.frameHeadline ??
            fallbackFramed?.frameHeadline ??
            (defaultFrameHeadline || "Gaziantep Üniversitesi TARGET TTO"),
          frameSubline:
            existingCrop?.frameSubline ??
            fallbackFramed?.frameSubline ??
            (defaultFrameSubline || ""),
          dirty: false,
        };
      }
      setDrafts(initialDrafts);
      setSelectedService(
        initialService && activeServices.includes(initialService)
          ? initialService
          : activeServices[0]
      );
      setError(null);
      setAppliedNotice(null);
      if (!dlg.open) {
        dlg.showModal();
      }
    } else if (dlg.open) {
      dlg.close();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo]);

  if (!photo) {
    return (
      <dialog
        ref={dialogRef}
        aria-label="Görseli Ayarla"
        className="hidden"
      />
    );
  }

  const naturalWidth = photo.quality?.width || photo.width || 1200;
  const naturalHeight = photo.quality?.height || photo.height || 800;
  const naturalRatio = naturalWidth / Math.max(1, naturalHeight);

  const currentDraft: CropDraftState = drafts[selectedService] || {
    ratioId: getRecommendedRatioForService(selectedService, naturalRatio).id,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    enhance: false,
    brandFrameEnabled: false,
    frameHeadline: defaultFrameHeadline || "Gaziantep Üniversitesi TARGET TTO",
    frameSubline: defaultFrameSubline || "",
    dirty: false,
  };

  const currentPreset =
    CROP_PRESETS.find((p) => p.id === currentDraft.ratioId) ||
    CROP_PRESETS[0];
  const frameRatio = currentPreset.ratio ?? naturalRatio;
  const recommendedPreset = getRecommendedRatioForService(
    selectedService,
    naturalRatio
  );

  const updateCurrentDraft = (patch: Partial<CropDraftState>) => {
    setAppliedNotice(null);
    setDrafts((prev) => ({
      ...prev,
      [selectedService]: {
        ...currentDraft,
        ...patch,
        dirty: true,
      },
    }));
  };

  const applyFrameAndLightToAllServices = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const svc of activeServices) {
        const targetPrev =
          next[svc] ||
          ({
            ratioId: getRecommendedRatioForService(svc, naturalRatio).id,
            zoom: currentDraft.zoom,
            offsetX: currentDraft.offsetX,
            offsetY: currentDraft.offsetY,
            enhance: currentDraft.enhance,
            brandFrameEnabled: currentDraft.brandFrameEnabled,
            frameHeadline: currentDraft.frameHeadline,
            frameSubline: currentDraft.frameSubline,
            dirty: true,
          } satisfies CropDraftState);

        next[svc] = {
          ...targetPrev,
          enhance: currentDraft.enhance,
          brandFrameEnabled: currentDraft.brandFrameEnabled,
          frameHeadline: currentDraft.frameHeadline,
          frameSubline: currentDraft.frameSubline,
          dirty: true,
        };
      }
      return next;
    });
    setAppliedNotice(
      "Kurumsal çerçeve ve ışık ayarı tüm mecralara uygulandı (her mecra kendi ideal oranını korudu). Kaydetmek için aşağıdan 'Kırpmaları Kaydet'e basın."
    );
  };

  const applyToAllServices = () => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const svc of activeServices) {
        const igDisallowed =
          svc === "instagram" &&
          currentDraft.ratioId === "original" &&
          (naturalRatio < 0.8 || naturalRatio > 1.91);
        const safeRatioId = igDisallowed
          ? getRecommendedRatioForService(svc, naturalRatio).id
          : currentDraft.ratioId;

        next[svc] = {
          ...currentDraft,
          ratioId: safeRatioId,
          dirty: true,
        };
      }
      return next;
    });
    setAppliedNotice(
      `Tüm ayarlar ${activeServices.length} mecranın tamamına uygulandı. Kaydetmek için aşağıdan 'Kırpmaları Kaydet'e basın.`
    );
  };

  // Compute CSS positioning inside preview frame matching renderCroppedBlob math
  const frameDisplayWidth = frameRatio >= 1 ? 360 : Math.round(320 * frameRatio);
  const frameDisplayHeight = Math.round(frameDisplayWidth / frameRatio);

  // Image sizing inside frame
  const coverWidthPct =
    naturalRatio > frameRatio
      ? (naturalRatio / frameRatio) * 100 * currentDraft.zoom
      : 100 * currentDraft.zoom;
  const coverHeightPct =
    naturalRatio > frameRatio
      ? 100 * currentDraft.zoom
      : (frameRatio / naturalRatio) * 100 * currentDraft.zoom;

  const extraX = Math.max(0, coverWidthPct - 100);
  const extraY = Math.max(0, coverHeightPct - 100);
  const leftPct = -extraX / 2 - (currentDraft.offsetX * extraX) / 2;
  const topPct = -extraY / 2 - (currentDraft.offsetY * extraY) / 2;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      baseOX: currentDraft.offsetX,
      baseOY: currentDraft.offsetY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    const sensitivity = 120;
    const nextOX = Math.max(
      -1,
      Math.min(1, dragStateRef.current.baseOX - dx / sensitivity)
    );
    const nextOY = Math.max(
      -1,
      Math.min(1, dragStateRef.current.baseOY - dy / sensitivity)
    );
    updateCurrentDraft({ offsetX: nextOX, offsetY: nextOY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStateRef.current.dragging = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setError(null);

    try {
      const nextCrops: Record<string, PlatformCropInfo> = {
        ...(photo.platformCrops || {}),
      };
      const cache = new Map<string, PlatformCropInfo>();

      for (const svc of activeServices) {
        const d = drafts[svc];
        if (!d) continue;

        // Keep previously generated crop if user didn't modify this tab
        if (!d.dirty && nextCrops[svc]) {
          continue;
        }

        const preset =
          CROP_PRESETS.find((p) => p.id === d.ratioId) || CROP_PRESETS[0];
        const cacheKey = `${preset.id}-${d.zoom.toFixed(2)}-${d.offsetX.toFixed(2)}-${d.offsetY.toFixed(2)}-${d.enhance}-${d.brandFrameEnabled}-${d.frameHeadline}-${d.frameSubline}`;

        if (cache.has(cacheKey)) {
          nextCrops[svc] = cache.get(cacheKey)!;
          continue;
        }

        const rendered = await renderCroppedBlob({
          src: photo.url,
          targetRatio: preset.ratio,
          targetWidth: preset.targetWidth,
          zoom: d.zoom,
          offsetX: d.offsetX,
          offsetY: d.offsetY,
          enhance: d.enhance,
          brandFrame: d.brandFrameEnabled
            ? {
                enabled: true,
                headline: d.frameHeadline,
                subline: d.frameSubline,
                category: "TARGET TTO",
              }
            : undefined,
        });

        const baseName = photo.originalName.replace(/\.[^.]+$/, "");
        const uploaded = await uploadBlobAsPhoto(
          rendered.blob,
          `${baseName}-${svc}-${preset.id.replace(":", "x")}.jpg`
        );

        const cropInfo: PlatformCropInfo = {
          url: uploaded.url,
          filename: uploaded.filename,
          width: rendered.width,
          height: rendered.height,
          ratioId: preset.id,
          ratioLabel: preset.label,
          enhanced: d.enhance,
          zoom: d.zoom,
          offsetX: d.offsetX,
          offsetY: d.offsetY,
          brandFrameEnabled: d.brandFrameEnabled,
          frameHeadline: d.frameHeadline,
          frameSubline: d.frameSubline,
        };
        nextCrops[svc] = cropInfo;
        cache.set(cacheKey, cropInfo);
      }

      onSave({
        ...photo,
        platformCrops: nextCrops,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Görsel kaydedilirken hata oluştu."
      );
    } finally {
      setSaving(false);
    }
  };

  const quality = photo.quality;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${baseId}-title`}
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose();
      }}
      {...({ closedby: "any" } as Record<string, string>)}
      className="mt-auto mb-0 sm:m-auto w-full sm:w-[calc(100%-1.5rem)] max-w-2xl max-h-[92dvh] rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl overflow-hidden"
    >
      {/* Modal Header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200/80 bg-slate-50/70">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/10 text-[#14284B]">
            <Crop className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h1
              id={`${baseId}-title`}
              className="text-sm sm:text-base font-semibold text-slate-900"
            >
              Görseli Mecraya Göre Ayarla ve Kırp
            </h1>
            <p className="text-xs text-slate-500">
              {photo.originalName} · {naturalWidth}×{naturalHeight} px
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Kapat"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 sm:p-5 space-y-4 max-h-[calc(92dvh-9rem)] sm:max-h-[76vh] overflow-y-auto overscroll-contain">
        {/* Quality Warning / Status Banner */}
        {quality && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5 ${
              quality.status === "poor"
                ? "border-red-200 bg-red-50 text-red-900"
                : quality.status === "warning"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-emerald-200 bg-emerald-50 text-emerald-900"
            }`}
          >
            {quality.status === "good" ? (
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  quality.status === "poor"
                    ? "text-red-600"
                    : "text-amber-600"
                }`}
                aria-hidden="true"
              />
            )}
            <div className="space-y-1">
              <p className="font-semibold">
                {quality.status === "good"
                  ? "Görsel kalitesi sosyal medya paylaşımı için çok iyi."
                  : quality.status === "poor"
                    ? "Dikkat: Bu görselin kalitesi çok düşük görünüyor!"
                    : "Öneri: Görselde küçük iyileştirme yapılabilir"}
              </p>
              {quality.issues.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5">
                  {quality.issues.map((issue, i) => (
                    <li key={i}>{issue}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            {error}
          </div>
        )}

        {/* Platform Selector Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
          {activeServices.map((svc) => {
            const meta = getServiceMeta(svc);
            const isSelected = selectedService === svc;
            const d = drafts[svc];
            const ratioTxt =
              CROP_PRESETS.find((p) => p.id === d?.ratioId)?.label || "";

            return (
              <button
                key={svc}
                type="button"
                onClick={() => setSelectedService(svc)}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#14284B] bg-[#14284B] text-white shadow-2xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                }`}
              >
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${meta.badgeBg}`}
                >
                  {meta.shortLabel}
                </span>
                <span>{meta.label}</span>
                {ratioTxt && (
                  <span
                    className={`text-[10px] ${
                      isSelected ? "text-slate-300" : "text-slate-400"
                    }`}
                  >
                    · {ratioTxt}
                  </span>
                )}
                {d?.brandFrameEnabled && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${
                      isSelected
                        ? "bg-[#E30613] text-white"
                        : "bg-[#14284B]/10 text-[#14284B]"
                    }`}
                  >
                    Çerçeveli
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Interactive Crop Workspace */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Interactive Pan Frame */}
          <div className="md:col-span-7 flex flex-col items-center gap-2.5 bg-slate-100/80 rounded-2xl p-4 border border-slate-200/80">
            <div
              ref={frameRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{
                width: "100%",
                maxWidth: `${frameDisplayWidth}px`,
                aspectRatio: `${frameRatio}`,
              }}
              className="relative overflow-hidden rounded-xl border-2 border-[#14284B] bg-slate-900 shadow-md cursor-grab active:cursor-grabbing select-none touch-none"
            >
              <img
                src={photo.url}
                alt=""
                draggable={false}
                style={{
                  position: "absolute",
                  width: `${coverWidthPct}%`,
                  height: `${coverHeightPct}%`,
                  maxWidth: "none",
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  filter: currentDraft.enhance
                    ? "brightness(1.09) contrast(1.08) saturate(1.08)"
                    : undefined,
                }}
              />
              {/* Subtle Rule of Thirds Grid */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
              >
                <div className="border-r border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-r border-b border-white/25" />
                <div className="border-b border-white/25" />
                <div className="border-r border-white/25" />
                <div className="border-r border-white/25" />
                <div />
              </div>

              {/* Live Brand Frame Overlay Preview */}
              {currentDraft.brandFrameEnabled && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3"
                >
                  <div className="self-start">
                    <img
                      src="/target-logo-white.png"
                      alt=""
                      width={80}
                      height={21}
                      className="h-4 w-auto object-contain drop-shadow"
                    />
                  </div>
                  <div className="-mx-3 -mb-3 px-3 pb-3 pt-8 bg-gradient-to-t from-[#0F1D36]/95 via-[#0F1D36]/75 to-transparent text-white space-y-1">
                    <div className="w-7 h-0.5 bg-[#E30613] rounded" />
                    <p className="text-xs font-bold leading-tight line-clamp-2">
                      {currentDraft.frameHeadline ||
                        "Gaziantep Üniversitesi TARGET TTO"}
                    </p>
                    {currentDraft.frameSubline && (
                      <p className="text-[10px] text-slate-200 truncate">
                        {currentDraft.frameSubline}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Fotoğrafı çerçeve içinde sürükleyerek kadrajı ayarlayabilirsiniz.
            </p>
          </div>

          {/* Simple Controls */}
          <div className="md:col-span-5 space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-800">
                Oran Seçimi ({getServiceMeta(selectedService).label})
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {CROP_PRESETS.map((preset) => {
                  const active = currentDraft.ratioId === preset.id;
                  const isRec = recommendedPreset.id === preset.id;
                  // Disallow extreme original ratio on Instagram
                  const disabledForIg =
                    selectedService === "instagram" &&
                    preset.id === "original" &&
                    (naturalRatio < 0.8 || naturalRatio > 1.91);

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={disabledForIg}
                      onClick={() =>
                        updateCurrentDraft({
                          ratioId: preset.id,
                          offsetX: 0,
                          offsetY: naturalRatio < 1 ? -0.25 : 0,
                        })
                      }
                      className={`text-left px-2.5 py-2 rounded-xl border text-xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? "border-[#14284B] bg-[#14284B]/8 text-[#14284B] font-semibold"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <span className="block">{preset.label}</span>
                      {isRec && (
                        <span className="text-[10px] text-emerald-700 font-medium">
                          Önerilen
                        </span>
                      )}
                      {disabledForIg && (
                        <span className="text-[10px] text-red-500">
                          Instagram uyumsuz
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor={`${baseId}-zoom`}
                  className="font-semibold text-slate-800"
                >
                  Yakınlaştır
                </label>
                <span className="font-mono text-slate-500">
                  {currentDraft.zoom.toFixed(1)}x
                </span>
              </div>
              <input
                id={`${baseId}-zoom`}
                type="range"
                min={1}
                max={2.4}
                step={0.05}
                value={currentDraft.zoom}
                onChange={(e) =>
                  updateCurrentDraft({ zoom: parseFloat(e.target.value) })
                }
                className="w-full accent-[#14284B] cursor-pointer"
              />
            </div>

            <label className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="w-4 h-4 text-[#14284B]"
                  aria-hidden="true"
                />
                <div>
                  <span className="block text-xs font-semibold text-slate-800">
                    Işık ve Netlik İyileştir
                  </span>
                  <span className="block text-[11px] text-slate-400">
                    Karanlık veya soluk kareleri canlandırır
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={currentDraft.enhance}
                onChange={(e) =>
                  updateCurrentDraft({ enhance: e.target.checked })
                }
                className="accent-[#14284B] w-4 h-4 rounded cursor-pointer"
              />
            </label>

            <div className="rounded-xl border border-slate-200 p-3 space-y-2.5">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <div>
                  <span className="block text-xs font-semibold text-slate-800">
                    TARGET Kurumsal Çerçeve Ekle
                  </span>
                  <span className="block text-[11px] text-slate-400">
                    Logo, başlık ve konum şeridini fotoğrafa işler
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={currentDraft.brandFrameEnabled}
                  onChange={(e) =>
                    updateCurrentDraft({ brandFrameEnabled: e.target.checked })
                  }
                  className="accent-[#14284B] w-4 h-4 rounded cursor-pointer"
                />
              </label>

              {currentDraft.brandFrameEnabled && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <input
                    type="text"
                    value={currentDraft.frameHeadline}
                    onChange={(e) =>
                      updateCurrentDraft({ frameHeadline: e.target.value })
                    }
                    placeholder="Çerçeve başlığı..."
                    aria-label="Kurumsal çerçeve başlığı"
                    className="w-full min-h-10 sm:min-h-8 rounded-lg border border-slate-200 px-2.5 text-xs"
                  />
                  <input
                    type="text"
                    value={currentDraft.frameSubline}
                    onChange={(e) =>
                      updateCurrentDraft({ frameSubline: e.target.value })
                    }
                    placeholder="Alt satır / konum (Opsiyonel)"
                    aria-label="Kurumsal çerçeve alt satırı"
                    className="w-full min-h-10 sm:min-h-8 rounded-lg border border-slate-200 px-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={applyFrameAndLightToAllServices}
                    className="w-full min-h-8 px-2.5 rounded-lg bg-[#14284B]/8 hover:bg-[#14284B]/15 text-[#14284B] text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    Çerçeveyi Tüm Mecralara Uygula (Oranlar Korunur)
                  </button>
                </div>
              )}
            </div>

            {appliedNotice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-800 flex items-start gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{appliedNotice}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  updateCurrentDraft({
                    zoom: 1,
                    offsetX: 0,
                    offsetY: naturalRatio < 1 ? -0.25 : 0,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Kadrajı Ortala</span>
              </button>
              <button
                type="button"
                onClick={applyToAllServices}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
              >
                <span>Bu Ayarı Tüm Mecralara Uygula</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal Footer */}
      <div className="flex items-center justify-end gap-2 px-4 sm:px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5 border-t border-slate-200/80 bg-slate-50/70">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="min-h-11 sm:min-h-9 px-4 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          Vazgeç
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={handleSaveAll}
          className="inline-flex items-center justify-center gap-2 flex-1 sm:flex-initial min-h-11 sm:min-h-9 px-5 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-white text-xs font-medium cursor-pointer"
        >
          {saving ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              <span>Hazırlanıyor…</span>
            </>
          ) : (
            <span>Kırpmaları Kaydet</span>
          )}
        </button>
      </div>
    </dialog>
  );
}
