"use client";

import { useCallback, useEffect, useId, useState } from "react";
import {
  CheckCircle2,
  Database,
  Download,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  RefreshCw,
  Save,
  Sparkles,
  Zap,
} from "lucide-react";
import { PLATFORM_META, type SocialAccountRecord } from "@/lib/types";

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

export function SettingsPanel() {
  const baseId = useId();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [maskedKey, setMaskedKey] = useState("");
  const [geminiSource, setGeminiSource] = useState<string>("none");
  const [geminiModel, setGeminiModel] = useState("gemini-4-hydrogen");
  const [availableModels, setAvailableModels] = useState<GeminiModelOption[]>(
    DEFAULT_GEMINI_MODELS
  );
  const [modelsSource, setModelsSource] = useState<"live" | "fallback">(
    "fallback"
  );
  const [refreshingModels, setRefreshingModels] = useState(false);

  const [globalWebhookUrl, setGlobalWebhookUrl] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [maskedSecret, setMaskedSecret] = useState("");

  const [organizationProfile, setOrganizationProfile] = useState("");
  const [accounts, setAccounts] = useState<SocialAccountRecord[]>([]);
  const [dbStatus, setDbStatus] = useState<{
    driver: "postgres" | "pglite";
    hasExternalUrl: boolean;
  }>({ driver: "pglite", hasExternalUrl: false });

  const [testingTarget, setTestingTarget] = useState<
    "gemini" | "webhook" | null
  >(null);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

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
    } catch {
      // Keep current model options on transient error
    } finally {
      setRefreshingModels(false);
    }
  }, []);

  const applyPayload = (data: Record<string, unknown>) => {
    const gemini = data.gemini as
      | {
          maskedKey?: string;
          source?: string;
          model?: string;
        }
      | undefined;
    const webhook = data.webhook as
      | {
          globalWebhookUrl?: string;
          maskedSecret?: string;
        }
      | undefined;
    const database = data.database as
      | {
          driver: "postgres" | "pglite";
          hasExternalUrl: boolean;
        }
      | undefined;

    if (gemini) {
      setMaskedKey(gemini.maskedKey || "");
      setGeminiSource(gemini.source || "none");
      setGeminiModel(gemini.model || "gemini-4-hydrogen");
    }
    if (webhook) {
      setGlobalWebhookUrl(webhook.globalWebhookUrl || "");
      setMaskedSecret(webhook.maskedSecret || "");
    }
    if (typeof data.organizationProfile === "string") {
      setOrganizationProfile(data.organizationProfile);
    }
    if (Array.isArray(data.accounts)) {
      setAccounts(data.accounts as SocialAccountRecord[]);
    }
    if (database) {
      setDbStatus(database);
    }
  };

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

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);

    try {
      const payload: Record<string, unknown> = {
        geminiModel,
        globalWebhookUrl,
        organizationProfile,
        accounts,
      };

      const enteredNewKey = geminiApiKey.trim();
      if (enteredNewKey) {
        payload.geminiApiKey = enteredNewKey;
      }
      if (webhookSecret.trim()) {
        payload.webhookSecret = webhookSecret.trim();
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
      setWebhookSecret("");

      if (enteredNewKey) {
        await loadLiveModels();
      }

      setNotice({
        type: "success",
        text: "Tüm bağlantı ve sistem ayarları kaydedildi.",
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

  const handleTest = async (target: "gemini" | "webhook") => {
    setTestingTarget(target);
    setNotice(null);

    try {
      const res = await fetch("/api/integrations/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target,
          apiKey: geminiApiKey.trim() || undefined,
          model: geminiModel,
          webhookUrl: globalWebhookUrl.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Test başarısız oldu.");
      }

      if (target === "gemini") {
        await loadLiveModels(geminiApiKey);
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

  const updateAccount = (
    idx: number,
    patch: Partial<SocialAccountRecord>
  ) => {
    setAccounts((prev) =>
      prev.map((acc, i) => (i === idx ? { ...acc, ...patch } : acc))
    );
  };

  // Ensure the currently saved model is always visible in the dropdown even before live fetch resolves
  const mergedModels = availableModels.some((m) => m.id === geminiModel)
    ? availableModels
    : [{ id: geminiModel, label: geminiModel }, ...availableModels];

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-200 bg-white p-12 flex items-center justify-center gap-2 text-sm text-zinc-500">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        <span>Ayarlar yükleniyor…</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSaveAll} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-2 border-b border-zinc-200/80">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900">
            Bağlantılar &amp; Ayarlar
          </h1>
          <p className="text-sm text-zinc-500 mt-0.5">
            Google AI Studio API anahtarınızı, LinkedIn / Instagram / X
            bağlantılarınızı ve kurumsal üslubu yönetin.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 min-h-10 px-5 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 text-white text-xs sm:text-sm font-medium transition-colors self-start sm:self-auto"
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

      {/* 1. Gemini AI Configuration */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-zinc-700" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-zinc-900">
              Google AI Studio (Gemini) Altyapısı
            </h2>
          </div>

          {maskedKey ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Aktif ({maskedKey} ·{" "}
                {geminiSource === "env" ? ".env" : "Veritabanı"})
              </span>
            </span>
          ) : (
            <span className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full font-medium">
              Henüz API anahtarı girilmedi
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor={`${baseId}-gemini-key`}
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Google AI Studio API Key
            </label>
            <div className="relative flex items-center">
              <input
                id={`${baseId}-gemini-key`}
                name="gemini_api_key"
                type={showKey ? "text" : "password"}
                value={geminiApiKey}
                onChange={(e) => setGeminiApiKey(e.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder={
                  maskedKey
                    ? `Kayıtlı anahtarı güncellemek için yeni anahtar girin (${maskedKey})`
                    : "AIzaSy..."
                }
                className="w-full min-h-10 rounded-lg border border-zinc-200 bg-white pl-3 pr-10 text-sm text-zinc-900 placeholder:text-zinc-400"
              />
              <button
                type="button"
                aria-pressed={showKey}
                aria-label={
                  showKey ? "API anahtarını gizle" : "API anahtarını göster"
                }
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 text-zinc-400 hover:text-zinc-700 p-1"
              >
                {showKey ? (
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
                className="text-xs font-medium text-zinc-700"
              >
                Gemini Modeli
              </label>
              <span className="text-[11px] text-zinc-400">
                {modelsSource === "live"
                  ? `Google API'den canlı (${mergedModels.length} model)`
                  : "Varsayılan liste (API Key sonrası otomatik güncellenir)"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <select
                id={`${baseId}-gemini-model`}
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="flex-1 min-h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900"
              >
                {mergedModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={refreshingModels}
                onClick={() => loadLiveModels(geminiApiKey)}
                aria-label="Google API üzerinden güncel Gemini modellerini çek"
                className="inline-flex items-center justify-center min-h-10 px-3 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-700 shrink-0"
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
          <p className="text-xs text-zinc-400">
            API anahtarınız girildiğinde yeni çıkan Gemini modelleri Google
            sunucularından otomatik çekilerek listeye eklenir.
          </p>
          <button
            type="button"
            disabled={testingTarget !== null}
            onClick={() => handleTest("gemini")}
            className="inline-flex items-center gap-1.5 min-h-9 px-3.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-800"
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

      {/* 2. Social Accounts & Free n8n / Make Bridge */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-zinc-700" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-zinc-900">
              LinkedIn, Instagram ve X Hesap Bağlantıları (n8n / Make Köprüsü)
            </h2>
          </div>

          <a
            href="/api/integrations/n8n-template"
            download="target-tto-n8n-workflow.json"
            className="inline-flex items-center gap-1.5 min-h-8 px-3 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-800"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hazır n8n Akışını İndir (.json)</span>
          </a>
        </div>

        <details className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-4 py-3 text-xs text-zinc-600">
          <summary className="cursor-pointer font-medium text-zinc-800 select-none">
            Meta / LinkedIn API Başvurusu Uğraşı Olmadan Ücretsiz Nasıl
            Bağlanır? (3 Dakikalık Kurulum)
          </summary>
          <div className="mt-3 space-y-2 pt-2 border-t border-zinc-200/60 leading-relaxed">
            <p>
              <strong>
                Yöntem A — Make.com Ücretsiz Plan (Ayda 1.000 işlem · 0 TL):
              </strong>{" "}
              Meta Developer veya LinkedIn Developer uygulaması açmanıza gerek
              kalmaz; Make.com&apos;un hazır onaylı OAuth butonlarıyla tek tıkla{" "}
              <em>LinkedIn Organization</em> ve <em>Instagram for Business</em>{" "}
              hesabınıza giriş yaparsınız. Senaryonun başına bir{" "}
              <code>Custom Webhook</code> modülü koyup verdiği URL&apos;yi
              aşağıdaki <strong>Ortak Webhook URL</strong> alanına yapıştırmanız
              yeterlidir.
            </p>
            <p>
              <strong>
                Yöntem B — n8n (Açık Kaynak / Kendi Sunucunuzda Ücretsiz):
              </strong>{" "}
              Sağ üstteki <em>Hazır n8n Akışını İndir (.json)</em> butonuna
              tıklayıp n8n içerisine aktarın. Oluşan{" "}
              <code>/webhook/target-tto-publish</code> adresini aşağıya girip
              hesap modlarını <strong>Canlı Webhook</strong> yapın.
            </p>
          </div>
        </details>

        {/* Unified Webhook URL */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-7">
            <label
              htmlFor={`${baseId}-webhook-url`}
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Ortak n8n / Make.com Yayınlama Webhook URL
            </label>
            <input
              id={`${baseId}-webhook-url`}
              type="url"
              value={globalWebhookUrl}
              onChange={(e) => setGlobalWebhookUrl(e.target.value)}
              spellCheck={false}
              placeholder="https://hook.eu2.make.com/... veya https://n8n.gantep.edu.tr/webhook/target-tto-publish"
              className="w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400"
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor={`${baseId}-webhook-secret`}
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Gizli Başlık (Opsiyonel)
            </label>
            <input
              id={`${baseId}-webhook-secret`}
              type="password"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder={
                maskedSecret
                  ? `Kayıtlı (${maskedSecret})`
                  : "X-Target-Webhook-Secret"
              }
              className="w-full min-h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 placeholder:text-zinc-400"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              disabled={testingTarget !== null}
              onClick={() => handleTest("webhook")}
              className="w-full inline-flex items-center justify-center gap-1.5 min-h-10 px-3 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-medium text-zinc-800"
            >
              {testingTarget === "webhook" ? (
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

        {/* Per-Account Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          {accounts.map((acc, idx) => {
            const meta = PLATFORM_META[acc.platform];
            return (
              <div
                key={acc.id}
                className="rounded-xl border border-zinc-200 p-4 space-y-3 bg-zinc-50/30"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-zinc-900 text-white text-xs font-semibold">
                      {meta.shortLabel}
                    </span>
                    <span className="text-sm font-semibold text-zinc-900">
                      {meta.label}
                    </span>
                  </div>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-medium text-zinc-700">
                    <input
                      type="checkbox"
                      checked={acc.connected}
                      onChange={(e) =>
                        updateAccount(idx, { connected: e.target.checked })
                      }
                      className="accent-zinc-900 w-4 h-4 rounded"
                    />
                    <span>{acc.connected ? "Aktif" : "Pasif"}</span>
                  </label>
                </div>

                <div>
                  <label
                    htmlFor={`${baseId}-acc-name-${acc.id}`}
                    className="block text-[11px] font-medium text-zinc-600 mb-1"
                  >
                    Kurumsal Hesap Adı
                  </label>
                  <input
                    id={`${baseId}-acc-name-${acc.id}`}
                    type="text"
                    value={acc.displayName}
                    onChange={(e) =>
                      updateAccount(idx, { displayName: e.target.value })
                    }
                    className="w-full min-h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${baseId}-acc-handle-${acc.id}`}
                    className="block text-[11px] font-medium text-zinc-600 mb-1"
                  >
                    Kullanıcı Adı / Sayfa Kodu
                  </label>
                  <input
                    id={`${baseId}-acc-handle-${acc.id}`}
                    type="text"
                    value={acc.handle}
                    onChange={(e) =>
                      updateAccount(idx, { handle: e.target.value })
                    }
                    spellCheck={false}
                    className="w-full min-h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`${baseId}-acc-mode-${acc.id}`}
                    className="block text-[11px] font-medium text-zinc-600 mb-1"
                  >
                    Gönderim Modu
                  </label>
                  <select
                    id={`${baseId}-acc-mode-${acc.id}`}
                    value={acc.mode}
                    onChange={(e) =>
                      updateAccount(idx, {
                        mode: e.target.value as "webhook" | "simulation",
                      })
                    }
                    className="w-full min-h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900"
                  >
                    <option value="simulation">Test / Simülasyon Modu</option>
                    <option value="webhook">
                      Canlı Yayın (n8n / Make Webhook)
                    </option>
                  </select>
                </div>

                {acc.mode === "webhook" && (
                  <div>
                    <label
                      htmlFor={`${baseId}-acc-wh-${acc.id}`}
                      className="block text-[11px] font-medium text-zinc-600 mb-1"
                    >
                      Özel Webhook URL (Boşsa Ortak URL kullanılır)
                    </label>
                    <input
                      id={`${baseId}-acc-wh-${acc.id}`}
                      type="url"
                      value={acc.webhookUrl}
                      onChange={(e) =>
                        updateAccount(idx, { webhookUrl: e.target.value })
                      }
                      placeholder="Opsiyonel ayrı webhook..."
                      className="w-full min-h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs text-zinc-900"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. PostgreSQL & Corporate Voice Profile */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-zinc-700" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-zinc-900">
              PostgreSQL Altyapısı &amp; Kurumsal Kimlik Rehberi
            </h2>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
              dbStatus.hasExternalUrl
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-zinc-100 border-zinc-200 text-zinc-700"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                dbStatus.hasExternalUrl ? "bg-emerald-600" : "bg-zinc-500"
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
            className="block text-xs font-medium text-zinc-700 mb-1.5"
          >
            GAÜN TARGET TTO Kurumsal Dil ve Üslup Tanımı (Gemini Sistem
            Talimatı)
          </label>
          <textarea
            id={`${baseId}-org-profile`}
            rows={3}
            value={organizationProfile}
            onChange={(e) => setOrganizationProfile(e.target.value)}
            className="w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 focus:border-zinc-900 resize-y"
          />
        </div>
      </section>
    </form>
  );
}
