import { eq } from "drizzle-orm";
import { getDb, getDatabaseMode } from "@/db";
import { appSettings, socialAccounts } from "@/db/schema";
import { DEFAULT_ORG_PROFILE } from "@/db/seed-data";
import type { SocialAccountRecord, SocialPlatform } from "@/lib/types";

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

export async function getPublicSettingsPayload() {
  const db = await getDb();
  const allRows = await db.select().from(appSettings);
  const map = new Map(allRows.map((r) => [r.key, r.value]));

  const geminiInfo = await getEffectiveGeminiKey();
  const accountsRaw = await db.select().from(socialAccounts);

  const order: SocialPlatform[] = ["linkedin", "instagram", "x"];
  const accounts: SocialAccountRecord[] = order
    .map((platform) => accountsRaw.find((a) => a.platform === platform))
    .filter((a): a is NonNullable<typeof a> => Boolean(a))
    .map((a) => ({
      id: a.id,
      platform: a.platform,
      displayName: a.displayName,
      handle: a.handle,
      connected: a.connected,
      mode: a.mode,
      webhookUrl: a.webhookUrl,
      hasAccessToken: Boolean(a.accessToken.trim()),
      lastTestedAt: a.lastTestedAt ? a.lastTestedAt.toISOString() : null,
      updatedAt: a.updatedAt.toISOString(),
    }));

  const globalWebhookUrl =
    map.get("global_webhook_url")?.trim() ||
    process.env.SOCIAL_WEBHOOK_URL?.trim() ||
    "";
  const webhookSecret = map.get("webhook_secret")?.trim() || "";

  return {
    gemini: {
      configured: Boolean(geminiInfo.apiKey),
      source: geminiInfo.source,
      maskedKey: maskSecret(geminiInfo.apiKey),
      model: map.get("gemini_model") || "gemini-4-hydrogen",
    },
    webhook: {
      globalWebhookUrl,
      hasSecret: Boolean(webhookSecret),
      maskedSecret: maskSecret(webhookSecret),
    },
    organizationProfile:
      map.get("organization_profile") || DEFAULT_ORG_PROFILE,
    database: getDatabaseMode(),
    accounts,
  };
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
