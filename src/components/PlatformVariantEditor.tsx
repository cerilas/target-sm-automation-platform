"use client";

import { useId, useState } from "react";
import { Check, Copy, Hash, MapPin, Plus, X } from "lucide-react";
import {
  PLATFORM_META,
  type PlatformVariants,
  type SocialPlatform,
  type UploadedPhoto,
} from "@/lib/types";

interface PlatformVariantEditorProps {
  variants: PlatformVariants;
  targetPlatforms: SocialPlatform[];
  onChange: (next: PlatformVariants) => void;
  photos?: UploadedPhoto[];
  locationName?: string;
  readOnly?: boolean;
}

const PLATFORMS: SocialPlatform[] = ["linkedin", "instagram", "x"];

export function PlatformVariantEditor({
  variants,
  targetPlatforms,
  onChange,
  photos = [],
  locationName = "",
  readOnly = false,
}: PlatformVariantEditorProps) {
  const baseId = useId();
  const [activeTab, setActiveTab] = useState<SocialPlatform>(
    targetPlatforms[0] || "linkedin"
  );
  const [newTag, setNewTag] = useState("");
  const [copied, setCopied] = useState(false);

  const updateText = (platform: SocialPlatform, text: string) => {
    onChange({
      ...variants,
      [platform]: {
        ...variants[platform],
        text,
      },
    });
  };

  const addHashtag = (platform: SocialPlatform) => {
    const cleaned = newTag.trim().replace(/\s+/g, "");
    if (!cleaned) return;
    const formatted = cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
    const existing = variants[platform].hashtags;
    if (
      !existing.some((t) => t.toLowerCase() === formatted.toLowerCase())
    ) {
      onChange({
        ...variants,
        [platform]: {
          ...variants[platform],
          hashtags: [...existing, formatted],
        },
      });
    }
    setNewTag("");
  };

  const removeHashtag = (platform: SocialPlatform, tag: string) => {
    onChange({
      ...variants,
      [platform]: {
        ...variants[platform],
        hashtags: variants[platform].hashtags.filter((t) => t !== tag),
      },
    });
  };

  const handleCopy = async (platform: SocialPlatform) => {
    const v = variants[platform];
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
    const nextIdx = (idx + dir + PLATFORMS.length) % PLATFORMS.length;
    const nextPlatform = PLATFORMS[nextIdx];
    setActiveTab(nextPlatform);
    const btn = document.getElementById(`${baseId}-tab-${nextPlatform}`);
    btn?.focus();
  };

  return (
    <div className="rounded-xl border border-zinc-200 bg-white overflow-hidden">
      <div
        role="tablist"
        aria-label="Platform metin uyarlamaları"
        className="flex items-center border-b border-zinc-200 bg-zinc-50/60 px-3 overflow-x-auto"
      >
        {PLATFORMS.map((platform, idx) => {
          const meta = PLATFORM_META[platform];
          const isSelected = activeTab === platform;
          const isTargeted = targetPlatforms.includes(platform);

          return (
            <button
              key={platform}
              id={`${baseId}-tab-${platform}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => setActiveTab(platform)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={`flex items-center gap-2 px-3.5 py-3 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                isSelected
                  ? "text-zinc-900"
                  : "text-zinc-500 hover:text-zinc-800"
              }`}
            >
              <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-zinc-200/80 text-[11px] font-semibold text-zinc-800">
                {meta.shortLabel}
              </span>
              <span>{meta.label}</span>
              {!isTargeted && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-400">
                  Pasif
                </span>
              )}
            </button>
          );
        })}
      </div>

      {PLATFORMS.map((platform) => {
        const isSelected = activeTab === platform;
        const variant = variants[platform];
        const meta = PLATFORM_META[platform];
        const combinedPreview = variant.hashtags.length
          ? `${variant.text.trim()}\n\n${variant.hashtags.join(" ")}`
          : variant.text.trim();
        const totalLength = combinedPreview.length;
        const overLimit = totalLength > meta.charLimit;

        return (
          <div
            key={platform}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-${platform}`}
            hidden={!isSelected}
          >
            <div className="p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
                <span>{meta.description}</span>
                <div className="flex items-center gap-3">
                  <span
                    className={`font-mono ${
                      overLimit
                        ? "text-red-600 font-semibold"
                        : "text-zinc-500"
                    }`}
                  >
                    {totalLength} / {meta.charLimit}
                  </span>
                  {combinedPreview && (
                    <button
                      type="button"
                      onClick={() => handleCopy(platform)}
                      className="inline-flex items-center gap-1 text-zinc-600 hover:text-zinc-900"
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
                  htmlFor={`${baseId}-text-${platform}`}
                  className="block text-xs font-medium text-zinc-700 mb-1.5"
                >
                  {meta.label} Paylaşım Metni
                </label>
                <textarea
                  id={`${baseId}-text-${platform}`}
                  name={`${platform}_text`}
                  rows={platform === "x" ? 4 : 7}
                  readOnly={readOnly}
                  value={variant.text}
                  onChange={(e) => updateText(platform, e.target.value)}
                  placeholder={`${meta.label} kurumsal paylaşım metni burada oluşacak veya doğrudan yazabilirsiniz...`}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 transition-colors resize-y"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor={`${baseId}-tag-${platform}`}
                    className="text-xs font-medium text-zinc-700 flex items-center gap-1"
                  >
                    <Hash className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                    <span>Etiketler (Hashtag)</span>
                  </label>
                  <span className="text-[11px] text-zinc-400">
                    Önerilen: {meta.recommendedHashtags}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2">
                  {variant.hashtags.length === 0 && (
                    <span className="text-xs text-zinc-400 italic">
                      Henüz etiket eklenmedi.
                    </span>
                  )}
                  {variant.hashtags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-zinc-100 text-zinc-800 text-xs font-medium"
                    >
                      <span>{tag}</span>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => removeHashtag(platform, tag)}
                          aria-label={`${tag} etiketini kaldır`}
                          className="text-zinc-400 hover:text-zinc-900 p-0.5"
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
                      id={`${baseId}-tag-${platform}`}
                      type="text"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          !e.nativeEvent.isComposing
                        ) {
                          e.preventDefault();
                          addHashtag(platform);
                        }
                      }}
                      placeholder="#TARGETTTO veya yeni etiket..."
                      className="flex-1 min-h-9 rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400"
                    />
                    <button
                      type="button"
                      onClick={() => addHashtag(platform)}
                      className="inline-flex items-center gap-1 min-h-9 px-3 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-700"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Ekle</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Clean Live Card Preview */}
              {(variant.text.trim() || photos.length > 0) && (
                <div className="pt-3 border-t border-zinc-100">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium mb-2">
                    Canlı Görünüm · {meta.label}
                  </p>
                  <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/50 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-zinc-900">
                          GAÜN TARGET Teknoloji Transfer Ofisi
                        </p>
                        {locationName && (
                          <p className="text-[11px] text-zinc-500 flex items-center gap-1 mt-0.5">
                            <MapPin
                              className="w-3 h-3 text-zinc-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{locationName}</span>
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-zinc-400">
                        {meta.label}
                      </span>
                    </div>

                    {photos.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {photos.slice(0, 3).map((photo) => (
                          <img
                            key={photo.id}
                            src={photo.url}
                            alt={photo.originalName}
                            width={320}
                            height={220}
                            loading="lazy"
                            className="w-full h-24 object-cover rounded-md border border-zinc-200 bg-zinc-100"
                          />
                        ))}
                      </div>
                    )}

                    {variant.text.trim() && (
                      <p className="text-xs sm:text-[13px] text-zinc-800 whitespace-pre-line leading-relaxed">
                        {variant.text.trim()}
                      </p>
                    )}

                    {variant.hashtags.length > 0 && (
                      <p className="text-xs text-zinc-600 font-medium">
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
