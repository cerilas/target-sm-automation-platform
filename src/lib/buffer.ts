import { getSettingValue } from "@/lib/settings";
import {
  getServiceMeta,
  normalizeServiceKey,
  type BufferChannelRecord,
  type BufferShareMode,
  type PlatformPublishResult,
  type PlatformVariant,
  type PostRecord,
  type PublishResultMap,
} from "@/lib/types";

const BUFFER_API_URL = "https://api.buffer.com";
const BUFFER_UPLOADS_URL = "https://uploads.buffer.com/uploads";

export interface BufferUploadedAsset {
  id: string;
  type: string;
  mimeType: string;
  size: number;
  source: string;
  thumbnail?: string;
  video?: {
    width?: number;
    height?: number;
    durationMs?: number;
  };
}

export async function uploadBufferTusAsset(params: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
}): Promise<BufferUploadedAsset> {
  const { apiKey } = await getEffectiveBufferKey();
  if (!apiKey) {
    throw new Error(
      "Video yükleyebilmek için Bağlantılar & Ayarlar ekranından Buffer API anahtarını eklemelisiniz."
    );
  }

  const accData = await bufferGraphQL<{
    account?: { organizations?: Array<{ id: string }> };
  }>(
    apiKey,
    `query GetOrgForUpload {
      account {
        organizations { id }
      }
    }`
  );
  const orgId = accData.account?.organizations?.[0]?.id;
  if (!orgId) {
    throw new Error("Buffer organizasyon kimliği bulunamadı.");
  }

  const safeName = (params.filename || "video.mp4").replace(/[\r\n,]+/g, "_");
  const filenameB64 = Buffer.from(safeName, "utf8").toString("base64");
  const orgB64 = Buffer.from(orgId, "utf8").toString("base64");

  const res = await fetch(BUFFER_UPLOADS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Tus-Resumable": "1.0.0",
      "Content-Type": "application/offset+octet-stream",
      "Upload-Length": String(params.buffer.byteLength),
      "Upload-Metadata": `filename ${filenameB64},organizationId ${orgB64}`,
    },
    body: new Uint8Array(params.buffer),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        "Buffer API anahtarınızda video yükleme (assets:write) yetkisi bulunmuyor."
      );
    }
    throw new Error(
      `Buffer medya yüklemesi başarısız (HTTP ${res.status}): ${errBody.slice(0, 180)}`
    );
  }

  const asset = (await res.json()) as BufferUploadedAsset;
  if (!asset?.id || !asset?.source) {
    throw new Error("Buffer video varlık kimliği döndürmedi.");
  }
  return asset;
}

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

  const resolvePublicImageUrlsForService = (serviceKey: string) =>
    post.photos
      .filter((p) => p.mediaType !== "video")
      .map((p) => {
        const cropUrl = p.platformCrops?.[serviceKey]?.url;
        const chosen = cropUrl || p.url;
        return chosen.startsWith("http") ? chosen : `${appBaseUrl}${chosen}`;
      })
      .filter((u) => !isLocalhostUrl(u));

  const resolveStoryImageUrls = () =>
    post.photos
      .filter((p) => p.mediaType !== "video")
      .map((p) => {
        const chosen =
          p.storyCrop?.url || p.platformCrops?.instagram?.url || p.url;
        return chosen.startsWith("http") ? chosen : `${appBaseUrl}${chosen}`;
      })
      .filter((u) => !isLocalhostUrl(u));

  const videoItems = post.photos.filter(
    (p) => p.mediaType === "video" && p.bufferAssetId
  );
  const videoAssets = videoItems.map((v) => ({
    video: {
      id: v.bufferAssetId!,
      metadata: {
        thumbnailOffset: 1000,
        title: (post.title || v.originalName || "GAÜN TARGET TTO").slice(0, 100),
      },
    },
  }));

  const hasVideos = videoAssets.length > 0;
  const primaryVideo = videoItems[0];
  const isVerticalVideo = Boolean(
    primaryVideo?.width &&
      primaryVideo?.height &&
      primaryVideo.height > primaryVideo.width
  );

  const igFormat =
    post.mediaOptions?.instagramFormat || (hasVideos ? "reel" : "post");
  const fbFormat =
    post.mediaOptions?.facebookFormat ||
    (hasVideos && isVerticalVideo ? "reel" : "post");
  const alsoShareStory = Boolean(post.mediaOptions?.alsoShareStory);
  const youtubeShort = post.mediaOptions?.youtubeShort !== false;

  const isAlreadyDelivered = (res?: PlatformPublishResult) =>
    Boolean(
      res &&
        (res.status === "published" ||
          res.status === "queued" ||
          res.status === "drafted")
    );

  const sendBufferCreatePost = async (opts: {
    resultKey: string;
    channelId: string;
    serviceKey: string;
    channelLabel: string;
    externalFallbackUrl: string | null;
    text: string;
    assets: Array<Record<string, unknown>>;
    metadata?: Record<string, unknown>;
    localPhotoNote?: string;
  }): Promise<boolean> => {
    const input: Record<string, unknown> = {
      channelId: opts.channelId,
      text: opts.text,
      schedulingType: "automatic",
      mode: shareMode === "addToQueue" ? "addToQueue" : "shareNow",
      needsApproval: false,
      aiAssisted: true,
      assets: opts.assets,
    };

    if (shareMode === "saveToDraft") {
      input.saveToDraft = true;
      input.mode = "addToQueue";
    }
    if (opts.metadata) {
      input.metadata = opts.metadata;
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
        results[opts.resultKey] = {
          status:
            shareMode === "saveToDraft"
              ? "drafted"
              : shareMode === "addToQueue"
                ? "queued"
                : "published",
          timestamp: new Date().toISOString(),
          service: opts.serviceKey,
          channelName: opts.channelLabel,
          bufferPostId: outcome.post.id,
          externalUrl:
            outcome.post.externalLink || opts.externalFallbackUrl || undefined,
          message:
            (shareMode === "saveToDraft"
              ? "Taslaklara başarıyla eklendi."
              : shareMode === "addToQueue"
                ? "Yayın kuyruğuna eklendi."
                : "Başarıyla yayınlandı.") + (opts.localPhotoNote || ""),
        };
        return true;
      }

      results[opts.resultKey] = {
        status: "failed",
        timestamp: new Date().toISOString(),
        service: opts.serviceKey,
        channelName: opts.channelLabel,
        message:
          outcome.message ||
          `Buffer gönderimi reddetti (${outcome.__typename}).`,
      };
      return false;
    } catch (error) {
      results[opts.resultKey] = {
        status: "failed",
        timestamp: new Date().toISOString(),
        service: opts.serviceKey,
        channelName: opts.channelLabel,
        message:
          error instanceof Error
            ? error.message
            : "Buffer API iletişim hatası.",
      };
      return false;
    }
  };

  const results: PublishResultMap = { ...post.publishResults };
  let hasFailure = false;

  for (const channel of targetChannels) {
    const serviceKey = normalizeServiceKey(channel.service);
    const meta = getServiceMeta(serviceKey);
    const publicPhotoUrls = resolvePublicImageUrlsForService(serviceKey);
    const storyImageUrls = resolveStoryImageUrls();
    const imageAssets = publicPhotoUrls.map((url) => ({ image: { url } }));
    const storyImageAssets = storyImageUrls.map((url) => ({ image: { url } }));
    const hasLocalOnlyPhotos =
      !hasVideos &&
      post.photos.some((p) => p.mediaType !== "video") &&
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
    const localPhotoNote = hasLocalOnlyPhotos
      ? " (Not: Localhost üzerinde çalışıldığı için görsel eklenmeden metin olarak gönderildi; görseller için canlı https:// adresi gerekir.)"
      : "";

    // 1. Primary Channel Post (Feed / Reel / Short / Standalone Story)
    if (!isAlreadyDelivered(results[channel.id])) {
      if (serviceKey === "instagram") {
        const chosenFormat = !hasVideos && igFormat === "reel" ? "post" : igFormat;
        const primaryAssets =
          chosenFormat === "story"
            ? (hasVideos ? videoAssets : storyImageAssets).slice(0, 1)
            : chosenFormat === "reel"
              ? videoAssets.slice(0, 1)
              : hasVideos
                ? videoAssets.slice(0, 1)
                : imageAssets;

        if (primaryAssets.length === 0) {
          results[channel.id] = {
            status: "failed",
            timestamp: new Date().toISOString(),
            service: serviceKey,
            channelName: `${channel.displayName} (${meta.label})`,
            message: hasLocalOnlyPhotos
              ? "Instagram görseli Buffer bulut sunucusuna indirilebilmesi için uygulamanın dışarıya açık bir https:// adresinde (NEXT_PUBLIC_APP_URL) çalışması gerekir."
              : "Instagram paylaşımı için en az 1 fotoğraf veya video yüklenmelidir.",
          };
          hasFailure = true;
        } else {
          const ok = await sendBufferCreatePost({
            resultKey: channel.id,
            channelId: channel.id,
            serviceKey,
            channelLabel: `${channel.displayName} (${
              chosenFormat === "reel"
                ? "Instagram Reels"
                : chosenFormat === "story"
                  ? "Instagram Story"
                  : meta.label
            })`,
            externalFallbackUrl: channel.externalLink,
            text: chosenFormat === "story" ? "" : combinedText,
            assets: primaryAssets,
            metadata: {
              instagram: {
                type: chosenFormat,
                shouldShareToFeed: chosenFormat !== "story",
              },
            },
          });
          if (!ok) hasFailure = true;
        }
      } else if (serviceKey === "facebook") {
        const chosenFormat = !hasVideos && fbFormat === "reel" ? "post" : fbFormat;
        const primaryAssets =
          chosenFormat === "story"
            ? (hasVideos ? videoAssets : storyImageAssets).slice(0, 1)
            : chosenFormat === "reel"
              ? videoAssets.slice(0, 1)
              : hasVideos
                ? videoAssets.slice(0, 1)
                : imageAssets;

        if (chosenFormat === "story" && primaryAssets.length === 0) {
          results[channel.id] = {
            status: "failed",
            timestamp: new Date().toISOString(),
            service: serviceKey,
            channelName: `${channel.displayName} (Facebook Story)`,
            message: "Facebook Story için en az 1 görsel veya video gerekir.",
          };
          hasFailure = true;
        } else {
          const ok = await sendBufferCreatePost({
            resultKey: channel.id,
            channelId: channel.id,
            serviceKey,
            channelLabel: `${channel.displayName} (${
              chosenFormat === "reel"
                ? "Facebook Reels"
                : chosenFormat === "story"
                  ? "Facebook Story"
                  : meta.label
            })`,
            externalFallbackUrl: channel.externalLink,
            text: chosenFormat === "story" ? "" : combinedText,
            assets: primaryAssets,
            metadata: {
              facebook: {
                type: chosenFormat,
              },
            },
            localPhotoNote,
          });
          if (!ok) hasFailure = true;
        }
      } else if (serviceKey === "youtube") {
        if (videoAssets.length === 0) {
          results[channel.id] = {
            status: "failed",
            timestamp: new Date().toISOString(),
            service: serviceKey,
            channelName: `${channel.displayName} (YouTube)`,
            message: "YouTube / Shorts paylaşımı için video yüklenmelidir.",
          };
          hasFailure = true;
        } else {
          const ok = await sendBufferCreatePost({
            resultKey: channel.id,
            channelId: channel.id,
            serviceKey,
            channelLabel: `${channel.displayName} (${youtubeShort ? "YouTube Shorts" : "YouTube"})`,
            externalFallbackUrl: channel.externalLink,
            text: combinedText,
            assets: videoAssets.slice(0, 1),
            metadata: {
              youtube: {
                title: (post.title || "GAÜN TARGET TTO").slice(0, 100),
                type: youtubeShort ? "short" : "regularVideo",
                privacy: "public",
              },
            },
          });
          if (!ok) hasFailure = true;
        }
      } else {
        const primaryAssets = hasVideos ? videoAssets.slice(0, 1) : imageAssets;
        const ok = await sendBufferCreatePost({
          resultKey: channel.id,
          channelId: channel.id,
          serviceKey,
          channelLabel: `${channel.displayName} (${meta.label})`,
          externalFallbackUrl: channel.externalLink,
          text: combinedText,
          assets: primaryAssets,
          localPhotoNote,
        });
        if (!ok) hasFailure = true;
      }
    }

    // 2. Optional Dual Story Share for Instagram & Facebook
    const supportsDualStory =
      (serviceKey === "instagram" && igFormat !== "story") ||
      (serviceKey === "facebook" && fbFormat !== "story");
    const storyResultKey = `${channel.id}:story`;

    if (alsoShareStory && supportsDualStory && !isAlreadyDelivered(results[storyResultKey])) {
      const storyAssets = (hasVideos ? videoAssets : storyImageAssets).slice(0, 1);
      if (storyAssets.length > 0) {
        const ok = await sendBufferCreatePost({
          resultKey: storyResultKey,
          channelId: channel.id,
          serviceKey,
          channelLabel: `${channel.displayName} (${meta.label} Story)`,
          externalFallbackUrl: channel.externalLink,
          text: "",
          assets: storyAssets,
          metadata:
            serviceKey === "instagram"
              ? { instagram: { type: "story", shouldShareToFeed: false } }
              : { facebook: { type: "story" } },
        });
        if (!ok) hasFailure = true;
      }
    }
  }

  return {
    results,
    allSucceeded: !hasFailure,
  };
}
