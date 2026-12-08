import fs from "node:fs/promises";
import path from "node:path";
import { connection, type NextRequest } from "next/server";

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

  const filePath = path.join(process.cwd(), "uploads", safeName);

  try {
    const data = await fs.readFile(filePath);
    const ext = path.extname(safeName).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || "application/octet-stream";

    return new Response(data, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("Görsel bulunamadı", { status: 404 });
  }
}
