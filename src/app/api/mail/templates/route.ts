import crypto from "node:crypto";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { mailTemplates } from "@/db/schema";
import type { MailDesignTheme, MailTemplateRecord } from "@/lib/types";

function normalizeTheme(raw: unknown): MailDesignTheme {
  if (raw === "navy_header" || raw === "minimal" || raw === "editorial") {
    return raw;
  }
  return "editorial";
}

function serializeTemplate(
  row: typeof mailTemplates.$inferSelect
): MailTemplateRecord {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    subject: row.subject,
    preheader: row.preheader,
    theme: normalizeTheme(row.theme),
    eyebrow: row.eyebrow,
    heading: row.heading,
    body: row.body,
    ctaLabel: row.ctaLabel,
    ctaUrl: row.ctaUrl,
    footerNote: row.footerNote,
    isBuiltin: row.isBuiltin,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET() {
  await connection();
  const db = await getDb();
  const rows = await db
    .select()
    .from(mailTemplates)
    .orderBy(desc(mailTemplates.isBuiltin), desc(mailTemplates.updatedAt));

  return Response.json({
    templates: rows.map(serializeTemplate),
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body.name || "").trim();
    const subject = String(body.subject || "").trim();
    const heading = String(body.heading || "").trim();
    const mailBody = String(body.body || "").trim();

    if (!name || !subject || !mailBody) {
      return Response.json(
        {
          error:
            "Şablon adı, e-posta konusu ve içerik alanları zorunludur.",
        },
        { status: 400 }
      );
    }

    const db = await getDb();
    const now = new Date();
    const [inserted] = await db
      .insert(mailTemplates)
      .values({
        id: `tpl_${crypto.randomUUID().slice(0, 10)}`,
        name,
        category: String(body.category || "duyuru").trim() || "duyuru",
        subject,
        preheader: String(body.preheader || "").trim(),
        theme: normalizeTheme(body.theme),
        eyebrow: String(body.eyebrow || "").trim(),
        heading: heading || subject,
        body: mailBody,
        ctaLabel: String(body.ctaLabel || "").trim(),
        ctaUrl: String(body.ctaUrl || "").trim(),
        footerNote: String(body.footerNote || "").trim(),
        isBuiltin: false,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return Response.json({ template: serializeTemplate(inserted) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Şablon kaydedilemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
