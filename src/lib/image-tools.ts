import { applyBrandFrameToCanvas } from "@/lib/brand-studio";
import type {
  ImageQualityReport,
  PlatformCropInfo,
  PostMediaOptions,
  UploadedPhoto,
} from "@/lib/types";

export interface CropPreset {
  id: string;
  label: string;
  ratio: number | null; // null = original ratio
  targetWidth: number;
  recommendedFor?: string[];
}

export const CROP_PRESETS: CropPreset[] = [
  {
    id: "1:1",
    label: "1:1 Kare",
    ratio: 1,
    targetWidth: 1080,
    recommendedFor: ["instagram", "facebook"],
  },
  {
    id: "4:5",
    label: "4:5 Dikey",
    ratio: 4 / 5,
    targetWidth: 1080,
    recommendedFor: ["instagram"],
  },
  {
    id: "1.91:1",
    label: "1.91:1 Kurumsal",
    ratio: 1.91,
    targetWidth: 1200,
    recommendedFor: ["linkedin", "facebook"],
  },
  {
    id: "16:9",
    label: "16:9 Geniş",
    ratio: 16 / 9,
    targetWidth: 1280,
    recommendedFor: ["twitter", "linkedin"],
  },
  {
    id: "original",
    label: "Orijinal Oran",
    ratio: null,
    targetWidth: 1440,
  },
];

export function getRecommendedRatioForService(
  service: string,
  naturalRatio: number
): CropPreset {
  if (service === "instagram") {
    if (naturalRatio < 0.92) {
      return CROP_PRESETS.find((p) => p.id === "4:5")!;
    }
    if (naturalRatio <= 1.25) {
      return CROP_PRESETS.find((p) => p.id === "1:1")!;
    }
    if (naturalRatio <= 1.91) {
      return CROP_PRESETS.find((p) => p.id === "original")!;
    }
    return CROP_PRESETS.find((p) => p.id === "1.91:1")!;
  }

  if (service === "linkedin" || service === "facebook") {
    if (naturalRatio < 0.75) {
      return CROP_PRESETS.find((p) => p.id === "4:5")!;
    }
    if (naturalRatio > 2.0) {
      return CROP_PRESETS.find((p) => p.id === "1.91:1")!;
    }
    if (naturalRatio >= 1.35) {
      return CROP_PRESETS.find((p) => p.id === "1.91:1")!;
    }
    return CROP_PRESETS.find((p) => p.id === "1:1")!;
  }

  if (service === "twitter") {
    if (naturalRatio >= 1.2) {
      return CROP_PRESETS.find((p) => p.id === "16:9")!;
    }
    return CROP_PRESETS.find((p) => p.id === "1:1")!;
  }

  return CROP_PRESETS.find((p) => p.id === "original")!;
}

export function isVideoFile(file: File): boolean {
  const type = (file.type || "").toLowerCase();
  if (type.startsWith("video/")) return true;
  return /\.(mp4|mov|m4v|webm)$/i.test(file.name || "");
}

