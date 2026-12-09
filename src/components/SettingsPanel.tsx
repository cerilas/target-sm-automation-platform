"use client";

import { useCallback, useEffect, useId, useState } from "react";
import {
  CheckCircle2,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Zap,
} from "lucide-react";
import { CustomSelect } from "@/components/CustomSelect";
import {
  getServiceMeta,
  type BufferChannelRecord,
  type BufferShareMode,
} from "@/lib/types";

interface GeminiModelOption {
  id: string;
  label: string;
}

const DEFAULT_GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen (Önerilen · Hızlı & Çok Modlu)",
  },
  {
    id: "gemini-4-argon",
    label: "Gemini 4 Argon (Dengeli Üretim & Muhakeme)",
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon (Üst Düzey Kurumsal Dil)",
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon (En Güçlü Derin Muhakeme)",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (Ultra Hızlı / Ekonomik)",
  },
];

const SHARE_MODE_OPTIONS = [
  {
    value: "shareNow",
    label: "Hemen Şimdi Yayınla",
    description: "Yönetici onayladığında bağlı hesaplarda anında paylaşılır",
    badge: "Varsayılan",
  },
  {
    value: "addToQueue",
    label: "Buffer Yayın Kuyruğuna Ekle",
    description: "Buffer takviminizdeki sıradaki uygun saat dilimine eklenir",
  },
  {
    value: "saveToDraft",
    label: "Buffer Taslaklarına Gönder",
    description: "Doğrudan paylaşmaz, Buffer paneline taslak olarak düşer",
  },
];

