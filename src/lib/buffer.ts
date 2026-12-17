import { getSettingValue } from "@/lib/settings";
import {
  getServiceMeta,
  normalizeServiceKey,
  type BufferChannelRecord,
  type BufferShareMode,
  type PlatformVariant,
  type PostRecord,
  type PublishResultMap,
} from "@/lib/types";

const BUFFER_API_URL = "https://api.buffer.com";

export async function getEffectiveBufferKey(): Promise<{
  apiKey: string;
  source: "database" | "env" | "none";
}> {
  const dbKey = (await getSettingValue("buffer_api_key")).trim();
  if (dbKey) {
    return { apiKey: dbKey, source: "database" };
  }
  const envKey = (process.env.BUFFER_API_KEY || "").trim();
  if (envKey) {
    return { apiKey: envKey, source: "env" };
  }
  return { apiKey: "", source: "none" };
}

export async function getDisabledChannelIds(): Promise<Set<string>> {
  const raw = (await getSettingValue("disabled_buffer_channels")).trim();
  if (!raw) return new Set();
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

async function bufferGraphQL<T>(
  apiKey: string,
  query: string,
  variables?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(BUFFER_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error(
      "Buffer API anahtarı geçersiz veya yetkisiz. Lütfen publish.buffer.com/settings/api adresinden anahtarınızı kontrol edin."
    );
  }

  const json = (await res.json()) as {
    data?: T;
    errors?: Array<{ message?: string }>;
  };

  if (json.errors && json.errors.length > 0 && !json.data) {
    throw new Error(
      json.errors[0]?.message || "Buffer GraphQL sorgusu başarısız oldu."
    );
  }

  if (!json.data) {
    throw new Error(`Buffer API yanıt vermedi (HTTP ${res.status}).`);
  }

  return json.data;
}

export async function fetchLiveBufferChannels(overrideApiKey?: string): Promise<{
  configured: boolean;
  source: "database" | "env" | "none";
  accountEmail: string | null;
  organizationName: string | null;
  channels: BufferChannelRecord[];
  error?: string;
}> {
  const keyInfo = overrideApiKey?.trim()
    ? { apiKey: overrideApiKey.trim(), source: "database" as const }
    : await getEffectiveBufferKey();

  if (!keyInfo.apiKey) {
    return {
      configured: false,
      source: "none",
      accountEmail: null,
      organizationName: null,
      channels: [],
    };
  }

  try {
    const disabledIds = await getDisabledChannelIds();

    const accountData = await bufferGraphQL<{
      account: {
        id: string;
        email: string;
        organizations: Array<{ id: string; name: string }>;
      };
    }>(
      keyInfo.apiKey,
      `query GetBufferAccount {
        account {
          id
          email
          organizations {
            id
            name
          }
        }
      }`
    );

    const orgs = accountData.account?.organizations || [];
    const allChannels: BufferChannelRecord[] = [];

    for (const org of orgs) {
      const chData = await bufferGraphQL<{
        channels: Array<{
          id: string;
          name: string;
          displayName: string | null;
          descriptor: string;
          service: string;
          type: string;
          avatar: string;
          externalLink: string | null;
          isDisconnected: boolean;
          isQueuePaused: boolean;
        }>;
      }>(
        keyInfo.apiKey,
        `query GetOrgChannels($orgId: OrganizationId!) {
          channels(input: { organizationId: $orgId }) {
            id
            name
            displayName
            descriptor
            service
            type
            avatar
            externalLink
            isDisconnected
            isQueuePaused
          }
        }`,
        { orgId: org.id }
      );

      for (const ch of chData.channels || []) {
        allChannels.push({
          id: ch.id,
          service: normalizeServiceKey(ch.service),
          name: ch.name,
          displayName: ch.displayName || ch.name,
          descriptor: ch.descriptor,
          type: ch.type,
          avatar: ch.avatar,
          externalLink: ch.externalLink,
          isDisconnected: Boolean(ch.isDisconnected),
          isQueuePaused: Boolean(ch.isQueuePaused),
          enabled: !disabledIds.has(ch.id) && !ch.isDisconnected,
        });
      }
    }

    // Consistent clean display order: LinkedIn -> Instagram -> Facebook -> Twitter/X -> others
    const orderRank: Record<string, number> = {
      linkedin: 1,
      instagram: 2,
      facebook: 3,
      twitter: 4,
    };
    allChannels.sort((a, b) => {
      const ra = orderRank[a.service] ?? 99;
      const rb = orderRank[b.service] ?? 99;
      if (ra !== rb) return ra - rb;
      return a.displayName.localeCompare(b.displayName, "tr");
    });

    return {
      configured: true,
      source: keyInfo.source,
      accountEmail: accountData.account?.email || null,
      organizationName: orgs[0]?.name || null,
      channels: allChannels,
    };
  } catch (error) {
    return {
      configured: true,
      source: keyInfo.source,
      accountEmail: null,
      organizationName: null,
      channels: [],
      error:
        error instanceof Error
          ? error.message
          : "Buffer kanalları alınırken hata oluştu.",
    };
  }
}

export function formatVariantText(
  variant: PlatformVariant | undefined,
  locationName?: string
): string {
  if (!variant) return "";
  const body = variant.text.trim();
  const tags = variant.hashtags.filter(Boolean).join(" ");
  const locLine = locationName?.trim() ? `\n📍 ${locationName.trim()}` : "";
  if (!tags) return `${body}${locLine}`.trim();
  return `${body}${locLine}\n\n${tags}`.trim();
}

function isLocalhostUrl(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    return (
      u.hostname === "localhost" ||
      u.hostname === "127.0.0.1" ||
      u.hostname === "0.0.0.0" ||
      u.hostname.endsWith(".local")
    );
  } catch {
    return true;
  }
}

