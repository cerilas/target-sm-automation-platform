import {
  ALLOWED_IMAGE_TYPES,
  persistMediaBuffer,
  resolveImageMimeType,
} from "@/lib/media-storage";
import type { UploadedPhoto } from "@/lib/types";

const MAX_FILE_BYTES = 15 * 1024 * 1024;

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files");

    if (files.length === 0) {
      return Response.json(
        { error: "Yüklenecek fotoğraf bulunamadı." },
        { status: 400 }
      );
    }

    const uploaded: UploadedPhoto[] = [];

    for (const entry of files) {
      if (!(entry instanceof File)) continue;

      const mimeType = resolveImageMimeType(entry);
      if (!ALLOWED_IMAGE_TYPES.has(mimeType)) {
        return Response.json(
          {
            error: `Desteklenmeyen dosya türü (${entry.name}). Lütfen JPG, PNG, WebP veya iPhone HEIC yükleyin.`,
          },
          { status: 400 }
        );
      }

      if (entry.size > MAX_FILE_BYTES) {
        return Response.json(
          { error: `${entry.name} 15 MB sınırını aşıyor.` },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await entry.arrayBuffer());
      const photo = await persistMediaBuffer({
        buffer,
        originalName: entry.name,
        mimeType,
      });
      uploaded.push(photo);
    }

    return Response.json({ photos: uploaded });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Fotoğraf yüklenirken hata oluştu.";
    return Response.json({ error: message }, { status: 500 });
  }
}
