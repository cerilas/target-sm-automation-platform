import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { getDb } from "@/db";
import { appSettings, uploadedMedia } from "@/db/schema";
import { maskSecret } from "@/lib/settings";
import {
  applyMergeTags,
  renderCorporateEmailHtml,
  renderPlainTextEmail,
  type EmailRenderInput,
} from "@/lib/mail-template";
import type {
  MailAttachmentRecord,
  MailRecipientLog,
  SmtpPresetId,
  SmtpPublicStatus,
} from "@/lib/types";

export {
  applyMergeTags,
  renderCorporateEmailHtml,
  renderPlainTextEmail,
  type EmailRenderInput,
};

export interface EffectiveSmtpConfig {
  configured: boolean;
  source: "database" | "env" | "none";
  preset: SmtpPresetId;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
}

export const SMTP_PRESET_DEFAULTS: Record<
  SmtpPresetId,
  {
    label: string;
    host: string;
    port: number;
    secure: boolean;
    hint: string;
  }
> = {
  google_workspace: {
    label: "Google Workspace / Gmail",
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    hint: "Google hesabınızda 2 Adımlı Doğrulama açıkken oluşturulan 16 haneli Uygulama Şifresi (App Password) girilmelidir.",
  },
  microsoft_365: {
    label: "Microsoft 365 / Outlook",
    host: "smtp.office365.com",
    port: 587,
    secure: false,
    hint: "Microsoft 365 yönetici panelinden hesap için SMTP AUTH (Authenticated SMTP) açık olmalı; MFA varsa Uygulama Parolası kullanılmalıdır.",
  },
  custom_smtp: {
    label: "Üniversite / Kurumsal Özel SMTP",
    host: "",
    port: 587,
    secure: false,
    hint: "Üniversite (örn. mail.gantep.edu.tr), Yandex, Zoho veya kurumsal e-posta sunucunuzun SMTP bilgilerini girin (465 SSL veya 587 STARTTLS).",
  },
};

function inferPresetFromHost(host: string, rawPreset?: string): SmtpPresetId {
  if (
    rawPreset === "google_workspace" ||
    rawPreset === "microsoft_365" ||
    rawPreset === "custom_smtp"
  ) {
    return rawPreset;
  }
  const lower = host.toLowerCase();
  if (lower.includes("gmail.com") || lower.includes("googlemail.com")) {
    return "google_workspace";
  }
  if (
    lower.includes("office365.com") ||
    lower.includes("outlook.com") ||
    lower.includes("hotmail.com")
  ) {
    return "microsoft_365";
  }
  return "custom_smtp";
}