export async function publishPostViaBuffer(params: {
  post: PostRecord;
  shareMode: BufferShareMode;
  requestOrigin: string;
}): Promise<{
  results: PublishResultMap;
  allSucceeded: boolean;
}> {
  const { post, shareMode, requestOrigin } = params;
  const { apiKey } = await getEffectiveBufferKey();

  if (!apiKey) {
    throw new Error(
      "Buffer API anahtarı tanımlı değil. Bağlantılar & Ayarlar ekranından Buffer API anahtarınızı ekleyin."
    );
  }

  const bufferState = await fetchLiveBufferChannels(apiKey);
  if (bufferState.error) {
    throw new Error(bufferState.error);
  }

  const availableChannels = bufferState.channels;
  if (availableChannels.length === 0) {
    throw new Error(
      "Buffer hesabınıza bağlı aktif bir sosyal medya kanalı bulunamadı."
    );
  }

  // Match targeted channels by channel ID (or fallback by service slug for older drafts)
  const targetChannels = availableChannels.filter(
    (ch) =>
      post.targetPlatforms.includes(ch.id) ||
      post.targetPlatforms.includes(ch.service) ||
      (ch.service === "twitter" && post.targetPlatforms.includes("x"))
  );

  if (targetChannels.length === 0) {
    throw new Error(
      "Bu paylaşım için seçili olan sosyal medya kanalı Buffer üzerinde bulunamadı."
    );
  }

  const appBaseUrl =
    (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "") ||
    requestOrigin.replace(/\/$/, "");
  const runningOnLocalhost = isLocalhostUrl(appBaseUrl);

  const resolvePublicUrlsForService = (serviceKey: string) =>
    post.photos
      .map((p) => {
        const cropUrl = p.platformCrops?.[serviceKey]?.url;
        const chosen = cropUrl || p.url;
        return chosen.startsWith("http") ? chosen : `${appBaseUrl}${chosen}`;
      })
      .filter((u) => !isLocalhostUrl(u));

  const results: PublishResultMap = { ...post.publishResults };
  let hasFailure = false;

  for (const channel of targetChannels) {
    const existingResult = results[channel.id];
    if (
      existingResult &&
      (existingResult.status === "published" ||
        existingResult.status === "queued" ||
        existingResult.status === "drafted")
    ) {
      // Never duplicate posts to channels that already succeeded in an earlier attempt
      continue;
    }

    const serviceKey = normalizeServiceKey(channel.service);
    const meta = getServiceMeta(serviceKey);
    const publicPhotoUrls = resolvePublicUrlsForService(serviceKey);
    const hasLocalOnlyPhotos =
      post.photos.length > 0 &&
      publicPhotoUrls.length === 0 &&
      runningOnLocalhost;
    const variant =
      post.variants[serviceKey] ||
      (serviceKey === "twitter" ? post.variants["x"] : undefined) ||
      Object.values(post.variants)[0];

    const combinedText = formatVariantText(
      variant,
      serviceKey === "twitter" ? undefined : post.locationName
    );

    if (serviceKey === "instagram" && publicPhotoUrls.length === 0) {
      results[channel.id] = {
        status: "failed",
        timestamp: new Date().toISOString(),
        service: serviceKey,
        channelName: `${channel.displayName} (${meta.label})`,
        message: hasLocalOnlyPhotos
          ? "Instagram görseli Buffer bulut sunucusuna indirilebilmesi için uygulamanın dışarıya açık bir https:// adresinde (canlı sunucu veya Cloudflare Tunnel -> NEXT_PUBLIC_APP_URL) çalışması gerekir."
          : "Instagram paylaşımı için en az 1 fotoğraf yüklenmelidir.",
      };
      hasFailure = true;
      continue;
    }

    const input: Record<string, unknown> = {
      channelId: channel.id,
      text: combinedText,
      schedulingType: "automatic",
      mode: shareMode === "addToQueue" ? "addToQueue" : "shareNow",
      needsApproval: false,
      aiAssisted: true,
      assets: publicPhotoUrls.map((url) => ({
        image: { url },
      })),
    };

    if (shareMode === "saveToDraft") {
      input.saveToDraft = true;
      input.mode = "addToQueue";
    }

    if (serviceKey === "instagram") {
      // Buffer requires type: "post" even for multi-image carousels; multiple assets automatically publish as an IG carousel
      input.metadata = {
        instagram: {
          type: "post",
          shouldShareToFeed: true,
        },
      };
    } else if (serviceKey === "facebook") {
      input.metadata = {
        facebook: {
          type: "post",
        },
      };
    }

    try {
      const mutationData = await bufferGraphQL<{
        createPost: {
          __typename: string;
          post?: {
            id: string;
            status: string;
            externalLink: string | null;
          };
          message?: string;
        };
      }>(
        apiKey,
        `mutation CreateTargetBufferPost($input: CreatePostInput!) {
          createPost(input: $input) {
            __typename
            ... on PostActionSuccess {
              post {
                id
                status
                externalLink
              }
            }
            ... on NotFoundError { message }
            ... on UnauthorizedError { message }
            ... on UnexpectedError { message }
            ... on RestProxyError { message }
            ... on LimitReachedError { message }
            ... on InvalidInputError { message }
          }
        }`,
        { input }
      );

      const outcome = mutationData.createPost;
      if (outcome.__typename === "PostActionSuccess" && outcome.post) {
        const localPhotoNote = hasLocalOnlyPhotos
          ? " (Not: Localhost üzerinde çalışıldığı için görsel eklenmeden metin olarak gönderildi; görseller için canlı https:// adresi gerekir.)"
          : "";

        results[channel.id] = {
          status:
            shareMode === "saveToDraft"
              ? "drafted"
              : shareMode === "addToQueue"
                ? "queued"
                : "published",
          timestamp: new Date().toISOString(),
          service: serviceKey,
          channelName: `${channel.displayName} (${meta.label})`,
          bufferPostId: outcome.post.id,
          externalUrl: outcome.post.externalLink || channel.externalLink || undefined,
          message:
            (shareMode === "saveToDraft"
              ? "Taslaklara başarıyla eklendi."
              : shareMode === "addToQueue"
                ? "Yayın kuyruğuna eklendi."
                : "Başarıyla yayınlandı.") + localPhotoNote,
        };
      } else {
        results[channel.id] = {
          status: "failed",
          timestamp: new Date().toISOString(),
          service: serviceKey,
          channelName: `${channel.displayName} (${meta.label})`,
          message:
            outcome.message ||
            `Buffer gönderimi reddetti (${outcome.__typename}).`,
        };
        hasFailure = true;
      }
    } catch (error) {
      results[channel.id] = {
        status: "failed",
        timestamp: new Date().toISOString(),
        service: serviceKey,
        channelName: `${channel.displayName} (${meta.label})`,
        message:
          error instanceof Error
            ? error.message
            : "Buffer API iletişim hatası.",
      };
      hasFailure = true;
    }
  }

  return {
    results,
    allSucceeded: !hasFailure,
  };
}
