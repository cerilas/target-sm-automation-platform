import crypto from "node:crypto";
import { getSettingValue, upsertSetting } from "@/lib/settings";
import { persistMediaBuffer } from "@/lib/media-storage";
import type { UploadedPhoto } from "@/lib/types";

const CANVA_AUTHORIZE_URL = "https://www.canva.com/api/oauth/authorize";
const CANVA_TOKEN_URL = "https://api.canva.com/rest/v1/oauth/token";
const CANVA_API_BASE = "https://api.canva.com/rest/v1";

const CANVA_SCOPES = [
  "design:content:read",
  "design:content:write",
  "design:meta:read",
  "profile:read",
].join(" ");

export interface CanvaDesignSummary {
  id: string;
  title: string;
  editUrl: string | null;
  viewUrl: string | null;
  thumbnailUrl: string | null;
  updatedAt: string | null;
}

interface PendingOAuthState {
  state: string;
  codeVerifier: string;
  redirectUri: string;
  returnOrigin: string;
  popup: boolean;
  returnTo: string;
  createdAt: number;
}

function toBase64Url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function resolveCanvaAppOrigin(request: Request): string {
  const configured = (process.env.NEXT_PUBLIC_APP_URL || "")
    .trim()
    .replace(/\/$/, "");
  if (configured && !configured.includes("localhost:3000")) {
    return configured;
  }

  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedHost) {
    const proto = forwardedProto || "https";
    return `${proto}://${forwardedHost}`;
  }

  const reqUrl = new URL(request.url);
  return reqUrl.origin;
}

export function getCanvaCallbackUri(origin: string): string {
  // Canva Developer Portal restricts local OAuth redirect URIs to 127.0.0.1 instead of localhost
  const safeOrigin = origin.replace(/^http:\/\/localhost\b/i, "http://127.0.0.1");
  return `${safeOrigin.replace(/\/$/, "")}/api/canva/callback`;
}

export function getCanvaReturnUri(origin: string): string {
  return `${origin.replace(/\/$/, "")}/api/canva/return`;
}

export async function getEffectiveCanvaCredentials(): Promise<{
  clientId: string;
  clientSecret: string;
  source: "database" | "env" | "none";
}> {
  const dbId = (await getSettingValue("canva_client_id")).trim();
  const dbSecret = (await getSettingValue("canva_client_secret")).trim();
  if (dbId && dbSecret) {
    return { clientId: dbId, clientSecret: dbSecret, source: "database" };
  }

  const envId = (process.env.CANVA_CLIENT_ID || "").trim();
  const envSecret = (process.env.CANVA_CLIENT_SECRET || "").trim();
  if (envId && envSecret) {
    return { clientId: envId, clientSecret: envSecret, source: "env" };
  }

  return { clientId: dbId || envId || "", clientSecret: dbSecret || envSecret || "", source: "none" };
}

export async function getCanvaConnectionSummary(origin: string) {
  const creds = await getEffectiveCanvaCredentials();
  const configured = Boolean(creds.clientId && creds.clientSecret);
  const accessToken = (await getSettingValue("canva_access_token")).trim();
  const refreshToken = (await getSettingValue("canva_refresh_token")).trim();
  const userName = (await getSettingValue("canva_user_name")).trim();

  return {
    configured,
    connected: configured && Boolean(accessToken || refreshToken),
    source: creds.source,
    clientId: creds.clientId,
    userName: userName || null,
    redirectUri: getCanvaCallbackUri(origin),
    returnUrl: getCanvaReturnUri(origin),
  };
}

export async function createCanvaAuthorizeUrl(params: {
  origin: string;
  returnOrigin?: string;
  popup: boolean;
  returnTo: string;
}): Promise<string> {
  const creds = await getEffectiveCanvaCredentials();
  if (!creds.clientId || !creds.clientSecret) {
    throw new Error(
      "Canva Client ID ve Client Secret ayarlanmamış. Ayarlar sayfasından ekleyin."
    );
  }

  const codeVerifier = toBase64Url(crypto.randomBytes(64));
  const codeChallenge = toBase64Url(
    crypto.createHash("sha256").update(codeVerifier).digest()
  );
  const state = toBase64Url(crypto.randomBytes(32));
  const redirectUri = getCanvaCallbackUri(params.origin);

  const pending: PendingOAuthState = {
    state,
    codeVerifier,
    redirectUri,
    returnOrigin: (params.returnOrigin || params.origin).replace(/\/$/, ""),
    popup: params.popup,
    returnTo: params.returnTo,
    createdAt: Date.now(),
  };

  await upsertSetting("canva_oauth_pending", JSON.stringify(pending));

  const url = new URL(CANVA_AUTHORIZE_URL);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "s256");
  url.searchParams.set("scope", CANVA_SCOPES);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", creds.clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);

  return url.toString();
}