export async function getEffectiveSmtpConfig(
  overrides?: Partial<{
    preset: SmtpPresetId;
    host: string;
    port: number | string;
    secure: boolean;
    user: string;
    pass: string;
    fromName: string;
    fromEmail: string;
    replyTo: string;
  }>
): Promise<EffectiveSmtpConfig> {
  const db = await getDb();
  const rows = await db.select().from(appSettings);
  const map = new Map(rows.map((r) => [r.key, r.value]));

  const dbHost = (map.get("smtp_host") || "").trim();
  const dbUser = (map.get("smtp_user") || "").trim();
  const dbPass = (map.get("smtp_pass") || "").trim();

  const envHost = (process.env.SMTP_HOST || "").trim();
  const envUser = (process.env.SMTP_USER || "").trim();
  const envPass = (process.env.SMTP_PASS || "").trim();

  const useDb = Boolean(dbHost || dbUser || dbPass);
  const useEnv = !useDb && Boolean(envHost || envUser || envPass);

  const host = (
    overrides?.host !== undefined
      ? overrides.host
      : useDb
        ? dbHost
        : envHost
  ).trim();

  const rawPort =
    overrides?.port !== undefined
      ? Number(overrides.port)
      : Number(
          (useDb ? map.get("smtp_port") : process.env.SMTP_PORT) || "587"
        );
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 587;

  const rawSecureStr = useDb
    ? map.get("smtp_secure")
    : process.env.SMTP_SECURE;
  const baseSecure =
    rawSecureStr === "true" || rawSecureStr === "1" || port === 465;
  const secure =
    port === 465
      ? true
      : port === 587 || port === 25
        ? false
        : overrides?.secure !== undefined
          ? overrides.secure
          : baseSecure;

  const user = (
    overrides?.user !== undefined
      ? overrides.user
      : useDb
        ? dbUser
        : envUser
  ).trim();

  const pass =
    overrides?.pass !== undefined && overrides.pass.trim() !== ""
      ? overrides.pass.trim()
      : useDb
        ? dbPass
        : envPass;

  const fromName = (
    overrides?.fromName !== undefined
      ? overrides.fromName
      : map.get("smtp_from_name") ||
        process.env.SMTP_FROM_NAME ||
        "GAÜN TARGET Teknoloji Transfer Ofisi"
  ).trim();

  const fromEmail = (
    overrides?.fromEmail !== undefined
      ? overrides.fromEmail
      : map.get("smtp_from_email") || process.env.SMTP_FROM_EMAIL || user
  ).trim();

  const replyTo = (
    overrides?.replyTo !== undefined
      ? overrides.replyTo
      : map.get("smtp_reply_to") || process.env.SMTP_REPLY_TO || ""
  ).trim();

  const preset = inferPresetFromHost(
    host,
    overrides?.preset || map.get("smtp_preset")
  );

  const configured = Boolean(host && port && user && pass);
  const source: "database" | "env" | "none" = configured
    ? useDb || Boolean(overrides?.host || overrides?.pass)
      ? "database"
      : useEnv
        ? "env"
        : "database"
    : "none";

  return {
    configured,
    source,
    preset,
    host,
    port,
    secure,
    user,
    pass,
    fromName: fromName || "GAÜN TARGET TTO",
    fromEmail: fromEmail || user,
    replyTo,
  };
}

export async function getPublicSmtpStatus(): Promise<SmtpPublicStatus> {
  const cfg = await getEffectiveSmtpConfig();
  return {
    configured: cfg.configured,
    source: cfg.source,
    preset: cfg.preset,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    user: cfg.user,
    maskedPass: maskSecret(cfg.pass),
    fromName: cfg.fromName,
    fromEmail: cfg.fromEmail,
    replyTo: cfg.replyTo,
  };
}

export function translateSmtpError(
  error: unknown,
  config: Pick<EffectiveSmtpConfig, "host" | "port">
): string {
  const raw =
    error instanceof Error ? error.message : String(error || "SMTP hatası");
  const lower = raw.toLowerCase();
  const hostLower = config.host.toLowerCase();

  if (
    lower.includes("535") ||
    lower.includes("invalid login") ||
    lower.includes("username and password not accepted") ||
    lower.includes("authentication unsuccessful") ||
    lower.includes("eauth")
  ) {
    if (hostLower.includes("gmail")) {
      return "Kimlik doğrulama reddedildi (535). Google Workspace / Gmail hesaplarında normal şifre yerine Google Hesabım → Güvenlik → 2 Adımlı Doğrulama → Uygulama Şifreleri bölümünden alacağınız 16 haneli Uygulama Şifresini girmeniz gerekir.";
    }
    if (hostLower.includes("office365") || hostLower.includes("outlook")) {
      return "Kimlik doğrulama reddedildi (535). Microsoft 365 yönetici merkezinden bu e-posta için 'Authenticated SMTP (Kimliği Doğrulanmış SMTP)' izninin açık olduğundan ve MFA aktifse Uygulama Parolası kullandığınızdan emin olun.";
    }
    return `SMTP kullanıcı adı veya şifre doğrulanamadı. E-posta adresinizi ve şifrenizi kontrol edin (${raw}).`;
  }

  if (
    lower.includes("wrong version number") ||
    lower.includes("tls") ||
    lower.includes("ssl routines")
  ) {
    return `SSL/TLS protokol uyumsuzluğu (${config.host}:${config.port}). 465 portu için SSL/TLS açık, 587 portu için STARTTLS (SSL kapalı) seçilmelidir.`;
  }

  if (
    lower.includes("etimedout") ||
    lower.includes("econnrefused") ||
    lower.includes("enotfound") ||
    lower.includes("greeting never received")
  ) {
    return `SMTP sunucusuna bağlanılamadı (${config.host}:${config.port}). Sunucu adresini ve port numarasını kontrol edin.`;
  }

  return raw;
}

