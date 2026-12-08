import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { socialAccounts } from "@/db/schema";
import { getPublicSettingsPayload, upsertSetting } from "@/lib/settings";
import type { SocialPlatform } from "@/lib/types";

const MODEL_SLUG_REGEX = /^[a-z0-9][a-z0-9._-]{1,80}$/i;

function normalizeModelId(raw: string): string | null {
  const cleaned = raw.trim().replace(/^models\//, "");
  if (!cleaned || !MODEL_SLUG_REGEX.test(cleaned)) return null;
  const lower = cleaned.toLowerCase();
  if (
    lower.startsWith("gemini-1.") ||
    lower.startsWith("gemini-1-") ||
    lower.startsWith("gemini-2.") ||
    lower.startsWith("gemini-2-")
  ) {
    return "gemini-4-hydrogen";
  }
  return cleaned;
}

export async function GET() {
  await connection();
  const payload = await getPublicSettingsPayload();
  return Response.json(payload);
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();

    if (typeof body.geminiApiKey === "string") {
      await upsertSetting("gemini_api_key", body.geminiApiKey.trim());
    }

    if (typeof body.geminiModel === "string") {
      const normalizedModel = normalizeModelId(body.geminiModel);
      if (normalizedModel) {
        await upsertSetting("gemini_model", normalizedModel);
      }
    }

    if (typeof body.globalWebhookUrl === "string") {
      await upsertSetting("global_webhook_url", body.globalWebhookUrl.trim());
    }

    if (typeof body.webhookSecret === "string") {
      await upsertSetting("webhook_secret", body.webhookSecret.trim());
    }

    if (typeof body.organizationProfile === "string") {
      await upsertSetting(
        "organization_profile",
        body.organizationProfile.trim()
      );
    }

    if (Array.isArray(body.accounts)) {
      const db = await getDb();
      for (const acc of body.accounts) {
        const platform = acc.platform as SocialPlatform;
        if (!["linkedin", "instagram", "x"].includes(platform)) continue;

        const updates: Partial<typeof socialAccounts.$inferInsert> = {
          displayName: String(acc.displayName || "").trim() || platform,
          handle: String(acc.handle || "").trim(),
          connected: Boolean(acc.connected),
          mode: acc.mode === "webhook" ? "webhook" : "simulation",
          webhookUrl: String(acc.webhookUrl || "").trim(),
          updatedAt: new Date(),
        };

        if (typeof acc.accessToken === "string" && acc.accessToken.trim()) {
          updates.accessToken = acc.accessToken.trim();
        }

        await db
          .update(socialAccounts)
          .set(updates)
          .where(eq(socialAccounts.id, platform));
      }
    }

    const payload = await getPublicSettingsPayload();
    return Response.json(payload);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ayarlar kaydedilemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
