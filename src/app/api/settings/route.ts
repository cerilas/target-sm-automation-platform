import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { socialAccounts } from "@/db/schema";
import { getPublicSettingsPayload, upsertSetting } from "@/lib/settings";
import type { SocialPlatform } from "@/lib/types";

const ALLOWED_MODELS = new Set([
  "gemini-4-hydrogen",
  "gemini-4-neon",
  "gemini-4-argon",
  "gemini-4-carbon",
  "gemini-3.5-flash-lite",
]);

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

    if (
      typeof body.geminiModel === "string" &&
      ALLOWED_MODELS.has(body.geminiModel)
    ) {
      await upsertSetting("gemini_model", body.geminiModel);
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
