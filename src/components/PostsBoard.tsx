"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Crop,
  ExternalLink,
  Globe,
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
import { CustomSelect } from "@/components/CustomSelect";
import { ImageCropModal } from "@/components/ImageCropModal";
import { renderStoryCardFromPhoto } from "@/lib/brand-studio";
import {
  getMediaComplianceWarnings,
  getPhotoThumbnailDisplay,
} from "@/lib/image-tools";
import {
  getServiceMeta,
  normalizeServiceKey,
  STATUS_META,
  type BufferChannelRecord,
  type BufferShareMode,
  type PostRecord,
  type PostStatus,
  type PostTypeItem,
  type UploadedPhoto,
} from "@/lib/types";

const FILTER_OPTIONS: Array<{ id: "all" | PostStatus; label: string }> = [
  { id: "all", label: "Tümü" },
  { id: "pending_approval", label: "Onay Bekliyor" },
  { id: "revision_requested", label: "Revize İstendi" },
  { id: "approved", label: "Onaylandı" },
  { id: "published", label: "Paylaşıldı" },
  { id: "draft", label: "Taslak" },
];

const PUBLISH_MODE_OPTIONS = [
  {
    value: "shareNow",
    label: "Hemen Paylaş",
    description: "Bağlı hesaplarda anında yayınlanır",
    badge: "Canlı",
  },
  {
    value: "addToQueue",
    label: "Yayın Kuyruğuna Ekle",
    description: "Takvimdeki sıradaki uygun saate eklenir",
  },
  {
    value: "saveToDraft",
    label: "Taslak Olarak Gönder",
    description: "Doğrudan yayınlanmaz, taslak olarak iletilir",
  },
];

