import type { MailDesignTheme } from "@/lib/types";

export interface EmailRenderInput {
  subject: string;
  preheader?: string;
  theme: MailDesignTheme;
  eyebrow?: string;
  heading: string;
  body: string;
  ctaLabel?: string;
  ctaUrl?: string;
  footerNote?: string;
  appOrigin?: string;
  unsubscribeUrl?: string;
  recipient?: {
    email: string;
    fullName?: string;
    organization?: string;
    title?: string;
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function applyMergeTags(
  template: string,
  recipient?: EmailRenderInput["recipient"]
): string {
  const fullName = recipient?.fullName?.trim() || "";
  const title = recipient?.title?.trim() || "";
  const organization = recipient?.organization?.trim() || "";
  const email = recipient?.email?.trim() || "";

  const displayName =
    title && fullName
      ? `${title} ${fullName}`
      : fullName || "Değerli Paydaşımız";

  return template
    .replace(/\{\{\s*ad\s*\}\}/gi, displayName)
    .replace(/\{\{\s*isim\s*\}\}/gi, fullName || "Değerli Paydaşımız")
    .replace(/\{\{\s*unvan\s*\}\}/gi, title)
    .replace(/\{\{\s*kurum\s*\}\}/gi, organization || "Kurumunuz")
    .replace(/\{\{\s*eposta\s*\}\}/gi, email);
}

function formatInlineRichHtml(escapedLine: string): string {
  return escapedLine
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:#14284B;font-weight:600;text-decoration:underline;">$1</a>'
    )
    .replace(
      /\*\*([^*]+)\*\*/g,
      '<strong style="font-weight:600;color:#0f172a;">$1</strong>'
    )
    .replace(
      /__([^_]+)__/g,
      '<span style="text-decoration:underline;">$1</span>'
    )
    .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
}

function renderBodyBlocksToHtml(rawBody: string): string {
  const normalized = rawBody.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";

  const blocks = normalized.split(/\n{2,}/);
  const htmlBlocks: string[] = [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    const allBullets =
      lines.length > 0 && lines.every((l) => /^[-•*]\s+/.test(l));

    if (allBullets) {
      const items = lines
        .map((l) => l.replace(/^[-•*]\s+/, ""))
        .map(
          (item) =>
            `<li style="margin:0 0 8px 0;padding-left:4px;color:#334155;font-size:15px;line-height:1.65;">${formatInlineRichHtml(escapeHtml(item))}</li>`
        )
        .join("");
      htmlBlocks.push(
        `<ul style="margin:0 0 18px 0;padding:0 0 0 20px;color:#334155;">${items}</ul>`
      );
    } else {
      const subParts: string[] = [];
      let bulletBuffer: string[] = [];

      const flushBullets = () => {
        if (bulletBuffer.length === 0) return;
        const items = bulletBuffer
          .map(
            (item) =>
              `<li style="margin:0 0 8px 0;padding-left:4px;color:#334155;font-size:15px;line-height:1.65;">${formatInlineRichHtml(escapeHtml(item))}</li>`
          )
          .join("");
        subParts.push(
          `<ul style="margin:8px 0 16px 0;padding:0 0 0 20px;color:#334155;">${items}</ul>`
        );
        bulletBuffer = [];
      };

      for (const line of block.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (/^[-•]\s+/.test(trimmed)) {
          bulletBuffer.push(trimmed.replace(/^[-•]\s+/, ""));
        } else {
          flushBullets();
          subParts.push(formatInlineRichHtml(escapeHtml(trimmed)));
        }
      }
      flushBullets();

      if (subParts.length > 0) {
        const merged: string[] = [];
        let textRun: string[] = [];
        for (const part of subParts) {
          if (part.startsWith("<ul ")) {
            if (textRun.length > 0) {
              merged.push(
                `<p style="margin:0 0 12px 0;color:#334155;font-size:15px;line-height:1.7;">${textRun.join("<br />")}</p>`
              );
              textRun = [];
            }
            merged.push(part);
          } else {
            textRun.push(part);
          }
        }
        if (textRun.length > 0) {
          merged.push(
            `<p style="margin:0 0 16px 0;color:#334155;font-size:15px;line-height:1.7;">${textRun.join("<br />")}</p>`
          );
        }
        htmlBlocks.push(merged.join(""));
      }
    }
  }

  return htmlBlocks.join("");
}

export function renderCorporateEmailHtml(input: EmailRenderInput): string {
  const origin = (
    input.appOrigin ||
    (typeof window !== "undefined" ? window.location.origin : "") ||
    "https://targetsm.cerilas.com"
  ).replace(/\/$/, "");

  const mergedSubject = escapeHtml(
    applyMergeTags(input.subject || "", input.recipient)
  );
  const mergedPreheader = escapeHtml(
    applyMergeTags(input.preheader || "", input.recipient)
  );
  const mergedEyebrow = escapeHtml(
    applyMergeTags(input.eyebrow || "", input.recipient)
  );
  const mergedHeading = escapeHtml(
    applyMergeTags(input.heading || "", input.recipient)
  );
  const mergedBodyHtml = renderBodyBlocksToHtml(
    applyMergeTags(input.body || "", input.recipient)
  );
  const mergedFooterNote = escapeHtml(
    applyMergeTags(input.footerNote || "", input.recipient)
  );

  const ctaLabel = (input.ctaLabel || "").trim();
  const ctaUrl = (input.ctaUrl || "").trim();
  const hasCta = Boolean(ctaLabel && /^https?:\/\//i.test(ctaUrl));

  const logoLightUrl = `${origin}/target-logo.png`;
  const logoWhiteUrl = `${origin}/target-logo-white.png`;

  const unsubBlock = input.unsubscribeUrl
    ? `<p style="margin:10px 0 0 0;font-size:11px;line-height:1.5;color:#94a3b8;">Kurumsal bilgilendirme listesinden ayrılmak isterseniz <a href="${escapeHtml(input.unsubscribeUrl)}" target="_blank" rel="noopener noreferrer" style="color:#64748b;text-decoration:underline;">buraya tıklayabilirsiniz</a>.</p>`
    : "";

  const ctaHtml = hasCta
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0 8px 0;">
        <tr>
          <td align="center" bgcolor="${input.theme === "navy_header" ? "#E30613" : "#14284B"}" style="border-radius:10px;">
            <a href="${escapeHtml(ctaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">
              ${escapeHtml(ctaLabel)} &rarr;
            </a>
          </td>
        </tr>
      </table>`
    : "";

  if (input.theme === "minimal") {
    return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${mergedSubject}</title>
</head>
<body style="margin:0;padding:0;background-color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  ${mergedPreheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${mergedPreheader}</div>` : ""}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#ffffff;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;text-align:left;">
          <tr>
            <td style="padding-bottom:20px;border-bottom:2px solid #14284B;">
              <img src="${escapeHtml(logoLightUrl)}" alt="GAÜN TARGET Teknoloji Transfer Ofisi" width="150" style="display:block;height:auto;max-height:40px;border:0;" />
            </td>
          </tr>
          <tr>
            <td style="padding:28px 0 12px 0;">
              ${mergedEyebrow ? `<p style="margin:0 0 8px 0;font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#E30613;">${mergedEyebrow}</p>` : ""}
              ${mergedHeading ? `<h1 style="margin:0 0 20px 0;font-size:21px;line-height:1.35;font-weight:700;color:#0f172a;">${mergedHeading}</h1>` : ""}
              ${mergedBodyHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding-top:24px;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:12px;font-weight:600;color:#14284B;">Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi</p>
              ${mergedFooterNote ? `<p style="margin:4px 0 0 0;font-size:12px;color:#64748b;">${mergedFooterNote}</p>` : ""}
              ${unsubBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  if (input.theme === "navy_header") {
    return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${mergedSubject}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  ${mergedPreheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${mergedPreheader}</div>` : ""}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9;">
    <tr>
      <td align="center" style="padding:28px 14px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td bgcolor="#14284B" style="background-color:#14284B;padding:28px 32px;text-align:left;">
              <img src="${escapeHtml(logoWhiteUrl)}" alt="GAÜN TARGET TTO" width="148" style="display:block;height:auto;max-height:38px;border:0;margin-bottom:20px;" />
              ${mergedEyebrow ? `<span style="display:inline-block;padding:4px 10px;border-radius:6px;background-color:#E30613;color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:12px;">${mergedEyebrow}</span>` : ""}
              <h1 style="margin:0;font-size:22px;line-height:1.35;font-weight:700;color:#ffffff;">${mergedHeading}</h1>
            </td>
          </tr>
          <tr>
            <td style="height:4px;background-color:#E30613;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:32px;text-align:left;">
              ${mergedBodyHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td bgcolor="#f8fafc" style="background-color:#f8fafc;padding:22px 32px;border-top:1px solid #e2e8f0;text-align:left;">
              <p style="margin:0;font-size:12px;font-weight:600;color:#14284B;">Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi</p>
              ${mergedFooterNote ? `<p style="margin:4px 0 0 0;font-size:12px;color:#64748b;">${mergedFooterNote}</p>` : ""}
              <p style="margin:6px 0 0 0;font-size:11px;color:#94a3b8;">Üniversite Bulvarı, Gaziantep Üniversitesi Kampüsü · Şehitkamil / Gaziantep</p>
              ${unsubBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${mergedSubject}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  ${mergedPreheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${mergedPreheader}</div>` : ""}
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9;">
    <tr>
      <td align="center" style="padding:28px 14px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="height:5px;background:linear-gradient(90deg,#14284B 0%,#14284B 78%,#E30613 78%,#E30613 100%);background-color:#14284B;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:26px 32px 18px 32px;border-bottom:1px solid #f1f5f9;text-align:left;">
              <img src="${escapeHtml(logoLightUrl)}" alt="GAÜN TARGET Teknoloji Transfer Ofisi" width="152" style="display:block;height:auto;max-height:40px;border:0;" />
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px 32px 32px;text-align:left;">
              ${mergedEyebrow ? `<p style="margin:0 0 10px 0;font-size:11px;font-weight:700;letter-spacing:0.09em;text-transform:uppercase;color:#E30613;">${mergedEyebrow}</p>` : ""}
              <h1 style="margin:0 0 20px 0;font-size:22px;line-height:1.35;font-weight:700;color:#14284B;">${mergedHeading}</h1>
              ${mergedBodyHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td bgcolor="#f8fafc" style="background-color:#f8fafc;padding:22px 32px;border-top:1px solid #e2e8f0;text-align:left;">
              <p style="margin:0;font-size:12px;font-weight:600;color:#14284B;">Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi</p>
              ${mergedFooterNote ? `<p style="margin:4px 0 0 0;font-size:12px;color:#64748b;">${mergedFooterNote}</p>` : ""}
              <p style="margin:6px 0 0 0;font-size:11px;color:#94a3b8;">Üniversite Bulvarı, Gaziantep Üniversitesi Kampüsü · Şehitkamil / Gaziantep</p>
              ${unsubBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderPlainTextEmail(input: EmailRenderInput): string {
  const heading = applyMergeTags(input.heading || "", input.recipient).trim();
  const body = applyMergeTags(input.body || "", input.recipient)
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1 ($2)")
    .trim();

  const cta =
    input.ctaLabel && input.ctaUrl
      ? `\n\n${input.ctaLabel}: ${input.ctaUrl}`
      : "";
  const footerNote = input.footerNote
    ? `\n${applyMergeTags(input.footerNote, input.recipient)}`
    : "";
  const unsub = input.unsubscribeUrl
    ? `\nListeden ayrıl: ${input.unsubscribeUrl}`
    : "";

  return `${heading}\n${"=".repeat(Math.min(50, heading.length || 20))}\n\n${body}${cta}\n\n---\nGaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi${footerNote}${unsub}`;
}