export async function analyzeVideoFile(file: File): Promise<{
  width: number;
  height: number;
  durationSec: number;
  quality: ImageQualityReport;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const meta = await new Promise<{
      width: number;
      height: number;
      durationSec: number;
    }>((resolve, reject) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.onloadedmetadata = () => {
        resolve({
          width: video.videoWidth || 1080,
          height: video.videoHeight || 1920,
          durationSec: Math.round(video.duration || 0),
        });
      };
      video.onerror = () => reject(new Error("Video metadata okunamadı."));
      video.src = objectUrl;
    });

    const ratio = Number((meta.width / Math.max(1, meta.height)).toFixed(2));
    const issues: string[] = [];
    let status: "good" | "warning" | "poor" = "good";
    let score = 95;

    if (meta.width < 540 && meta.height < 540) {
      status = "poor";
      score -= 35;
      issues.push(
        `Video çözünürlüğü düşük (${meta.width}×${meta.height}). En az 720p önerilir.`
      );
    }
    if (meta.durationSec > 90) {
      if (status === "good") status = "warning";
      score -= 12;
      issues.push(
        `Video süresi ${meta.durationSec} sn. Instagram Reels ve YouTube Shorts için 90 sn altı önerilir (Story için ilk 60 sn önemlidir).`
      );
    }
    if (ratio > 1.1) {
      if (status === "good") status = "warning";
      score -= 10;
      issues.push(
        "Video yatay formatta görünüyor; Reels, Shorts ve Story için 9:16 dikey video daha yüksek etkileşim sağlar."
      );
    }

    return {
      ...meta,
      quality: {
        width: meta.width,
        height: meta.height,
        aspectRatio: ratio,
        sharpness: 85,
        brightness: 120,
        score: Math.max(0, score),
        status,
        issues,
      },
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function isHeicFile(file: File): boolean {
  const type = (file.type || "").toLowerCase();
  if (
    type === "image/heic" ||
    type === "image/heif" ||
    type === "image/heic-sequence" ||
    type === "image/heif-sequence"
  ) {
    return true;
  }
  return /\.(heic|heif)$/i.test(file.name || "");
}

/**
 * Converts iPhone HEIC/HEIF photos to high-quality JPEG in the browser
 * so previews, cropping, quality analysis, and Buffer/Instagram publishing work everywhere.
 */
export async function normalizeImageFileForUpload(file: File): Promise<File> {
  if (!isHeicFile(file)) {
    return file;
  }
  const mod = await import("heic2any");
  const heic2any = mod.default;
  const converted = await heic2any({
    blob: file,
    toType: "image/jpeg",
    quality: 0.92,
  });
  const blob = Array.isArray(converted) ? converted[0] : converted;
  const nextName = (file.name || "iphone-photo.heic").replace(
    /\.(heic|heif)$/i,
    ".jpg"
  );
  return new File([blob], nextName, { type: "image/jpeg" });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Görsel tarayıcıda yüklenemedi."));
    img.src = src;
  });
}

export async function analyzeImageQuality(
  src: string
): Promise<ImageQualityReport> {
  const img = await loadImageElement(src);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  const aspectRatio = width / Math.max(1, height);

  // Sample onto a small canvas to evaluate brightness, contrast & sharpness (Laplacian variance)
  const sampleMax = 320;
  const scale = Math.min(1, sampleMax / Math.max(width, height));
  const sw = Math.max(16, Math.round(width * scale));
  const sh = Math.max(16, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");

  let avgBrightness = 128;
  let sharpness = 80;
  let contrastStd = 45;

  if (ctx) {
    ctx.drawImage(img, 0, 0, sw, sh);
    const data = ctx.getImageData(0, 0, sw, sh).data;
    const gray = new Float32Array(sw * sh);

    let sum = 0;
    for (let i = 0; i < sw * sh; i++) {
      const idx = i * 4;
      const lum =
        0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      gray[i] = lum;
      sum += lum;
    }
    avgBrightness = sum / (sw * sh);

    let varSum = 0;
    for (let i = 0; i < sw * sh; i++) {
      const d = gray[i] - avgBrightness;
      varSum += d * d;
    }
    contrastStd = Math.sqrt(varSum / (sw * sh));

    // Discrete 4-neighbor Laplacian variance as blur metric
    let lapSum = 0;
    let lapSqSum = 0;
    let lapCount = 0;
    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const c = y * sw + x;
        const lap =
          gray[c - 1] +
          gray[c + 1] +
          gray[c - sw] +
          gray[c + sw] -
          4 * gray[c];
        lapSum += lap;
        lapSqSum += lap * lap;
        lapCount++;
      }
    }
    if (lapCount > 0) {
      const meanLap = lapSum / lapCount;
      sharpness = lapSqSum / lapCount - meanLap * meanLap;
    }
  }

  const issues: string[] = [];
  let score = 100;
  let status: "good" | "warning" | "poor" = "good";

  if (width < 480 || height < 480) {
    score -= 55;
    status = "poor";
    issues.push(
      `Çözünürlük çok düşük (${width}×${height} px). Sosyal medyada bulanık ve pikselli görünür; lütfen daha yüksek kaliteli fotoğraf yükleyin.`
    );
  } else if (width < 800 || height < 600) {
    score -= 22;
    if (status === "good") status = "warning";
    issues.push(
      `Çözünürlük orta seviyede (${width}×${height} px). Mümkünse orijinal kamera fotoğrafı kullanın.`
    );
  }

  if (sharpness < 22 && contrastStd < 30) {
    score -= 45;
    status = "poor";
    issues.push(
      "Fotoğraf aşırı bulanık veya odak dışı görünüyor. Net bir kare seçmeniz önerilir."
    );
  } else if (sharpness < 32 && contrastStd >= 30) {
    score -= 18;
    if (status === "good") status = "warning";
    issues.push("Fotoğraf hafif bulanık olabilir; önizlemeden netliği kontrol edin.");
  }

  if (avgBrightness < 32) {
    score -= 35;
    status = "poor";
    issues.push(
      "Fotoğraf çok karanlık. 'Otomatik İyileştir' seçeneğini açabilir veya daha aydınlık bir fotoğraf yükleyebilirsiniz."
    );
  } else if (avgBrightness < 55) {
    score -= 15;
    if (status === "good") status = "warning";
    issues.push("Işık biraz düşük görünüyor; 'Otomatik İyileştir' ile aydınlatabilirsiniz.");
  } else if (avgBrightness > 235) {
    score -= 22;
    if (status === "good") status = "warning";
    issues.push("Fotoğraf aşırı parlak veya ışık patlamalı görünüyor.");
  }

  if (aspectRatio < 0.78 || aspectRatio > 1.92) {
    score -= 12;
    if (status === "good") status = "warning";
    issues.push(
      "Oran Instagram için sınır dışında; platformlara göre otomatik kırpma uygulandı (isterseniz Düzenle ile ayarlayabilirsiniz)."
    );
  }

  if (contrastStd < 14) {
    score -= 35;
    status = "poor";
    issues.push("Fotoğraf çok soluk veya tek renk görünüyor.");
  }

  return {
    width,
    height,
    aspectRatio: Number(aspectRatio.toFixed(2)),
    sharpness: Math.round(sharpness),
    brightness: Math.round(avgBrightness),
    score: Math.max(0, Math.min(100, score)),
    status,
    issues,
  };
}

