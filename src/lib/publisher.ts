import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { socialAccounts } from "@/db/schema";
import { getSettingValue } from "@/lib/settings";
import type {
  PlatformVariant,
  PostRecord,
  PublishResultMap,
  SocialPlatform,
} from "@/lib/types";

export function formatCombinedText(
  platform: SocialPlatform,
  variant: PlatformVariant
): string {
  const text = variant.text.trim();
  const tags = variant.hashtags.filter(Boolean).join(" ");
  if (!tags) return text;
  return platform === "x" ? `${text}\n\n${tags}` : `${text}\n\n${tags}`;
}

export async function publishPostToPlatforms(
  post: PostRecord,
  requestOrigin: string
): Promise<{
  results: PublishResultMap;
  allSucceeded: boolean;
}> {
  const db = await getDb();
  const accounts = await db.select().from(socialAccounts);
  const globalWebhook =
    (await getSettingValue("global_webhook_url")).trim() ||
    (process.env.SOCIAL_WEBHOOK_URL || "").trim();
  const webhookSecret = (await getSettingValue("webhook_secret")).trim();

  const appBaseUrl =
    (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "") ||
    requestOrigin.replace(/\/$/, "");

  const publicPhotos = post.photos.map((p) => ({
    id: p.id,
    filename: p.filename,
    mimeType: p.mimeType,
    url: p.url.startsWith("http") ? p.url : `${appBaseUrl}${p.url}`,
  }));

  const results: PublishResultMap = { ...post.publishResults };
  let hasFailure = false;

  // Group platforms that share the same webhook URL so n8n / Make can receive one clean event per webhook endpoint
  const webhookGroups = new Map<string, SocialPlatform[]>();

  for (const platform of post.targetPlatforms) {
    const account = accounts.find((a) => a.platform === platform);
    if (!account || !account.connected) {
      results[platform] = {
        status: "failed",
        timestamp: new Date().toISOString(),
        message: "Bu platform hesabı bağlı/aktif değil.",
      };
      hasFailure = true;
      continue;
    }

    const effectiveWebhook = account.webhookUrl.trim() || globalWebhook;

    if (account.mode === "simulation" || !effectiveWebhook) {
      results[platform] = {
        status: "simulated",
        timestamp: new Date().toISOString(),
        message:
          account.mode === "simulation"
            ? `${account.displayName} (${account.handle}) için test/simülasyon yayını tamamlandı.`
            : "Webhook adresi tanımlı olmadığı için simülasyon modunda kaydedildi.",
      };
      continue;
    }

    const list = webhookGroups.get(effectiveWebhook) || [];
    list.push(platform);
    webhookGroups.set(effectiveWebhook, list);
  }

  for (const [webhookUrl, platforms] of webhookGroups.entries()) {
    const deliveries: Record<
      string,
      {
        handle: string;
        displayName: string;
        text: string;
        hashtags: string[];
        combinedText: string;
      }
    > = {};

    for (const platform of platforms) {
      const account = accounts.find((a) => a.platform === platform)!;
      const variant = post.variants[platform];
      deliveries[platform] = {
        handle: account.handle,
        displayName: account.displayName,
        text: variant.text,
        hashtags: variant.hashtags,
        combinedText: formatCombinedText(platform, variant),
      };
    }

    const payload = {
      event: "target_tto.post.publish",
      timestamp: new Date().toISOString(),
      organization: "Gaziantep Üniversitesi TARGET TTO",
      post: {
        id: post.id,
        title: post.title,
        postTypeId: post.postTypeId,
        location: post.locationName
          ? {
              name: post.locationName,
              lat: post.locationLat,
              lng: post.locationLng,
            }
          : null,
        photos: publicPhotos,
      },
      platforms,
      deliveries,
    };

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "User-Agent": "GAUN-TARGET-TTO-SocialPlatform/1.0",
      };
      if (webhookSecret) {
        headers["X-Target-Webhook-Secret"] = webhookSecret;
      }

      const response = await fetch(webhookUrl, {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      let responseData: Record<string, unknown> = {};
      try {
        responseData = (await response.json()) as Record<string, unknown>;
      } catch {
        // Webhook may return plain text "Accepted"
      }

      if (!response.ok) {
        for (const platform of platforms) {
          results[platform] = {
            status: "failed",
            timestamp: new Date().toISOString(),
            message: `Webhook HTTP ${response.status} hatası döndürdü.`,
          };
        }
        hasFailure = true;
      } else {
        const nowIso = new Date().toISOString();
        for (const platform of platforms) {
          const urls = responseData.urls as
            | Record<string, string>
            | undefined;
          results[platform] = {
            status: "published",
            timestamp: nowIso,
            message: "n8n / Make otomasyon köprüsüne başarıyla iletildi.",
            externalUrl: urls?.[platform],
          };
          await db
            .update(socialAccounts)
            .set({ lastTestedAt: new Date() })
            .where(eq(socialAccounts.id, platform));
        }
      }
    } catch (error) {
      const errMsg =
        error instanceof Error
          ? error.message
          : "Webhook bağlantısı kurulamadı.";
      for (const platform of platforms) {
        results[platform] = {
          status: "failed",
          timestamp: new Date().toISOString(),
          message: errMsg,
        };
      }
      hasFailure = true;
    }
  }

  return {
    results,
    allSucceeded: !hasFailure,
  };
}
