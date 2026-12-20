export type SocialPlatform = string;

export type BufferShareMode = "shareNow" | "addToQueue" | "saveToDraft";

export type PostStatus =
  | "draft"
  | "pending_approval"
  | "revision_requested"
  | "approved"
  | "published"
  | "failed";

export interface PostTypeQuestion {
  id: string;
  label: string;
  placeholder: string;
  required?: boolean;
}

export interface PostTypeItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  questions: PostTypeQuestion[];
  promptHint: string;
  sortOrder: number;
}

export interface PostAnswer {
  questionId: string;
  label: string;
  value: string;
}

export interface ImageQualityReport {
  width: number;
  height: number;
  aspectRatio: number;
  sharpness: number;
  brightness: number;
  score: number;
  status: "good" | "warning" | "poor";
  issues: string[];
  autoAdjusted?: boolean;
}

export interface PlatformCropInfo {
  url: string;
  filename: string;
  width: number;
  height: number;
  ratioId: string;
  ratioLabel: string;
  enhanced?: boolean;
  zoom?: number;
  offsetX?: number;
  offsetY?: number;
  brandFrameEnabled?: boolean;
  frameHeadline?: string;
  frameSubline?: string;
}

export type InstagramPostFormat = "post" | "reel" | "story";
export type FacebookPostFormat = "post" | "reel" | "story";

export interface PostMediaOptions {
  instagramFormat?: InstagramPostFormat;
  facebookFormat?: FacebookPostFormat;
  alsoShareStory?: boolean;
  youtubeShort?: boolean;
}

export interface UploadedPhoto {
  id: string;
  url: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  mediaType?: "image" | "video";
  bufferAssetId?: string;
  durationSec?: number;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  quality?: ImageQualityReport;
  platformCrops?: Record<string, PlatformCropInfo>;
  storyCrop?: PlatformCropInfo;
}

export interface PlatformVariant {
  text: string;
  hashtags: string[];
}

export type PlatformVariants = Record<string, PlatformVariant>;

export interface BufferChannelRecord {
  id: string;
  service: string;
  name: string;
  displayName: string;
  descriptor: string;
  type: string;
  avatar: string;
  externalLink: string | null;
  isDisconnected: boolean;
  isQueuePaused: boolean;
  enabled: boolean;
}

export interface PlatformPublishResult {
  status: "published" | "queued" | "drafted" | "failed";
  timestamp: string;
  service?: string;
  channelName?: string;
  bufferPostId?: string;
  message?: string;
  externalUrl?: string;
}

export type PublishResultMap = Record<string, PlatformPublishResult>;

