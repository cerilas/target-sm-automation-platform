import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mailContacts } from "@/db/schema";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normalizeTags(raw: unknown): string[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
      ? raw.split(/[,;|]+/)
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of arr) {
    const clean = String(item || "").trim();
    if (!clean) continue;
    const key = clean.toLocaleLowerCase("tr-TR");
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const db = await getDb();

    const updates: Partial<typeof mailContacts.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof body.email === "string") {
      const cleanEmail = body.email.trim().toLowerCase();
      if (!EMAIL_REGEX.test(cleanEmail)) {
        return Response.json(
          { error: "Geçerli bir e-posta adresi girin." },
          { status: 400 }
        );
      }
      updates.email = cleanEmail;
    }

    if (typeof body.fullName === "string") {
      updates.fullName = body.fullName.trim();
    }
    if (typeof body.organization === "string") {
      updates.organization = body.organization.trim();
    }
    if (typeof body.title === "string") {
      updates.title = body.title.trim();
    }
    if (body.tags !== undefined) {
      updates.tags = normalizeTags(body.tags);
    }
    if (typeof body.subscribed === "boolean") {
      updates.subscribed = body.subscribed;
    }
    if (typeof body.notes === "string") {
      updates.notes = body.notes.trim();
    }

    const [updated] = await db
      .update(mailContacts)
      .set(updates)
      .where(eq(mailContacts.id, id))
      .returning();

    if (!updated) {
      return Response.json({ error: "Alıcı bulunamadı." }, { status: 404 });
    }

    return Response.json({
      contact: {
        id: updated.id,
        email: updated.email,
        fullName: updated.fullName,
        organization: updated.organization,
        title: updated.title,
        tags: Array.isArray(updated.tags) ? updated.tags : [],
        subscribed: updated.subscribed,
        notes: updated.notes,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Alıcı güncellenemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = await getDb();
    await db.delete(mailContacts).where(eq(mailContacts.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Alıcı silinemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