function createSmtpTransporter(config: EffectiveSmtpConfig) {
  // Strip accidental spaces in 16-char Google App Passwords (e.g. "abcd efgh ijkl mnop")
  const normalizedPass = config.host.toLowerCase().includes("gmail.com")
    ? config.pass.replace(/\s+/g, "")
    : config.pass;

  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465 ? true : config.secure && config.port !== 587,
    requireTLS: config.port === 587,
    auth: {
      user: config.user,
      pass: normalizedPass,
    },
    connectionTimeout: 12_000,
    greetingTimeout: 12_000,
    socketTimeout: 25_000,
  });
}

export async function verifySmtpConnection(
  overrides?: Parameters<typeof getEffectiveSmtpConfig>[0]
): Promise<{ ok: true; message: string; config: EffectiveSmtpConfig }> {
  const config = await getEffectiveSmtpConfig(overrides);
  if (!config.configured) {
    throw new Error(
      "SMTP sunucu adresi, kullanıcı e-postası ve şifre alanları eksiksiz girilmelidir."
    );
  }

  const transporter = createSmtpTransporter(config);
  try {
    await transporter.verify();
    return {
      ok: true,
      config,
      message: `E-posta sunucusu doğrulandı (${config.host}:${config.port} · ${config.fromEmail}).`,
    };
  } catch (err) {
    throw new Error(translateSmtpError(err, config));
  } finally {
    transporter.close();
  }
}

// ============================================================================
// Unsubscribe Signature & URL
// ============================================================================

function getUnsubscribeSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.DATABASE_URL ||
    "target-tto-mailing-unsubscribe-v1"
  );
}

export function signUnsubscribeToken(email: string): string {
  return crypto
    .createHmac("sha256", getUnsubscribeSecret())
    .update(email.trim().toLowerCase())
    .digest("hex")
    .slice(0, 24);
}

