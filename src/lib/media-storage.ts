import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { getDb } from "@/db";
import { uploadedMedia } from "@/db/schema";
import type { UploadedPhoto } from "@/lib/types";

export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

export function resolveImageMimeType(file: File): string {
  const raw = (file.type || "").toLowerCase();
  if (raw === "image/jpg") return "image/jpeg";
  if (ALLOWED_IMAGE_TYPES.has(raw)) return raw;
  const ext = path.extname(file.name || "").toLowerCase();
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return raw;
}

export async function persistMediaBuffer(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
}): Promise<UploadedPhoto> {
  const id = crypto.randomUUID();
  const ext = EXT_BY_MIME[params.mimeType] || ".jpg";
  const filename = `${id}${ext}`;
  const db = await getDb();

  await db.insert(uploadedMedia).values({
    filename,
    originalName: params.originalName,
    mimeType: params.mimeType,
    base64Data: params.buffer.toString("base64"),
  });

  const uploadsDir = path.join(process.cwd(), "uploads");
  await fs.mkdir(uploadsDir, { recursive: true }).catch(() => {});
  await fs
    .writeFile(path.join(uploadsDir, filename), params.buffer)
    .catch(() => {});

  return {
    id,
    filename,
    originalName: params.originalName,
    mimeType: params.mimeType,
    size: params.buffer.byteLength,
    url: `/api/uploads/${filename}`,
  };
}
