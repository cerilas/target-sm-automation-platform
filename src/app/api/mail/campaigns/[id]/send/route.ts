import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mailCampaigns, mailContacts } from "@/db/schema";
import { resolveCanvaAppOrigin } from "@/lib/canva";
import {
  sendBulkCampaignEmails,
  sendTestCorporateEmail,
  type BulkRecipientTarget,
} from "@/lib/mailer";
import { serializeCampaign } from "../../route";
import type { MailCampaignStatus, MailRecipientLog } from "@/lib/types";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const mode = String(body.mode || "send"); // "send" | "retry_failed" | "test"
    const appOrigin = resolveCanvaAppOrigin(request);

    const db = await getDb();
    const [campaign] = await db
      .select()
      .from(mailCampaigns)
      .where(eq(mailCampaigns.id, id))
      .limit(1);

    if (!campaign) {
      return Response.json({ error: "Kampanya bulunamadı." }, { status: 404 });
    }

    if (!campaign.subject.trim() || !campaign.body.trim()) {
      return Response.json(
        { error: "Gönderim öncesinde e-posta konusu ve içeriği doldurulmalıdır." },
        { status: 400 }
      );
    }

    // Preview test email mode (does not alter campaign status)
    if (mode === "test") {
      const testEmail = String(body.testEmail || "").trim();
      const sent = await sendTestCorporateEmail({
        toEmail: testEmail,
        appOrigin,
        emailContent: {
          subject: `[Önizleme] ${campaign.subject}`,
          preheader: campaign.preheader,
          theme: campaign.theme,
          eyebrow: campaign.eyebrow,
          heading: campaign.heading,
          body: campaign.body,
          ctaLabel: campaign.ctaLabel,
          ctaUrl: campaign.ctaUrl,
          footerNote: campaign.footerNote,
        },
        attachments: Array.isArray(campaign.attachments)
          ? campaign.attachments
          : [],
      });
      return Response.json({
        ok: true,
        message: `Kampanya önizleme e-postası gönderildi: ${sent.toEmail}`,
      });
    }

    const allContacts = await db.select().from(mailContacts);
    const contactByEmail = new Map(
      allContacts.map((c) => [c.email.toLowerCase(), c])
    );

    const recipientsMap = new Map<string, BulkRecipientTarget>();

    if (mode === "retry_failed") {
      const prevLogs = Array.isArray(campaign.deliveryLogs)
        ? campaign.deliveryLogs
        : [];
      for (const log of prevLogs) {
        if (log.status !== "failed") continue;
        const emailLower = log.email.toLowerCase();
        const match = contactByEmail.get(emailLower);
        if (match && !match.subscribed) continue;
        recipientsMap.set(emailLower, {
          contactId: match?.id || log.contactId,
          email: emailLower,
          fullName: match?.fullName || log.fullName,
          organization: match?.organization,
          title: match?.title,
        });
      }
    } else {
      const activeContacts = allContacts.filter((c) => c.subscribed);

      if (campaign.selectionMode === "all") {
        for (const c of activeContacts) {
          recipientsMap.set(c.email.toLowerCase(), {
            contactId: c.id,
            email: c.email.toLowerCase(),
            fullName: c.fullName,
            organization: c.organization,
            title: c.title,
          });
        }
      } else if (campaign.selectionMode === "tags") {
        const selectedTagSet = new Set(
          (Array.isArray(campaign.targetTags) ? campaign.targetTags : []).map(
            (t) => t.toLocaleLowerCase("tr-TR")
          )
        );
        for (const c of activeContacts) {
          const cTags = Array.isArray(c.tags) ? c.tags : [];
          if (
            cTags.some((t) => selectedTagSet.has(t.toLocaleLowerCase("tr-TR")))
          ) {
            recipientsMap.set(c.email.toLowerCase(), {
              contactId: c.id,
              email: c.email.toLowerCase(),
              fullName: c.fullName,
              organization: c.organization,
              title: c.title,
            });
          }
        }
      } else if (campaign.selectionMode === "manual") {
        const idSet = new Set(
          Array.isArray(campaign.targetContactIds)
            ? campaign.targetContactIds
            : []
        );
        for (const c of activeContacts) {
          if (idSet.has(c.id)) {
            recipientsMap.set(c.email.toLowerCase(), {
              contactId: c.id,
              email: c.email.toLowerCase(),
              fullName: c.fullName,
              organization: c.organization,
              title: c.title,
            });
          }
        }
      }

      const extras = Array.isArray(campaign.extraEmails)
        ? campaign.extraEmails
        : [];
      for (const rawExtra of extras) {
        const cleanExtra = String(rawExtra || "")
          .trim()
          .toLowerCase();
        if (!EMAIL_REGEX.test(cleanExtra)) continue;
        if (!recipientsMap.has(cleanExtra)) {
          const known = contactByEmail.get(cleanExtra);
          if (known && !known.subscribed) continue;
          recipientsMap.set(cleanExtra, {
            contactId: known?.id,
            email: cleanExtra,
            fullName: known?.fullName,
            organization: known?.organization,
            title: known?.title,
          });
        }
      }
    }

    const recipients = Array.from(recipientsMap.values());
    if (recipients.length === 0) {
      return Response.json(
        {
          error:
            mode === "retry_failed"
              ? "Tekrar denenecek başarısız alıcı bulunamadı."
              : "Seçilen kriterlere uygun aktif alıcı bulunamadı. Lütfen en az bir alıcı grubu veya kişi seçin.",
        },
        { status: 400 }
      );
    }

    await db
      .update(mailCampaigns)
      .set({ status: "sending", updatedAt: new Date() })
      .where(eq(mailCampaigns.id, campaign.id));

    const result = await sendBulkCampaignEmails({
      recipients,
      appOrigin,
      attachments: Array.isArray(campaign.attachments)
        ? campaign.attachments
        : [],
      campaign: {
        subject: campaign.subject,
        preheader: campaign.preheader,
        theme: campaign.theme,
        eyebrow: campaign.eyebrow,
        heading: campaign.heading,
        body: campaign.body,
        ctaLabel: campaign.ctaLabel,
        ctaUrl: campaign.ctaUrl,
        footerNote: campaign.footerNote,
      },
    });

    let mergedLogs: MailRecipientLog[] = result.logs;
    if (mode === "retry_failed" && Array.isArray(campaign.deliveryLogs)) {
      const retriedByEmail = new Map(
        result.logs.map((l) => [l.email.toLowerCase(), l])
      );
      mergedLogs = campaign.deliveryLogs.map(
        (oldLog) => retriedByEmail.get(oldLog.email.toLowerCase()) || oldLog
      );
    }

    const totalSent = mergedLogs.filter((l) => l.status === "sent").length;
    const totalFailed = mergedLogs.filter((l) => l.status === "failed").length;
    const nextStatus: MailCampaignStatus =
      totalFailed === 0
        ? "sent"
        : totalSent > 0
          ? "partial"
          : "failed";

    const now = new Date();
    const [updated] = await db
      .update(mailCampaigns)
      .set({
        status: nextStatus,
        totalRecipients: mergedLogs.length,
        sentCount: totalSent,
        failedCount: totalFailed,
        deliveryLogs: mergedLogs,
        sentAt: now,
        updatedAt: now,
      })
      .where(eq(mailCampaigns.id, campaign.id))
      .returning();

    return Response.json({
      ok: true,
      campaign: serializeCampaign(updated),
      summary: {
        total: mergedLogs.length,
        sent: totalSent,
        failed: totalFailed,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Toplu e-posta gönderimi sırasında hata oluştu.";
    return Response.json({ error: message }, { status: 500 });
  }
}