export function PostsBoard() {
  const searchParams = useSearchParams();
  const initialSelectedId = searchParams.get("selected");
  const baseId = useId();
  const publishDialogRef = useRef<HTMLDialogElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);

  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [postTypes, setPostTypes] = useState<Record<string, PostTypeItem>>({});
  const [channels, setChannels] = useState<BufferChannelRecord[]>([]);
  const [shareMode, setShareMode] = useState<BufferShareMode>("shareNow");

  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | PostStatus>("all");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId
  );

  // Active editor state for selected post
  const [activePost, setActivePost] = useState<PostRecord | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [includeEnglish, setIncludeEnglish] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);
  const [editingPhoto, setEditingPhoto] = useState<{
    photo: UploadedPhoto;
    service?: string;
  } | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const normalizePostTargets = (
    post: PostRecord,
    liveChannels: BufferChannelRecord[]
  ): PostRecord => {
    if (liveChannels.length === 0) return post;
    const mapped = new Set<string>();
    for (const target of post.targetPlatforms) {
      if (liveChannels.some((c) => c.id === target)) {
        mapped.add(target);
      } else {
        const svc = normalizeServiceKey(target);
        for (const ch of liveChannels) {
          if (normalizeServiceKey(ch.service) === svc) {
            mapped.add(ch.id);
          }
        }
      }
    }
    if (mapped.size === 0) {
      for (const ch of liveChannels.filter((c) => c.enabled)) {
        mapped.add(ch.id);
      }
    }
    return {
      ...post,
      targetPlatforms: Array.from(mapped),
    };
  };

  const loadData = useCallback(
    async (preferredId?: string | null) => {
      setLoading(true);
      try {
        const [postsRes, typesRes, settingsRes] = await Promise.all([
          fetch("/api/posts").then((r) => r.json()),
          fetch("/api/post-types").then((r) => r.json()),
          fetch("/api/settings").then((r) => r.json()),
        ]);

        const liveChannels: BufferChannelRecord[] = Array.isArray(
          settingsRes?.buffer?.channels
        )
          ? settingsRes.buffer.channels
          : [];
        setChannels(liveChannels);

        if (settingsRes?.buffer?.defaultShareMode) {
          setShareMode(settingsRes.buffer.defaultShareMode);
        }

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
        const found = list.find((p) => p.id === targetId) || list[0] || null;

        setSelectedId(found ? found.id : null);
        setActivePost(
          found
            ? normalizePostTargets(structuredClone(found), liveChannels)
            : null
        );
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
    setActivePost(normalizePostTargets(structuredClone(post), channels));
    setRevisionNote(post.reviewerNote || "");
    setNotice(null);
  };

  const syncUpdatedPost = (updated: PostRecord) => {
    setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    setActivePost(normalizePostTargets(structuredClone(updated), channels));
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
        photos: activePost.photos,
        mediaOptions: activePost.mediaOptions ?? null,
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
        text: "Revize uygulanabilmesi için lütfen düzeltme notunuzu yazın.",
      });
      return;
    }

    setBusyAction("ai-revise");
    setNotice(null);

    const activeServices = Array.from(
      new Set([
        ...channels.map((c) => normalizeServiceKey(c.service)),
        ...Object.keys(activePost.variants).map(normalizeServiceKey),
      ])
    );

    try {
      const res = await fetch("/api/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          postTypeId: activePost.postTypeId,
          answers: activePost.answers,
          photos: activePost.photos,
          services: activeServices,
          locationName: activePost.locationName,
          authorNote: activePost.authorNote,
          revisionInstruction: revisionNote.trim(),
          currentVariants: activePost.variants,
          includeEnglish,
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
          : "Revize notunuz tüm platform metinlerine uygulandı.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Revize hatası.",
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
      let nextPhotos = activePost.photos;
      const mOpts = activePost.mediaOptions;
      const needsStoryCard =
        Boolean(mOpts?.alsoShareStory) ||
        mOpts?.instagramFormat === "story" ||
        mOpts?.facebookFormat === "story";
      const hasVideo = nextPhotos.some((p) => p.mediaType === "video");
      const firstImage = nextPhotos.find((p) => p.mediaType !== "video");

      if (needsStoryCard && !hasVideo && firstImage && !firstImage.storyCrop) {
        const storyCrop = await renderStoryCardFromPhoto(firstImage, {
          headline: activePost.title,
          subline: activePost.locationName,
        });
        nextPhotos = nextPhotos.map((p) =>
          p.id === firstImage.id ? { ...p, storyCrop } : p
        );
      }

      const saved = await handlePatchPost({
        status: "approved",
        photos: nextPhotos,
        reviewerNote: revisionNote.trim() || null,
      });
      if (!saved) return;

      const res = await fetch(`/api/posts/${saved.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shareMode }),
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
          : "Bazı kanallara gönderim sırasında dikkat edilmesi gereken bir durum oluştu; aşağıdaki sonuçları inceleyin.",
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
        setActivePost(
          next ? normalizePostTargets(structuredClone(next), channels) : null
        );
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

  const toggleTargetChannel = (channelId: string) => {
    if (!activePost) return;
    const current = activePost.targetPlatforms;
    const next = current.includes(channelId)
      ? current.length > 1
        ? current.filter((id) => id !== channelId)
        : current
      : [...current, channelId];
    setActivePost({ ...activePost, targetPlatforms: next });
  };

  const resolveBadgesForPost = (item: PostRecord) => {
    const badges: Array<{ key: string; shortLabel: string; badgeBg: string }> =
      [];
    const seen = new Set<string>();

    for (const target of item.targetPlatforms) {
      const ch = channels.find((c) => c.id === target);
      const svc = ch
        ? normalizeServiceKey(ch.service)
        : normalizeServiceKey(target);
      if (seen.has(`${target}-${svc}`)) continue;
      seen.add(`${target}-${svc}`);
      const meta = getServiceMeta(svc);
      badges.push({
        key: `${target}-${svc}`,
        shortLabel: meta.shortLabel,
        badgeBg: meta.badgeBg,
      });
    }
    return badges;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2 border-b border-slate-200/80">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Onay &amp; Paylaşım Merkezi
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Oluşturulan paylaşımları inceleyin, revize isteyin veya onaylayarak
            bağlı hesaplarda yayınlayın.
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl bg-[#14284B] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3664] transition-colors shadow-2xs self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Yeni Paylaşım</span>
        </Link>
      </div>

      {/* Status Filter Bar */}
      <search aria-label="Paylaşım durumu filtresi">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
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
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                  active
                    ? "border-[#14284B] bg-[#14284B] text-white shadow-2xs"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[11px] ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-600"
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
        <div className="rounded-2xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          <span>Paylaşımlar yükleniyor…</span>
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center space-y-3 shadow-2xs">
          <p className="text-sm font-medium text-slate-800">
            Henüz oluşturulmuş bir paylaşım bulunmuyor.
          </p>
          <p className="text-xs text-slate-500">
            İlk kurumsal paylaşım taslağınızı oluşturarak onay akışını
            başlatabilirsiniz.
          </p>
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#14284B] text-white text-xs font-medium"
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
            className="lg:col-span-4 space-y-2.5"
          >
            {filteredPosts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                Bu filtrede paylaşım bulunamadı.
              </div>
            ) : (
              filteredPosts.map((item) => {
                const isSelected = activePost?.id === item.id;
                const statusMeta = STATUS_META[item.status];
                const typeName =
                  postTypes[item.postTypeId]?.name || item.postTypeId;
                const badges = resolveBadgesForPost(item);

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectPost(item)}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-all flex items-start gap-3 cursor-pointer ${
                      isSelected
                        ? "border-[#14284B] bg-white shadow-sm ring-1 ring-[#14284B]"
                        : "border-slate-200/90 bg-white hover:border-slate-300 shadow-2xs"
                    }`}
                  >
                    {item.photos[0] && (
                      <img
                        src={item.photos[0].url}
                        alt=""
                        width={56}
                        height={56}
                        loading="lazy"
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-400 truncate">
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

                      <p className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2">
                        {item.title}
                      </p>

                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <div className="flex items-center gap-1">
                          {badges.map((b) => (
                            <span
                              key={b.key}
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${b.badgeBg}`}
                            >
                              {b.shortLabel}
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
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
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
                      <span className="text-xs text-slate-400">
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
                      className="w-full text-base sm:text-lg font-semibold text-slate-900 bg-transparent border-b border-transparent hover:border-slate-200 focus:border-[#14284B] py-0.5"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() =>
                        handlePatchPost({}, "Değişiklikler kaydedildi.")
                      }
                      className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Kaydet</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => deleteDialogRef.current?.showModal()}
                      aria-label="Paylaşımı sil"
                      className="inline-flex items-center justify-center min-h-9 w-9 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {activePost.authorNote && (
                  <p className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-100">
                    <strong className="font-medium text-slate-800">
                      Yetkili Notu:
                    </strong>{" "}
                    {activePost.authorNote}
                  </p>
                )}

                {activePost.reviewerNote &&
                  activePost.status === "revision_requested" && (
                    <div className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-900 flex items-start gap-2">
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

                {activePost.answers.some((a) => a.value.trim()) && (
                  <details className="rounded-xl border border-slate-200/80 bg-slate-50/50 px-3.5 py-2.5 text-xs">
                    <summary className="cursor-pointer font-medium text-slate-700 select-none">
                      Yetkilinin Girdiği Soru Yanıtlarını Gör
                    </summary>
                    <dl className="mt-3 space-y-2 pt-2 border-t border-slate-200/60">
                      {activePost.answers
                        .filter((a) => a.value.trim())
                        .map((ans) => (
                          <div key={ans.questionId}>
                            <dt className="font-medium text-slate-500">
                              {ans.label}
                            </dt>
                            <dd className="text-slate-900 mt-0.5">
                              {ans.value}
                            </dd>
                          </div>
                        ))}
                    </dl>
                  </details>
                )}

                <div className="space-y-4 pt-1">
                  {activePost.photos.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-700">
                        Yüklenen Fotoğraflar ({activePost.photos.length})
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {activePost.photos.map((photo) => {
                          const q = photo.quality;
                          const isVideo = photo.mediaType === "video";
                          const thumb = getPhotoThumbnailDisplay(photo);
                          return (
                            <div
                              key={photo.id}
                              className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex flex-col"
                            >
                              <div className="relative aspect-4/3 bg-slate-900">
                                {isVideo ? (
                                  <video
                                    src={photo.url}
                                    poster={photo.thumbnailUrl}
                                    muted
                                    playsInline
                                    controls
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <img
                                    src={thumb.url}
                                    alt={photo.originalName}
                                    width={220}
                                    height={165}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                                {isVideo ? (
                                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[#7D2AE8] text-white pointer-events-none">
                                    Video{photo.durationSec ? ` · ${photo.durationSec}sn` : ""}
                                  </span>
                                ) : thumb.hasBrandFrame ? (
                                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-[#14284B] text-white">
                                    TARGET Çerçeveli
                                  </span>
                                ) : (
                                  q && (
                                    <span
                                      className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                                        q.status === "poor"
                                          ? "bg-red-600 text-white"
                                          : q.status === "warning"
                                            ? "bg-amber-500 text-white"
                                            : "bg-emerald-600 text-white"
                                      }`}
                                    >
                                      {q.status === "poor"
                                        ? "Kalite Düşük"
                                        : q.status === "warning"
                                          ? "Ayar Önerilir"
                                          : "Uygun"}
                                    </span>
                                  )
                                )}
                              </div>
                              <div className="bg-white px-2.5 py-1.5 border-t border-slate-200 flex items-center justify-between gap-1">
                                <span className="text-[11px] text-slate-500 truncate">
                                  {photo.width && photo.height
                                    ? `${photo.width}×${photo.height}`
                                    : photo.originalName}
                                </span>
                                {isVideo ? (
                                  <span className="text-[10px] font-semibold text-violet-700 shrink-0">
                                    Reels / Shorts
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setEditingPhoto({ photo })}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#14284B] hover:underline shrink-0 cursor-pointer"
                                  >
                                    <Crop className="w-3 h-3" aria-hidden="true" />
                                    <span>Kırp / Ayarla</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {activePost.photos.some(
                        (p) =>
                          p.mediaType !== "video" &&
                          p.quality &&
                          (p.quality.status === "poor" ||
                            p.quality.status === "warning")
                      ) && (
                        <div className="space-y-1.5">
                          {activePost.photos
                            .filter(
                              (p) =>
                                p.mediaType !== "video" &&
                                p.quality &&
                                (p.quality.status === "poor" ||
                                  p.quality.status === "warning")
                            )
                            .map((p) => (
                              <div
                                key={`mgr-warn-${p.id}`}
                                className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
                                  p.quality?.status === "poor"
                                    ? "border-red-200 bg-red-50 text-red-900"
                                    : "border-amber-200 bg-amber-50 text-amber-900"
                                }`}
                              >
                                <AlertTriangle
                                  className="w-4 h-4 shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                                <div>
                                  <span className="font-semibold">
                                    {p.originalName}:
                                  </span>{" "}
                                  {p.quality?.issues.join(" ")}
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  )}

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
                    <legend className="text-xs font-medium text-slate-700 mb-2">
                      Paylaşılacak Hesaplar
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {channels.map((ch) => {
                        const checked = activePost.targetPlatforms.includes(
                          ch.id
                        );
                        const meta = getServiceMeta(ch.service);
                        return (
                          <label
                            key={ch.id}
                            className={`cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-all ${
                              checked
                                ? "border-[#14284B] bg-[#14284B] text-white shadow-2xs"
                                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTargetChannel(ch.id)}
                              className="sr-only"
                            />
                            {ch.avatar ? (
                              <img
                                src={ch.avatar}
                                alt=""
                                width={20}
                                height={20}
                                className="w-5 h-5 rounded-full object-cover bg-white"
                              />
                            ) : (
                              <span
                                className={`px-1 py-0.5 rounded text-[9px] font-bold ${meta.badgeBg}`}
                              >
                                {meta.shortLabel}
                              </span>
                            )}
                            <span>{ch.displayName}</span>
                            <span
                              className={`text-[10px] ${
                                checked ? "text-slate-300" : "text-slate-400"
                              }`}
                            >
                              ({meta.shortLabel})
                            </span>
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
                channels={channels}
                selectedChannelIds={activePost.targetPlatforms}
                onChange={(variants) =>
                  setActivePost({ ...activePost, variants })
                }
                photos={activePost.photos}
                locationName={activePost.locationName}
                onEditPhoto={(photo, service) =>
                  setEditingPhoto({ photo, service })
                }
              />

              {/* Delivery Results */}
              {Object.keys(activePost.publishResults || {}).length > 0 && (
                <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs space-y-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Yayınlama Sonuçları
                  </h2>
                  <ul className="divide-y divide-slate-100">
                    {Object.entries(activePost.publishResults).map(
                      ([key, res]) => {
                        const ch = channels.find((c) => c.id === key);
                        const label =
                          res.channelName ||
                          (ch
                            ? `${ch.displayName} (${getServiceMeta(ch.service).label})`
                            : getServiceMeta(key).label);

                        return (
                          <li
                            key={key}
                            className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-start gap-2 max-w-xl">
                              {res.status === "failed" ? (
                                <AlertCircle
                                  className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                              ) : (
                                <CheckCircle2
                                  className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                                  aria-hidden="true"
                                />
                              )}
                              <div>
                                <span className="font-semibold text-slate-900">
                                  {label}
                                </span>
                                <p className="text-slate-500 mt-0.5">
                                  {res.message}
                                </p>
                              </div>
                            </div>
                            {res.externalUrl && (
                              <a
                                href={res.externalUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[#14284B] hover:underline font-medium"
                              >
                                <span>Sayfayı Aç</span>
                                <ExternalLink
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                              </a>
                            )}
                          </li>
                        );
                      }
                    )}
                  </ul>

            {(() => {
              const targetServices = Array.from(
                new Set(
                  activePost.targetPlatforms.map((tid) => {
                    const ch = channels.find((c) => c.id === tid);
                    return ch
                      ? normalizeServiceKey(ch.service)
                      : normalizeServiceKey(tid);
                  })
                )
              );
              const dialogWarnings = getMediaComplianceWarnings({
                photos: activePost.photos,
                mediaOptions: activePost.mediaOptions,
                activeServices: targetServices,
              });
              if (dialogWarnings.length === 0) return null;
              return (
                <div className="space-y-1.5">
                  {dialogWarnings.map((w) => (
                    <div
                      key={`dlg-${w.id}`}
                      className={`rounded-xl border px-3 py-2 text-[11px] flex items-start gap-2 ${
                        w.severity === "error"
                          ? "border-red-200 bg-red-50 text-red-900"
                          : "border-amber-200 bg-amber-50 text-amber-900"
                      }`}
                    >
                      <AlertCircle
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          w.severity === "error"
                            ? "text-red-600"
                            : "text-amber-600"
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-semibold">{w.title}</p>
                        <p className="opacity-90">{w.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
                </div>
              )}

              {/* Manager Approval & Revision Decision Card */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Yönetici Onay ve Revize İşlemleri
                </h2>

                {activePost.photos.length > 0 && (() => {
                  const hasVideo = activePost.photos.some(
                    (p) => p.mediaType === "video"
                  );
                  const mOpts = activePost.mediaOptions || {};
                  const igFmt = mOpts.instagramFormat || (hasVideo ? "reel" : "post");
                  const alsoStory = Boolean(mOpts.alsoShareStory);
                  const photoMode: "post" | "both" | "story" =
                    igFmt === "story" ? "story" : alsoStory ? "both" : "post";

                  return (
                    <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 space-y-2">
                      <span className="block text-xs font-medium text-slate-700">
                        {hasVideo
                          ? "Video Yayın Formatı (IG / FB / Shorts)"
                          : "Instagram & Facebook Yayın Formatı"}
                      </span>
                      {hasVideo ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {(
                            [
                              { id: "reel", label: "Reels (IG & FB)" },
                              { id: "post", label: "Standart Video" },
                              { id: "story", label: "Sadece Story" },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setActivePost({
                                  ...activePost,
                                  mediaOptions: {
                                    ...mOpts,
                                    instagramFormat: opt.id,
                                    facebookFormat: opt.id,
                                  },
                                })
                              }
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                                igFmt === opt.id
                                  ? "border-[#14284B] bg-[#14284B] text-white"
                                  : "border-slate-200 bg-white text-slate-700"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 ml-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={alsoStory}
                              onChange={(e) =>
                                setActivePost({
                                  ...activePost,
                                  mediaOptions: {
                                    ...mOpts,
                                    alsoShareStory: e.target.checked,
                                  },
                                })
                              }
                              className="accent-[#14284B] w-3.5 h-3.5 rounded cursor-pointer"
                            />
                            <span>Story&apos;ye de ekle</span>
                          </label>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: "post", label: "Sadece Gönderi" },
                              { id: "both", label: "Gönderi + Story" },
                              { id: "story", label: "Sadece Story" },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                setActivePost({
                                  ...activePost,
                                  mediaOptions: {
                                    ...mOpts,
                                    instagramFormat:
                                      opt.id === "story" ? "story" : "post",
                                    facebookFormat:
                                      opt.id === "story" ? "story" : "post",
                                    alsoShareStory: opt.id === "both",
                                  },
                                })
                              }
                              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                                photoMode === opt.id
                                  ? "border-[#14284B] bg-[#14284B] text-white"
                                  : "border-slate-200 bg-white text-slate-700"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                      {(() => {
                        const targetServices = Array.from(
                          new Set(
                            activePost.targetPlatforms.map((tid) => {
                              const ch = channels.find((c) => c.id === tid);
                              return ch
                                ? normalizeServiceKey(ch.service)
                                : normalizeServiceKey(tid);
                            })
                          )
                        );
                        const compliance = getMediaComplianceWarnings({
                          photos: activePost.photos,
                          mediaOptions: activePost.mediaOptions,
                          activeServices: targetServices,
                        });
                        if (compliance.length === 0) return null;
                        return (
                          <div className="space-y-1.5 pt-1">
                            {compliance.map((w) => (
                              <div
                                key={w.id}
                                className={`rounded-lg border px-3 py-2 text-[11px] flex items-start gap-2 ${
                                  w.severity === "error"
                                    ? "border-red-200 bg-red-50 text-red-900"
                                    : "border-amber-200 bg-amber-50 text-amber-900"
                                }`}
                              >
                                <AlertCircle
                                  className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                    w.severity === "error"
                                      ? "text-red-600"
                                      : "text-amber-600"
                                  }`}
                                  aria-hidden="true"
                                />
                                <div>
                                  <p className="font-semibold">{w.title}</p>
                                  <p className="opacity-90">{w.detail}</p>
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })()}

                <div className="space-y-2">
                  <label
                    htmlFor={`${baseId}-revision-note`}
                    className="block text-xs font-medium text-slate-700"
                  >
                    Revize Notu
                  </label>
                  <textarea
                    id={`${baseId}-revision-note`}
                    rows={2}
                    value={revisionNote}
                    onChange={(e) => setRevisionNote(e.target.value)}
                    placeholder="Örn: Rektörlüğümüzün katkılarını vurgulayalım ve ifadeyi biraz daha kısa tutalım..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#14284B] resize-y shadow-2xs"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleRequestRevision}
                      className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-xs font-medium text-orange-800 transition-colors cursor-pointer"
                    >
                      <MessageSquareWarning
                        className="w-3.5 h-3.5"
                        aria-hidden="true"
                      />
                      <span>Revize İste</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleAiRevision(false)}
                      className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 transition-colors cursor-pointer"
                    >
                      {busyAction === "ai-revise" ? (
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>Metni Yeniden Oluştur</span>
                    </button>

                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={includeEnglish}
                        onChange={(e) => setIncludeEnglish(e.target.checked)}
                        className="accent-[#14284B] w-3.5 h-3.5 rounded cursor-pointer"
                      />
                      <Globe className="w-3.5 h-3.5 text-[#14284B]" aria-hidden="true" />
                      <span>TR + EN</span>
                    </label>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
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
                        className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-800 cursor-pointer"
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
                          className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-medium text-blue-800 cursor-pointer"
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
                    className="inline-flex items-center justify-center gap-2 min-h-10 px-5 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-xs sm:text-sm font-medium text-white transition-colors shadow-2xs cursor-pointer"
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
                          {activePost.status === "failed"
                            ? "Başarısız Kanalları Tekrar Dene"
                            : activePost.status === "approved"
                              ? "Paylaş"
                              : "Onayla ve Paylaş"}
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
        className="m-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl overflow-visible"
      >
        <h1
          id={`${baseId}-pub-dialog-title`}
          className="text-base font-semibold text-slate-900"
        >
          Paylaşımı Yayınla
        </h1>
        {activePost && (
          <div className="mt-3 space-y-3.5 text-xs text-slate-600">
            <p>
              <strong className="text-slate-900">{activePost.title}</strong>{" "}
              başlıklı paylaşım seçili hesaplara iletilecek:
            </p>
            <ul className="space-y-2 rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              {activePost.targetPlatforms.map((targetId) => {
                const ch = channels.find((c) => c.id === targetId);
                const svc = ch
                  ? normalizeServiceKey(ch.service)
                  : normalizeServiceKey(targetId);
                const meta = getServiceMeta(svc);
                const variant = activePost.variants[svc];
                const prevRes = activePost.publishResults?.[targetId];
                const alreadySent =
                  prevRes?.status === "published" ||
                  prevRes?.status === "queued" ||
                  prevRes?.status === "drafted";

                return (
                  <li
                    key={targetId}
                    className={`flex items-center justify-between gap-2 font-medium ${
                      alreadySent ? "text-slate-400" : "text-slate-800"
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${meta.badgeBg}`}
                      >
                        {meta.shortLabel}
                      </span>
                      <span className="truncate">
                        {ch ? ch.displayName : meta.label}
                      </span>
                    </span>
                    <span className="text-slate-400 shrink-0">
                      {alreadySent
                        ? "Yayında (Atlanacak)"
                        : `${variant?.text?.length || 0} kr · ${variant?.hashtags?.length || 0} etiket`}
                    </span>
                  </li>
                );
              })}
              {Boolean(activePost.mediaOptions?.alsoShareStory) &&
                activePost.targetPlatforms.map((targetId) => {
                  const ch = channels.find((c) => c.id === targetId);
                  const svc = ch
                    ? normalizeServiceKey(ch.service)
                    : normalizeServiceKey(targetId);
                  if (svc !== "instagram" && svc !== "facebook") return null;
                  const meta = getServiceMeta(svc);
                  const prevStory =
                    activePost.publishResults?.[`${targetId}:story`];
                  const storySent =
                    prevStory?.status === "published" ||
                    prevStory?.status === "queued" ||
                    prevStory?.status === "drafted";
                  return (
                    <li
                      key={`${targetId}-story`}
                      className={`flex items-center justify-between gap-2 font-medium ${
                        storySent ? "text-slate-400" : "text-slate-800"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${meta.badgeBg}`}
                        >
                          {meta.shortLabel}
                        </span>
                        <span className="truncate">
                          {(ch ? ch.displayName : meta.label) + " (Story 9:16)"}
                        </span>
                      </span>
                      <span className="text-slate-400 shrink-0">
                        {storySent ? "Yayında (Atlanacak)" : "9:16 Story"}
                      </span>
                    </li>
                  );
                })}
            </ul>

            {(() => {
              const targetServices = Array.from(
                new Set(
                  activePost.targetPlatforms.map((tid) => {
                    const ch = channels.find((c) => c.id === tid);
                    return ch
                      ? normalizeServiceKey(ch.service)
                      : normalizeServiceKey(tid);
                  })
                )
              );
              const dialogWarnings = getMediaComplianceWarnings({
                photos: activePost.photos,
                mediaOptions: activePost.mediaOptions,
                activeServices: targetServices,
              });
              if (dialogWarnings.length === 0) return null;
              return (
                <div className="space-y-1.5">
                  {dialogWarnings.map((w) => (
                    <div
                      key={`dlg-${w.id}`}
                      className={`rounded-xl border px-3 py-2 text-[11px] flex items-start gap-2 ${
                        w.severity === "error"
                          ? "border-red-200 bg-red-50 text-red-900"
                          : "border-amber-200 bg-amber-50 text-amber-900"
                      }`}
                    >
                      <AlertCircle
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          w.severity === "error"
                            ? "text-red-600"
                            : "text-amber-600"
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-semibold">{w.title}</p>
                        <p className="opacity-90">{w.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}

            <div>
              <label
                htmlFor={`${baseId}-dialog-share-mode`}
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Gönderim Yöntemi
              </label>
              <CustomSelect
                id={`${baseId}-dialog-share-mode`}
                value={shareMode}
                options={PUBLISH_MODE_OPTIONS}
                onChange={(val) => setShareMode(val as BufferShareMode)}
              />
            </div>

            {activePost.locationName && (
              <p className="flex items-center gap-1 text-slate-500">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Konum: {activePost.locationName}</span>
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 mt-6 pt-3 border-t border-slate-100">
          <button
            type="button"
            autoFocus
            onClick={() => publishDialogRef.current?.close()}
            className="min-h-9 px-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={handleApproveAndPublish}
            className="min-h-9 px-4 rounded-xl bg-[#14284B] text-white text-xs font-medium hover:bg-[#1C3664] cursor-pointer"
          >
            Onayla ve Gönder
          </button>
        </div>
      </dialog>

      {/* Native Delete Confirmation Dialog */}
      <dialog
        ref={deleteDialogRef}
        aria-labelledby={`${baseId}-del-dialog-title`}
        {...({ closedby: "any" } as Record<string, string>)}
        className="m-auto w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl"
      >
        <h1
          id={`${baseId}-del-dialog-title`}
          className="text-base font-semibold text-slate-900"
        >
          Paylaşımı Sil
        </h1>
        <p className="mt-2 text-xs text-slate-600">
          Bu paylaşım kaydı kalıcı olarak silinecek. Devam etmek istiyor
          musunuz?
        </p>
        <div className="flex items-center justify-end gap-2 mt-5 pt-3 border-t border-slate-100">
          <button
            type="button"
            autoFocus
            onClick={() => deleteDialogRef.current?.close()}
            className="min-h-9 px-3.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={handleDeletePost}
            className="min-h-9 px-4 rounded-xl bg-red-600 text-white text-xs font-medium hover:bg-red-700 cursor-pointer"
          >
            Sil
          </button>
        </div>
      </dialog>
      <ImageCropModal
        photo={editingPhoto?.photo || null}
        services={Array.from(
          new Set(
            channels.length > 0
              ? channels.map((c) => normalizeServiceKey(c.service))
              : ["linkedin", "instagram", "facebook"]
          )
        )}
        initialService={editingPhoto?.service}
        defaultFrameHeadline={activePost?.title || ""}
        defaultFrameSubline={activePost?.locationName || ""}
        onClose={() => setEditingPhoto(null)}
        onSave={async (updatedPhoto) => {
          if (!activePost) return;
          const nextPhotos = activePost.photos.map((p) =>
            p.id === updatedPhoto.id ? updatedPhoto : p
          );
          setActivePost({ ...activePost, photos: nextPhotos });
          setEditingPhoto(null);
          await handlePatchPost(
            { photos: nextPhotos },
            "Mecraya özel görsel kırpmaları kaydedildi."
          );
        }}
      />
    </div>
  );
}