export interface CropRenderOptions {
  src: string;
  targetRatio: number | null;
  targetWidth: number;
  zoom?: number; // >= 1
  offsetX?: number; // -1 to 1 (0 = centered)
  offsetY?: number; // -1 to 1 (0 = centered, negative = shift crop up towards faces)
  enhance?: boolean;
  brandFrame?: {
    enabled: boolean;
    headline: string;
    subline?: string;
    category?: string;
  };
}

export async function renderCroppedBlob(opts: CropRenderOptions): Promise<{
  blob: Blob;
  width: number;
  height: number;
}> {
  const img = await loadImageElement(opts.src);
  const nw = img.naturalWidth || img.width;
  const nh = img.naturalHeight || img.height;
  const naturalRatio = nw / Math.max(1, nh);

  const desiredRatio = opts.targetRatio ?? naturalRatio;
  const zoom = Math.max(1, opts.zoom ?? 1);

  // Base crop box at zoom=1 fitting inside natural image
  let baseW = nw;
  let baseH = nh;
  if (naturalRatio > desiredRatio) {
    baseH = nh;
    baseW = nh * desiredRatio;
  } else {
    baseW = nw;
    baseH = nw / desiredRatio;
  }

  const cropW = baseW / zoom;
  const cropH = baseH / zoom;

  const maxShiftX = Math.max(0, (nw - cropW) / 2);
  const maxShiftY = Math.max(0, (nh - cropH) / 2);

  const ox = Math.max(-1, Math.min(1, opts.offsetX ?? 0));
  const oy = Math.max(-1, Math.min(1, opts.offsetY ?? 0));

  const sx = Math.max(0, Math.min(nw - cropW, (nw - cropW) / 2 + ox * maxShiftX));
  const sy = Math.max(0, Math.min(nh - cropH, (nh - cropH) / 2 + oy * maxShiftY));

  const outW = Math.min(Math.max(640, opts.targetWidth), Math.max(1080, Math.round(cropW)));
  const outH = Math.round(outW / desiredRatio);

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Görsel işleme tuvali oluşturulamadı.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (opts.enhance) {
    ctx.filter = "brightness(1.09) contrast(1.08) saturate(1.08)";
  }

  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, outW, outH);
  ctx.filter = "none";

  if (opts.brandFrame?.enabled) {
    await applyBrandFrameToCanvas(ctx, outW, outH, {
      headline: opts.brandFrame.headline,
      subline: opts.brandFrame.subline,
      category: opts.brandFrame.category,
    });
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Görsel dışa aktarılamadı."))),
      "image/jpeg",
      0.92
    );
  });

  return { blob, width: outW, height: outH };
}

