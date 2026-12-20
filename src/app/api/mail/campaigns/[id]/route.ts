import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mailCampaigns } from "@/db/schema";
import { serializeCampaign } from "../route";
import type {
  MailAttachmentRecord,
  MailDesignTheme,
  MailSelectionMode,
} from "@/lib/types";

function normalizeTheme(raw: unknown): MailDesignTheme {
  if (raw === "navy_header" || raw === "minimal" || raw === "editorial") {
    return raw;
  }
  return "editorial";
}

function normalizeSelectionMode(raw: unknown): MailSelectionMode {
  if (raw === "all" || raw === "tags" || raw === "manual") {
    return raw;
  }
  return "tags";
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const db = await getDb();

    const updates: Partial<typeof mailCampaigns.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof body.name === "string") {
      updates.name = body.name.trim() || "Adsız E-Posta Taslağı";
    }
    if (typeof body.subject === "string") {
      updates.subject = body.subject.trim() || "Adsız E-Posta Taslağı";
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
    if (typeof body.body === "string") {
      updates.body = body.body;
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
    if (body.selectionMode !== undefined) {
      updates.selectionMode = normalizeSelectionMode(body.selectionMode);
    }
    if (Array.isArray(body.targetTags)) {
      updates.targetTags = body.targetTags.map(String).filter(Boolean);
    }
    if (Array.isArray(body.targetContactIds)) {
      updates.targetContactIds = body.targetContactIds
        .map(String)
        .filter(Boolean);
    }
    if (Array.isArray(body.extraEmails)) {
      updates.extraEmails = body.extraEmails
        .map((e: unknown) => String(e || "").trim().toLowerCase())
        .filter(Boolean);
    }
    if (Array.isArray(body.attachments)) {
      updates.attachments = (
        body.attachments as MailAttachmentRecord[]
      ).filter((a) => a && typeof a.filename === "string");
    }

    const [updated] = await db
      .update(mailCampaigns)
      .set(updates)
      .where(eq(mailCampaigns.id, id))
      .returning();

    if (!updated) {
      return Response.json({ error: "Taslak bulunamadı." }, { status: 404 });
    }

    return Response.json({ campaign: serializeCampaign(updated) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Taslak güncellenemedi.";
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
    await db.delete(mailCampaigns).where(eq(mailCampaigns.id, id));
    return Response.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Kampanya silinemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
