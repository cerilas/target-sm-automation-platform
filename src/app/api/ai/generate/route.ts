import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { postTypes } from "@/db/schema";
import { fetchLiveBufferChannels } from "@/lib/buffer";
import { buildDemoPreview, generateWithGemini } from "@/lib/gemini";
import type {
  PlatformVariants,
  PostAnswer,
  UploadedPhoto,
} from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const postTypeId = String(body.postTypeId || "").trim();
    const demoMode = Boolean(body.demoMode);

    const db = await getDb();
    const [postType] = await db
      .select()
      .from(postTypes)
      .where(eq(postTypes.id, postTypeId))
      .limit(1);

    if (!postType) {
      return Response.json(
        { error: "Geçerli bir paylaşım türü seçilmedi." },
        { status: 400 }
      );
    }

    let services: string[] = Array.isArray(body.services)
      ? body.services.map(String)
      : [];

    if (services.length === 0) {
      const liveBuffer = await fetchLiveBufferChannels();
      services = liveBuffer.channels
        .filter((c) => c.enabled)
        .map((c) => c.service);
    }

    const answers: PostAnswer[] = Array.isArray(body.answers)
      ? body.answers
      : [];
    const photos: UploadedPhoto[] = Array.isArray(body.photos)
      ? body.photos
      : [];
    const locationName = String(body.locationName || "").trim();
    const authorNote = String(body.authorNote || "").trim();
    const revisionInstruction = String(
      body.revisionInstruction || ""
    ).trim();
    const currentVariants = body.currentVariants as
      | PlatformVariants
      | undefined;
    const includeEnglish = Boolean(body.includeEnglish);

    if (demoMode) {
      const demo = buildDemoPreview({
        postType,
        answers,
        photos,
        services,
        locationName,
        authorNote,
        revisionInstruction,
        currentVariants,
        includeEnglish,
      });
      return Response.json(demo);
    }

    const generated = await generateWithGemini({
      postType,
      answers,
      photos,
      services,
      locationName,
      authorNote,
      revisionInstruction,
      currentVariants,
      includeEnglish,
    });

    return Response.json(generated);
  } catch (error) {
    const code = (error as Error & { code?: string })?.code;
    const message =
      error instanceof Error
        ? error.message
        : "Metin üretilirken bir hata oluştu.";

    return Response.json(
      {
        error: message,
        code: code || "GENERATION_ERROR",
      },
      { status: code === "GEMINI_KEY_MISSING" ? 400 : 500 }
    );
  }
}
