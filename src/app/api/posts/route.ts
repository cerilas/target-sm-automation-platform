import crypto from "node:crypto";
import { connection, type NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { posts } from "@/db/schema";
import type {
  PlatformVariants,
  PostAnswer,
  PostMediaOptions,
  PostStatus,
  SocialPlatform,
  UploadedPhoto,
} from "@/lib/types";

function serializePost(row: typeof posts.$inferSelect) {
  return {
    ...row,
    scheduledAt: row.scheduledAt ? row.scheduledAt.toISOString() : null,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET(request: NextRequest) {
  await connection();
  const statusFilter = request.nextUrl.searchParams.get("status") as
    | PostStatus
    | null;
  const db = await getDb();

  const rows = statusFilter
    ? await db
        .select()
        .from(posts)
        .where(eq(posts.status, statusFilter))
        .orderBy(desc(posts.updatedAt))
    : await db.select().from(posts).orderBy(desc(posts.updatedAt));

  return Response.json({ posts: rows.map(serializePost) });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const postTypeId = String(body.postTypeId || "").trim();
    if (!postTypeId) {
      return Response.json(
        { error: "Paylaşım türü seçilmelidir." },
        { status: 400 }
      );
    }

    const answers: PostAnswer[] = Array.isArray(body.answers)
      ? body.answers
      : [];
    const photos: UploadedPhoto[] = Array.isArray(body.photos)
      ? body.photos
      : [];
    const targetPlatforms: SocialPlatform[] = Array.isArray(
      body.targetPlatforms
    )
      ? body.targetPlatforms
      : [];

    const variants: PlatformVariants =
      body.variants && typeof body.variants === "object" ? body.variants : {};
    const status: PostStatus = body.status || "pending_approval";
    const title =
      String(body.title || "").trim() ||
      answers.find((a) => a.value.trim())?.value.trim().slice(0, 80) ||
      "Yeni Kurumsal Paylaşım";

    const now = new Date();
    const id = crypto.randomUUID();

    const mediaOptions: PostMediaOptions | null =
      body.mediaOptions && typeof body.mediaOptions === "object"
        ? (body.mediaOptions as PostMediaOptions)
        : null;

    const record: typeof posts.$inferInsert = {
      id,
      postTypeId,
      title,
      answers,
      photos,
      mediaOptions,
      locationName: String(body.locationName || "").trim(),
      locationLat: body.locationLat ? String(body.locationLat) : null,
      locationLng: body.locationLng ? String(body.locationLng) : null,
      targetPlatforms,
      variants,
      status,
      authorNote: body.authorNote ? String(body.authorNote).trim() : null,
      reviewerNote: null,
      publishResults: {},
      scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const db = await getDb();
    await db.insert(posts).values(record);

    const [created] = await db
      .select()
      .from(posts)
      .where(eq(posts.id, id))
      .limit(1);

    return Response.json({ post: serializePost(created) }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Paylaşım kaydedilemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
