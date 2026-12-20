import { eq } from "drizzle-orm";
import { getDb, getDatabaseMode } from "@/db";
import { appSettings } from "@/db/schema";
import { DEFAULT_ORG_PROFILE } from "@/db/seed-data";
import type { BufferShareMode } from "@/lib/types";

export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) return "••••••••";
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

export async function getSettingValue(key: string): Promise<string> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.key, key))
    .limit(1);
  return rows[0]?.value ?? "";
}

export async function getEffectiveGeminiKey(): Promise<{
  apiKey: string;
  source: "database" | "env" | "none";
}> {
  const dbKey = (await getSettingValue("gemini_api_key")).trim();
  if (dbKey) {
    return { apiKey: dbKey, source: "database" };
  }
  const envKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();
  if (envKey) {
    return { apiKey: envKey, source: "env" };
  }
  return { apiKey: "", source: "none" };
}

export async function upsertSetting(key: string, value: string) {
  const db = await getDb();
  await db
    .insert(appSettings)
    .values({
      key,
      value,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value,
        updatedAt: new Date(),
      },
    });
}

export async function getPublicSettingsPayload(origin?: string) {
  const { fetchLiveBufferChannels, getEffectiveBufferKey } = await import(
    "@/lib/buffer"
  );
  const {
    getEffectiveCanvaCredentials,
    getCanvaCallbackUri,
    getCanvaReturnUri,
  } = await import("@/lib/canva");
  const { getPublicSmtpStatus } = await import("@/lib/mailer");

  const db = await getDb();
  const allRows = await db.select().from(appSettings);
  const map = new Map(allRows.map((r) => [r.key, r.value]));

  const geminiInfo = await getEffectiveGeminiKey();
  const bufferKeyInfo = await getEffectiveBufferKey();
  const bufferLive = await fetchLiveBufferChannels(bufferKeyInfo.apiKey);
  const canvaCreds = await getEffectiveCanvaCredentials();
  const smtpStatus = await getPublicSmtpStatus();

  const resolvedOrigin =
    origin?.trim() ||
    (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000")
      .trim()
      .replace(/\/$/, "");

  const canvaConnected = Boolean(
    canvaCreds.clientId &&
      canvaCreds.clientSecret &&
      (map.get("canva_access_token") || map.get("canva_refresh_token"))
  );

  const rawShareMode = map.get("buffer_share_mode") || "shareNow";
  const defaultShareMode: BufferShareMode =
    rawShareMode === "addToQueue" || rawShareMode === "saveToDraft"
      ? rawShareMode
      : "shareNow";

  return {
    gemini: {
      configured: Boolean(geminiInfo.apiKey),
      source: geminiInfo.source,
      maskedKey: maskSecret(geminiInfo.apiKey),
      model: map.get("gemini_model") || "gemini-4-hydrogen",
    },
    buffer: {
      configured: Boolean(bufferKeyInfo.apiKey),
      source: bufferKeyInfo.source,
      maskedKey: maskSecret(bufferKeyInfo.apiKey),
      accountEmail: bufferLive.accountEmail,
      organizationName: bufferLive.organizationName,
      channels: bufferLive.channels,
      error: bufferLive.error || null,
      defaultShareMode,
    },
    canva: {
      configured: Boolean(canvaCreds.clientId && canvaCreds.clientSecret),
      connected: canvaConnected,
      source: canvaCreds.source,
      maskedClientId: maskSecret(canvaCreds.clientId),
      maskedClientSecret: maskSecret(canvaCreds.clientSecret),
      userName: map.get("canva_user_name") || null,
      redirectUri: getCanvaCallbackUri(resolvedOrigin),
      returnUrl: getCanvaReturnUri(resolvedOrigin),
    },
    smtp: smtpStatus,
    organizationProfile:
      map.get("organization_profile") || DEFAULT_ORG_PROFILE,
    database: getDatabaseMode(),
  };
}