async function exchangeTokenForm(
  creds: { clientId: string; clientSecret: string },
  formBody: URLSearchParams
): Promise<{
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}> {
  const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString(
    "base64"
  );
  const res = await fetch(CANVA_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: formBody.toString(),
  });

  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        `Canva OAuth belirteci alınamadı (HTTP ${res.status}).`
    );
  }

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_in: data.expires_in,
  };
}

export async function completeCanvaOAuthCallback(params: {
  code: string;
  state: string;
}): Promise<{
  popup: boolean;
  returnOrigin: string;
  returnTo: string;
  userName: string | null;
}> {
  const rawPending = (await getSettingValue("canva_oauth_pending")).trim();
  if (!rawPending) {
    throw new Error("Bekleyen Canva OAuth oturumu bulunamadı.");
  }

  const pending = JSON.parse(rawPending) as PendingOAuthState;
  if (!pending.state || pending.state !== params.state) {
    throw new Error("Canva güvenlik doğrulaması (state) eşleşmedi.");
  }

  if (Date.now() - pending.createdAt > 15 * 60 * 1000) {
    await upsertSetting("canva_oauth_pending", "");
    throw new Error("Canva giriş bağlantısının süresi doldu. Tekrar deneyin.");
  }

  const creds = await getEffectiveCanvaCredentials();
  if (!creds.clientId || !creds.clientSecret) {
    throw new Error("Canva Client ID / Client Secret bulunamadı.");
  }

  const form = new URLSearchParams({
    grant_type: "authorization_code",
    code_verifier: pending.codeVerifier,
    code: params.code,
    redirect_uri: pending.redirectUri,
  });

  const tokenData = await exchangeTokenForm(creds, form);
  await upsertSetting("canva_oauth_pending", "");
  await saveCanvaTokens(tokenData);

  const userName = await fetchAndStoreCanvaProfile(tokenData.access_token);

  return {
    popup: pending.popup,
    returnOrigin: pending.returnOrigin || "",
    returnTo: pending.returnTo || "/",
    userName,
  };
}

async function saveCanvaTokens(tokenData: {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
}) {
  await upsertSetting("canva_access_token", tokenData.access_token);
  if (tokenData.refresh_token) {
    await upsertSetting("canva_refresh_token", tokenData.refresh_token);
  }
  const expiresAt = Date.now() + (tokenData.expires_in ?? 14400) * 1000;
  await upsertSetting("canva_token_expires_at", String(expiresAt));
}

async function fetchAndStoreCanvaProfile(
  accessToken: string
): Promise<string | null> {
  try {
    const res = await fetch(`${CANVA_API_BASE}/users/me/profile`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      profile?: { display_name?: string };
    };
    const name = data.profile?.display_name?.trim() || "Canva Kullanıcısı";
    await upsertSetting("canva_user_name", name);
    return name;
  } catch {
    return null;
  }
}

export async function disconnectCanvaAccount() {
  await upsertSetting("canva_access_token", "");
  await upsertSetting("canva_refresh_token", "");
  await upsertSetting("canva_token_expires_at", "");
  await upsertSetting("canva_user_name", "");
  await upsertSetting("canva_oauth_pending", "");
}

export async function getValidCanvaAccessToken(): Promise<string> {
  const creds = await getEffectiveCanvaCredentials();
  if (!creds.clientId || !creds.clientSecret) {
    throw new Error("Canva API bilgileri ayarlanmamış.");
  }

  const accessToken = (await getSettingValue("canva_access_token")).trim();
  const refreshToken = (await getSettingValue("canva_refresh_token")).trim();
  const expiresAtRaw = (await getSettingValue("canva_token_expires_at")).trim();
  const expiresAt = Number(expiresAtRaw) || 0;

  if (accessToken && expiresAt > Date.now() + 60_000) {
    return accessToken;
  }

  if (refreshToken) {
    const form = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    });
    const refreshed = await exchangeTokenForm(creds, form);
    await saveCanvaTokens(refreshed);
    return refreshed.access_token;
  }

  if (accessToken) {
    return accessToken;
  }

  throw new Error(
    "Canva oturumunuz bulunmuyor veya süresi doldu. Lütfen Canva hesabınızla giriş yapın."
  );
}

function appendCanvaTargetState(
  rawUrl: string | null | undefined,
  designId: string
): string | null {
  if (!rawUrl) return null;
  try {
    const targetStateObj = {
      schema: "v1",
      return_navigation: {
        correlation_state: designId.slice(0, 50),
      },
    };
    const encoded = Buffer.from(JSON.stringify(targetStateObj))
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const u = new URL(rawUrl);
    u.searchParams.set("target_state", encoded);
    return u.toString();
  } catch {
    return rawUrl;
  }
}

