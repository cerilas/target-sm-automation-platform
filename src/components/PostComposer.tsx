"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  Building2,
  CheckCircle2,
  Handshake,
  ImagePlus,
  Info,
  Loader2,
  Megaphone,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";
import { PlatformVariantEditor } from "@/components/PlatformVariantEditor";
import { LocationPicker } from "@/components/LocationPicker";
import {
  PLATFORM_META,
  type PlatformVariants,
  type PostAnswer,
  type PostTypeItem,
  type SocialPlatform,
  type UploadedPhoto,
} from "@/lib/types";

const EMPTY_VARIANTS: PlatformVariants = {
  linkedin: { text: "", hashtags: [] },
  instagram: { text: "", hashtags: [] },
  x: { text: "", hashtags: [] },
};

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

  const [postTypes, setPostTypes] = useState<PostTypeItem[]>([]);
  const [selectedTypeId, setSelectedTypeId] = useState<string>("");
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [uploading, setUploading] = useState(false);

  const [locationName, setLocationName] = useState(
    "Gaziantep Üniversitesi TARGET TTO"
  );
  const [locationLat, setLocationLat] = useState<string | null>("37.0394");
  const [locationLng, setLocationLng] = useState<string | null>("37.3142");

  const [targetPlatforms, setTargetPlatforms] = useState<SocialPlatform[]>([
    "linkedin",
    "instagram",
    "x",
  ]);

  const [title, setTitle] = useState("");
  const [authorNote, setAuthorNote] = useState("");
  const [variants, setVariants] = useState<PlatformVariants>(EMPTY_VARIANTS);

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
      })
      .catch(() => {});
  }, []);

  const selectedType = postTypes.find((t) => t.id === selectedTypeId) || null;

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setFeedback(null);

    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append("files", f));

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Fotoğraf yüklenemedi.");
      }

      if (Array.isArray(data.photos)) {
        setPhotos((prev) => [...prev, ...data.photos]);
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

  const togglePlatform = (platform: SocialPlatform) => {
    setTargetPlatforms((prev) => {
      if (prev.includes(platform)) {
        if (prev.length === 1) return prev;
        return prev.filter((p) => p !== platform);
      }
      return [...prev, platform];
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
          locationName,
          authorNote,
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

      setVariants(data.variants);
      if (data.title) setTitle(data.title);
      if (!locationName && data.suggestedLocation) {
        setLocationName(data.suggestedLocation);
      }

      setFeedback({
        type: "success",
        text: data.isDemo
          ? "Örnek kurumsal paylaşım taslakları oluşturuldu. Sağ panelden düzenleyip onaya gönderebilirsiniz."
          : `Gemini (${data.modelUsed}) kurumsal metinleri ve etiketleri oluşturdu.`,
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

    const hasGeneratedText =
      variants.linkedin.text.trim() ||
      variants.instagram.text.trim() ||
      variants.x.text.trim();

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
          targetPlatforms,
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

  const hasContent =
    Boolean(variants.linkedin.text.trim()) ||
    Boolean(variants.instagram.text.trim()) ||
    Boolean(variants.x.text.trim());

  return (
    <div className="space-y-6">
      {/* Minimalist Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2 border-b border-zinc-200/80">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900">
            Yeni Kurumsal Paylaşım
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Fotoğrafları yükleyin, paylaşım türünü seçip kısa notlarınızı yazın;
            Gemini kurumsal metinleri hazırlasın.
          </p>
        </div>

        {geminiConfigured === false && (
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 text-xs font-medium hover:bg-amber-100 transition-colors self-start sm:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Gemini API Anahtarı Ekle</span>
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
                : "border-zinc-200 bg-white text-zinc-700"
          }`}
        >
          <span>{feedback.text}</span>
          {feedback.missingKey && (
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/settings"
                className="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-xs font-medium"
              >
                API Anahtarı Gir
              </Link>
              <button
                type="button"
                onClick={() => handleGenerate(true)}
                className="px-3 py-1.5 rounded-lg border border-red-300 bg-white text-zinc-800 text-xs font-medium hover:bg-zinc-50"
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
          <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-900">
                1. Fotoğraflar
              </h2>
              <span className="text-xs text-zinc-400">
                {photos.length} fotoğraf yüklendi
              </span>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handlePhotoUpload(e.dataTransfer.files);
              }}
              className="rounded-lg border border-dashed border-zinc-300 bg-zinc-50/60 hover:bg-zinc-50 transition-colors p-4 text-center"
            >
              <input
                ref={fileInputRef}
                id={`${baseId}-photo-upload`}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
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
                    className="w-5 h-5 text-zinc-500 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <ImagePlus
                    className="w-5 h-5 text-zinc-500"
                    aria-hidden="true"
                  />
                )}
                <span className="text-xs sm:text-sm font-medium text-zinc-800">
                  {uploading
                    ? "Fotoğraflar yükleniyor…"
                    : "Fotoğraf seçin veya buraya sürükleyin"}
                </span>
                <span className="text-xs text-zinc-400">
                  JPG, PNG, WebP · Gemini görselleri analiz ederek metne yansıtır
                </span>
              </label>
            </div>

            {photos.length > 0 && (
              <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {photos.map((photo) => (
                  <li
                    key={photo.id}
                    className="relative group rounded-lg overflow-hidden border border-zinc-200 aspect-4/3 bg-zinc-100"
                  >
                    <img
                      src={photo.url}
                      alt={photo.originalName}
                      width={240}
                      height={180}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPhotos((prev) =>
                          prev.filter((p) => p.id !== photo.id)
                        )
                      }
                      aria-label={`${photo.originalName} fotoğrafını kaldır`}
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-zinc-900/75 text-white hover:bg-zinc-900 transition-opacity"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 2. Post Type & Dynamic Questions */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-zinc-900">
                2. Paylaşım Türü ve Kısa Notlar
              </h2>
              <button
                type="button"
                onClick={() => newTypeDialogRef.current?.showModal()}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-900"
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
                      className={`cursor-pointer flex items-start gap-2.5 rounded-lg border p-3 transition-colors ${
                        active
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300"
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
                          active ? "text-zinc-200" : "text-zinc-500"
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
                            active ? "text-zinc-300" : "text-zinc-400"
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
              <div className="pt-2 space-y-3.5 border-t border-zinc-100">
                {selectedType.questions.map((q, index) => {
                  const fieldId = `${baseId}-q-${q.id}`;
                  return (
                    <div key={q.id} className="space-y-1">
                      <label
                        htmlFor={fieldId}
                        className="block text-xs font-medium text-zinc-700"
                      >
                        {index + 1}. {q.label}
                        {q.required && (
                          <span className="text-zinc-400 ml-1" aria-hidden="true">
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
                        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 transition-colors resize-y"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3. Location & Target Accounts */}
          <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-semibold text-zinc-900">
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

            <fieldset className="pt-2 border-t border-zinc-100">
              <legend className="text-xs font-medium text-zinc-700 mb-2">
                Hedef Sosyal Medya Hesapları
              </legend>
              <div className="flex flex-wrap gap-2">
                {(["linkedin", "instagram", "x"] as SocialPlatform[]).map(
                  (platform) => {
                    const checked = targetPlatforms.includes(platform);
                    const meta = PLATFORM_META[platform];
                    return (
                      <label
                        key={platform}
                        className={`cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                          checked
                            ? "border-zinc-900 bg-zinc-900 text-white"
                            : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300"
                        }`}
                      >
                        <input
                          type="checkbox"
                          name={`platform_${platform}`}
                          checked={checked}
                          onChange={() => togglePlatform(platform)}
                          className="sr-only"
                        />
                        <span
                          className={`inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-bold ${
                            checked
                              ? "bg-white text-zinc-900"
                              : "bg-zinc-100 text-zinc-700"
                          }`}
                        >
                          {meta.shortLabel}
                        </span>
                        <span>{meta.label}</span>
                      </label>
                    );
                  }
                )}
              </div>
            </fieldset>

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                disabled={generating}
                onClick={() => handleGenerate(false)}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 text-white text-sm font-medium transition-colors"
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
                    <span>Gemini ile Metin &amp; Hashtag Oluştur</span>
                  </>
                )}
              </button>

              {geminiConfigured === false && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => handleGenerate(true)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-700 transition-colors"
                >
                  <span>Örnek Taslak Üret</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Right Column: Generated Variants & Submission */}
        <section
          aria-label="Oluşturulan kurumsal paylaşımlar"
          className="lg:col-span-6 space-y-4 lg:sticky lg:top-20"
        >
          <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`${baseId}-post-title`}
                className="text-xs font-medium text-zinc-700"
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
              className="w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900"
            />
          </div>

          <PlatformVariantEditor
            variants={variants}
            targetPlatforms={targetPlatforms}
            onChange={setVariants}
            photos={photos}
            locationName={locationName}
          />

          <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
            <div>
              <label
                htmlFor={`${baseId}-author-note`}
                className="block text-xs font-medium text-zinc-700 mb-1"
              >
                Yöneticiye İletilecek Not (Opsiyonel)
              </label>
              <input
                id={`${baseId}-author-note`}
                type="text"
                value={authorNote}
                onChange={(e) => setAuthorNote(e.target.value)}
                placeholder="Örn: Protokol fotoğrafları basın biriminden seçildi."
                className="w-full min-h-9 rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={saving !== null}
                onClick={() => handleSavePost("draft")}
                className="min-h-10 px-4 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs sm:text-sm font-medium text-zinc-700 transition-colors"
              >
                {saving === "draft" ? "Kaydediliyor…" : "Taslak Kaydet"}
              </button>

              <button
                type="button"
                disabled={saving !== null}
                onClick={() => handleSavePost("pending_approval")}
                className="inline-flex items-center justify-center gap-2 min-h-10 px-5 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 text-xs sm:text-sm font-medium text-white transition-colors"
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
        className="m-auto w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-xl"
      >
        <h1
          id={`${baseId}-dialog-title`}
          className="text-base font-semibold text-zinc-900"
        >
          Yeni Paylaşım Türü Tanımla
        </h1>
        <p className="text-xs text-zinc-500 mt-1">
          TARGET TTO için özel bir paylaşım kategorisi ve yönlendirici sorular
          ekleyin.
        </p>

        <form onSubmit={handleCreateCustomType} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor={`${baseId}-new-type-name`}
              className="block text-xs font-medium text-zinc-700 mb-1"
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
              className="w-full min-h-10 rounded-lg border border-zinc-200 px-3 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-new-type-desc`}
              className="block text-xs font-medium text-zinc-700 mb-1"
            >
              Kısa Açıklama
            </label>
            <input
              id={`${baseId}-new-type-desc`}
              type="text"
              value={newTypeDesc}
              onChange={(e) => setNewTypeDesc(e.target.value)}
              placeholder="Örn: Ulusal ve uluslararası patent tescil haberleri"
              className="w-full min-h-9 rounded-lg border border-zinc-200 px-3 text-xs"
            />
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-zinc-700">
              Sorular (3–4 adet önerilir)
            </legend>
            {newTypeQuestions.map((qVal, idx) => (
              <div key={idx}>
                <label
                  htmlFor={`${baseId}-new-q-${idx}`}
                  className="sr-only"
                >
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
                  className="w-full min-h-9 rounded-lg border border-zinc-200 px-3 text-xs"
                />
              </div>
            ))}
            {newTypeQuestions.length < 5 && (
              <button
                type="button"
                onClick={() =>
                  setNewTypeQuestions((prev) => [...prev, ""])
                }
                className="text-xs text-zinc-600 hover:text-zinc-900 font-medium"
              >
                + Soru satırı ekle
              </button>
            )}
          </fieldset>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100">
            <button
              type="button"
              onClick={() => newTypeDialogRef.current?.close()}
              className="min-h-9 px-3.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={creatingType}
              className="min-h-9 px-4 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800"
            >
              {creatingType ? "Kaydediliyor…" : "Türü Kaydet"}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
