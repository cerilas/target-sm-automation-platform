import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getDb } from "@/db";
import { uploadedMedia } from "@/db/schema";
import type { MailAttachmentRecord } from "@/lib/types";

const MAX_SINGLE_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB per file
const MAX_TOTAL_BATCH_BYTES = 20 * 1024 * 1024; // 20 MB total safety cap for corporate SMTP (25 MB MIME limit)

const ALLOWED_EXTENSIONS: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".csv": "text/csv",
  ".txt": "text/plain",
  ".zip": "application/zip",
  ".ics": "text/calendar",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files");

    if (files.length === 0) {
      return Response.json(
        { error: "Yüklenecek ek dosya seçilmedi." },
        { status: 400 }
      );
    }

    let totalBytes = 0;
    const validFiles: Array<{ file: File; ext: string; mimeType: string }> = [];

    for (const entry of files) {
      if (!(entry instanceof File)) continue;

      const ext = path.extname(entry.name || "").toLowerCase();
      const mappedMime = ALLOWED_EXTENSIONS[ext];
      if (!mappedMime) {
        return Response.json(
          {
            error: `Desteklenmeyen dosya uzantısı (${entry.name}). PDF, Word, Excel, PowerPoint, CSV, TXT, ZIP, ICS veya görsel yükleyebilirsiniz.`,
          },
          { status: 400 }
        );
      }

      if (entry.size > MAX_SINGLE_ATTACHMENT_BYTES) {
        return Response.json(
          {
            error: `"${entry.name}" dosyası 15 MB tekil dosya sınırını aşıyor.`,
          },
          { status: 400 }
        );
      }

      totalBytes += entry.size;
      if (totalBytes > MAX_TOTAL_BATCH_BYTES) {
        return Response.json(
          {
            error:
              "Kurumsal e-posta sunucularının (Google Workspace / Outlook) 25 MB iletim sınırı nedeniyle toplam ek boyutu 20 MB'ı geçmemelidir.",
          },
          { status: 400 }
        );
      }

      validFiles.push({
        file: entry,
        ext,
        mimeType: entry.type || mappedMime,
      });
    }

    const db = await getDb();
    const uploadsDir = path.join(process.cwd(), "uploads");
    await fs.mkdir(uploadsDir, { recursive: true }).catch(() => {});

    const attachments: MailAttachmentRecord[] = [];

    for (const { file, ext, mimeType } of validFiles) {
      const id = `att_${crypto.randomUUID().slice(0, 12)}`;
      const storedFilename = `${id}${ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());

      await db.insert(uploadedMedia).values({
        filename: storedFilename,
        originalName: file.name,
        mimeType,
        base64Data: buffer.toString("base64"),
      });

      await fs
        .writeFile(path.join(uploadsDir, storedFilename), buffer)
        .catch(() => {});

      attachments.push({
        id,
        filename: storedFilename,
        originalName: file.name,
        mimeType,
        size: buffer.byteLength,
        url: `/api/uploads/${storedFilename}`,
      });
    }

    return Response.json({ attachments });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Ek dosya yüklenirken hata oluştu.";
    return Response.json({ error: message }, { status: 500 });
  }
}
