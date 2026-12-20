import crypto from "node:crypto";
import { connection } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { mailCampaigns } from "@/db/schema";
import type {
  MailAttachmentRecord,
  MailCampaignRecord,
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

export function serializeCampaign(
  row: typeof mailCampaigns.$inferSelect
): MailCampaignRecord {
  return {
    id: row.id,
    name: row.name,
    subject: row.subject,
    preheader: row.preheader,
    theme: normalizeTheme(row.theme),
    eyebrow: row.eyebrow,
    heading: row.heading,
    body: row.body,
    ctaLabel: row.ctaLabel,
    ctaUrl: row.ctaUrl,
    footerNote: row.footerNote,
    selectionMode: normalizeSelectionMode(row.selectionMode),
    targetTags: Array.isArray(row.targetTags) ? row.targetTags : [],
    targetContactIds: Array.isArray(row.targetContactIds)
      ? row.targetContactIds
      : [],
    extraEmails: Array.isArray(row.extraEmails) ? row.extraEmails : [],
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    status: row.status,
    totalRecipients: row.totalRecipients,
    sentCount: row.sentCount,
    failedCount: row.failedCount,
    deliveryLogs: Array.isArray(row.deliveryLogs) ? row.deliveryLogs : [],
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET() {
  await connection();
  const db = await getDb();
  const rows = await db
    .select()
    .from(mailCampaigns)
    .orderBy(desc(mailCampaigns.updatedAt));

  return Response.json({
    campaigns: rows.map(serializeCampaign),
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const subject = String(body.subject || "").trim() || "Adsız E-Posta Taslağı";
    const name = String(body.name || "").trim() || subject;
    const heading = String(body.heading || "").trim() || subject;
    const mailBody = String(body.body || "");

    const db = await getDb();
    const now = new Date();
    const [inserted] = await db
      .insert(mailCampaigns)
      .values({
        id: `cmp_${crypto.randomUUID().slice(0, 12)}`,
        name,
        subject,
        preheader: String(body.preheader || "").trim(),
        theme: normalizeTheme(body.theme),
        eyebrow: String(body.eyebrow || "").trim(),
        heading,
        body: mailBody,
        ctaLabel: String(body.ctaLabel || "").trim(),
        ctaUrl: String(body.ctaUrl || "").trim(),
        footerNote: String(body.footerNote || "").trim(),
        selectionMode: normalizeSelectionMode(body.selectionMode),
        targetTags: Array.isArray(body.targetTags)
          ? body.targetTags.map(String).filter(Boolean)
          : [],
        targetContactIds: Array.isArray(body.targetContactIds)
          ? body.targetContactIds.map(String).filter(Boolean)
          : [],
        extraEmails: Array.isArray(body.extraEmails)
          ? body.extraEmails
              .map((e: unknown) => String(e || "").trim().toLowerCase())
              .filter(Boolean)
          : [],
        attachments: Array.isArray(body.attachments)
          ? (body.attachments as MailAttachmentRecord[]).filter(
              (a) => a && typeof a.filename === "string"
            )
          : [],
        status: "draft",
        totalRecipients: 0,
        sentCount: 0,
        failedCount: 0,
        deliveryLogs: [],
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    return Response.json({ campaign: serializeCampaign(inserted) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Taslak kaydedilemedi.";
    return Response.json({ error: message }, { status: 500 });
  }
}