export async function extractCanvaReturnDesignId(
  correlationJwt: string | null | undefined
): Promise<string | null> {
  if (correlationJwt) {
    try {
      const parts = correlationJwt.split(".");
      if (parts.length >= 2) {
        const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const padded = b64 + "===".slice((b64.length + 3) % 4);
        const json = JSON.parse(
          Buffer.from(padded, "base64").toString("utf8")
        ) as {
          design_id?: string;
          correlation_state?: string;
        };
        const candidate = (json.design_id || json.correlation_state || "").trim();
        if (/^[A-Za-z0-9_-]{4,64}$/.test(candidate)) {
          return candidate;
        }
      }
    } catch {
      // Ignore malformed JWT and fall back to active stored design
    }
  }
  const saved = (await getSettingValue("canva_active_design_id")).trim();
  return saved || null;
}

export async function listCanvaDesigns(
  limit = 16
): Promise<CanvaDesignSummary[]> {
  const token = await getValidCanvaAccessToken();
  const res = await fetch(
    `${CANVA_API_BASE}/designs?sort_by=modified_descending`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );

  const data = (await res.json().catch(() => ({}))) as {
    items?: Array<{
      id: string;
      title?: string;
      thumbnail?: { url?: string };
      urls?: { edit_url?: string; view_url?: string };
      updated_at?: number;
    }>;
    message?: string;
  };

  if (!res.ok) {
    if (res.status === 401) {
      throw new Error(
        "Canva oturumu geçersiz. Lütfen Canva ile yeniden giriş yapın."
      );
    }
    throw new Error(data.message || `Canva tasarımları alınamadı (${res.status}).`);
  }

  return (data.items || []).slice(0, limit).map((item) => ({
    id: item.id,
    title: item.title || "İsimsiz Canva Tasarımı",
    editUrl: appendCanvaTargetState(item.urls?.edit_url, item.id),
    viewUrl: item.urls?.view_url || null,
    thumbnailUrl: item.thumbnail?.url || null,
    updatedAt: item.updated_at
      ? new Date(item.updated_at * 1000).toISOString()
      : null,
  }));
}

export async function createCanvaDesign(params: {
  title: string;
  width: number;
  height: number;
}): Promise<CanvaDesignSummary> {
  const token = await getValidCanvaAccessToken();
  const width = Math.max(40, Math.min(8000, Math.round(params.width)));
  const height = Math.max(40, Math.min(8000, Math.round(params.height)));

  const res = await fetch(`${CANVA_API_BASE}/designs`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      design_type: {
        type: "custom",
        width,
        height,
      },
      title: params.title.trim() || "TARGET TTO Tasarımı",
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    design?: {
      id: string;
      title?: string;
      thumbnail?: { url?: string };
      urls?: { edit_url?: string; view_url?: string };
    };
    message?: string;
  };

  if (!res.ok || !data.design) {
    throw new Error(
      data.message || `Canva tasarımı oluşturulamadı (${res.status}).`
    );
  }

  await upsertSetting("canva_active_design_id", data.design.id);

  return {
    id: data.design.id,
    title: data.design.title || params.title,
    editUrl: appendCanvaTargetState(data.design.urls?.edit_url, data.design.id),
    viewUrl: data.design.urls?.view_url || null,
    thumbnailUrl: data.design.thumbnail?.url || null,
    updatedAt: new Date().toISOString(),
  };
}

export async function exportCanvaDesignToPhoto(
  designId: string,
  titleHint?: string
): Promise<UploadedPhoto> {
  const token = await getValidCanvaAccessToken();

  const startRes = await fetch(`${CANVA_API_BASE}/exports`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      design_id: designId,
      format: {
        type: "jpg",
        quality: 92,
      },
    }),
  });

  const startData = (await startRes.json().catch(() => ({}))) as {
    job?: {
      id: string;
      status: "in_progress" | "success" | "failed";
      urls?: string[];
      error?: { message?: string };
    };
    message?: string;
  };

  if (!startRes.ok || !startData.job?.id) {
    throw new Error(
      startData.message ||
        startData.job?.error?.message ||
        `Canva dışa aktarma başlatılamadı (${startRes.status}).`
    );
  }

  let job = startData.job;
  const maxAttempts = 20;

  for (let i = 0; i < maxAttempts && job.status === "in_progress"; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const pollRes = await fetch(`${CANVA_API_BASE}/exports/${job.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const pollData = (await pollRes.json().catch(() => ({}))) as {
      job?: typeof job;
    };
    if (pollData.job) {
      job = pollData.job;
    }
  }

  if (job.status !== "success" || !job.urls || job.urls.length === 0) {
    throw new Error(
      job.error?.message ||
        "Canva tasarımının dışa aktarımı zaman aşımına uğradı veya başarısız oldu."
    );
  }

  const downloadUrl = job.urls[0];
  const imgRes = await fetch(downloadUrl);
  if (!imgRes.ok) {
    throw new Error("Canva tarafından üretilen görsel indirilemedi.");
  }

  const buffer = Buffer.from(await imgRes.arrayBuffer());
  const safeBase = (titleHint || "canva-tasarim")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

  return persistMediaBuffer({
    buffer,
    originalName: `${safeBase || "canva-tasarim"}.jpg`,
    mimeType: "image/jpeg",
  });
}
