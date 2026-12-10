import fs from "node:fs/promises";
import path from "node:path";
import { connection, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { uploadedMedia } from "@/db/schema";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/uploads/[filename]">
) {
  await connection();
  const { filename } = await ctx.params;
  const safeName = path.basename(filename);

  if (!safeName || safeName !== filename) {
    return new Response("Geçersiz dosya adı", { status: 400 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const fallbackMime = MIME_BY_EXT[ext] || "application/octet-stream";
  const filePath = path.join(process.cwd(), "uploads", safeName);

  try {
    const data = await fs.readFile(filePath);
    return new Response(data, {
      status: 200,
      headers: {
        "Content-Type": fallbackMime,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    // Fallback to PostgreSQL durable storage (e.g. after Railway container redeploy)
    try {
      const db = await getDb();
      const [row] = await db
        .select()
        .from(uploadedMedia)
        .where(eq(uploadedMedia.filename, safeName))
        .limit(1);

      if (!row) {
        return new Response("Görsel bulunamadı", { status: 404 });
      }

      const buffer = Buffer.from(row.base64Data, "base64");
      return new Response(buffer, {
        status: 200,
        headers: {
          "Content-Type": row.mimeType || fallbackMime,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    } catch {
      return new Response("Görsel bulunamadı", { status: 404 });
    }
  }
}
