import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { getDb } from "@/db";
import { uploadedMedia } from "@/db/schema";
import type { UploadedPhoto } from "@/lib/types";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

function resolveMimeType(file: File): string {
  const raw = (file.type || "").toLowerCase();
  if (raw === "image/jpg") return "image/jpeg";
  if (ALLOWED_TYPES.has(raw)) return raw;
  const ext = path.extname(file.name || "").toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return raw;
}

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

    const uploadsDir = path.join(process.cwd(), "uploads");
    await fs.mkdir(uploadsDir, { recursive: true }).catch(() => {});

    const db = await getDb();
    const uploaded: UploadedPhoto[] = [];

    for (const entry of files) {
      if (!(entry instanceof File)) continue;

      const mimeType = resolveMimeType(entry);
      if (!ALLOWED_TYPES.has(mimeType)) {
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

      const id = crypto.randomUUID();
      const ext = EXT_BY_MIME[mimeType] || ".jpg";
      const filename = `${id}${ext}`;
      const buffer = Buffer.from(await entry.arrayBuffer());

      // Persist in PostgreSQL so container redeployments on Railway never lose images
      await db.insert(uploadedMedia).values({
        filename,
        originalName: entry.name,
        mimeType,
        base64Data: buffer.toString("base64"),
      });

      // Also write local disk cache for fast reads
      await fs
        .writeFile(path.join(uploadsDir, filename), buffer)
        .catch(() => {});

      uploaded.push({
        id,
        filename,
        originalName: entry.name,
        mimeType,
        size: entry.size,
        url: `/api/uploads/${filename}`,
      });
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