export async function uploadBlobAsPhoto(
  blob: Blob,
  filename: string
): Promise<UploadedPhoto> {
  const formData = new FormData();
  formData.append("files", new File([blob], filename, { type: "image/jpeg" }));

  const res = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });
  const data = await res.json();
  if (!res.ok || !Array.isArray(data.photos) || !data.photos[0]) {
    throw new Error(data.error || "Kırpılan görsel yüklenemedi.");
  }
  return data.photos[0] as UploadedPhoto;
}

export async function autoPreparePlatformCrops(
  photo: UploadedPhoto,
  services: string[],
  quality: ImageQualityReport
): Promise<Record<string, PlatformCropInfo>> {
  const uniqueServices = Array.from(new Set(services));
  const crops: Record<string, PlatformCropInfo> = {};

  // Automatically brighten very dark photos during platform preparation
  const autoEnhance = quality.brightness < 55;

  // Cache rendered blobs by ratioId+enhance so identical ratios (e.g. LinkedIn & Facebook both 1.91:1) upload only once
  const cache = new Map<string, PlatformCropInfo>();

  for (const svc of uniqueServices) {
    const preset = getRecommendedRatioForService(svc, quality.aspectRatio);
    const cacheKey = `${preset.id}-${autoEnhance}`;

    if (cache.has(cacheKey)) {
      crops[svc] = cache.get(cacheKey)!;
      continue;
    }

    // Skip re-rendering only if original ratio is valid AND no enhancement needed AND dimensions are already neat
    if (
      preset.id === "original" &&
      !autoEnhance &&
      quality.width <= 1800 &&
      quality.height <= 1800
    ) {
      const info: PlatformCropInfo = {
        url: photo.url,
        filename: photo.filename,
        width: quality.width,
        height: quality.height,
        ratioId: "original",
        ratioLabel: "Orijinal",
        enhanced: false,
      };
      crops[svc] = info;
      cache.set(cacheKey, info);
      continue;
    }

    // Slight upward bias (-0.25) on portrait/vertical crops so heads aren't cut off
    const rendered = await renderCroppedBlob({
      src: photo.url,
      targetRatio: preset.ratio,
      targetWidth: preset.targetWidth,
      zoom: 1,
      offsetX: 0,
      offsetY: quality.aspectRatio < 1 ? -0.25 : 0,
      enhance: autoEnhance,
    });

    const baseName = photo.originalName.replace(/\.[^.]+$/, "");
    const uploaded = await uploadBlobAsPhoto(
      rendered.blob,
      `${baseName}-${svc}-${preset.id.replace(":", "x")}.jpg`
    );

    const info: PlatformCropInfo = {
      url: uploaded.url,
      filename: uploaded.filename,
      width: rendered.width,
      height: rendered.height,
      ratioId: preset.id,
      ratioLabel: preset.label,
      enhanced: autoEnhance,
      zoom: 1,
      offsetX: 0,
      offsetY: quality.aspectRatio < 1 ? -0.25 : 0,
      brandFrameEnabled: false,
    };
    crops[svc] = info;
    cache.set(cacheKey, info);
  }

  return crops;
}

export interface MediaComplianceWarning {
  id: string;
  severity: "error" | "warning";
  title: string;
  detail: string;
  photoId?: string;
}

/**
 * Evaluates uploaded images/videos dynamically against the active platforms
 * and chosen publish formats (Reels, Shorts, Story 9:16, IG Carousel).
 */
