import { uploadBufferTusAsset } from "@/lib/buffer";
import type { UploadedPhoto } from "@/lib/types";

const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
]);

const EXT_TO_MIME: Record<string, string> = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".m4v": "video/x-m4v",
};

const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB Buffer single-request limit

function resolveVideoMimeType(file: File): string {
  const raw = (file.type || "").toLowerCase();
  if (ALLOWED_VIDEO_TYPES.has(raw)) return raw;
  const name = (file.name || "").toLowerCase();
  for (const [ext, mime] of Object.entries(EXT_TO_MIME)) {
    if (name.endsWith(ext)) return mime;
  }
  return raw;
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files");
    if (files.length === 0) {
      return Response.json(
        { error: "Yüklenecek video dosyası bulunamadı." },
        { status: 400 }
      );
    }

    const uploaded: UploadedPhoto[] = [];

    for (const entry of files) {
      if (!(entry instanceof File)) continue;

      const mimeType = resolveVideoMimeType(entry);
      if (!ALLOWED_VIDEO_TYPES.has(mimeType)) {
        return Response.json(
          {
            error: `Desteklenmeyen video formatı (${entry.name}). Lütfen MP4, MOV, M4V veya WebM yükleyin.`,
          },
          { status: 400 }
        );
      }

      if (entry.size > MAX_VIDEO_BYTES) {
        return Response.json(
          {
            error: `${entry.name} 100 MB sınırını aşıyor. Lütfen videoyu 100 MB altına sıkıştırın.`,
          },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await entry.arrayBuffer());
      const asset = await uploadBufferTusAsset({
        buffer,
        filename: entry.name || "target-video.mp4",
        mimeType,
      });

      uploaded.push({
        id: asset.id,
        filename: entry.name || `${asset.id}.mp4`,
        originalName: entry.name || "video.mp4",
        mimeType: asset.mimeType || mimeType,
        size: asset.size || entry.size,
        mediaType: "video",
        bufferAssetId: asset.id,
        url: asset.source,
        thumbnailUrl: asset.thumbnail || undefined,
        width: asset.video?.width,
        height: asset.video?.height,
        durationSec: asset.video?.durationMs
          ? Math.round(asset.video.durationMs / 1000)
          : undefined,
      });
    }

    return Response.json({ photos: uploaded });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Video yüklenirken hata oluştu.";
    return Response.json({ error: message }, { status: 500 });
  }
}
