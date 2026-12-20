"use client";

import { useCallback, useEffect, useId, useState } from "react";
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Zap,
} from "lucide-react";
import { CustomSelect } from "@/components/CustomSelect";
import {
  getServiceMeta,
  type BufferChannelRecord,
  type BufferShareMode,
  type SmtpPresetId,
  type SmtpPublicStatus,
} from "@/lib/types";

interface ModelOption {
  id: string;
  label: string;
}

const DEFAULT_MODELS: ModelOption[] = [
  {
    id: "gemini-4-hydrogen",
    label: "Hydrogen 4 (Önerilen · Hızlı & Çok Modlu)",
  },
  {
    id: "gemini-4-argon",
    label: "Argon 4 (Dengeli Üretim & Muhakeme)",
  },
  {
    id: "gemini-4-neon",
    label: "Neon 4 (Üst Düzey Kurumsal Dil)",
  },
  {
    id: "gemini-4-carbon",
    label: "Carbon 4 (Derin Muhakeme)",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Flash-Lite 3.5 (Hızlı / Ekonomik)",
  },
];

const SHARE_MODE_OPTIONS = [
  {
    value: "shareNow",
    label: "Hemen Paylaş",
    description: "Yönetici onayladığında bağlı hesaplarda anında yayınlanır",
    badge: "Varsayılan",
  },
  {
    value: "addToQueue",
    label: "Yayın Kuyruğuna Ekle",
    description: "Yayın takvimindeki sıradaki uygun saat dilimine eklenir",
  },
  {
    value: "saveToDraft",
    label: "Taslaklara Gönder",
    description: "Doğrudan yayınlamaz, taslak olarak kaydeder",
  },
];

