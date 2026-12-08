"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquareWarning,
  Plus,
  Rocket,
  Save,
  Send,
  Trash2,
  Wand2,
} from "lucide-react";
import { PlatformVariantEditor } from "@/components/PlatformVariantEditor";
import { LocationPicker } from "@/components/LocationPicker";
import {
  PLATFORM_META,
  STATUS_META,
  type PostRecord,
  type PostStatus,
  type PostTypeItem,
  type SocialPlatform,
} from "@/lib/types";

const FILTER_OPTIONS: Array<{ id: "all" | PostStatus; label: string }> = [
  { id: "all", label: "Tümü" },
  { id: "pending_approval", label: "Onay Bekliyor" },
  { id: "revision_requested", label: "Revize İstendi" },
  { id: "approved", label: "Onaylandı" },
  { id: "published", label: "Paylaşıldı" },
  { id: "draft", label: "Taslak" },
];

export function PostsBoard() {
  const searchParams = useSearchParams();
  const initialSelectedId = searchParams.get("selected");
  const baseId = useId();
  const publishDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [postTypes, setPostTypes] = useState<Record<string, PostTypeItem>>({});
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | PostStatus>("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId
  );

  // Active editor state for selected post
  const [activePost, setActivePost] = useState<PostRecord | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const loadData = useCallback(
    async (preferredId?: string | null) => {
      setLoading(true);
      try {
        const [postsRes, typesRes, settingsRes] = await Promise.all([
          fetch("/api/posts").then((r) => r.json()),
          fetch("/api/post-types").then((r) => r.json()),
          fetch("/api/settings").then((r) => r.json()),
        ]);

        const list: PostRecord[] = Array.isArray(postsRes?.posts)
          ? postsRes.posts
          : [];
        setPosts(list);

        if (Array.isArray(typesRes?.postTypes)) {
          const map: Record<string, PostTypeItem> = {};
          for (const t of typesRes.postTypes) {
            map[t.id] = t;
          }
          setPostTypes(map);
        }

        setGeminiConfigured(Boolean(settingsRes?.gemini?.configured));

        const targetId = preferredId ?? selectedId ?? initialSelectedId;
        const found =
          list.find((p) => p.id === targetId) || list[0] || null;

        setSelectedId(found ? found.id : null);
        setActivePost(found ? structuredClone(found) : null);
        setRevisionNote(found?.reviewerNote || "");
      } finally {
        setLoading(false);
      }
    },
    [initialSelectedId, selectedId]
  );

  useEffect(() => {
    loadData(initialSelectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectPost = (post: PostRecord) => {
    setSelectedId(post.id);
    setActivePost(structuredClone(post));
    setRevisionNote(post.reviewerNote || "");
    setNotice(null);
  };

  const syncUpdatedPost = (updated: PostRecord) => {
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setActivePost(structuredClone(updated));
    setRevisionNote(updated.reviewerNote || "");
    window.dispatchEvent(new Event("target-posts-updated"));
  };

  const handlePatchPost = async (
    overrides: Partial<PostRecord> = {},
    successText?: string
  ) => {
    if (!activePost) return null;
    setBusyAction("save");
    setNotice(null);

    try {
      const payload = {
        title: activePost.title,
        locationName: activePost.locationName,
        locationLat: activePost.locationLat,
        locationLng: activePost.locationLng,
        targetPlatforms: activePost.targetPlatforms,
        variants: activePost.variants,
        status: activePost.status,
        reviewerNote: activePost.reviewerNote,
        ...overrides,
      };

      const res = await fetch(`/api/posts/${activePost.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Güncelleme başarısız oldu.");
      }

      syncUpdatedPost(data.post);
      if (successText) {
        setNotice({ type: "success", text: successText });
      }
      return data.post as PostRecord;
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Kayıt hatası.",
      });
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleRequestRevision = async () => {
    if (!activePost) return;
    if (!revisionNote.trim()) {
      setNotice({
        type: "error",
        text: "Revize istemek için lütfen kısaca revize notunuzu yazın.",
      });
      return;
    }

    await handlePatchPost(
      {
        status: "revision_requested",
        reviewerNote: revisionNote.trim(),
      },
      "Paylaşım için revize talebi kaydedildi."
    );
  };

  const handleAiRevision = async (demoFallback = false) => {
    if (!activePost) return;
    if (!revisionNote.trim()) {
      setNotice({
        type: "error",
        text: "Gemini'nin revize uygulayabilmesi için düzeltme talimatı yazın.",
      });
      return;
    }

    setBusyAction("ai-revise");
    setNotice(null);

    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postTypeId: activePost.postTypeId,
          answers: activePost.answers,
          photos: activePost.photos,
          locationName: activePost.locationName,
          authorNote: activePost.authorNote,
          revisionInstruction: revisionNote.trim(),
          currentVariants: activePost.variants,
          demoMode: demoFallback || !geminiConfigured,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "AI revizesi uygulanamadı.");
      }

      const nextPost: PostRecord = {
        ...activePost,
        variants: data.variants,
        reviewerNote: revisionNote.trim(),
      };
      setActivePost(nextPost);
      setNotice({
        type: "success",
        text: data.isDemo
          ? "Revize notunuza göre taslak metinler güncellendi. Kaydedebilir veya onaylayabilirsiniz."
          : "Gemini revize talimatınızı üç platform metnine de uyguladı.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "AI revize hatası.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleApproveAndPublish = async () => {
    if (!activePost) return;
    publishDialogRef.current?.close();
    setBusyAction("publish");
    setNotice(null);

    try {
      // Save latest edits & mark approved first
      const saved = await handlePatchPost({
        status: "approved",
        reviewerNote: revisionNote.trim() || null,
      });
      if (!saved) return;

      const res = await fetch(`/api/posts/${saved.id}/publish`, {
        method: "POST",
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Paylaşım gönderilemedi.");
      }

      syncUpdatedPost(data.post);
      setNotice({
        type: data.allSucceeded ? "success" : "error",
        text: data.allSucceeded
          ? "Paylaşım seçili sosyal medya hesaplarına başarıyla iletildi."
          : "Bazı platformlara gönderim sırasında hata oluştu; aşağıdaki sonuçları kontrol edin.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Yayınlama sırasında hata oluştu.",
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeletePost = async () => {
    if (!activePost) return;
    deleteDialogRef.current?.close();
    setBusyAction("delete");
    try {
      const res = await fetch(`/api/posts/${activePost.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const remaining = posts.filter((p) => p.id !== activePost.id);
        setPosts(remaining);
        const next = remaining[0] || null;
        setSelectedId(next ? next.id : null);
        setActivePost(next ? structuredClone(next) : null);
        window.dispatchEvent(new Event("target-posts-updated"));
      }
    } finally {
      setBusyAction(null);
    }
  };

  const filteredPosts =
    statusFilter === "all"
      ? posts
      : posts.filter((p) => p.status === statusFilter);

  const toggleTargetPlatform = (platform: SocialPlatform) => {
    if (!activePost) return;
    const current = activePost.targetPlatforms;
    const next = current.includes(platform)
      ? current.length > 1
        ? current.filter((p) => p !== platform)
        : current
      : [...current, platform];
    setActivePost({ ...activePost, targetPlatforms: next });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2 border-b border-zinc-200/80">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900">
            Onay &amp; Paylaşım Merkezi
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Oluşturulan paylaşımları inceleyin, revize isteyin veya onaylayarak
            bağlı hesaplarda yayınlayın.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-lg bg-zinc-900 text-white text-xs sm:text-sm font-medium hover:bg-zinc-800 transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Yeni Paylaşım</span>
        </Link>
      </div>

      {/* Status Filter Bar */}
      <search aria-label="Paylaşım durumu filtresi">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {FILTER_OPTIONS.map((opt) => {
            const count =
              opt.id === "all"
                ? posts.length
                : posts.filter((p) => p.status === opt.id).length;
            const active = statusFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap border transition-colors ${
                  active
                    ? "border-zinc-900 bg-zinc-900 text-white"
                    : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-900"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[11px] ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-zinc-100 text-zinc-600"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </search>

      {loading ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-zinc-500">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Paylaşımlar yükleniyor…</span>
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 bg-white p-12 text-center space-y-3">
          <p className="text-sm font-medium text-zinc-800">
            Henüz oluşturulmuş bir paylaşım bulunmuyor.
          </p>
          <p className="text-xs text-zinc-500">
            İlk kurumsal paylaşım taslağınızı oluşturarak onay akışını
            başlatabilirsiniz.
          </p>
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Yeni Paylaşım Oluştur</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left List */}
          <aside
            aria-label="Paylaşım listesi"
            className="lg:col-span-4 space-y-2"
          >
            {filteredPosts.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-white p-6 text-center text-xs text-zinc-500">
                Bu filtrede paylaşım bulunamadı.
              </div>
            ) : (
              filteredPosts.map((item) => {
                const isSelected = activePost?.id === item.id;
                const statusMeta = STATUS_META[item.status];
                const typeName =
                  postTypes[item.postTypeId]?.name || item.postTypeId;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectPost(item)}
                    className={`w-full text-left rounded-xl border p-3.5 transition-all flex items-start gap-3 ${
                      isSelected
                        ? "border-zinc-900 bg-white shadow-xs ring-1 ring-zinc-900"
                        : "border-zinc-200 bg-white hover:border-zinc-300"
                    }`}
                  >
                    {item.photos[0] && (
                      <img
                        src={item.photos[0].url}
                        alt=""
                        width={56}
                        height={56}
                        loading="lazy"
                        className="w-12 h-12 rounded-lg object-cover border border-zinc-200 shrink-0 bg-zinc-100"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-zinc-400 truncate">
                          {typeName}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${statusMeta.badgeClass}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${statusMeta.dotClass}`}
                            aria-hidden="true"
                          />
                          <span>{statusMeta.label}</span>
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm font-semibold text-zinc-900 line-clamp-2">
                        {item.title}
                      </p>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                        <div className="flex items-center gap-1">
                          {item.targetPlatforms.map((pl) => (
                            <span
                              key={pl}
                              className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 font-medium text-[10px]"
                            >
                              {PLATFORM_META[pl].shortLabel}
                            </span>
                          ))}
                        </div>
                        <span>
                          {new Date(item.updatedAt).toLocaleDateString(
                            "tr-TR",
                            {
                              day: "numeric",
                              month: "short",
                            }
                          )}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </aside>

          {/* Right Review & Approval Workspace */}
          {activePost && (
            <section
              aria-label="Paylaşım inceleme ve onay alanı"
              className="lg:col-span-8 space-y-4"
            >
              {notice && (
                <div
                  role="status"
                  aria-live="polite"
                  className={`rounded-xl border px-4 py-3 text-sm ${
                    notice.type === "error"
                      ? "border-red-200 bg-red-50 text-red-800"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {notice.text}
                </div>
              )}

              {/* Post Header & Metadata Card */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-[220px]">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${STATUS_META[activePost.status].badgeClass}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${STATUS_META[activePost.status].dotClass}`}
                          aria-hidden="true"
                        />
                        <span>{STATUS_META[activePost.status].label}</span>
                      </span>
                      <span className="text-xs text-zinc-400">
                        {postTypes[activePost.postTypeId]?.name ||
                          activePost.postTypeId}
                      </span>
                    </div>

                    <label
                      htmlFor={`${baseId}-detail-title`}
                      className="sr-only"
                    >
                      Paylaşım başlığı
                    </label>
                    <input
                      id={`${baseId}-detail-title`}
                      type="text"
                      value={activePost.title}
                      onChange={(e) =>
                        setActivePost({ ...activePost, title: e.target.value })
                      }
                      className="w-full text-base sm:text-lg font-semibold text-zinc-900 bg-transparent border-b border-transparent hover:border-zinc-200 focus:border-zinc-900 py-0.5"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        handlePatchPost({}, "Değişiklikler kaydedildi.")
                      }
                      className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700"
                    >
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Kaydet</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => deleteDialogRef.current?.showModal()}
                      aria-label="Paylaşımı sil"
                      className="inline-flex items-center justify-center min-h-9 w-9 rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 hover:border-red-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {activePost.authorNote && (
                  <p className="text-xs text-zinc-600 bg-zinc-50 rounded-lg px-3 py-2 border border-zinc-100">
                    <strong className="font-medium text-zinc-800">
                      Yetkili Notu:
                    </strong>{" "}
                    {activePost.authorNote}
                  </p>
                )}

                {activePost.reviewerNote &&
                  activePost.status === "revision_requested" && (
                    <div className="rounded-lg border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-900 flex items-start gap-2">
                      <MessageSquareWarning
                        className="w-4 h-4 text-orange-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-semibold">Yönetici Revize Talebi</p>
                        <p className="mt-0.5">{activePost.reviewerNote}</p>
                      </div>
                    </div>
                  )}

                {/* Collapsible Officer Answers (Noise reduction) */}
                {activePost.answers.some((a) => a.value.trim()) && (
                  <details className="rounded-lg border border-zinc-200/80 bg-zinc-50/50 px-3.5 py-2.5 text-xs">
                    <summary className="cursor-pointer font-medium text-zinc-700 select-none">
                      Yetkilinin Girdiği Soru Yanıtlarını Gör
                    </summary>
                    <dl className="mt-3 space-y-2 pt-2 border-t border-zinc-200/60">
                      {activePost.answers
                        .filter((a) => a.value.trim())
                        .map((ans) => (
                          <div key={ans.questionId}>
                            <dt className="font-medium text-zinc-600">
                              {ans.label}
                            </dt>
                            <dd className="text-zinc-900 mt-0.5">
                              {ans.value}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  </details>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <LocationPicker
                    locationName={activePost.locationName}
                    onChange={(loc) =>
                      setActivePost({
                        ...activePost,
                        locationName: loc.name,
                        locationLat: loc.lat,
                        locationLng: loc.lng,
                      })
                    }
                  />

                  <fieldset>
                    <legend className="text-xs font-medium text-zinc-700 mb-2">
                      Yayınlanacak Hesaplar
                    </legend>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        ["linkedin", "instagram", "x"] as SocialPlatform[]
                      ).map((pl) => {
                        const checked =
                          activePost.targetPlatforms.includes(pl);
                        return (
                          <label
                            key={pl}
                            className={`cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                              checked
                                ? "border-zinc-900 bg-zinc-900 text-white"
                                : "border-zinc-200 bg-white text-zinc-600"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTargetPlatform(pl)}
                              className="sr-only"
                            />
                            <span>{PLATFORM_META[pl].label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                </div>
              </div>

              {/* Platform Variants Editor */}
              <PlatformVariantEditor
                variants={activePost.variants}
                targetPlatforms={activePost.targetPlatforms}
                onChange={(variants) =>
                  setActivePost({ ...activePost, variants })
                }
                photos={activePost.photos}
                locationName={activePost.locationName}
              />

              {/* Delivery Results (when published or failed) */}
              {Object.keys(activePost.publishResults || {}).length > 0 && (
                <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Platform Yayınlama Durumu
                  </h2>
                  <ul className="divide-y divide-zinc-100">
                    {(
                      Object.entries(activePost.publishResults) as Array<
                        [
                          SocialPlatform,
                          NonNullable<
                            PostRecord["publishResults"][SocialPlatform]
                          >,
                        ]
                      >
                    ).map(([platform, res]) => (
                      <li
                        key={platform}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          {res.status === "failed" ? (
                            <AlertCircle
                              className="w-4 h-4 text-red-600 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <CheckCircle2
                              className="w-4 h-4 text-emerald-600 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span className="font-semibold text-zinc-900">
                            {PLATFORM_META[platform].label}
                          </span>
                          <span className="text-zinc-500">{res.message}</span>
                        </div>
                        {res.externalUrl && (
                          <a
                            href={res.externalUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-zinc-700 hover:text-zinc-900 underline"
                          >
                            <span>Paylaşımı Gör</span>
                            <ExternalLink
                              className="w-3 h-3"
                              aria-hidden="true"
                            />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Manager Approval & Revision Decision Card */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5 space-y-4">
                <h2 className="text-sm font-semibold text-zinc-900">
                  Yönetici Onay ve Revize İşlemleri
                </h2>

                <div className="space-y-2">
                  <label
                    htmlFor={`${baseId}-revision-note`}
                    className="block text-xs font-medium text-zinc-700"
                  >
                    Revize Notu / Gemini Düzenleme Talimatı
                  </label>
                  <textarea
                    id={`${baseId}-revision-note`}
                    rows={2}
                    value={revisionNote}
                    onChange={(e) => setRevisionNote(e.target.value)}
                    placeholder="Örn: Rektörlüğümüzün katkılarını vurgulayalım ve ifadeyi biraz daha kısa tutalım..."
                    className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-900 resize-y"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleRequestRevision}
                      className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-lg border border-orange-200 bg-orange-50 hover:bg-orange-100 text-xs font-medium text-orange-800 transition-colors"
                    >
                      <MessageSquareWarning
                        className="w-3.5 h-3.5"
                        aria-hidden="true"
                      />
                      <span>Revize İste Olarak İşaretle</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleAiRevision(false)}
                      className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-800 transition-colors"
                    >
                      {busyAction === "ai-revise" ? (
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Notu Metinlere Otomatik Uygula</span>
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2">
                    {(activePost.status === "draft" ||
                      activePost.status === "revision_requested") && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          handlePatchPost(
                            { status: "pending_approval" },
                            "Paylaşım tekrar yönetici onayına sunuldu."
                          )
                        }
                        className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Onaya Sun</span>
                      </button>
                    )}

                    {activePost.status !== "approved" &&
                      activePost.status !== "published" && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            handlePatchPost(
                              { status: "approved" },
                              "Paylaşım yönetici tarafından onaylandı. İstediğiniz an yayınlayabilirsiniz."
                            )
                          }
                          className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-medium text-blue-800"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Sadece Onayla</span>
                        </button>
                      )}
                  </div>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => publishDialogRef.current?.showModal()}
                    className="inline-flex items-center justify-center gap-2 min-h-10 px-5 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 text-xs sm:text-sm font-medium text-white transition-colors"
                  >
                    {busyAction === "publish" ? (
                      <>
                        <Loader2
                          className="w-4 h-4 animate-spin"
                          aria-hidden="true"
                        />
                        <span>Paylaşılıyor…</span>
                      </>
                    ) : (
                      <>
                        <Rocket className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {activePost.status === "approved"
                            ? "Şimdi Paylaş"
                            : "Onayla ve Şimdi Paylaş"}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Native Publish Confirmation Dialog */}
      <dialog
        ref={publishDialogRef}
        aria-labelledby={`${baseId}-pub-dialog-title`}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-xl"
      >
        <h1
          id={`${baseId}-pub-dialog-title`}
          className="text-base font-semibold text-zinc-900"
        >
          Paylaşımı Yayınla
        </h1>
        {activePost && (
          <div className="mt-2 space-y-3 text-xs text-zinc-600">
            <p>
              <strong className="text-zinc-900">{activePost.title}</strong>{" "}
              başlıklı paylaşım onaylanarak seçili hesaplara gönderilecek:
            </p>
            <ul className="space-y-1.5 rounded-lg bg-zinc-50 border border-zinc-200/80 p-3">
              {activePost.targetPlatforms.map((pl) => (
                <li
                  key={pl}
                  className="flex items-center justify-between font-medium text-zinc-800"
                >
                  <span>{PLATFORM_META[pl].label}</span>
                  <span className="text-zinc-400">
                    {activePost.variants[pl].text.length} kr ·{" "}
                    {activePost.variants[pl].hashtags.length} etiket
                  </span>
                </li>
              ))}
            </ul>
            {activePost.locationName && (
              <p className="flex items-center gap-1 text-zinc-500">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Konum: {activePost.locationName}</span>
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 mt-5 pt-3 border-t border-zinc-100">
          <button
            type="button"
            autoFocus
            onClick={() => publishDialogRef.current?.close()}
            className="min-h-9 px-3.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={handleApproveAndPublish}
            className="min-h-9 px-4 rounded-lg bg-zinc-900 text-white text-xs font-medium hover:bg-zinc-800"
          >
            Onayla ve Paylaş
          </button>
        </div>
      </dialog>

      {/* Native Delete Confirmation Dialog */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby={`${baseId}-del-dialog-title`}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-xl"
      >
        <h1
          id={`${baseId}-del-dialog-title`}
          className="text-base font-semibold text-zinc-900"
        >
          Paylaşımı Sil
        </h1>
        <p className="mt-2 text-xs text-zinc-600">
          Bu paylaşım kaydı kalıcı olarak silinecek. Devam etmek istiyor
          musunuz?
        </p>
        <div className="flex items-center justify-end gap-2 mt-5 pt-3 border-t border-zinc-100">
          <button
            type="button"
            autoFocus
            onClick={() => deleteDialogRef.current?.close()}
            className="min-h-9 px-3.5 rounded-lg border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={handleDeletePost}
            className="min-h-9 px-4 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
          >
            Sil
          </button>
        </div>
      </dialog>
    </div>
  );
}