export interface PostRecord {
  id: string;
  postTypeId: string;
  title: string;
  answers: PostAnswer[];
  photos: UploadedPhoto[];
  mediaOptions?: PostMediaOptions | null;
  locationName: string;
  locationLat: string | null;
  locationLng: string | null;
  targetPlatforms: string[]; // Stores selected Buffer channel IDs (or service keys for legacy drafts)
  variants: PlatformVariants; // Keyed by normalized service slug (e.g. "facebook", "instagram", "linkedin", "twitter")
  status: PostStatus;
  authorNote: string | null;
  reviewerNote: string | null;
  publishResults: PublishResultMap;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceMetaInfo {
  service: string;
  label: string;
  shortLabel: string;
  charLimit: number;
  recommendedHashtags: string;
  description: string;
  badgeBg: string;
  promptRule: string;
}

export function normalizeServiceKey(service: string): string {
  const s = (service || "").trim().toLowerCase();
  if (s === "x") return "twitter";
  return s || "linkedin";
}

const KNOWN_SERVICES: Record<string, ServiceMetaInfo> = {
  facebook: {
    service: "facebook",
    label: "Facebook Sayfası",
    shortLabel: "FB",
    charLimit: 5000,
    recommendedHashtags: "3–5 kurumsal etiket",
    description:
      "Kurumsal duyuru, etkinlik ve paydaş etkileşimi odaklı anlaşılır paylaşım",
    badgeBg: "bg-[#1877F2] text-white",
    promptRule:
      "Facebook Sayfası: Samimi ama kurumsal saygınlığı koruyan, anlaşılır paragraf yapısında bilgilendirici metin ve 3-5 kurumsal hashtag.",
  },
  instagram: {
    service: "instagram",
    label: "Instagram",
    shortLabel: "IG",
    charLimit: 2200,
    recommendedHashtags: "6–9 görünürlük etiketi",
    description:
      "Görsel odaklı, akıcı ve etkileşimi yüksek kurumsal anlatım",
    badgeBg: "bg-gradient-to-tr from-amber-500 via-pink-600 to-purple-600 text-white",
    promptRule:
      "Instagram: Görseli tamamlayan, akıcı ve dinamik kurumsal hikâyeleştirme ile 6-9 ilgili hashtag.",
  },
  linkedin: {
    service: "linkedin",
    label: "LinkedIn",
    shortLabel: "in",
    charLimit: 3000,
    recommendedHashtags: "4–6 kurumsal etiket",
    description:
      "Kurumsal, akademik ve sanayi iş birliği vizyonu odaklı detaylı paylaşım",
    badgeBg: "bg-[#0A66C2] text-white",
    promptRule:
      "LinkedIn: Akademik, sanayi ve teknoloji transferi vizyonunu yansıtan, 2-3 düzenli paragraftan oluşan kurumsal metin ve 4-6 hashtag.",
  },
  twitter: {
    service: "twitter",
    label: "X (Twitter)",
    shortLabel: "X",
    charLimit: 280,
    recommendedHashtags: "2–3 öz etiket",
    description: "280 karakter sınırına uygun net, vurucu kurumsal özet",
    badgeBg: "bg-zinc-900 text-white",
    promptRule:
      "X (Twitter): Tek paragraf vurucu özet. Metin + hashtag toplam uzunluğu kesinlikle 275 karakteri aşmamalıdır (2-3 hashtag).",
  },
  threads: {
    service: "threads",
    label: "Threads",
    shortLabel: "TH",
    charLimit: 500,
    recommendedHashtags: "1–3 etiket",
    description: "500 karakter sınırına uygun yalın ve akıcı kurumsal not",
    badgeBg: "bg-zinc-900 text-white",
    promptRule:
      "Threads: 480 karakteri geçmeyen samimi ve öz kurumsal paylaşım, en fazla 2 hashtag.",
  },
  bluesky: {
    service: "bluesky",
    label: "Bluesky",
    shortLabel: "BS",
    charLimit: 300,
    recommendedHashtags: "1–2 etiket",
    description: "300 karakter sınırına uygun net kurumsal paylaşım",
    badgeBg: "bg-[#0285FF] text-white",
    promptRule:
      "Bluesky: 290 karakteri geçmeyen öz kurumsal özet ve 1-2 hashtag.",
  },
  youtube: {
    service: "youtube",
    label: "YouTube",
    shortLabel: "YT",
    charLimit: 5000,
    recommendedHashtags: "3–5 etiket",
    description: "Video / Shorts kurumsal açıklama metni",
    badgeBg: "bg-[#FF0000] text-white",
    promptRule:
      "YouTube: Bilgilendirici kurumsal açıklama metni ve 3-5 hashtag.",
  },
  tiktok: {
    service: "tiktok",
    label: "TikTok",
    shortLabel: "TT",
    charLimit: 2200,
    recommendedHashtags: "4–6 etiket",
    description: "Kısa, dinamik görsel/video açıklaması",
    badgeBg: "bg-zinc-900 text-white",
    promptRule:
      "TikTok: Genç girişimci ve öğrenci ekosistemine de hitap eden dinamik kurumsal açıklama ve 4-6 hashtag.",
  },
  googlebusiness: {
    service: "googlebusiness",
    label: "Google İşletme",
    shortLabel: "G",
    charLimit: 1500,
    recommendedHashtags: "1–2 etiket",
    description: "Google İşletme Profili kurumsal duyurusu",
    badgeBg: "bg-[#4285F4] text-white",
    promptRule:
      "Google İşletme Profili: Net kurumsal duyuru metni.",
  },
};

export function getServiceMeta(rawService: string): ServiceMetaInfo {
  const key = normalizeServiceKey(rawService);
  if (KNOWN_SERVICES[key]) {
    return KNOWN_SERVICES[key];
  }
  const cleanLabel =
    key.charAt(0).toUpperCase() + key.slice(1);
  return {
    service: key,
    label: cleanLabel,
    shortLabel: cleanLabel.slice(0, 2).toUpperCase(),
    charLimit: 2000,
    recommendedHashtags: "3–5 etiket",
    description: `${cleanLabel} kurumsal paylaşım uyarlaması`,
    badgeBg: "bg-[#14284B] text-white",
    promptRule: `${cleanLabel}: Kurumsal, yalın Türkçe paylaşım metni ve 3-5 hashtag.`,
  };
}

export const STATUS_META: Record<
  PostStatus,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  draft: {
    label: "Taslak",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-400",
  },
  pending_approval: {
    label: "Onay Bekliyor",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  revision_requested: {
    label: "Revize İstendi",
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
    dotClass: "bg-orange-500",
  },
  approved: {
    label: "Onaylandı",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
    dotClass: "bg-blue-600",
  },
  published: {
    label: "Paylaşıldı",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-600",
  },
  failed: {
    label: "Hata Oluştu",
    badgeClass: "bg-red-50 text-red-800 border-red-200",
    dotClass: "bg-red-600",
  },
};

export const GAZIANTEP_PRESET_LOCATIONS = [
  {
    name: "Gaziantep Üniversitesi TARGET TTO",
    lat: "37.0394",
    lng: "37.3142",
  },
  {
    name: "Gaziantep Teknopark",
    lat: "37.0365",
    lng: "37.3118",
  },
  {
    name: "Gaziantep Üniversitesi Rektörlüğü",
    lat: "37.0417",
    lng: "37.3168",
  },
  {
    name: "Gaziantep Sanayi Odası (GSO)",
    lat: "37.0662",
    lng: "37.3781",
  },
  {
    name: "Gaziantep Ticaret Odası (GTO)",
    lat: "37.0715",
    lng: "37.3674",
  },
  {
    name: "Gaziantep Organize Sanayi Bölgesi",
    lat: "37.1486",
    lng: "37.3458",
  },
];

// ============================================================================
// Corporate Bulk Mailing Module Types
// ============================================================================

export type SmtpPresetId =
  | "google_workspace"
  | "microsoft_365"
  | "custom_smtp";

export type MailDesignTheme = "editorial" | "navy_header" | "minimal";

export type MailCampaignStatus =
  | "draft"
  | "sending"
  | "sent"
  | "partial"
  | "failed";

export type MailSelectionMode = "all" | "tags" | "manual";

export interface SmtpPublicStatus {
  configured: boolean;
  source: "database" | "env" | "none";
  preset: SmtpPresetId;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  maskedPass: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
}

export interface MailContactRecord {
  id: string;
  email: string;
  fullName: string;
  organization: string;
  title: string;
  tags: string[];
  subscribed: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MailTemplateRecord {
  id: string;
  name: string;
  category: string;
  subject: string;
  preheader: string;
  theme: MailDesignTheme;
  eyebrow: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
  isBuiltin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MailRecipientLog {
  contactId?: string;
  email: string;
  fullName?: string;
  status: "sent" | "failed";
  messageId?: string;
  error?: string;
  sentAt: string;
}

export interface MailAttachmentRecord {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
  url: string;
}

export interface MailCampaignRecord {
  id: string;
  name: string;
  subject: string;
  preheader: string;
  theme: MailDesignTheme;
  eyebrow: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote: string;
  selectionMode: MailSelectionMode;
  targetTags: string[];
  targetContactIds: string[];
  extraEmails: string[];
  attachments: MailAttachmentRecord[];
  status: MailCampaignStatus;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  deliveryLogs: MailRecipientLog[];
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_MAIL_SEGMENTS = [
  "Akademisyenler",
  "Sanayi Paydaşları",
  "Teknopark Firmaları",
  "Girişimciler",
  "Öğrenciler",
  "Protokol & Kurumlar",
] as const;

