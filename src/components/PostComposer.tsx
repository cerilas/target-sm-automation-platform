"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Building2,
  Check,
  CheckCircle2,
  Crop,
  Globe,
  Handshake,
  ImagePlus,
  Info,
  LayoutTemplate,
  Loader2,
  Megaphone,
  Palette,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { PlatformVariantEditor } from "@/components/PlatformVariantEditor";
import { LocationPicker } from "@/components/LocationPicker";
import { ImageCropModal } from "@/components/ImageCropModal";
import { PosterGeneratorModal } from "@/components/PosterGeneratorModal";
import { CanvaStudioModal } from "@/components/CanvaStudioModal";
import {
  analyzeImageQuality,
  autoPreparePlatformCrops,
  getPhotoThumbnailDisplay,
  normalizeImageFileForUpload,
} from "@/lib/image-tools";
import {
  getServiceMeta,
  normalizeServiceKey,
  type BufferChannelRecord,
  type PlatformVariants,
  type PostAnswer,
  type PostTypeItem,
  type UploadedPhoto,
} from "@/lib/types";

function PostTypeIcon({ name }: { name: string }) {
  const cls = "w-4 h-4 shrink-0";
  switch (name) {
    case "building-2":
      return <Building2 className={cls} aria-hidden="true" />;
    case "handshake":
      return <Handshake className={cls} aria-hidden="true" />;
    case "megaphone":
      return <Megaphone className={cls} aria-hidden="true" />;
    case "award":
      return <Award className={cls} aria-hidden="true" />;
    default:
      return <Info className={cls} aria-hidden="true" />;
  }
}

