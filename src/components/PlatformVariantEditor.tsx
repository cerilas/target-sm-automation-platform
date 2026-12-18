"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { Check, Copy, Hash, MapPin, Plus, X } from "lucide-react";
import {
  getServiceMeta,
  normalizeServiceKey,
  type BufferChannelRecord,
  type PlatformVariant,
  type PlatformVariants,
  type UploadedPhoto,
} from "@/lib/types";

interface PlatformVariantEditorProps {
  variants: PlatformVariants;
  channels: BufferChannelRecord[];
  selectedChannelIds: string[];
  onChange: (next: PlatformVariants) => void;
  photos?: UploadedPhoto[];
  locationName?: string;
  readOnly?: boolean;
  onEditPhoto?: (photo: UploadedPhoto, service: string) => void;
}

const EMPTY_VARIANT: PlatformVariant = { text: "", hashtags: [] };

export function PlatformVariantEditor({
  variants,
  channels,
  selectedChannelIds,
  onChange,
  photos = [],
  locationName = "",
  readOnly = false,
  onEditPhoto,
}: PlatformVariantEditorProps) {
  const baseId = useId();

  // Derive distinct active services from Buffer channels + existing variant keys
  const serviceTabs = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{
      service: string;
      channel?: BufferChannelRecord;
      isSelectedForPost: boolean;
    }> = [];

    for (const ch of channels) {
      const svc = normalizeServiceKey(ch.service);
      if (seen.has(svc)) continue;
      seen.add(svc);
      const isSelected =
        selectedChannelIds.includes(ch.id) ||
        selectedChannelIds.includes(svc) ||
        (svc === "twitter" && selectedChannelIds.includes("x"));
      list.push({
        service: svc,
        channel: ch,
        isSelectedForPost: isSelected,
      });
    }

    for (const key of Object.keys(variants || {})) {
      const svc = normalizeServiceKey(key);
      if (seen.has(svc)) continue;
      // Only show legacy non-channel keys if they actually have generated text
      if (!variants[key]?.text?.trim() && channels.length > 0) continue;
      seen.add(svc);
      list.push({
        service: svc,
        isSelectedForPost:
          selectedChannelIds.includes(svc) || selectedChannelIds.includes(key),
      });
    }

    if (list.length === 0) {
      for (const fallbackSvc of ["linkedin", "instagram", "facebook"]) {
        list.push({
          service: fallbackSvc,
          isSelectedForPost: true,
        });
      }
    }

    return list;
  }, [channels, selectedChannelIds, variants]);

  const [activeService, setActiveService] = useState<string>(
    () => serviceTabs[0]?.service || "linkedin"
  );
  const [newTag, setNewTag] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!serviceTabs.some((t) => t.service === activeService)) {
      const firstSelected =
        serviceTabs.find((t) => t.isSelectedForPost) || serviceTabs[0];
      if (firstSelected) {
        setActiveService(firstSelected.service);
      }
    }
  }, [serviceTabs, activeService]);

  const getVariant = (service: string): PlatformVariant => {
    if (variants[service]) return variants[service];
    if (service === "twitter" && variants["x"]) return variants["x"];
    return EMPTY_VARIANT;
  };

  const updateText = (service: string, text: string) => {
    const current = getVariant(service);
    onChange({
      ...variants,
      [service]: {
        ...current,
        text,
      },
    });
  };

  const addHashtag = (service: string) => {
    const cleaned = newTag.trim().replace(/\s+/g, "");
    if (!cleaned) return;
    const formatted = cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
    const current = getVariant(service);
    if (
      !current.hashtags.some((t) => t.toLowerCase() === formatted.toLowerCase())
    ) {
      onChange({
        ...variants,
        [service]: {
          ...current,
          hashtags: [...current.hashtags, formatted],
        },
      });
    }
    setNewTag("");
  };

  const removeHashtag = (service: string, tag: string) => {
    const current = getVariant(service);
    onChange({
      ...variants,
      [service]: {
        ...current,
        hashtags: current.hashtags.filter((t) => t !== tag),
      },
    });
  };

  const handleCopy = async (service: string) => {
    const v = getVariant(service);
    const combined = v.hashtags.length
      ? `${v.text.trim()}\n\n${v.hashtags.join(" ")}`
      : v.text.trim();
    try {
      await navigator.clipboard.writeText(combined);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number
  ) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const dir = e.key === "ArrowRight" ? 1 : -1;
    const nextIdx = (idx + dir + serviceTabs.length) % serviceTabs.length;
    const nextService = serviceTabs[nextIdx].service;
    setActiveService(nextService);
    const btn = document.getElementById(`${baseId}-tab-${nextService}`);
    btn?.focus();
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
      <div
        role="tablist"
        aria-label="Platform metin uyarlamaları"
        className="flex items-center border-b border-slate-200/80 bg-slate-50/70 px-3 overflow-x-auto"
      >
        {serviceTabs.map((tab, idx) => {
          const meta = getServiceMeta(tab.service);
          const isSelected = activeService === tab.service;

          return (
            <button
              key={tab.service}
              id={`${baseId}-tab-${tab.service}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveService(tab.service)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`flex items-center gap-2 px-3.5 py-3.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                isSelected
                  ? "text-[#14284B]"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-[10px] font-bold shadow-2xs ${meta.badgeBg}`}
              >
                {meta.shortLabel}
              </span>
              <span>{meta.label}</span>
              {!tab.isSelectedForPost && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-500">
                  Seçili Değil
                </span>
              )}
            </button>
          );
        })}
      </div>

      {serviceTabs.map((tab) => {
        const isSelected = activeService === tab.service;
        const variant = getVariant(tab.service);
        const meta = getServiceMeta(tab.service);
        const combinedPreview = variant.hashtags.length
          ? `${variant.text.trim()}\n\n${variant.hashtags.join(" ")}`
          : variant.text.trim();
        const totalLength = combinedPreview.length;
        const overLimit = totalLength > meta.charLimit;

        return (
          <div
            key={tab.service}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-${tab.service}`}
            hidden={!isSelected}
          >
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>{meta.description}</span>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-mono ${
                      overLimit
                        ? "text-red-600 font-semibold"
                        : "text-slate-400"
                    }`}
                  >
                    {totalLength} / {meta.charLimit}
                  </span>
                  {combinedPreview && (
                    <button
                      type="button"
                      onClick={() => handleCopy(tab.service)}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-[#14284B] font-medium"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Kopyalandı</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Kopyala</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor={`${baseId}-text-${tab.service}`}
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  {meta.label} Paylaşım Metni
                </label>
                <textarea
                  id={`${baseId}-text-${tab.service}`}
                  name={`${tab.service}_text`}
                  rows={tab.service === "twitter" ? 4 : 7}
                  readOnly={readOnly}
                  value={variant.text}
                  onChange={(e) => updateText(tab.service, e.target.value)}
                  placeholder={`${meta.label} kurumsal paylaşım metni burada oluşacak veya doğrudan yazabilirsiniz...`}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14284B] transition-colors resize-y shadow-2xs"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor={`${baseId}-tag-${tab.service}`}
                    className="text-xs font-medium text-slate-700 flex items-center gap-1"
                  >
                    <Hash
                      className="w-3.5 h-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                    <span>Etiketler (Hashtag)</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Önerilen: {meta.recommendedHashtags}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {variant.hashtags.length === 0 && (
                    <span className="text-xs text-slate-400 italic">
                      Henüz etiket eklenmedi.
                    </span>
                  )}
                  {variant.hashtags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-[#14284B] text-xs font-medium"
                    >
                      <span>{tag}</span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => removeHashtag(tab.service, tag)}
                          aria-label={`${tag} etiketini kaldır`}
                          className="text-slate-400 hover:text-red-600 p-0.5"
                        >
                          <X className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>

                {!readOnly && (
                  <div className="flex items-center gap-2">
                    <input
                      id={`${baseId}-tag-${tab.service}`}
                      type="text"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !e.nativeEvent.isComposing
                        ) {
                          e.preventDefault();
                          addHashtag(tab.service);
                        }
                      }}
                      placeholder="#TARGETTTO veya yeni etiket..."
                      className="flex-1 min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 shadow-2xs"
                    />
                    <button
                      type="button"
                      onClick={() => addHashtag(tab.service)}
                      className="inline-flex items-center gap-1 min-h-9 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ekle</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Clean Live Card Preview with Real Buffer Channel Identity */}
              {(variant.text.trim() || photos.length > 0) && (
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium mb-2">
                    Canlı Görünüm · {meta.label}
                  </p>
                  <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {tab.channel?.avatar ? (
                          <img
                            src={tab.channel.avatar}
                            alt=""
                            width={32}
                            height={32}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 bg-white shrink-0"
                          />
                        ) : (
                          <span className="w-8 h-8 rounded-full border border-slate-200 bg-white flex items-center justify-center p-1 shrink-0">
                            <img
                              src="/target-logo.png"
                              alt=""
                              width={28}
                              height={10}
                              className="w-full h-auto object-contain"
                            />
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {tab.channel?.displayName ||
                              "GAÜN TARGET Teknoloji Transfer Ofisi"}
                          </p>
                          {locationName && (
                            <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                              <MapPin
                                className="w-3 h-3 text-slate-400 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">{locationName}</span>
                            </p>
                          )}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${meta.badgeBg}`}
                      >
                        {meta.label}
                      </span>
                    </div>

                    {photos.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {photos.slice(0, 3).map((photo) => {
                          const crop = photo.platformCrops?.[tab.service];
                          const displayUrl = crop?.url || photo.url;
                          const isVideo = photo.mediaType === "video";
                          return (
                            <div
                              key={photo.id}
                              className="relative group rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
                            >
                              {isVideo ? (
                                <video
                                  src={photo.url}
                                  poster={photo.thumbnailUrl}
                                  muted
                                  playsInline
                                  controls
                                  className="w-full h-28 object-cover bg-slate-900"
                                />
                              ) : (
                                <img
                                  src={displayUrl}
                                  alt={photo.originalName}
                                  width={320}
                                  height={220}
                                  loading="lazy"
                                  className="w-full h-28 object-cover"
                                />
                              )}
                              <div className="absolute inset-x-0 bottom-0 px-1.5 py-1 bg-slate-900/65 text-[10px] text-white flex items-center justify-between gap-1 pointer-events-none">
                                <span className="truncate">
                                  {isVideo
                                    ? `Video${photo.durationSec ? ` · ${photo.durationSec} sn` : ""}`
                                    : `${crop?.ratioLabel || "Orijinal"}${crop?.brandFrameEnabled ? " · Çerçeveli" : ""}`}
                                </span>
                                {!isVideo && onEditPhoto && !readOnly && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onEditPhoto(photo, tab.service)
                                    }
                                    className="underline font-medium shrink-0 cursor-pointer pointer-events-auto"
                                  >
                                    Ayarla
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {variant.text.trim() && (
                      <p className="text-xs sm:text-[13px] text-slate-800 whitespace-pre-line leading-relaxed">
                        {variant.text.trim()}
                      </p>
                    )}

                    {variant.hashtags.length > 0 && (
                      <p className="text-xs text-[#14284B] font-medium">
                        {variant.hashtags.join(" ")}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