export function getMediaComplianceWarnings(params: {
  photos: UploadedPhoto[];
  mediaOptions?: PostMediaOptions | null;
  activeServices: string[];
}): MediaComplianceWarning[] {
  const { photos, mediaOptions, activeServices } = params;
  if (photos.length === 0) return [];

  const warnings: MediaComplianceWarning[] = [];
  const videos = photos.filter((p) => p.mediaType === "video");
  const images = photos.filter((p) => p.mediaType !== "video");
  const hasVideo = videos.length > 0;

  const hasIg = activeServices.includes("instagram");
  const hasFb = activeServices.includes("facebook");
  const hasYt = activeServices.includes("youtube");

  const igFmt = mediaOptions?.instagramFormat || (hasVideo ? "reel" : "post");
  const fbFmt = mediaOptions?.facebookFormat || "post";
  const alsoStory = Boolean(mediaOptions?.alsoShareStory);
  const ytShort = mediaOptions?.youtubeShort !== false;

  const storyTargeted =
    (hasIg && (igFmt === "story" || alsoStory)) ||
    (hasFb && (fbFmt === "story" || alsoStory));
  const reelsTargeted =
    hasVideo && ((hasIg && igFmt === "reel") || (hasFb && fbFmt === "reel"));

  if (hasVideo) {
    const v = videos[0];
    const vw = v.width || v.quality?.width;
    const vh = v.height || v.quality?.height;
    const ratio =
      vw && vh ? Number((vw / Math.max(1, vh)).toFixed(2)) : v.quality?.aspectRatio;
    const dur = v.durationSec || 0;

    if (photos.length > 1) {
      warnings.push({
        id: "mixed-or-multi-video",
        severity: "warning",
        title: "Tek video sınırı",
        detail:
          "Video içeren paylaşımlarda Instagram, Facebook ve YouTube yalnızca ilk videoyu yayınlar. Ek fotoğraf veya ikinci videolar dahil edilmez.",
      });
    }

    if (vw && vh && vw < 540 && vh < 540) {
      warnings.push({
        id: "video-low-res",
        severity: "error",
        title: "Video çözünürlüğü çok düşük",
        detail: `Yüklenen video ${vw}×${vh} px. Kurumsal netlik için en az 720p (tercihen 1080×1920) video yüklemeniz önerilir.`,
        photoId: v.id,
      });
    }

    if (v.size > 90 * 1024 * 1024) {
      warnings.push({
        id: "video-size-high",
        severity: "warning",
        title: "Video dosya boyutu yüksek",
        detail: `Dosya ${(v.size / (1024 * 1024)).toFixed(1)} MB boyutunda; 100 MB sınırına çok yakın olduğu için sıkıştırma önerilir.`,
        photoId: v.id,
      });
    }

    if (storyTargeted) {
      if (ratio !== undefined && ratio > 0.65) {
        warnings.push({
          id: "video-story-ratio",
          severity: "warning",
          title: "Video Story (9:16) boyutuna tam uymuyor",
          detail: `Story için tam dikey 9:16 (1080×1920) video gerekir. Bu video (${vw ?? "?"}×${vh ?? "?"}, oran ${ratio}) Story'de yanlardan kırpılabilir veya üst/alt boşluk kalabilir.`,
          photoId: v.id,
        });
      }
      if (dur > 60) {
        warnings.push({
          id: "video-story-duration",
          severity: "error",
          title: "Story video süresi 60 saniyeyi aşıyor",
          detail: `Instagram ve Facebook Story videoları en fazla 60 saniye olabilir (bu video ${dur} sn). Yayın sırasında hata almamak için 60 sn altına kısaltın veya sadece Reels seçin.`,
          photoId: v.id,
        });
      }
    }

    if (reelsTargeted) {
      if (ratio !== undefined && ratio >= 1.05) {
        warnings.push({
          id: "video-reels-landscape",
          severity: "warning",
          title: "Reels için dikey (9:16) video önerilir",
          detail: `Yüklenen video yatay formatta (${vw ?? "?"}×${vh ?? "?"}). Instagram/Facebook Reels'te yatay videolar küçülür; 9:16 dikey video daha iyi görünür.`,
          photoId: v.id,
        });
      } else if (ratio !== undefined && ratio > 0.68) {
        warnings.push({
          id: "video-reels-square",
          severity: "warning",
          title: "Reels için 9:16 dikey oran idealdir",
          detail: `Video ${vw ?? "?"}×${vh ?? "?"} (${ratio}) oranında; Reels tam ekran görünümü için 9:16 (1080×1920) önerilir.`,
          photoId: v.id,
        });
      }
      if (hasFb && fbFmt === "reel" && dur > 90) {
        warnings.push({
          id: "video-fb-reels-duration",
          severity: "warning",
          title: "Facebook Reels 90 saniye sınırı",
          detail: `Video süresi ${dur} sn; Facebook Reels 90 sn üzeri videoları reddedebilir. Facebook formatını 'Gönderi' yapmanız önerilir.`,
          photoId: v.id,
        });
      }
      if (dur > 0 && dur < 3) {
        warnings.push({
          id: "video-reels-short",
          severity: "warning",
          title: "Video süresi çok kısa",
          detail: `Video ${dur} sn uzunluğunda; Instagram Reels için en az 3 saniye önerilir.`,
          photoId: v.id,
        });
      }
    }

    if (hasYt && ytShort) {
      if (ratio !== undefined && ratio > 1.0) {
        warnings.push({
          id: "video-yt-shorts-ratio",
          severity: "warning",
          title: "YouTube Shorts dikey/kare oran ister",
          detail:
            "Yüklenen video yatay; YouTube bunu Shorts yerine normal video olarak işleyebilir. İsterseniz 'YouTube Shorts' seçeneğini kapatabilirsiniz.",
          photoId: v.id,
        });
      }
      if (dur > 60) {
        warnings.push({
          id: "video-yt-shorts-duration",
          severity: "warning",
          title: "YouTube Shorts süre uyarısı",
          detail: `Video ${dur} sn; YouTube Shorts için 60 saniye altı (tercihen dikey 9:16) format önerilir.`,
          photoId: v.id,
        });
      }
    }
  } else {
    // Photo-only checks
    if (hasYt) {
      warnings.push({
        id: "yt-needs-video",
        severity: "error",
        title: "YouTube kanalı video gerektirir",
        detail:
          "YouTube seçili ancak yalnızca fotoğraf yüklendi. YouTube paylaşımı için video eklemeli veya YouTube kanalının işaretini kaldırmalısınız.",
      });
    }

    if (hasIg && igFmt === "post") {
      if (images.length > 10) {
        warnings.push({
          id: "ig-carousel-limit",
          severity: "error",
          title: "Instagram en fazla 10 görsel destekler",
          detail: `${images.length} fotoğraf yüklü; Instagram çoklu gönderilerde en fazla 10 fotoğraf kabul eder.`,
        });
      }

      if (images.length > 1) {
        const igRatios = images
          .map((img) => {
            const c = img.platformCrops?.instagram;
            if (c?.width && c?.height) return c.width / c.height;
            if (img.width && img.height) return img.width / img.height;
            return img.quality?.aspectRatio;
          })
          .filter((r): r is number => typeof r === "number" && Number.isFinite(r));

        if (igRatios.length > 1) {
          const spread = Math.max(...igRatios) - Math.min(...igRatios);
          if (spread > 0.08) {
            warnings.push({
              id: "ig-carousel-ratio-mismatch",
              severity: "warning",
              title: "Çoklu Instagram görsellerinde oran farkı var",
              detail:
                "Instagram çoklu gönderilerde tüm fotoğrafları ilk karenin oranına göre kırpar. 'Kırp / Ayarla' ile hepsini aynı orana (örn. 1:1 Kare veya 4:5) getirmeniz önerilir.",
            });
          }
        }
      }

      for (const img of images) {
        const c = img.platformCrops?.instagram;
        const r =
          c?.width && c?.height
            ? c.width / c.height
            : img.width && img.height
              ? img.width / img.height
              : img.quality?.aspectRatio;
        if (r !== undefined && (r < 0.78 || r > 1.92)) {
          warnings.push({
            id: `ig-ratio-${img.id}`,
            severity: "warning",
            title: `${img.originalName}: Instagram oran sınırı dışında`,
            detail:
              "Instagram akışı 4:5 (0.80) ile 1.91:1 aralığını destekler. 'Kırp / Ayarla' ile Instagram oranına uyarlayın.",
            photoId: img.id,
          });
        }
      }
    }
  }

  return warnings;
}

export function getPhotoThumbnailDisplay(photo: UploadedPhoto): {
  url: string;
  hasBrandFrame: boolean;
} {
  const crops = Object.values(photo.platformCrops || {});
  const framed = crops.find((c) => c.brandFrameEnabled);
  if (framed) {
    return { url: framed.url, hasBrandFrame: true };
  }
  return { url: photo.url, hasBrandFrame: false };
}
