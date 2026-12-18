import { connection, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { posts } from "@/db/schema";
import type { PostMediaOptions, PostStatus } from "@/lib/types";

function serializePost(row: typeof posts.$inferSelect) {
  return {
    ...row,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/posts/[id]">
) {
  await connection();
  const { id } = await ctx.params;
  const db = await getDb();
  const [row] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);

  if (!row) {
    return Response.json({ error: "Paylaşım bulunamadı." }, { status: 404 });
  }

  return Response.json({ post: serializePost(row) });
}

export async function PATCH(
  request: NextRequest,
  ctx: RouteContext<"/api/posts/[id]">
) {
  try {
    const { id } = await ctx.params;
    const body = await request.json();
    const db = await getDb();

    const [existing] = await db
      .select()
      .from(posts)
      .where(eq(posts.id, id))
      .limit(1);

    if (!existing) {
      return Response.json({ error: "Paylaşım bulunamadı." }, { status: 404 });
    }

    const updates: Partial<typeof posts.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof body.title === "string") updates.title = body.title.trim();
    if (Array.isArray(body.answers)) updates.answers = body.answers;
    if (Array.isArray(body.photos)) updates.photos = body.photos;
    if (body.mediaOptions !== undefined) {
      updates.mediaOptions =
        body.mediaOptions && typeof body.mediaOptions === "object"
          ? (body.mediaOptions as PostMediaOptions)
          : null;
    }
    if (typeof body.locationName === "string")
      updates.locationName = body.locationName.trim();
    if (body.locationLat !== undefined)
      updates.locationLat = body.locationLat ? String(body.locationLat) : null;
    if (body.locationLng !== undefined)
      updates.locationLng = body.locationLng ? String(body.locationLng) : null;
    if (Array.isArray(body.targetPlatforms))
      updates.targetPlatforms = body.targetPlatforms;
    if (body.variants) updates.variants = body.variants;
    if (typeof body.status === "string")
      updates.status = body.status as PostStatus;
    if (body.authorNote !== undefined)
      updates.authorNote = body.authorNote
        ? String(body.authorNote).trim()
        : null;
    if (body.reviewerNote !== undefined)
      updates.reviewerNote = body.reviewerNote
        ? String(body.reviewerNote).trim()
        : null;
    if (body.scheduledAt !== undefined)
      updates.scheduledAt = body.scheduledAt
        ? new Date(body.scheduledAt)
        : null;

    await db.update(posts).set(updates).where(eq(posts.id, id));

    const [updated] = await db
      .select()
      .from(posts)
      .where(eq(posts.id, id))
      .limit(1);

    return Response.json({ post: serializePost(updated) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Paylaşım güncellenemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  ctx: RouteContext<"/api/posts/[id]">
) {
  try {
    const { id } = await ctx.params;
    const db = await getDb();
    await db.delete(posts).where(eq(posts.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Paylaşım silinemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