export function PostComposer() {
  const router = useRouter();
  const baseId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const newTypeDialogRef = useRef<HTMLDialogElement>(null);
  const handledCanvaImportRef = useRef<string | null>(null);

  const [postTypes, setPostTypes] = useState<PostTypeItem[]>([]);
  const [selectedTypeId, setSelectedTypeId] = useState<string>("");
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [uploading, setUploading] = useState(false);
  const [editingPhoto, setEditingPhoto] = useState<{
    photo: UploadedPhoto;
    service?: string;
  } | null>(null);
  const [photoAdvice, setPhotoAdvice] = useState<string | null>(null);
  const [posterModalOpen, setPosterModalOpen] = useState(false);
  const [canvaModalOpen, setCanvaModalOpen] = useState(false);
  const [includeEnglish, setIncludeEnglish] = useState(false);

  const [locationName, setLocationName] = useState(
    "Gaziantep Üniversitesi TARGET TTO"
  );
  const [locationLat, setLocationLat] = useState<string | null>("37.0394");
  const [locationLng, setLocationLng] = useState<string | null>("37.3142");

  const [channels, setChannels] = useState<BufferChannelRecord[]>([]);
  const [selectedChannelIds, setSelectedChannelIds] = useState<string[]>([]);
  const [syncingChannels, setSyncingChannels] = useState(false);

  const [title, setTitle] = useState("");
  const [authorNote, setAuthorNote] = useState("");
  const [variants, setVariants] = useState<PlatformVariants>({});

  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(
    null
  );
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState<"draft" | "pending_approval" | null>(
    null
  );
  const [feedback, setFeedback] = useState<{
    type: "error" | "success" | "info";
    text: string;
    missingKey?: boolean;
  } | null>(null);

  // Custom post type modal state
  const [newTypeName, setNewTypeName] = useState("");
  const [newTypeDesc, setNewTypeDesc] = useState("");
  const [newTypeQuestions, setNewTypeQuestions] = useState<string[]>([
    "",
    "",
    "",
  ]);
  const [creatingType, setCreatingType] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/post-types").then((r) => r.json()),
      fetch("/api/settings").then((r) => r.json()),
    ])
      .then(([typesData, settingsData]) => {
        if (Array.isArray(typesData?.postTypes)) {
          setPostTypes(typesData.postTypes);
          if (typesData.postTypes.length > 0) {
            setSelectedTypeId(typesData.postTypes[0].id);
          }
        }
        if (settingsData?.gemini) {
          setGeminiConfigured(Boolean(settingsData.gemini.configured));
        }
        if (Array.isArray(settingsData?.buffer?.channels)) {
          const liveChannels: BufferChannelRecord[] =
            settingsData.buffer.channels;
          setChannels(liveChannels);
          const defaultSelected = liveChannels
            .filter((c) => c.enabled)
            .map((c) => c.id);
          setSelectedChannelIds(
            defaultSelected.length > 0
              ? defaultSelected
              : liveChannels.map((c) => c.id)
          );
        }
        if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search);
          const importDesignId = sp.get("canva_import");
          if (importDesignId && handledCanvaImportRef.current !== importDesignId) {
            handledCanvaImportRef.current = importDesignId;
            router.replace("/");
            setFeedback({
              type: "info",
              text: "Canva tasarımınız platforma aktarılıyor…",
            });
            fetch("/api/canva/export", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ designId: importDesignId }),
            })
              .then((r) => r.json())
              .then(async (resData) => {
                if (!resData?.photo) {
                  throw new Error(
                    resData?.error || "Canva tasarımı içeri aktarılamadı."
                  );
                }
                const raw = resData.photo as UploadedPhoto;
                const svcList = Array.isArray(settingsData?.buffer?.channels)
                  ? Array.from(
                      new Set<string>(
                        (
                          settingsData.buffer.channels as BufferChannelRecord[]
                        ).map((c) => normalizeServiceKey(c.service))
                      )
                    )
                  : ["linkedin", "instagram", "facebook"];
                try {
                  const quality = await analyzeImageQuality(raw.url);
                  const platformCrops = await autoPreparePlatformCrops(
                    raw,
                    svcList.length > 0 ? svcList : ["linkedin", "instagram", "facebook"],
                    quality
                  );
                  setPhotos((prev) => [
                    ...prev,
                    {
                      ...raw,
                      width: quality.width,
                      height: quality.height,
                      quality,
                      platformCrops,
                    },
                  ]);
                } catch {
                  setPhotos((prev) => [...prev, raw]);
                }
                setFeedback({
                  type: "success",
                  text: "Canva tasarımınız başarıyla görsellere eklendi.",
                });
              })
              .catch((err) => {
                setFeedback({
                  type: "error",
                  text:
                    err instanceof Error
                      ? err.message
                      : "Canva tasarımı aktarılamadı.",
                });
              });
          } else if (
            sp.get("canva") === "connected" ||
            sp.get("canva") === "returned"
          ) {
            setCanvaModalOpen(true);
            router.replace("/");
          }
        }
      })
      .catch(() => {});
  }, [router]);

  const refreshBufferChannels = async () => {
    setSyncingChannels(true);
    try {
      const res = await fetch("/api/buffer/channels");
      const data = await res.json();
      if (Array.isArray(data?.channels)) {
        const live: BufferChannelRecord[] = data.channels;
        setChannels(live);
        setSelectedChannelIds((prev) => {
          // Keep existing valid selections + auto-select newly added Buffer channels
          const prevSet = new Set(prev);
          const existingIds = new Set(channels.map((c) => c.id));
          const updated: string[] = [];
          for (const ch of live) {
            if (prevSet.has(ch.id) || (!existingIds.has(ch.id) && ch.enabled)) {
              updated.push(ch.id);
            }
          }
          return updated.length > 0 ? updated : live.map((c) => c.id);
        });
      }
    } finally {
      setSyncingChannels(false);
    }
  };

  const selectedType = postTypes.find((t) => t.id === selectedTypeId) || null;

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      const normalizedFiles = await Promise.all(
        Array.from(files).map((f) => normalizeImageFileForUpload(f))
      );
      normalizedFiles.forEach((f) => formData.append("files", f));

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Fotoğraf yüklenemedi.");
      }

      if (Array.isArray(data.photos)) {
        const services = getActiveServices();
        const enriched: UploadedPhoto[] = [];

        for (const rawPhoto of data.photos as UploadedPhoto[]) {
          try {
            const quality = await analyzeImageQuality(rawPhoto.url);
            const platformCrops = await autoPreparePlatformCrops(
              rawPhoto,
              services,
              quality
            );
            enriched.push({
              ...rawPhoto,
              width: quality.width,
              height: quality.height,
              quality,
              platformCrops,
            });
          } catch {
            enriched.push(rawPhoto);
          }
        }

        setPhotos((prev) => [...prev, ...enriched]);
        setPhotoAdvice(null);
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Yükleme başarısız oldu.",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const toggleChannel = (channelId: string) => {
    setSelectedChannelIds((prev) => {
      if (prev.includes(channelId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== channelId);
      }
      return [...prev, channelId];
    });
  };

  const buildAnswersPayload = (): PostAnswer[] => {
    if (!selectedType) return [];
    return selectedType.questions.map((q) => ({
      questionId: q.id,
      label: q.label,
      value: (answersMap[q.id] || "").trim(),
    }));
  };

  const getActiveServices = (): string[] => {
    const picked = channels
      .filter((c) => selectedChannelIds.includes(c.id))
      .map((c) => normalizeServiceKey(c.service));
    const all = channels.map((c) => normalizeServiceKey(c.service));
    const combined = Array.from(new Set([...picked, ...all]));
    return combined.length > 0
      ? combined
      : ["linkedin", "instagram", "facebook"];
  };

  const handleGenerate = async (demoMode = false) => {
    if (!selectedType) return;
    const answers = buildAnswersPayload();
    const hasAnyAnswer = answers.some((a) => a.value.length > 0);

    if (!hasAnyAnswer) {
      setFeedback({
        type: "error",
        text: "Metin oluşturulabilmesi için lütfen sorulardan en az birine kısa not yazın.",
      });
      return;
    }

    setGenerating(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postTypeId: selectedType.id,
          answers,
          photos,
          services: getActiveServices(),
          locationName,
          authorNote,
          includeEnglish,
          demoMode,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "İçerik üretilemedi.",
          missingKey: data.code === "GEMINI_KEY_MISSING",
        });
        return;
      }

      setVariants(data.variants || {});
      if (data.title) setTitle(data.title);
      if (!locationName && data.suggestedLocation) {
        setLocationName(data.suggestedLocation);
      }
      setPhotoAdvice(data.photoAdvice || null);

      setFeedback({
        type: "success",
        text: data.isDemo
          ? "Örnek paylaşım taslakları oluşturuldu. Sağ panelden düzenleyip onaya gönderebilirsiniz."
          : "Kurumsal paylaşım metinleri ve etiketler oluşturuldu.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Metin üretimi sırasında hata oluştu.",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleSavePost = async (status: "draft" | "pending_approval") => {
    if (!selectedType) return;

    const hasGeneratedText = Object.values(variants).some((v) =>
      Boolean(v?.text?.trim())
    );

    if (status === "pending_approval" && !hasGeneratedText) {
      setFeedback({
        type: "error",
        text: "Yönetici onayına göndermeden önce lütfen paylaşım metnini oluşturun veya yazın.",
      });
      return;
    }

    setSaving(status);
    setFeedback(null);

    try {
      const res = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postTypeId: selectedType.id,
          title: title.trim() || `${selectedType.name} Paylaşımı`,
          answers: buildAnswersPayload(),
          photos,
          locationName,
          locationLat,
          locationLng,
          targetPlatforms:
            selectedChannelIds.length > 0
              ? selectedChannelIds
              : getActiveServices(),
          variants,
          authorNote,
          status,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Paylaşım kaydedilemedi.");
      }

      window.dispatchEvent(new Event("target-posts-updated"));
      router.push(`/posts?selected=${encodeURIComponent(data.post.id)}`);
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Kayıt başarısız oldu.",
      });
      setSaving(null);
    }
  };

  const handleCreateCustomType = async (e: React.FormEvent) => {
    e.preventDefault();
    const validQuestions = newTypeQuestions
      .map((q) => q.trim())
      .filter(Boolean);
    if (!newTypeName.trim() || validQuestions.length === 0) return;

    setCreatingType(true);
    try {
      const res = await fetch("/api/post-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newTypeName.trim(),
          description: newTypeDesc.trim(),
          questions: validQuestions.map((label, idx) => ({
            id: `custom_q_${idx + 1}`,
            label,
            placeholder: "Kısa bilgi giriniz...",
            required: idx === 0,
          })),
        }),
      });
      const data = await res.json();
      if (res.ok && data.postType) {
        setPostTypes((prev) => [...prev, data.postType]);
        setSelectedTypeId(data.postType.id);
        setNewTypeName("");
        setNewTypeDesc("");
        setNewTypeQuestions(["", "", ""]);
        newTypeDialogRef.current?.close();
      }
    } finally {
      setCreatingType(false);
    }
  };

  const hasContent = Object.values(variants).some((v) =>
    Boolean(v?.text?.trim())
  );

  return (
    <div className="space-y-6">
      {/* Minimalist Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2 border-b border-slate-200/80">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Yeni Kurumsal Paylaşım
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Fotoğrafları yükleyin, paylaşım türünü seçip kısa notlarınızı girin
            ve kurumsal metinleri oluşturun.
          </p>
        </div>

        {geminiConfigured === false && (
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-medium hover:bg-amber-100 transition-colors self-start sm:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>API Anahtarı Tanımla</span>
          </Link>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-4 py-3 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            feedback.type === "error"
              ? "border-red-200 bg-red-50 text-red-800"
              : feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.missingKey && (
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/settings"
                className="px-3 py-1.5 rounded-xl bg-[#14284B] text-white text-xs font-medium"
              >
                API Anahtarı Gir
              </Link>
              <button
                type="button"
                onClick={() => handleGenerate(true)}
                className="px-3 py-1.5 rounded-xl border border-red-300 bg-white text-slate-800 text-xs font-medium hover:bg-slate-50 cursor-pointer"
              >
                Örnek Taslakla Önizle
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Guided Inputs */}
        <section
          aria-label="Paylaşım bilgileri girişi"
          className="lg:col-span-6 space-y-5"
        >
          {/* 1. Photo Upload Card */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                1. Fotoğraflar &amp; Görsel
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCanvaModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#7D2AE8]/25 bg-gradient-to-r from-[#00C4CC]/10 to-[#7D2AE8]/10 hover:from-[#00C4CC]/20 hover:to-[#7D2AE8]/20 text-[#5B21B6] text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Palette className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Canva ile Tasarla</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPosterModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#14284B]/20 bg-[#14284B]/5 hover:bg-[#14284B]/10 text-[#14284B] text-xs font-medium transition-colors cursor-pointer"
                >
                  <LayoutTemplate className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Duyuru Afişi Oluştur</span>
                </button>
                <span className="text-xs text-slate-400">
                  {photos.length} görsel
                </span>
              </div>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handlePhotoUpload(e.dataTransfer.files);
              }}
              className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 hover:bg-slate-50 hover:border-[#14284B]/40 transition-colors p-4 text-center"
            >
              <input
                ref={fileInputRef}
                id={`${baseId}-photo-upload`}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,.heic,.heif,image/heic,image/heif"
                multiple
                onChange={(e) => handlePhotoUpload(e.target.files)}
                className="sr-only"
              />
              <label
                htmlFor={`${baseId}-photo-upload`}
                className="cursor-pointer flex flex-col items-center gap-1.5"
              >
                {uploading ? (
                  <Loader2
                    className="w-5 h-5 text-[#14284B] animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ImagePlus
                    className="w-5 h-5 text-slate-500"
                    aria-hidden="true"
                  />
                )}
                <span className="text-xs sm:text-sm font-medium text-slate-800">
                  {uploading
                    ? "Fotoğraflar hazırlanıyor ve yükleniyor…"
                    : "Fotoğraf seçin veya buraya sürükleyin"}
                </span>
                <span className="text-xs text-slate-400">
                  JPG, PNG, WebP, iPhone HEIC · Çoklu fotoğraf seçebilirsiniz
                </span>
              </label>
            </div>

            {photos.length > 0 && (
              <div className="space-y-3">
                <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {photos.map((photo) => {
                    const q = photo.quality;
                    const thumb = getPhotoThumbnailDisplay(photo);
                    const badgeColor =
                      q?.status === "poor"
                        ? "bg-red-600 text-white"
                        : q?.status === "warning"
                          ? "bg-amber-500 text-white"
                          : "bg-emerald-600 text-white";
                    const badgeLabel =
                      q?.status === "poor"
                        ? "Kalite Düşük"
                        : q?.status === "warning"
                          ? "Ayar Önerilir"
                          : "Uygun";

                    return (
                      <li
                        key={photo.id}
                        className="relative group rounded-xl overflow-hidden border border-slate-200 bg-slate-100 flex flex-col"
                      >
                        <div className="relative aspect-4/3">
                          <img
                            src={thumb.url}
                            alt={photo.originalName}
                            width={240}
                            height={180}
                            className="w-full h-full object-cover"
                          />
                          {thumb.hasBrandFrame ? (
                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold shadow-2xs bg-[#14284B] text-white">
                              TARGET Çerçeveli
                            </span>
                          ) : (
                            q && (
                              <span
                                className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold shadow-2xs ${badgeColor}`}
                              >
                                {badgeLabel}
                              </span>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPhotos((prev) =>
                                prev.filter((p) => p.id !== photo.id)
                              )
                            }
                            aria-label={`${photo.originalName} fotoğrafını kaldır`}
                            className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-slate-900/75 text-white hover:bg-red-600 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="bg-white px-2.5 py-1.5 border-t border-slate-200 flex items-center justify-between gap-1.5">
                          <span className="text-[11px] text-slate-500 truncate">
                            {photo.width && photo.height
                              ? `${photo.width}×${photo.height}`
                              : photo.originalName}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingPhoto({ photo })}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#14284B] hover:underline shrink-0 cursor-pointer"
                          >
                            <Crop className="w-3 h-3" aria-hidden="true" />
                            <span>Kırp / Ayarla</span>
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                {photos.some(
                  (p) =>
                    p.quality &&
                    (p.quality.status === "poor" ||
                      p.quality.status === "warning")
                ) && (
                  <div className="space-y-2">
                    {photos
                      .filter(
                        (p) =>
                          p.quality &&
                          (p.quality.status === "poor" ||
                            p.quality.status === "warning")
                      )
                      .map((p) => (
                        <div
                          key={`warn-${p.id}`}
                          className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start justify-between gap-3 ${
                            p.quality?.status === "poor"
                              ? "border-red-200 bg-red-50 text-red-900"
                              : "border-amber-200 bg-amber-50 text-amber-900"
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <AlertTriangle
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                p.quality?.status === "poor"
                                  ? "text-red-600"
                                  : "text-amber-600"
                              }`}
                              aria-hidden="true"
                            />
                            <div>
                              <p className="font-semibold">
                                {p.originalName}:{" "}
                                {p.quality?.status === "poor"
                                  ? "Görsel kalitesi düşük!"
                                  : "Görsel kontrol önerisi"}
                              </p>
                              <ul className="mt-0.5 list-disc pl-4 space-y-0.5">
                                {p.quality?.issues.map((msg, idx) => (
                                  <li key={idx}>{msg}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditingPhoto({ photo: p })}
                            className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            Ayarla
                          </button>
                        </div>
                      ))}
                  </div>
                )}

                {photoAdvice && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle
                      className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold">Görsel Değerlendirmesi</p>
                      <p className="mt-0.5">{photoAdvice}</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Post Type & Dynamic Questions */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                2. Paylaşım Türü ve Kısa Notlar
              </h2>
              <button
                type="button"
                onClick={() => newTypeDialogRef.current?.showModal()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#14284B] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Yeni Tür</span>
              </button>
            </div>

            <fieldset>
              <legend className="sr-only">Paylaşım türü seçin</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {postTypes.map((pt) => {
                  const active = pt.id === selectedTypeId;
                  return (
                    <label
                      key={pt.id}
                      className={`cursor-pointer flex items-start gap-2.5 rounded-xl border p-3 transition-all ${
                        active
                          ? "border-[#14284B] bg-[#14284B] text-white shadow-2xs"
                          : "border-slate-200 bg-white text-slate-800 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="post_type"
                        value={pt.id}
                        checked={active}
                        onChange={() => setSelectedTypeId(pt.id)}
                        className="sr-only"
                      />
                      <span
                        className={`mt-0.5 ${
                          active ? "text-slate-200" : "text-[#14284B]"
                        }`}
                      >
                        <PostTypeIcon name={pt.icon} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs sm:text-sm font-medium leading-snug">
                          {pt.name}
                        </span>
                        <span
                          className={`block text-[11px] mt-0.5 line-clamp-1 ${
                            active ? "text-slate-300" : "text-slate-400"
                          }`}
                        >
                          {pt.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {selectedType && (
              <div className="pt-2 space-y-3.5 border-t border-slate-100">
                {selectedType.questions.map((q, index) => {
                  const fieldId = `${baseId}-q-${q.id}`;
                  return (
                    <div key={q.id} className="space-y-1">
                      <label
                        htmlFor={fieldId}
                        className="block text-xs font-medium text-slate-700"
                      >
                        {index + 1}. {q.label}
                        {q.required && (
                          <span
                            className="text-slate-400 ml-1"
                            aria-hidden="true"
                          >
                            *
                          </span>
                        )}
                      </label>
                      <textarea
                        id={fieldId}
                        name={q.id}
                        rows={2}
                        value={answersMap[q.id] || ""}
                        onChange={(e) =>
                          setAnswersMap((prev) => ({
                            ...prev,
                            [q.id]: e.target.value,
                          }))
                        }
                        placeholder={q.placeholder}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14284B] transition-colors resize-y shadow-2xs"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Location & Connected Accounts */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              3. Konum ve Paylaşılacak Hesaplar
            </h2>

            <LocationPicker
              locationName={locationName}
              onChange={(loc) => {
                setLocationName(loc.name);
                setLocationLat(loc.lat);
                setLocationLng(loc.lng);
              }}
            />

            <fieldset className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2.5">
                <legend className="text-xs font-medium text-slate-700">
                  Paylaşılacak Sosyal Medya Hesapları
                </legend>
                <button
                  type="button"
                  disabled={syncingChannels}
                  onClick={refreshBufferChannels}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14284B] hover:underline cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${
                      syncingChannels ? "animate-spin" : ""
                    }`}
                    aria-hidden="true"
                  />
                  <span>Yenile</span>
                </button>
              </div>

              {channels.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600 flex items-center justify-between gap-2">
                  <span>Henüz bağlı sosyal medya hesabı bulunamadı.</span>
                  <Link
                    href="/settings"
                    className="font-semibold text-[#14284B] hover:underline"
                  >
                    Ayarlardan Bağla
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {channels.map((ch) => {
                    const checked = selectedChannelIds.includes(ch.id);
                    const meta = getServiceMeta(ch.service);
                    return (
                      <label
                        key={ch.id}
                        className={`cursor-pointer flex items-center justify-between gap-2.5 p-2.5 rounded-xl border transition-all ${
                          checked
                            ? "border-[#14284B] bg-[#14284B]/5 text-slate-900 ring-1 ring-[#14284B]"
                            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          name={`channel_${ch.id}`}
                          checked={checked}
                          onChange={() => toggleChannel(ch.id)}
                          className="sr-only"
                        />
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            {ch.avatar ? (
                              <img
                                src={ch.avatar}
                                alt=""
                                width={32}
                                height={32}
                                className="w-8 h-8 rounded-full object-cover border border-slate-200 bg-white"
                              />
                            ) : (
                              <span
                                className={`w-8 h-8 rounded-full inline-flex items-center justify-center text-[10px] font-bold ${meta.badgeBg}`}
                              >
                                {meta.shortLabel}
                              </span>
                            )}
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full text-[8px] font-bold ring-1 ring-white ${meta.badgeBg}`}
                            >
                              {meta.shortLabel}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <span className="block text-xs font-semibold truncate">
                              {ch.displayName}
                            </span>
                            <span className="block text-[11px] text-slate-400 truncate">
                              {meta.label}
                            </span>
                          </div>
                        </div>

                        <span
                          className={`w-4.5 h-4.5 rounded-md flex items-center justify-center border shrink-0 ${
                            checked
                              ? "bg-[#14284B] border-[#14284B] text-white"
                              : "border-slate-300 bg-white"
                          }`}
                          aria-hidden="true"
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </fieldset>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-slate-50/70 px-3.5 py-2.5 cursor-pointer hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-2.5">
                  <Globe
                    className="w-4 h-4 text-[#14284B] shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="block text-xs font-semibold text-slate-800">
                      Uluslararası Mod (TR + EN)
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      Türkçe metnin altına kurumsal İngilizce çeviri de ekler
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={includeEnglish}
                  onChange={(e) => setIncludeEnglish(e.target.checked)}
                  className="accent-[#14284B] w-4 h-4 rounded cursor-pointer"
                />
              </label>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => handleGenerate(false)}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-white text-sm font-medium transition-colors shadow-2xs cursor-pointer"
              >
                {generating ? (
                  <>
                    <Loader2
                      className="w-4 h-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Kurumsal metinler hazırlanıyor…</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" aria-hidden="true" />
                    <span>Metin Oluştur</span>
                  </>
                )}
              </button>

              {geminiConfigured === false && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => handleGenerate(true)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 transition-colors cursor-pointer"
                >
                  <span>Örnek Taslak Üret</span>
                </button>
              )}
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Generated Variants & Submission */}
        <section
          aria-label="Oluşturulan kurumsal paylaşımlar"
          className="lg:col-span-6 space-y-4 lg:sticky lg:top-20"
        >
          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`${baseId}-post-title`}
                className="text-xs font-medium text-slate-700"
              >
                İç Takip Başlığı (Onay listesinde görünür)
              </label>
              {hasContent && (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Düzenlemeye hazır</span>
                </span>
              )}
            </div>
            <input
              id={`${baseId}-post-title`}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                selectedType
                  ? `Örn: ${selectedType.name} — Kurumsal Paylaşım`
                  : "Paylaşım başlığı..."
              }
              className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14284B] shadow-2xs"
            />
          </div>

          <PlatformVariantEditor
            variants={variants}
            channels={channels}
            selectedChannelIds={selectedChannelIds}
            onChange={setVariants}
            photos={photos}
            locationName={locationName}
            onEditPhoto={(photo, service) =>
              setEditingPhoto({ photo, service })
            }
          />

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-3">
            <div>
              <label
                htmlFor={`${baseId}-author-note`}
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                Yöneticiye İletilecek Not (Opsiyonel)
              </label>
              <input
                id={`${baseId}-author-note`}
                type="text"
                value={authorNote}
                onChange={(e) => setAuthorNote(e.target.value)}
                placeholder="Örn: Protokol fotoğrafları basın biriminden seçildi."
                className="w-full min-h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 shadow-2xs"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={saving !== null}
                onClick={() => handleSavePost("draft")}
                className="min-h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-medium text-slate-700 transition-colors cursor-pointer"
              >
                {saving === "draft" ? "Kaydediliyor…" : "Taslak Kaydet"}
              </button>

              <button
                type="button"
                disabled={saving !== null}
                onClick={() => handleSavePost("pending_approval")}
                className="inline-flex items-center justify-center gap-2 min-h-10 px-5 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-xs sm:text-sm font-medium text-white transition-colors shadow-2xs cursor-pointer"
              >
                {saving === "pending_approval" ? (
                  <>
                    <Loader2
                      className="w-4 h-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Gönderiliyor…</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Yönetici Onayına Gönder</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Native Modal Dialog for Adding a Custom Post Type */}
      <dialog
        ref={newTypeDialogRef}
        aria-labelledby={`${baseId}-dialog-title`}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl"
      >
        <h1
          id={`${baseId}-dialog-title`}
          className="text-base font-semibold text-slate-900"
        >
          Yeni Paylaşım Türü Tanımla
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          TARGET TTO için özel bir paylaşım kategorisi ve yönlendirici sorular
          ekleyin.
        </p>

        <form onSubmit={handleCreateCustomType} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor={`${baseId}-new-type-name`}
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Tür Adı *
            </label>
            <input
              id={`${baseId}-new-type-name`}
              type="text"
              required
              autoFocus
              value={newTypeName}
              onChange={(e) => setNewTypeName(e.target.value)}
              placeholder="Örn: Patent Tescil Duyurusu"
              className="w-full min-h-10 rounded-xl border border-slate-200 px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-new-type-desc`}
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Kısa Açıklama
            </label>
            <input
              id={`${baseId}-new-type-desc`}
              type="text"
              value={newTypeDesc}
              onChange={(e) => setNewTypeDesc(e.target.value)}
              placeholder="Örn: Ulusal ve uluslararası patent tescil haberleri"
              className="w-full min-h-9 rounded-xl border border-slate-200 px-3 text-xs"
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-slate-700">
              Sorular (3–4 adet önerilir)
            </legend>
            {newTypeQuestions.map((qVal, idx) => (
              <div key={idx}>
                <label htmlFor={`${baseId}-new-q-${idx}`} className="sr-only">
                  Soru {idx + 1}
                </label>
                <input
                  id={`${baseId}-new-q-${idx}`}
                  type="text"
                  required={idx === 0}
                  value={qVal}
                  onChange={(e) => {
                    const copy = [...newTypeQuestions];
                    copy[idx] = e.target.value;
                    setNewTypeQuestions(copy);
                  }}
                  placeholder={`${idx + 1}. soru (Örn: Buluşun konusu nedir?)`}
                  className="w-full min-h-9 rounded-xl border border-slate-200 px-3 text-xs"
                />
              </div>
            ))}
            {newTypeQuestions.length < 5 && (
              <button
                type="button"
                onClick={() => setNewTypeQuestions((prev) => [...prev, ""])}
                className="text-xs text-[#14284B] hover:underline font-medium cursor-pointer"
              >
                + Soru satırı ekle
              </button>
            )}
          </fieldset>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => newTypeDialogRef.current?.close()}
              className="min-h-9 px-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={creatingType}
              className="min-h-9 px-4 rounded-xl bg-[#14284B] text-white text-xs font-medium hover:bg-[#1C3664] cursor-pointer"
            >
              {creatingType ? "Kaydediliyor…" : "Türü Kaydet"}
            </button>
          </div>
        </form>
      </dialog>

      <ImageCropModal
        photo={editingPhoto?.photo || null}
        services={getActiveServices()}
        initialService={editingPhoto?.service}
        defaultFrameHeadline={
          title.trim() ||
          buildAnswersPayload().find((a) => a.value)?.value ||
          selectedType?.name ||
          ""
        }
        defaultFrameSubline={locationName}
        onClose={() => setEditingPhoto(null)}
        onSave={(updated) => {
          setPhotos((prev) =>
            prev.map((p) => (p.id === updated.id ? updated : p))
          );
          setEditingPhoto(null);
        }}
      />

      <PosterGeneratorModal
        open={posterModalOpen}
        defaultCategory={selectedType?.name || "KURUMSAL DUYURU"}
        defaultHeadline={
          title.trim() ||
          buildAnswersPayload().find((a) => a.value)?.value ||
          selectedType?.name ||
          ""
        }
        defaultBody={
          buildAnswersPayload()
            .filter((a) => a.value)
            .slice(1, 3)
            .map((a) => a.value)
            .join(" · ")
        }
        defaultFooter={locationName || "Gaziantep Üniversitesi TARGET TTO"}
        services={getActiveServices()}
        onClose={() => setPosterModalOpen(false)}
        onCreated={(posterPhoto) => {
          setPhotos((prev) => [...prev, posterPhoto]);
          setPhotoAdvice(null);
        }}
      />

      <CanvaStudioModal
        open={canvaModalOpen}
        defaultTitle={
          title.trim() ||
          buildAnswersPayload().find((a) => a.value)?.value ||
          selectedType?.name ||
          "GAÜN TARGET TTO Duyurusu"
        }
        services={getActiveServices()}
        onClose={() => setCanvaModalOpen(false)}
        onImported={(canvaPhoto) => {
          setPhotos((prev) => [...prev, canvaPhoto]);
          setPhotoAdvice(null);
        }}
      />
    </div>
  );
}
