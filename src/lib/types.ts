export type SocialPlatform = "linkedin" | "instagram" | "x";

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

export interface UploadedPhoto {
  id: string;
  url: string;
  filename: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface PlatformVariant {
  text: string;
  hashtags: string[];
}

export type PlatformVariants = Record<SocialPlatform, PlatformVariant>;

export interface PlatformPublishResult {
  status: "published" | "simulated" | "failed";
  timestamp: string;
  message?: string;
  externalUrl?: string;
}

export type PublishResultMap = Partial<Record<SocialPlatform, PlatformPublishResult>>;

export interface PostRecord {
  id: string;
  postTypeId: string;
  title: string;
  answers: PostAnswer[];
  photos: UploadedPhoto[];
  locationName: string;
  locationLat: string | null;
  locationLng: string | null;
  targetPlatforms: SocialPlatform[];
  variants: PlatformVariants;
  status: PostStatus;
  authorNote: string | null;
  reviewerNote: string | null;
  publishResults: PublishResultMap;
  scheduledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SocialAccountRecord {
  id: SocialPlatform;
  platform: SocialPlatform;
  displayName: string;
  handle: string;
  connected: boolean;
  mode: "webhook" | "simulation";
  webhookUrl: string;
  hasAccessToken?: boolean;
  lastTestedAt: string | null;
  updatedAt: string;
}

export const PLATFORM_META: Record<
  SocialPlatform,
  {
    label: string;
    shortLabel: string;
    charLimit: number;
    recommendedHashtags: string;
    description: string;
  }
> = {
  linkedin: {
    label: "LinkedIn",
    shortLabel: "in",
    charLimit: 3000,
    recommendedHashtags: "4–6 kurumsal etiket",
    description: "Kurumsal, akademik ve sanayi iş birliği odaklı detaylı paylaşım",
  },
  instagram: {
    label: "Instagram",
    shortLabel: "IG",
    charLimit: 2200,
    recommendedHashtags: "6–10 görünürlük etiketi",
    description: "Görsel odaklı, akıcı ve etkileşimi yüksek kurumsal anlatım",
  },
  x: {
    label: "X (Twitter)",
    shortLabel: "X",
    charLimit: 280,
    recommendedHashtags: "2–3 öz etiket",
    description: "280 karakter sınırına uygun net, vurucu kurumsal özet",
  },
};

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
    badgeClass: "bg-zinc-100 text-zinc-700 border-zinc-200",
    dotClass: "bg-zinc-400",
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