export function verifyUnsubscribeToken(email: string, sig: string): boolean {
  if (!email || !sig) return false;
  const expected = signUnsubscribeToken(email);
  if (expected.length !== sig.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}

export function buildUnsubscribeUrl(origin: string, email: string): string {
  const cleanOrigin = origin.replace(/\/$/, "");
  const normalized = email.trim().toLowerCase();
  const sig = signUnsubscribeToken(normalized);
  return `${cleanOrigin}/api/mail/unsubscribe?email=${encodeURIComponent(normalized)}&sig=${sig}`;
}

// ============================================================================
// Sending Helpers (Test Email & Throttled Bulk Campaign Delivery)
// ============================================================================

function formatAddress(name: string, email: string): string {
  const cleanName = name.replace(/["<>]/g, "").trim();
  return cleanName ? `"${cleanName}" <${email}>` : email;
}

async function resolveNodemailerAttachments(
  attachments?: MailAttachmentRecord[]
): Promise<
  Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }>
> {
  if (!Array.isArray(attachments) || attachments.length === 0) {
    return [];
  }

  const uploadsDir = path.join(process.cwd(), "uploads");
  const resolved: Array<{
    filename: string;
    content: Buffer;
    contentType?: string;
  }> = [];

  for (const att of attachments) {
    const safeFilename = path.basename(att.filename || "");
    if (!safeFilename) continue;

    let fileBuffer: Buffer | null = null;
    try {
      fileBuffer = await fs.readFile(path.join(uploadsDir, safeFilename));
    } catch {
      try {
        const db = await getDb();
        const [row] = await db
          .select()
          .from(uploadedMedia)
          .where(eq(uploadedMedia.filename, safeFilename))
          .limit(1);
        if (row) {
          fileBuffer = Buffer.from(row.base64Data, "base64");
        }
      } catch {
        fileBuffer = null;
      }
    }

    if (fileBuffer) {
      resolved.push({
        filename: att.originalName || safeFilename,
        content: fileBuffer,
        ...(att.mimeType ? { contentType: att.mimeType } : {}),
      });
    }
  }

  return resolved;
}

export async function sendTestCorporateEmail(params: {
  toEmail: string;
  appOrigin: string;
  smtpOverrides?: Parameters<typeof getEffectiveSmtpConfig>[0];
  emailContent?: Partial<EmailRenderInput>;
  attachments?: MailAttachmentRecord[];
}): Promise<{ messageId: string; toEmail: string }> {
  const toEmail = params.toEmail.trim().toLowerCase();
  if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    throw new Error("Geçerli bir test alıcı e-posta adresi girin.");
  }

  const config = await getEffectiveSmtpConfig(params.smtpOverrides);
  if (!config.configured) {
    throw new Error(
      "Önce kurumsal e-posta (SMTP) bağlantı bilgilerinizi girin."
    );
  }

  const renderData: EmailRenderInput = {
    subject:
      params.emailContent?.subject ||
      "[Test] GAÜN TARGET TTO Kurumsal E-Posta Bağlantı Testi",
    preheader:
      params.emailContent?.preheader ||
      "Kurumsal toplu e-posta altyapınız başarıyla doğrulandı.",
    theme: params.emailContent?.theme || "editorial",
    eyebrow: params.emailContent?.eyebrow ?? "KURUMSAL İLETİŞİM TESTİ",
    heading:
      params.emailContent?.heading ||
      "Kurumsal E-Posta Gönderim Altyapınız Aktif",
    body:
      params.emailContent?.body ||
      `Sayın {{ad}},

Bu test iletisi **GAÜN TARGET TTO İletişim ve Otomasyon Platformu** üzerinden kurumsal SMTP yapılandırmanızı doğrulamak amacıyla gönderilmiştir.

- **Sunucu:** ${config.host}:${config.port}
- **Gönderici:** ${config.fromName} (${config.fromEmail})

Artık alıcı gruplarınızı seçerek kurumsal duyuru, etkinlik daveti ve bültenlerinizi güvenle gönderebilirsiniz.`,
    ctaLabel: params.emailContent?.ctaLabel ?? "Platforma Dön",
    ctaUrl: params.emailContent?.ctaUrl ?? params.appOrigin,
    footerNote:
      params.emailContent?.footerNote ??
      "Bu bir sistem doğrulama e-postasıdır.",
    appOrigin: params.appOrigin,
    recipient: {
      email: toEmail,
      fullName: "TARGET TTO Yöneticisi",
      organization: "Gaziantep Üniversitesi TARGET TTO",
    },
  };

  const mailAttachments = await resolveNodemailerAttachments(
    params.attachments
  );
  const transporter = createSmtpTransporter(config);
  try {
    const info = await transporter.sendMail({
      from: formatAddress(config.fromName, config.fromEmail),
      to: toEmail,
      ...(config.replyTo ? { replyTo: config.replyTo } : {}),
      subject: applyMergeTags(renderData.subject, renderData.recipient),
      html: renderCorporateEmailHtml(renderData),
      text: renderPlainTextEmail(renderData),
      ...(mailAttachments.length > 0 ? { attachments: mailAttachments } : {}),
    });
    return { messageId: info.messageId || "ok", toEmail };
  } catch (err) {
    throw new Error(translateSmtpError(err, config));
  } finally {
    transporter.close();
  }
}

export interface BulkRecipientTarget {
  contactId?: string;
  email: string;
  fullName?: string;
  organization?: string;
  title?: string;
}

export async function sendBulkCampaignEmails(params: {
  recipients: BulkRecipientTarget[];
  campaign: Omit<EmailRenderInput, "recipient" | "unsubscribeUrl">;
  attachments?: MailAttachmentRecord[];
  appOrigin: string;
}): Promise<{
  logs: MailRecipientLog[];
  sentCount: number;
  failedCount: number;
}> {
  const config = await getEffectiveSmtpConfig();
  if (!config.configured) {
    throw new Error(
      "Kurumsal e-posta (SMTP) ayarları henüz yapılmamış. Bağlantılar & Ayarlar sayfasından e-posta hesabınızı bağlayın."
    );
  }

  // Use pooled connections for reliable corporate SMTP throughput without opening a new TCP handshake per recipient
  const normalizedPass = config.host.toLowerCase().includes("gmail.com")
    ? config.pass.replace(/\s+/g, "")
    : config.pass;

  const transporter = nodemailer.createTransport({
    pool: true,
    maxConnections: 2,
    maxMessages: 80,
    rateDelta: 1000,
    rateLimit: 4, // 4 emails/sec keeps Google Workspace, Microsoft 365 & university SMTP happy
    host: config.host,
    port: config.port,
    secure: config.port === 465 ? true : config.secure && config.port !== 587,
    requireTLS: config.port === 587,
    auth: {
      user: config.user,
      pass: normalizedPass,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });

  const logs: MailRecipientLog[] = [];
  let sentCount = 0;
  let failedCount = 0;

  try {
    await transporter.verify();
  } catch (err) {
    transporter.close();
    throw new Error(translateSmtpError(err, config));
  }

  // Load attachment buffers once into memory before pooled recipient delivery
  const mailAttachments = await resolveNodemailerAttachments(
    params.attachments
  );

  try {
    for (const recipient of params.recipients) {
      const cleanEmail = recipient.email.trim().toLowerCase();
      const unsubUrl = buildUnsubscribeUrl(params.appOrigin, cleanEmail);

      const renderInput: EmailRenderInput = {
        ...params.campaign,
        appOrigin: params.appOrigin,
        unsubscribeUrl: unsubUrl,
        recipient: {
          email: cleanEmail,
          fullName: recipient.fullName,
          organization: recipient.organization,
          title: recipient.title,
        },
      };

      const personalizedSubject = applyMergeTags(
        params.campaign.subject,
        renderInput.recipient
      );

      try {
        const info = await transporter.sendMail({
          from: formatAddress(config.fromName, config.fromEmail),
          to: recipient.fullName?.trim()
            ? formatAddress(recipient.fullName, cleanEmail)
            : cleanEmail,
          ...(config.replyTo ? { replyTo: config.replyTo } : {}),
          subject: personalizedSubject,
          html: renderCorporateEmailHtml(renderInput),
          text: renderPlainTextEmail(renderInput),
          headers: {
            "List-Unsubscribe": `<${unsubUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
          ...(mailAttachments.length > 0
            ? { attachments: mailAttachments }
            : {}),
        });

        sentCount += 1;
        logs.push({
          contactId: recipient.contactId,
          email: cleanEmail,
          fullName: recipient.fullName,
          status: "sent",
          messageId: info.messageId,
          sentAt: new Date().toISOString(),
        });
      } catch (err) {
        failedCount += 1;
        logs.push({
          contactId: recipient.contactId,
          email: cleanEmail,
          fullName: recipient.fullName,
          status: "failed",
          error: translateSmtpError(err, config),
          sentAt: new Date().toISOString(),
        });
      }
    }
  } finally {
    transporter.close();
  }

  return { logs, sentCount, failedCount };
}