export function SettingsPanel() {
  const baseId = useId();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Social Accounts Service State
  const [bufferApiKey, setBufferApiKey] = useState("");
  const [showBufferKey, setShowBufferKey] = useState(false);
  const [maskedBufferKey, setMaskedBufferKey] = useState("");
  const [bufferEmail, setBufferEmail] = useState<string | null>(null);
  const [bufferError, setBufferError] = useState<string | null>(null);
  const [bufferChannels, setBufferChannels] = useState<BufferChannelRecord[]>(
    []
  );
  const [bufferShareMode, setBufferShareMode] =
    useState<BufferShareMode>("shareNow");
  const [refreshingChannels, setRefreshingChannels] = useState(false);

  // Content Generation Engine State
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [maskedGeminiKey, setMaskedGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState("gemini-4-hydrogen");
  const [availableModels, setAvailableModels] =
    useState<ModelOption[]>(DEFAULT_MODELS);
  const [modelsSource, setModelsSource] = useState<"live" | "fallback">(
    "fallback"
  );
  const [refreshingModels, setRefreshingModels] = useState(false);

  // Canva Connect State
  const [canvaClientId, setCanvaClientId] = useState("");
  const [canvaClientSecret, setCanvaClientSecret] = useState("");
  const [showCanvaSecret, setShowCanvaSecret] = useState(false);
  const [canvaConfigured, setCanvaConfigured] = useState(false);
  const [canvaConnected, setCanvaConnected] = useState(false);
  const [maskedCanvaClientId, setMaskedCanvaClientId] = useState("");
  const [maskedCanvaSecret, setMaskedCanvaSecret] = useState("");
  const [canvaUserName, setCanvaUserName] = useState<string | null>(null);
  const [canvaRedirectUri, setCanvaRedirectUri] = useState("");
  const [canvaReturnUrl, setCanvaReturnUrl] = useState("");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Corporate Voice
  const [organizationProfile, setOrganizationProfile] = useState("");

  // Corporate Bulk Email / SMTP State
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [smtpPreset, setSmtpPreset] =
    useState<SmtpPresetId>("google_workspace");
  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState("465");
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [smtpUser, setSmtpUser] = useState("");
  const [smtpPass, setSmtpPass] = useState("");
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [maskedSmtpPass, setMaskedSmtpPass] = useState("");
  const [smtpFromName, setSmtpFromName] = useState(
    "GAÜN TARGET Teknoloji Transfer Ofisi"
  );
  const [smtpFromEmail, setSmtpFromEmail] = useState("");
  const [smtpReplyTo, setSmtpReplyTo] = useState("");
  const [smtpTestRecipient, setSmtpTestRecipient] = useState("");

  const [testingTarget, setTestingTarget] = useState<
    "gemini" | "buffer" | "smtp" | "smtp_send_test" | null
  >(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const applyPayload = (data: Record<string, unknown>) => {
    const gemini = data.gemini as
      | {
          maskedKey?: string;
          model?: string;
        }
      | undefined;
    const buffer = data.buffer as
      | {
          maskedKey?: string;
          accountEmail?: string | null;
          channels?: BufferChannelRecord[];
          error?: string | null;
          defaultShareMode?: BufferShareMode;
        }
      | undefined;

    if (gemini) {
      setMaskedGeminiKey(gemini.maskedKey || "");
      setGeminiModel(gemini.model || "gemini-4-hydrogen");
    }
    if (buffer) {
      setMaskedBufferKey(buffer.maskedKey || "");
      setBufferEmail(buffer.accountEmail || null);
      setBufferError(buffer.error || null);
      setBufferChannels(Array.isArray(buffer.channels) ? buffer.channels : []);
      setBufferShareMode(buffer.defaultShareMode || "shareNow");
    }
    const canva = data.canva as
      | {
          configured?: boolean;
          connected?: boolean;
          maskedClientId?: string;
          maskedClientSecret?: string;
          userName?: string | null;
          redirectUri?: string;
          returnUrl?: string;
        }
      | undefined;

    if (canva) {
      setCanvaConfigured(Boolean(canva.configured));
      setCanvaConnected(Boolean(canva.connected));
      setMaskedCanvaClientId(canva.maskedClientId || "");
      setMaskedCanvaSecret(canva.maskedClientSecret || "");
      setCanvaUserName(canva.userName || null);
      setCanvaRedirectUri(canva.redirectUri || "");
      setCanvaReturnUrl(canva.returnUrl || "");
    }
    const smtp = data.smtp as SmtpPublicStatus | undefined;
    if (smtp) {
      setSmtpConfigured(Boolean(smtp.configured));
      setSmtpPreset(smtp.preset || "google_workspace");
      setSmtpHost(
        smtp.host ||
          (smtp.preset === "microsoft_365"
            ? "smtp.office365.com"
            : smtp.preset === "google_workspace"
              ? "smtp.gmail.com"
              : "")
      );
      setSmtpPort(String(smtp.port || 465));
      setSmtpSecure(Boolean(smtp.secure));
      setSmtpUser(smtp.user || "");
      setMaskedSmtpPass(smtp.maskedPass || "");
      setSmtpFromName(
        smtp.fromName || "GAÜN TARGET Teknoloji Transfer Ofisi"
      );
      setSmtpFromEmail(smtp.fromEmail || "");
      setSmtpReplyTo(smtp.replyTo || "");
      setSmtpTestRecipient((prev) => prev || smtp.user || smtp.fromEmail || "");
    }
    if (typeof data.organizationProfile === "string") {
      setOrganizationProfile(data.organizationProfile);
    }
  };

  const syncChannels = useCallback(async (candidateKey?: string) => {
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
        if (
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("canva") ===
            "connected"
        ) {
          setNotice({
            type: "success",
            text: "Canva hesabınız başarıyla bağlandı.",
          });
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
        smtpPreset,
        smtpHost: smtpHost.trim(),
        smtpPort: Number(smtpPort) || 587,
        smtpSecure,
        smtpUser: smtpUser.trim(),
        smtpFromName: smtpFromName.trim(),
        smtpFromEmail: smtpFromEmail.trim() || smtpUser.trim(),
        smtpReplyTo: smtpReplyTo.trim(),
      };

      const enteredSmtpPass = smtpPass.trim();
      if (enteredSmtpPass) {
        payload.smtpPass = enteredSmtpPass;
      }

      const enteredGeminiKey = geminiApiKey.trim();
      if (enteredGeminiKey) {
        payload.geminiApiKey = enteredGeminiKey;
      }

      const enteredBufferKey = bufferApiKey.trim();
      if (enteredBufferKey) {
        payload.bufferApiKey = enteredBufferKey;
      }

      const enteredCanvaId = canvaClientId.trim();
      if (enteredCanvaId) {
        payload.canvaClientId = enteredCanvaId;
      }

      const enteredCanvaSecret = canvaClientSecret.trim();
      if (enteredCanvaSecret) {
        payload.canvaClientSecret = enteredCanvaSecret;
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
      setCanvaClientId("");
      setCanvaClientSecret("");
      setSmtpPass("");

      if (enteredGeminiKey) {
        await loadLiveModels();
      }

      setNotice({
        type: "success",
        text: "Ayarlar kaydedildi.",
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

  const applySmtpPreset = (preset: SmtpPresetId) => {
    setSmtpPreset(preset);
    if (preset === "google_workspace") {
      setSmtpHost("smtp.gmail.com");
      setSmtpPort("465");
      setSmtpSecure(true);
    } else if (preset === "microsoft_365") {
      setSmtpHost("smtp.office365.com");
      setSmtpPort("587");
      setSmtpSecure(false);
    } else {
      if (
        smtpHost === "smtp.gmail.com" ||
        smtpHost === "smtp.office365.com"
      ) {
        setSmtpHost("");
      }
      setSmtpPort("587");
      setSmtpSecure(false);
    }
  };

  const handleSmtpTest = async (mode: "smtp" | "smtp_send_test") => {
    setTestingTarget(mode);
    setNotice(null);
    try {
      const res = await fetch("/api/integrations/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: mode,
          smtpPreset,
          smtpHost: smtpHost.trim(),
          smtpPort: Number(smtpPort) || 587,
          smtpSecure,
          smtpUser: smtpUser.trim(),
          smtpPass: smtpPass.trim() || undefined,
          smtpFromName: smtpFromName.trim(),
          smtpFromEmail: smtpFromEmail.trim() || smtpUser.trim(),
          smtpReplyTo: smtpReplyTo.trim(),
          testEmail: smtpTestRecipient.trim() || smtpUser.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "E-posta testi başarısız oldu.");
      }
      setNotice({ type: "success", text: data.message });
    } catch (err) {
      setNotice({
        type: "error",
        text: err instanceof Error ? err.message : "SMTP test hatası.",
      });
    } finally {
      setTestingTarget(null);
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
        <span>Ayarlar yükleniyor…</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSaveAll} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2 border-b border-slate-200/80">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
            Bağlantılar &amp; Ayarlar
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Bağlı sosyal medya hesaplarını, metin üretim servisini ve kurumsal
            üslubu yönetin.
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
          <span>Kaydet</span>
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

      {/* 1. Connected Social Media Accounts */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/8 text-[#14284B]">
              <Link2 className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                Sosyal Medya Hesapları
              </h2>
              <p className="text-xs text-slate-500">
                Bağladığınız her yeni sosyal medya hesabı paylaşım ekranında
                otomatik listelenir.
              </p>
            </div>
          </div>

          {maskedBufferKey ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {bufferChannels.length} Hesap Bağlı
                {bufferEmail ? ` · ${bufferEmail}` : ""}
              </span>
            </span>
          ) : (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full font-medium">
              Bağlantı Anahtarı Bekleniyor
            </span>
          )}
        </div>

        {bufferError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            {bufferError}
          </div>
        )}

        {bufferChannels.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Aktif Hesaplar ({bufferChannels.length})
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={refreshingChannels}
                  onClick={() => syncChannels(bufferApiKey)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#14284B] hover:underline cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      refreshingChannels ? "animate-spin" : ""
                    }`}
                    aria-hidden="true"
                  />
                  <span>Hesapları Yenile</span>
                </button>
                <a
                  href="https://publish.buffer.com/channels"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Yeni Hesap Bağla</span>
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

        {/* Service API Key & Default Share Mode */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-2 border-t border-slate-100">
          <div className="md:col-span-6">
            <label
              htmlFor={`${baseId}-social-key`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Sosyal Medya Bağlantı Anahtarı{" "}
              {maskedBufferKey && (
                <span className="text-slate-400 font-normal">
                  ({maskedBufferKey})
                </span>
              )}
            </label>
            <div className="relative flex items-center">
              <input
                id={`${baseId}-social-key`}
                name="buffer_api_key"
                type={showBufferKey ? "text" : "password"}
                value={bufferApiKey}
                onChange={(e) => setBufferApiKey(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  maskedBufferKey
                    ? "Anahtarı güncellemek için yeni anahtar girin..."
                    : "Erişim anahtarınız..."
                }
                className="w-full min-h-10 rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
              />
              <button
                type="button"
                aria-pressed={showBufferKey}
                aria-label={
                  showBufferKey ? "Anahtarı gizle" : "Anahtarı göster"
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

      {/* 2. Content Generation Model Configuration */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/8 text-[#14284B]">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                Metin Üretim Servisi
              </h2>
              <p className="text-xs text-slate-500">
                Kurumsal paylaşım metinleri ve etiket üretimi için kullanılan
                dil modeli ayarları.
              </p>
            </div>
          </div>

          {maskedGeminiKey ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Aktif ({maskedGeminiKey})</span>
            </span>
          ) : (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full font-medium">
              API Anahtarı Bekleniyor
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${baseId}-gen-key`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Metin Üretim API Anahtarı
            </label>
            <div className="relative flex items-center">
              <input
                id={`${baseId}-gen-key`}
                name="gemini_api_key"
                type={showGeminiKey ? "text" : "password"}
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  maskedGeminiKey
                    ? `Kayıtlı anahtarı güncellemek için yeni anahtar girin (${maskedGeminiKey})`
                    : "API anahtarınız..."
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
                htmlFor={`${baseId}-gen-model`}
                className="text-xs font-medium text-slate-700"
              >
                Dil Modeli
              </label>
              <span className="text-[11px] text-slate-400">
                {modelsSource === "live"
                  ? `Güncel liste (${mergedModels.length} model)`
                  : "Varsayılan liste"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <CustomSelect
                id={`${baseId}-gen-model`}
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
                aria-label="Güncel dil modellerini yenile"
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

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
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
            <span>Bağlantıyı Test Et</span>
          </button>
        </div>
      </section>

      {/* 3. Canva Connect Integration */}
      <section
        id="canva-connect"
        className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-[#00C4CC]/15 to-[#7D2AE8]/15 text-[#6D28D9]">
              <Palette className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                Canva Tasarım &amp; Canva AI Entegrasyonu
              </h2>
              <p className="text-xs text-slate-500">
                Kullanıcıların Canva hesaplarıyla giriş yapıp Canva Magic
                Studio görsellerini tek tıkla içeri aktarabilmesi için OAuth
                bilgileri.
              </p>
            </div>
          </div>

          {canvaConnected ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Canva Bağlı ({canvaUserName || "Aktif"})</span>
            </span>
          ) : canvaConfigured ? (
            <span className="text-xs text-violet-700 bg-violet-50 border border-violet-200 px-3 py-1 rounded-full font-medium">
              Canva Girişi Hazır
            </span>
          ) : (
            <span className="text-xs text-slate-500 bg-slate-100 border border-slate-200 px-3 py-1 rounded-full font-medium">
              Opsiyonel · Kurulum Bekliyor
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${baseId}-canva-id`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Canva Client ID
            </label>
            <input
              id={`${baseId}-canva-id`}
              type="text"
              value={canvaClientId}
              onChange={(e) => setCanvaClientId(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              placeholder={
                maskedCanvaClientId
                  ? `Kayıtlı Client ID (${maskedCanvaClientId})`
                  : "OC-..."
              }
              className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-canva-secret`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Canva Client Secret
            </label>
            <div className="relative flex items-center">
              <input
                id={`${baseId}-canva-secret`}
                type={showCanvaSecret ? "text" : "password"}
                value={canvaClientSecret}
                onChange={(e) => setCanvaClientSecret(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  maskedCanvaSecret
                    ? `Kayıtlı Secret (${maskedCanvaSecret})`
                    : "cnvca..."
                }
                className="w-full min-h-10 rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
              />
              <button
                type="button"
                aria-pressed={showCanvaSecret}
                aria-label={
                  showCanvaSecret
                    ? "Canva secret gizle"
                    : "Canva secret göster"
                }
                onClick={() => setShowCanvaSecret((s) => !s)}
                className="absolute right-2.5 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                {showCanvaSecret ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>

        {(canvaRedirectUri || canvaReturnUrl) && (
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 space-y-2 text-xs">
            <p className="font-medium text-slate-700">
              Canva Developers Portal (canva.com/developers) Adresleri:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {canvaRedirectUri && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5">
                  <span className="truncate text-[11px] font-mono text-slate-600">
                    Redirect: {canvaRedirectUri}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(canvaRedirectUri);
                      setCopiedField("redirect");
                      setTimeout(() => setCopiedField(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14284B] shrink-0 cursor-pointer"
                  >
                    {copiedField === "redirect" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedField === "redirect" ? "Kopyalandı" : "Kopyala"}</span>
                  </button>
                </div>
              )}
              {canvaReturnUrl && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-2.5 py-1.5">
                  <span className="truncate text-[11px] font-mono text-slate-600">
                    Return: {canvaReturnUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(canvaReturnUrl);
                      setCopiedField("return");
                      setTimeout(() => setCopiedField(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14284B] shrink-0 cursor-pointer"
                  >
                    {copiedField === "return" ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedField === "return" ? "Kopyalandı" : "Kopyala"}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <a
            href="https://www.canva.com/developers/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#14284B] hover:underline"
          >
            <span>Canva Developer Portal</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>

          <div className="flex flex-wrap items-center gap-2">
            {canvaConnected && (
              <button
                type="button"
                onClick={async () => {
                  await fetch("/api/canva/disconnect", { method: "POST" });
                  setCanvaConnected(false);
                  setCanvaUserName(null);
                  setNotice({
                    type: "success",
                    text: "Canva hesap bağlantısı kaldırıldı.",
                  });
                }}
                className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Canva Çıkış</span>
              </button>
            )}

            {canvaConfigured && (
              <a
                href="/api/canva/auth?returnTo=/settings"
                className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-xl bg-gradient-to-r from-[#00A8B5] to-[#7D2AE8] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {canvaConnected
                    ? "Farklı Canva Hesabı Bağla"
                    : "Canva ile Giriş Yap"}
                </span>
              </a>
            )}
          </div>
        </div>
      </section>

      {/* 4. Corporate Bulk Email / SMTP Settings */}
      <section
        id="smtp-settings"
        className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/8 text-[#14284B]">
              <Mail className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm sm:text-base font-semibold text-slate-900">
                Kurumsal E-Posta &amp; Toplu Mailing (SMTP)
              </h2>
              <p className="text-xs text-slate-500">
                Google Workspace, Microsoft 365 / Outlook veya üniversite /
                kurumsal SMTP hesabınızı bağlayarak toplu bülten ve duyuru
                gönderin.
              </p>
            </div>
          </div>

          {smtpConfigured ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Aktif ({smtpFromEmail || smtpUser} · {smtpHost}:{smtpPort})
              </span>
            </span>
          ) : (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full font-medium">
              Kurulum Bekliyor
            </span>
          )}
        </div>

        {/* Provider Quick Presets */}
        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-700">
            E-Posta Altyapısı Seçimi
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              {
                id: "google_workspace" as SmtpPresetId,
                title: "Google Workspace / Gmail",
                sub: "smtp.gmail.com · Port 465 (SSL)",
              },
              {
                id: "microsoft_365" as SmtpPresetId,
                title: "Microsoft 365 / Outlook",
                sub: "smtp.office365.com · Port 587 (STARTTLS)",
              },
              {
                id: "custom_smtp" as SmtpPresetId,
                title: "Üniversite / Özel Kurumsal SMTP",
                sub: "mail.gantep.edu.tr, Yandex, Zoho, Exchange vb.",
              },
            ].map((item) => {
              const active = smtpPreset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => applySmtpPreset(item.id)}
                  className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                    active
                      ? "border-[#14284B] bg-[#14284B]/[0.04] ring-1 ring-[#14284B]"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {item.sub}
                  </p>
                </button>
              );
            })}
          </div>

          <p className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            {smtpPreset === "google_workspace"
              ? "İpucu: Google Workspace / Gmail hesaplarında normal giriş şifresi yerine Google Hesabım → Güvenlik → 2 Adımlı Doğrulama → Uygulama Şifreleri bölümünden oluşturacağınız 16 haneli Uygulama Şifresini girin."
              : smtpPreset === "microsoft_365"
                ? "İpucu: Microsoft 365 kurumsal hesaplarda yönetici panelinden hesap için 'Authenticated SMTP' açık olmalıdır. İki aşamalı doğrulama (MFA) aktifse Uygulama Parolası kullanın."
                : "İpucu: Üniversite veya kurumsal bilgi işlem biriminizden aldığınız giden posta sunucusu (SMTP Host), port (genellikle 587 veya 465) ve kurumsal hesap bilgilerinizi girin."}
          </p>
        </div>

        {/* Host, Port, SSL */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-6">
            <label
              htmlFor={`${baseId}-smtp-host`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              SMTP Sunucu Adresi (Host)
            </label>
            <input
              id={`${baseId}-smtp-host`}
              type="text"
              value={smtpHost}
              onChange={(e) => setSmtpHost(e.target.value)}
              placeholder="Örn: mail.gantep.edu.tr veya smtp.gmail.com"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
            />
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor={`${baseId}-smtp-port`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Port
            </label>
            <input
              id={`${baseId}-smtp-port`}
              type="number"
              min={1}
              max={65535}
              value={smtpPort}
              onChange={(e) => {
                const val = e.target.value;
                setSmtpPort(val);
                if (val === "465") setSmtpSecure(true);
                if (val === "587" || val === "25") setSmtpSecure(false);
              }}
              placeholder="587"
              className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 shadow-2xs focus:border-[#14284B]"
            />
          </div>

          <div className="sm:col-span-3 flex items-end">
            <label className="w-full min-h-10 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={smtpSecure}
                onChange={(e) => setSmtpSecure(e.target.checked)}
                className="accent-[#14284B] w-4 h-4 rounded cursor-pointer"
              />
              <span>SSL / TLS (Port 465)</span>
            </label>
          </div>
        </div>

        {/* Auth Credentials */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${baseId}-smtp-user`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              SMTP Kullanıcı Adı / Kurumsal E-Posta
            </label>
            <input
              id={`${baseId}-smtp-user`}
              type="text"
              value={smtpUser}
              onChange={(e) => setSmtpUser(e.target.value)}
              placeholder="Örn: target@gantep.edu.tr"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-smtp-pass`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Şifre / Uygulama Şifresi{" "}
              {maskedSmtpPass && (
                <span className="text-slate-400 font-normal">
                  ({maskedSmtpPass})
                </span>
              )}
            </label>
            <div className="relative flex items-center">
              <input
                id={`${baseId}-smtp-pass`}
                type={showSmtpPass ? "text" : "password"}
                value={smtpPass}
                onChange={(e) => setSmtpPass(e.target.value)}
                autoComplete="new-password"
                spellCheck={false}
                placeholder={
                  maskedSmtpPass
                    ? "Kayıtlı şifreyi güncellemek için yeni şifre girin..."
                    : "E-posta şifresi veya 16 haneli uygulama şifresi..."
                }
                className="w-full min-h-10 rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
              />
              <button
                type="button"
                aria-pressed={showSmtpPass}
                aria-label={showSmtpPass ? "Şifreyi gizle" : "Şifreyi göster"}
                onClick={() => setShowSmtpPass((s) => !s)}
                className="absolute right-2.5 text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                {showSmtpPass ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Sender Identity */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor={`${baseId}-smtp-from-name`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Gönderici Görünür Adı
            </label>
            <input
              id={`${baseId}-smtp-from-name`}
              type="text"
              value={smtpFromName}
              onChange={(e) => setSmtpFromName(e.target.value)}
              placeholder="GAÜN TARGET Teknoloji Transfer Ofisi"
              className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-smtp-from-email`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Gönderici E-Posta Adresi (Boşsa Kullanıcı Adı)
            </label>
            <input
              id={`${baseId}-smtp-from-email`}
              type="email"
              value={smtpFromEmail}
              onChange={(e) => setSmtpFromEmail(e.target.value)}
              placeholder={smtpUser || "target@gantep.edu.tr"}
              className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
            />
          </div>

          <div>
            <label
              htmlFor={`${baseId}-smtp-reply`}
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Yanıt Adresi / Reply-To (Opsiyonel)
            </label>
            <input
              id={`${baseId}-smtp-reply`}
              type="email"
              value={smtpReplyTo}
              onChange={(e) => setSmtpReplyTo(e.target.value)}
              placeholder="iletisim@target.gantep.edu.tr"
              className="w-full min-h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-2xs focus:border-[#14284B]"
            />
          </div>
        </div>

        {/* Test Connection & Send Test Mail */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            disabled={testingTarget !== null}
            onClick={() => handleSmtpTest("smtp")}
            className="inline-flex items-center justify-center gap-1.5 min-h-10 px-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 cursor-pointer"
          >
            {testingTarget === "smtp" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>SMTP Bağlantısını Doğrula</span>
          </button>

          <div className="flex items-center gap-2 flex-1 sm:max-w-md">
            <input
              type="email"
              value={smtpTestRecipient}
              onChange={(e) => setSmtpTestRecipient(e.target.value)}
              aria-label="Test e-postası alıcı adresi"
              placeholder="Test alıcı e-postası..."
              className="flex-1 min-w-0 min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400"
            />
            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => handleSmtpTest("smtp_send_test")}
              className="inline-flex items-center justify-center gap-1.5 min-h-10 px-3.5 rounded-xl bg-[#14284B]/10 hover:bg-[#14284B]/15 text-[#14284B] text-xs font-semibold shrink-0 cursor-pointer"
            >
              {testingTarget === "smtp_send_test" ? (
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Test Maili Gönder</span>
            </button>
          </div>
        </div>
      </section>

      {/* 5. Corporate Voice Profile */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-[#14284B]/8 text-[#14284B]">
            <Building2 className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-semibold text-slate-900">
              Kurumsal Kimlik ve Üslup Rehberi
            </h2>
            <p className="text-xs text-slate-500">
              Paylaşım metinleri oluşturulurken esas alınacak kurumsal dil ve
              iletişim ilkeleri.
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor={`${baseId}-org-profile`}
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Kurumsal Dil ve Üslup Tanımı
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
