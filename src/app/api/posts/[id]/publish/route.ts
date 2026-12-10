import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { posts } from "@/db/schema";
import { publishPostViaBuffer } from "@/lib/buffer";
import { getSettingValue } from "@/lib/settings";
import type { BufferShareMode, PostRecord, PostStatus } from "@/lib/types";

function serializePost(row: typeof posts.$inferSelect): PostRecord {
  return {
    ...row,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function POST(
  request: NextRequest,
  ctx: RouteContext<"/api/posts/[id]/publish">
) {
  try {
    const { id } = await ctx.params;
    let requestedMode: BufferShareMode | null = null;

    try {
      const body = await request.json();
      if (
        body?.shareMode &&
        ["shareNow", "addToQueue", "saveToDraft"].includes(body.shareMode)
      ) {
        requestedMode = body.shareMode as BufferShareMode;
      }
    } catch {
      // Optional JSON body
    }

    const savedMode = (await getSettingValue("buffer_share_mode")).trim();
    const shareMode: BufferShareMode =
      requestedMode ||
      (savedMode === "addToQueue" || savedMode === "saveToDraft"
        ? savedMode
        : "shareNow");

    const db = await getDb();
    const [row] = await db
      .select()
      .from(posts)
      .where(eq(posts.id, id))
      .limit(1);

    if (!row) {
      return Response.json({ error: "Paylaşım bulunamadı." }, { status: 404 });
    }

    const serialized = serializePost(row);
    const forwardedHost =
      request.headers.get("x-forwarded-host") || request.headers.get("host");
    const forwardedProto =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      "https";
    const origin = forwardedHost
      ? `${forwardedProto}://${forwardedHost.split(",")[0].trim()}`
      : request.nextUrl.origin;

    const { results, allSucceeded } = await publishPostViaBuffer({
      post: serialized,
      shareMode,
      requestOrigin: origin,
    });

    const nextStatus: PostStatus = allSucceeded ? "published" : "failed";
    const now = new Date();

    await db
      .update(posts)
      .set({
        status: nextStatus,
        publishResults: results,
        publishedAt: allSucceeded ? now : row.publishedAt,
        updatedAt: now,
      })
      .where(eq(posts.id, id));

    const [updated] = await db
      .select()
      .from(posts)
      .where(eq(posts.id, id))
      .limit(1);

    return Response.json({
      post: serializePost(updated),
      allSucceeded,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Paylaşım yayınlanırken hata oluştu.";
    return Response.json({ error: message }, { status: 500 });
  }
}
