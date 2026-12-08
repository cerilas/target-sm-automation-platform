import { connection } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { postTypes } from "@/db/schema";
import type { PostTypeQuestion } from "@/lib/types";

export async function GET() {
  await connection();
  const db = await getDb();
  const items = await db
    .select()
    .from(postTypes)
    .orderBy(asc(postTypes.sortOrder), asc(postTypes.createdAt));

  return Response.json({ postTypes: items });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    const promptHint = String(body.promptHint || "").trim();
    const rawQuestions = Array.isArray(body.questions) ? body.questions : [];

    if (!name) {
      return Response.json(
        { error: "Paylaşım türü adı zorunludur." },
        { status: 400 }
      );
    }

    const questions: PostTypeQuestion[] = rawQuestions
      .map((q: Record<string, unknown>, idx: number) => ({
        id: String(q.id || `q_${idx + 1}`),
        label: String(q.label || "").trim(),
        placeholder: String(q.placeholder || "").trim(),
        required: q.required !== false,
      }))
      .filter((q: PostTypeQuestion) => q.label.length > 0);

    if (questions.length === 0) {
      return Response.json(
        { error: "En az 1 soru tanımlanmalıdır." },
        { status: 400 }
      );
    }

    const slug =
      String(body.id || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, "_") ||
      `${name
        .toLowerCase()
        .replace(/ğ/g, "g")
        .replace(/ü/g, "u")
        .replace(/ş/g, "s")
        .replace(/ı/g, "i")
        .replace(/ö/g, "o")
        .replace(/ç/g, "c")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")}_${Date.now().toString(36)}`;

    const db = await getDb();
    const existing = await db.select().from(postTypes);

    const record = {
      id: slug,
      name,
      description: description || `${name} kurumsal paylaşım şablonu`,
      icon: String(body.icon || "sparkles"),
      questions,
      promptHint,
      sortOrder: existing.length + 1,
    };

    await db
      .insert(postTypes)
      .values(record)
      .onConflictDoUpdate({
        target: postTypes.id,
        set: {
          name: record.name,
          description: record.description,
          icon: record.icon,
          questions: record.questions,
          promptHint: record.promptHint,
        },
      });

    return Response.json({ postType: record });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Paylaşım türü kaydedilemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
