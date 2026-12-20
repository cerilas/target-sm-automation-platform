import { connection } from "next/server";
import { resolveCanvaAppOrigin } from "@/lib/canva";
import { getPublicSettingsPayload, upsertSetting } from "@/lib/settings";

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

export async function GET(request: Request) {
  await connection();
  const payload = await getPublicSettingsPayload(
    resolveCanvaAppOrigin(request)
  );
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

    if (typeof body.bufferApiKey === "string") {
      await upsertSetting("buffer_api_key", body.bufferApiKey.trim());
    }

    if (typeof body.canvaClientId === "string") {
      await upsertSetting("canva_client_id", body.canvaClientId.trim());
    }

    if (typeof body.canvaClientSecret === "string") {
      await upsertSetting("canva_client_secret", body.canvaClientSecret.trim());
    }

    if (
      typeof body.bufferShareMode === "string" &&
      ["shareNow", "addToQueue", "saveToDraft"].includes(body.bufferShareMode)
    ) {
      await upsertSetting("buffer_share_mode", body.bufferShareMode);
    }

    if (Array.isArray(body.disabledChannelIds)) {
      await upsertSetting(
        "disabled_buffer_channels",
        JSON.stringify(body.disabledChannelIds.map(String))
      );
    }

    if (typeof body.organizationProfile === "string") {
      await upsertSetting(
        "organization_profile",
        body.organizationProfile.trim()
      );
    }

    if (
      typeof body.smtpPreset === "string" &&
      ["google_workspace", "microsoft_365", "custom_smtp"].includes(
        body.smtpPreset
      )
    ) {
      await upsertSetting("smtp_preset", body.smtpPreset);
    }

    if (typeof body.smtpHost === "string") {
      await upsertSetting("smtp_host", body.smtpHost.trim());
    }

    if (body.smtpPort !== undefined) {
      const portNum = Number(body.smtpPort);
      if (Number.isFinite(portNum) && portNum > 0 && portNum <= 65535) {
        await upsertSetting("smtp_port", String(portNum));
      }
    }

    if (typeof body.smtpSecure === "boolean") {
      await upsertSetting("smtp_secure", body.smtpSecure ? "true" : "false");
    }

    if (typeof body.smtpUser === "string") {
      await upsertSetting("smtp_user", body.smtpUser.trim());
    }

    if (typeof body.smtpPass === "string" && body.smtpPass.trim().length > 0) {
      await upsertSetting("smtp_pass", body.smtpPass.trim());
    }

    if (typeof body.smtpFromName === "string") {
      await upsertSetting("smtp_from_name", body.smtpFromName.trim());
    }

    if (typeof body.smtpFromEmail === "string") {
      await upsertSetting("smtp_from_email", body.smtpFromEmail.trim());
    }

    if (typeof body.smtpReplyTo === "string") {
      await upsertSetting("smtp_reply_to", body.smtpReplyTo.trim());
    }

    const payload = await getPublicSettingsPayload(
      resolveCanvaAppOrigin(request)
    );
    return Response.json(payload);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Ayarlar kaydedilemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
