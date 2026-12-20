import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mailTemplates } from "@/db/schema";
import type { MailDesignTheme } from "@/lib/types";

function normalizeTheme(raw: unknown): MailDesignTheme {
  if (raw === "navy_header" || raw === "minimal" || raw === "editorial") {
    return raw;
  }
  return "editorial";
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const db = await getDb();

    const updates: Partial<typeof mailTemplates.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body.category === "string") {
      updates.category = body.category.trim() || "duyuru";
    }
    if (typeof body.subject === "string" && body.subject.trim()) {
      updates.subject = body.subject.trim();
    }
    if (typeof body.preheader === "string") {
      updates.preheader = body.preheader.trim();
    }
    if (body.theme !== undefined) {
      updates.theme = normalizeTheme(body.theme);
    }
    if (typeof body.eyebrow === "string") {
      updates.eyebrow = body.eyebrow.trim();
    }
    if (typeof body.heading === "string") {
      updates.heading = body.heading.trim();
    }
    if (typeof body.body === "string" && body.body.trim()) {
      updates.body = body.body.trim();
    }
    if (typeof body.ctaLabel === "string") {
      updates.ctaLabel = body.ctaLabel.trim();
    }
    if (typeof body.ctaUrl === "string") {
      updates.ctaUrl = body.ctaUrl.trim();
    }
    if (typeof body.footerNote === "string") {
      updates.footerNote = body.footerNote.trim();
    }

    const [updated] = await db
      .update(mailTemplates)
      .set(updates)
      .where(eq(mailTemplates.id, id))
      .returning();

    if (!updated) {
      return Response.json({ error: "Şablon bulunamadı." }, { status: 404 });
    }

    return Response.json({
      template: {
        id: updated.id,
        name: updated.name,
        category: updated.category,
        subject: updated.subject,
        preheader: updated.preheader,
        theme: normalizeTheme(updated.theme),
        eyebrow: updated.eyebrow,
        heading: updated.heading,
        body: updated.body,
        ctaLabel: updated.ctaLabel,
        ctaUrl: updated.ctaUrl,
        footerNote: updated.footerNote,
        isBuiltin: updated.isBuiltin,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Şablon güncellenemedi.";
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
    await db.delete(mailTemplates).where(eq(mailTemplates.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Şablon silinemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