export function SettingsPanel() {
  const baseId = useId();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Buffer State
  const [bufferApiKey, setBufferApiKey] = useState("");
  const [showBufferKey, setShowBufferKey] = useState(false);
  const [maskedBufferKey, setMaskedBufferKey] = useState("");
  const [bufferSource, setBufferSource] = useState("none");
  const [bufferEmail, setBufferEmail] = useState<string | null>(null);
  const [bufferError, setBufferError] = useState<string | null>(null);
  const [bufferChannels, setBufferChannels] = useState<BufferChannelRecord[]>(
    []
  );
  const [bufferShareMode, setBufferShareMode] =
    useState<BufferShareMode>("shareNow");
  const [refreshingChannels, setRefreshingChannels] = useState(false);

  // Gemini State
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [maskedGeminiKey, setMaskedGeminiKey] = useState("");
  const [geminiSource, setGeminiSource] = useState<string>("none");
  const [geminiModel, setGeminiModel] = useState("gemini-4-hydrogen");
  const [availableModels, setAvailableModels] = useState<GeminiModelOption[]>(
    DEFAULT_GEMINI_MODELS
  );
  const [modelsSource, setModelsSource] = useState<"live" | "fallback">(
    "fallback"
  );
  const [refreshingModels, setRefreshingModels] = useState(false);

  // Org & DB
  const [organizationProfile, setOrganizationProfile] = useState("");
  const [dbStatus, setDbStatus] = useState<{
    driver: "postgres" | "pglite";
    hasExternalUrl: boolean;
  }>({ driver: "pglite", hasExternalUrl: false });

  const [testingTarget, setTestingTarget] = useState<
    "gemini" | "buffer" | null
  >(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const applyPayload = (data: Record<string, unknown>) => {
    const gemini = data.gemini as
      | {
          maskedKey?: string;
          source?: string;
          model?: string;
        }
      | undefined;
    const buffer = data.buffer as
      | {
          maskedKey?: string;
          source?: string;
          accountEmail?: string | null;
          channels?: BufferChannelRecord[];
          error?: string | null;
          defaultShareMode?: BufferShareMode;
        }
      | undefined;
    const database = data.database as
      | {
          driver: "postgres" | "pglite";
          hasExternalUrl: boolean;
        }
      | undefined;

    if (gemini) {
      setMaskedGeminiKey(gemini.maskedKey || "");
      setGeminiSource(gemini.source || "none");
      setGeminiModel(gemini.model || "gemini-4-hydrogen");
    }
    if (buffer) {
      setMaskedBufferKey(buffer.maskedKey || "");
      setBufferSource(buffer.source || "none");
      setBufferEmail(buffer.accountEmail || null);
      setBufferError(buffer.error || null);
      setBufferChannels(Array.isArray(buffer.channels) ? buffer.channels : []);
      setBufferShareMode(buffer.defaultShareMode || "shareNow");
    }
    if (typeof data.organizationProfile === "string") {
      setOrganizationProfile(data.organizationProfile);
    }
    if (database) {
      setDbStatus(database);
    }
  };

  const syncBufferChannels = useCallback(async (candidateKey?: string) => {
    setRefreshingChannels(true);
    setBufferError(null);
    try {
      const res = candidateKey?.trim()
        ? await fetch("/api/buffer/channels", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ apiKey: candidateKey.trim() }),
          })
        : await fetch("/api/buffer/channels");
      const data = await res.json();
      if (Array.isArray(data?.channels)) {
        setBufferChannels(data.channels);
      }
      if (data?.accountEmail) {
        setBufferEmail(data.accountEmail);
      }
      if (data?.error) {
        setBufferError(data.error);
      }
    } finally {
      setRefreshingChannels(false);
    }
  }, []);

  const loadLiveModels = useCallback(async (candidateKey?: string) => {
    setRefreshingModels(true);
    try {
      const res = candidateKey?.trim()
        ? await fetch("/api/ai/models", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ apiKey: candidateKey.trim() }),
          })
        : await fetch("/api/ai/models");
      const data = await res.json();
      if (Array.isArray(data?.models) && data.models.length > 0) {
        setAvailableModels(data.models);
        setModelsSource(data.source === "live" ? "live" : "fallback");
      }
    } finally {
      setRefreshingModels(false);
    }
  }, []);

  useEffect(() => {
    Promise.all([
      fetch("/api/settings").then((r) => r.json()),
      fetch("/api/ai/models").then((r) => r.json()),
    ])
      .then(([settingsData, modelsData]) => {
        applyPayload(settingsData);
        if (
          Array.isArray(modelsData?.models) &&
          modelsData.models.length > 0
        ) {
          setAvailableModels(modelsData.models);
          setModelsSource(modelsData.source === "live" ? "live" : "fallback");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleChannelEnabled = (channelId: string) => {
    setBufferChannels((prev) =>
      prev.map((ch) =>
        ch.id === channelId ? { ...ch, enabled: !ch.enabled } : ch
      )
    );
  };

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);

    try {
      const disabledChannelIds = bufferChannels
        .filter((ch) => !ch.enabled)
        .map((ch) => ch.id);

      const payload: Record<string, unknown> = {
        geminiModel,
        bufferShareMode,
        disabledChannelIds,
        organizationProfile,
      };

      const enteredGeminiKey = geminiApiKey.trim();
      if (enteredGeminiKey) {
        payload.geminiApiKey = enteredGeminiKey;
      }

      const enteredBufferKey = bufferApiKey.trim();
      if (enteredBufferKey) {
        payload.bufferApiKey = enteredBufferKey;
      }

      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Ayarlar kaydedilemedi.");
      }

      applyPayload(data);
      setGeminiApiKey("");
      setBufferApiKey("");

      if (enteredGeminiKey) {
        await loadLiveModels();
      }

      setNotice({
        type: "success",
        text: "Tüm bağlantı, kanal ve sistem ayarları kaydedildi.",
      });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Kayıt hatası.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (target: "gemini" | "buffer") => {
    setTestingTarget(target);
    setNotice(null);

    try {
      const res = await fetch("/api/integrations/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target,
          apiKey:
            target === "gemini"
              ? geminiApiKey.trim() || undefined
              : bufferApiKey.trim() || undefined,
          model: geminiModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Test başarısız oldu.");
      }

      if (target === "gemini") {
        await loadLiveModels(geminiApiKey);
      } else if (Array.isArray(data.channels)) {
        setBufferChannels(data.channels);
      }

      setNotice({ type: "success", text: data.message });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "Test hatası.",
      });
    } finally {
      setTestingTarget(null);
    }
  };

  const mergedModels = availableModels.some((m) => m.id === geminiModel)
    ? availableModels
    : [{ id: geminiModel, label: geminiModel }, ...availableModels];

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>Ayarlar ve Buffer kanalları yükleniyor…</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSaveAll} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2 border-b border-slate-200/80">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Bağlantılar &amp; Sistem Ayarları
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Buffer sosyal medya kanallarınızı, Google AI Studio API anahtarınızı
            ve kurumsal üslubu yönetin.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 min-h-10 px-5 rounded-xl bg-[#14284B] hover:bg-[#1C3664] disabled:opacity-60 text-white text-xs sm:text-sm font-medium transition-colors shadow-2xs self-start sm:self-auto cursor-pointer"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="w-4 h-4" aria-hidden="true" />
          )}
          <span>Ayarları Kaydet</span>
        </button>
      </div>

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

      {/* 1. Buffer Direct Integration & Auto-Discovered Channels */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/8 text-[#14284B]">
              <Link2 className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                Buffer Sosyal Medya Hesapları (Otomatik Senkronizasyon)
              </h2>
              <p className="text-xs text-slate-500">
                Buffer&apos;a bağladığınız her yeni sosyal medya hesabı burada
                ve paylaşım oluşturma ekranında otomatik görünür.
              </p>
            </div>
          </div>

          {maskedBufferKey ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Bağlı ({bufferChannels.length} Kanal
                {bufferEmail ? ` · ${bufferEmail}` : ""})
              </span>
            </span>
          ) : (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full font-medium">
              Buffer API Anahtarı Bekleniyor
            </span>
          )}
        </div>

        {bufferError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            {bufferError}
          </div>
        )}

        {/* Auto-Discovered Live Channels Grid */}
        {bufferChannels.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Bağlı Kanallar ({bufferChannels.length})
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={refreshingChannels}
                  onClick={() => syncBufferChannels(bufferApiKey)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#14284B] hover:underline cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      refreshingChannels ? "animate-spin" : ""
                    }`}
                    aria-hidden="true"
                  />
                  <span>Kanalları Yenile</span>
                </button>
                <a
                  href="https://publish.buffer.com/channels"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Buffer&apos;da Yeni Hesap Ekle</span>
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {bufferChannels.map((ch) => {
                const meta = getServiceMeta(ch.service);
                return (
                  <div
                    key={ch.id}
                    className={`rounded-xl border p-4 transition-all flex flex-col justify-between gap-3 ${
                      ch.enabled
                        ? "border-slate-200 bg-white shadow-2xs"
                        : "border-slate-200/60 bg-slate-50/60 opacity-75"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative shrink-0">
                          {ch.avatar ? (
                            <img
                              src={ch.avatar}
                              alt=""
                              width={40}
                              height={40}
                              className="w-10 h-10 rounded-full object-cover border border-slate-200 bg-slate-100"
                            />
                          ) : (
                            <span
                              className={`w-10 h-10 rounded-full inline-flex items-center justify-center text-xs font-bold ${meta.badgeBg}`}
                            >
                              {meta.shortLabel}
                            </span>
                          )}
                          <span
                            className={`absolute -bottom-1 -right-1 inline-flex items-center justify-center w-5 h-5 rounded-full text-[9px] font-bold ring-2 ring-white ${meta.badgeBg}`}
                          >
                            {meta.shortLabel}
                          </span>
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {ch.displayName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {meta.label}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700 select-none">
                        <input
                          type="checkbox"
                          checked={ch.enabled}
                          onChange={() => toggleChannelEnabled(ch.id)}
                          className="accent-[#14284B] w-4 h-4 rounded cursor-pointer"
                        />
                        <span>
                          {ch.enabled ? "Varsayılan Seçili" : "Pasif"}
                        </span>
                      </label>

                      {ch.externalLink && (
                        <a
                          href={ch.externalLink}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`${ch.displayName} sayfasını aç`}
                          className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-[#14284B]"
                        >
                          <span>Profil</span>
                          <ExternalLink
                            className="w-3 h-3"
                            aria-hidden="true"
                          />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Buffer API Key & Default Share Mode */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-slate-100">
          <div className="md:col-span-6">
            <label
              htmlFor={`${baseId}-buffer-key`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Buffer Kişisel API Anahtarı{" "}
              {maskedBufferKey && (
                <span className="text-slate-400 font-normal">
                  ({maskedBufferKey} ·{" "}
                  {bufferSource === "env" ? ".env" : "Veritabanı"})
                </span>
              )}
            </label>
            <div className="relative flex items-center">
              <input
                id={`${baseId}-buffer-key`}
                name="buffer_api_key"
                type={showBufferKey ? "text" : "password"}
                value={bufferApiKey}
                onChange={(e) => setBufferApiKey(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  maskedBufferKey
                    ? "Anahtarı değiştirmek için yeni Buffer API Key girin..."
                    : "publish.buffer.com/settings/api anahtarınız..."
                }
                className="w-full min-h-10 rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
              />
              <button
                type="button"
                aria-pressed={showBufferKey}
                aria-label={
                  showBufferKey
                    ? "Buffer anahtarını gizle"
                    : "Buffer anahtarını göster"
                }
                onClick={() => setShowBufferKey((s) => !s)}
                className="absolute right-2.5 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                {showBufferKey ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor={`${baseId}-share-mode`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Varsayılan Yayınlama Davranışı
            </label>
            <CustomSelect
              id={`${baseId}-share-mode`}
              name="buffer_share_mode"
              value={bufferShareMode}
              options={SHARE_MODE_OPTIONS}
              onChange={(val) => setBufferShareMode(val as BufferShareMode)}
            />
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => handleTest("buffer")}
              className="w-full inline-flex items-center justify-center gap-1.5 min-h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 transition-colors cursor-pointer"
            >
              {testingTarget === "buffer" ? (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Test Et</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Gemini AI Configuration */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/8 text-[#14284B]">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                Google AI Studio (Gemini) Altyapısı
              </h2>
              <p className="text-xs text-slate-500">
                Fotoğrafları ve kaba notları analiz ederek bağlı tüm Buffer
                kanallarınıza özel kurumsal metin üretir.
              </p>
            </div>
          </div>

          {maskedGeminiKey ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Aktif ({maskedGeminiKey} ·{" "}
                {geminiSource === "env" ? ".env" : "Veritabanı"})
              </span>
            </span>
          ) : (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full font-medium">
              Henüz API anahtarı girilmedi
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${baseId}-gemini-key`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Google AI Studio API Key
            </label>
            <div className="relative flex items-center">
              <input
                id={`${baseId}-gemini-key`}
                name="gemini_api_key"
                type={showGeminiKey ? "text" : "password"}
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  maskedGeminiKey
                    ? `Kayıtlı anahtarı güncellemek için yeni anahtar girin (${maskedGeminiKey})`
                    : "AIzaSy..."
                }
                className="w-full min-h-10 rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
              />
              <button
                type="button"
                aria-pressed={showGeminiKey}
                aria-label={
                  showGeminiKey
                    ? "API anahtarını gizle"
                    : "API anahtarını göster"
                }
                onClick={() => setShowGeminiKey((s) => !s)}
                className="absolute right-2.5 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                {showGeminiKey ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor={`${baseId}-gemini-model`}
                className="text-xs font-medium text-slate-700"
              >
                Gemini Modeli
              </label>
              <span className="text-[11px] text-slate-400">
                {modelsSource === "live"
                  ? `Google API'den canlı (${mergedModels.length} model)`
                  : "Varsayılan liste (API Key sonrası otomatik güncellenir)"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <CustomSelect
                id={`${baseId}-gemini-model`}
                name="gemini_model"
                value={geminiModel}
                options={mergedModels.map((m) => ({
                  value: m.id,
                  label: m.label,
                  badge: m.id === "gemini-4-hydrogen" ? "Önerilen" : undefined,
                }))}
                onChange={setGeminiModel}
                className="flex-1"
              />
              <button
                type="button"
                disabled={refreshingModels}
                onClick={() => loadLiveModels(geminiApiKey)}
                aria-label="Google API üzerinden güncel Gemini modellerini çek"
                className="inline-flex items-center justify-center min-h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 shrink-0 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    refreshingModels ? "animate-spin" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-xs text-slate-400">
            API anahtarınız girildiğinde yeni çıkan Gemini modelleri Google
            sunucularından otomatik çekilerek açılır listeye eklenir.
          </p>
          <button
            type="button"
            disabled={testingTarget !== null}
            onClick={() => handleTest("gemini")}
            className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 cursor-pointer"
          >
            {testingTarget === "gemini" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Gemini&apos;yi Test Et</span>
          </button>
        </div>
      </section>

      {/* 3. PostgreSQL & Corporate Voice Profile */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/8 text-[#14284B]">
              <Database className="w-4 h-4" aria-hidden="true" />
            </span>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">
              PostgreSQL Altyapısı &amp; Kurumsal Kimlik Rehberi
            </h2>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
              dbStatus.hasExternalUrl
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-slate-100 border-slate-200 text-slate-700"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                dbStatus.hasExternalUrl ? "bg-emerald-600" : "bg-slate-500"
              }`}
              aria-hidden="true"
            />
            <span>
              {dbStatus.hasExternalUrl
                ? "Harici PostgreSQL (DATABASE_URL) Aktif"
                : "Yerleşik PostgreSQL Aktif (.env içine DATABASE_URL girildiğinde harici DB'ye bağlanır)"}
            </span>
          </span>
        </div>

        <div>
          <label
            htmlFor={`${baseId}-org-profile`}
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            GAÜN TARGET TTO Kurumsal Dil ve Üslup Tanımı (Gemini Sistem
            Talimatı)
          </label>
          <textarea
            id={`${baseId}-org-profile`}
            rows={3}
            value={organizationProfile}
            onChange={(e) => setOrganizationProfile(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#14284B] resize-y shadow-2xs"
          />
        </div>
      </section>
    </form>
  );
}
