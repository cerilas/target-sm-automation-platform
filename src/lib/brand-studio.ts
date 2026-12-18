import { loadImageElement, uploadBlobAsPhoto } from "@/lib/image-tools";
import type { PlatformCropInfo, UploadedPhoto } from "@/lib/types";

export type PosterTemplateId = "editorial" | "executive" | "split" | "spotlight";

export type CategoryIconId =
  | "none"
  | "megaphone"
  | "rocket"
  | "handshake"
  | "award"
  | "calendar"
  | "sparkles"
  | "graduation"
  | "globe"
  | "lightbulb";

export const CATEGORY_ICONS: Array<{
  id: CategoryIconId;
  label: string;
  svgBody: string;
}> = [
  { id: "none", label: "İkonsuz", svgBody: "" },
  {
    id: "megaphone",
    label: "Duyuru",
    svgBody:
      '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  },
  {
    id: "rocket",
    label: "Proje",
    svgBody:
      '<path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/>',
  },
  {
    id: "handshake",
    label: "İş Birliği",
    svgBody:
      '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>',
  },
  {
    id: "award",
    label: "Başarı",
    svgBody:
      '<path d="m15.477 12.89 1.515 8.526a.5.5 0 0 1-.81.47l-3.58-2.687a1 1 0 0 0-1.197 0l-3.586 2.686a.5.5 0 0 1-.81-.469l1.514-8.526"/><circle cx="12" cy="8" r="6"/>',
  },
  {
    id: "calendar",
    label: "Etkinlik",
    svgBody:
      '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  },
  {
    id: "sparkles",
    label: "Çağrı",
    svgBody:
      '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
  },
  {
    id: "graduation",
    label: "Akademik",
    svgBody:
      '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  },
  {
    id: "globe",
    label: "Global",
    svgBody:
      '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  },
  {
    id: "lightbulb",
    label: "İnovasyon",
    svgBody:
      '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  },
];

export interface BrandFrameOptions {
  headline: string;
  subline?: string;
  category?: string;
}

export interface PosterRenderOptions {
  category: string;
  categoryIcon?: CategoryIconId;
  headline: string;
  body: string;
  footerNote?: string;
  template: PosterTemplateId;
  width: number;
  height: number;
}

export interface RichTextSegment {
  text: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

/**
 * Parses lightweight inline formatting tokens (**bold**, *italic*, ***bold italic***, __underline__)
 * while preserving plain text cleanly if markers are unmatched.
 */
export function parseRichSegments(input: string): RichTextSegment[] {
  if (!input) return [];
  const pattern = /(\*\*\*[^*\n]+?\*\*\*|\*\*[^*\n]+?\*\*|\*[^*\n]+?\*|__[^_\n]+?__)/g;
  const segments: RichTextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: input.slice(lastIndex, match.index),
        bold: false,
        italic: false,
        underline: false,
      });
    }
    const token = match[0];
    if (token.startsWith("***") && token.endsWith("***")) {
      segments.push({
        text: token.slice(3, -3),
        bold: true,
        italic: true,
        underline: false,
      });
    } else if (token.startsWith("**") && token.endsWith("**")) {
      segments.push({
        text: token.slice(2, -2),
        bold: true,
        italic: false,
        underline: false,
      });
    } else if (token.startsWith("__") && token.endsWith("__")) {
      segments.push({
        text: token.slice(2, -2),
        bold: false,
        italic: false,
        underline: true,
      });
    } else {
      segments.push({
        text: token.slice(1, -1),
        bold: false,
        italic: true,
        underline: false,
      });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < input.length) {
    segments.push({
      text: input.slice(lastIndex),
      bold: false,
      italic: false,
      underline: false,
    });
  }

  return segments;
}

function setRichFont(
  ctx: CanvasRenderingContext2D,
  fontSize: number,
  fontStack: string,
  bold: boolean,
  italic: boolean
) {
  ctx.font = `${italic ? "italic " : ""}${bold ? "700" : "400"} ${fontSize}px ${fontStack}`;
}

function drawRichBodyLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  fontSize: number,
  lineHeight: number,
  maxLines: number,
  fontStack: string,
  fillStyle: string
) {
  type WordRun = {
    text: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    width: number;
  };

  const paragraphs = text.split(/\r?\n/);
  const wrappedLines: WordRun[][] = [];

  for (const para of paragraphs) {
    if (wrappedLines.length >= maxLines) break;
    const segments = parseRichSegments(para);
    const runs: WordRun[] = [];

    for (const seg of segments) {
      const parts = seg.text.split(/(\s+)/).filter((p) => p.length > 0);
      setRichFont(ctx, fontSize, fontStack, seg.bold, seg.italic);
      for (const part of parts) {
        runs.push({
          text: part,
          bold: seg.bold,
          italic: seg.italic,
          underline: seg.underline,
          width: ctx.measureText(part).width,
        });
      }
    }

    if (runs.length === 0) {
      wrappedLines.push([]);
      continue;
    }

    let currentLine: WordRun[] = [];
    let currentWidth = 0;

    for (const run of runs) {
      const isSpace = /^\s+$/.test(run.text);
      if (currentLine.length === 0 && isSpace) continue;

      if (currentWidth + run.width <= maxWidth || currentLine.length === 0) {
        currentLine.push(run);
        currentWidth += run.width;
      } else {
        while (
          currentLine.length > 0 &&
          /^\s+$/.test(currentLine[currentLine.length - 1].text)
        ) {
          currentLine.pop();
        }
        wrappedLines.push(currentLine);
        if (wrappedLines.length >= maxLines) {
          currentLine = [];
          break;
        }
        currentLine = isSpace ? [] : [run];
        currentWidth = isSpace ? 0 : run.width;
      }
    }

    if (currentLine.length > 0 && wrappedLines.length < maxLines) {
      while (
        currentLine.length > 0 &&
        /^\s+$/.test(currentLine[currentLine.length - 1].text)
      ) {
        currentLine.pop();
      }
      if (currentLine.length > 0) {
        wrappedLines.push(currentLine);
      }
    }
  }

  ctx.save();
  ctx.fillStyle = fillStyle;
  ctx.strokeStyle = fillStyle;
  ctx.lineWidth = Math.max(1.5, Math.round(fontSize * 0.065));

  let y = startY;
  for (const line of wrappedLines.slice(0, maxLines)) {
    let cursorX = x;
    for (const run of line) {
      setRichFont(ctx, fontSize, fontStack, run.bold, run.italic);
      ctx.fillText(run.text, cursorX, y);
      if (run.underline && run.text.trim().length > 0) {
        const underlineY = y + Math.max(3, Math.round(fontSize * 0.14));
        ctx.beginPath();
        ctx.moveTo(cursorX, underlineY);
        ctx.lineTo(cursorX + run.width, underlineY);
        ctx.stroke();
      }
      cursorX += run.width;
    }
    y += lineHeight;
  }
  ctx.restore();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${current} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines) break;
    }
  }
  if (lines.length < maxLines && current) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1];
    while (ctx.measureText(last + "…").width > maxWidth && last.length > 4) {
      lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1);
    }
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function drawCategoryIcon(
  ctx: CanvasRenderingContext2D,
  iconId: CategoryIconId | undefined,
  x: number,
  y: number,
  size: number,
  color: string
) {
  if (!iconId || iconId === "none") return;
  const spec = CATEGORY_ICONS.find((i) => i.id === iconId);
  if (!spec || !spec.svgBody) return;

  try {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${spec.svgBody}</svg>`;
    const img = await loadImageElement(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    );
    ctx.drawImage(img, x, y, size, size);
  } catch {
    // Graceful skip if icon fails to render
  }
}

async function drawGaunWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  variant: "dark" | "white",
  centerXRatio = 0.82,
  centerYRatio = 0.78
) {
  try {
    const logoPath =
      variant === "white" ? "/gaun-logo-white.png" : "/gaun-logo.png";
    const seal = await loadImageElement(logoPath);
    const size = Math.round(Math.min(width, height) * 0.56);

    ctx.save();
    ctx.globalAlpha = variant === "white" ? 0.075 : 0.065;
    ctx.translate(width * centerXRatio, height * centerYRatio);
    ctx.rotate((-12 * Math.PI) / 180);
    ctx.drawImage(seal, -size / 2, -size / 2, size, size);
    ctx.restore();
  } catch {
    // Graceful skip if watermark fails to load
  }
}

async function drawTargetLogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  logoHeight: number,
  variant: "dark" | "white",
  withShadow = false
) {
  try {
    const logoPath =
      variant === "white" ? "/target-logo-white.png" : "/target-logo.png";
    const logo = await loadImageElement(logoPath);
    const logoW = Math.round(
      (logo.naturalWidth / Math.max(1, logo.naturalHeight)) * logoHeight
    );

    ctx.save();
    if (withShadow) {
      ctx.shadowColor = "rgba(15, 23, 42, 0.55)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 2;
    }
    ctx.drawImage(logo, x, y, logoW, logoHeight);
    ctx.restore();
  } catch {
    // Graceful skip if logo fails to load
  }
}

export async function applyBrandFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: BrandFrameOptions
) {
  const pad = Math.round(width * 0.045);

  const gradHeight = Math.round(height * 0.42);
  const grad = ctx.createLinearGradient(0, height - gradHeight, 0, height);
  grad.addColorStop(0, "rgba(15, 29, 54, 0)");
  grad.addColorStop(0.42, "rgba(15, 29, 54, 0.72)");
  grad.addColorStop(1, "rgba(15, 29, 54, 0.94)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - gradHeight, width, gradHeight);

  await drawTargetLogo(
    ctx,
    pad,
    pad,
    Math.round(Math.min(width, height) * 0.056),
    "white",
    true
  );

  const textMaxW = width - pad * 2;
  const subSize = Math.max(18, Math.round(width * 0.022));
  const headSize = Math.max(26, Math.round(width * 0.036));

  ctx.font = `700 ${headSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const headlineText =
    opts.headline.trim() || "Gaziantep Üniversitesi TARGET TTO";
  const headLines = wrapLines(ctx, headlineText, textMaxW, 2);

  const sublineText = (opts.subline || "").trim();
  const hasSub = sublineText.length > 0;
  const lineH = Math.round(headSize * 1.24);
  const blockH =
    headLines.length * lineH + (hasSub ? Math.round(subSize * 1.6) : 0);

  let cursorY = height - pad - blockH;

  ctx.fillStyle = "#E30613";
  drawRoundedRect(
    ctx,
    pad,
    cursorY - Math.round(headSize * 0.48),
    Math.round(width * 0.08),
    Math.max(4, Math.round(width * 0.005)),
    3
  );
  ctx.fill();

  if (opts.category?.trim()) {
    const catSize = Math.max(14, Math.round(width * 0.017));
    ctx.font = `700 ${catSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillText(
      opts.category.trim().toLocaleUpperCase("tr-TR"),
      pad + Math.round(width * 0.095),
      cursorY - Math.round(headSize * 0.33)
    );
  }

  ctx.font = `700 ${headSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = "#FFFFFF";
  for (const line of headLines) {
    ctx.fillText(line, pad, cursorY + headSize * 0.85);
    cursorY += lineH;
  }

  if (hasSub) {
    ctx.font = `500 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = "rgba(226, 232, 240, 0.92)";
    ctx.fillText(sublineText, pad, cursorY + Math.round(subSize * 0.95));
  }
}

export async function renderPosterBlob(
  opts: PosterRenderOptions
): Promise<Blob> {
  const { width, height, template } = opts;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Afiş tuvali oluşturulamadı.");
  }

  const fontStack =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const pad = Math.round(width * 0.075);
  const logoH = Math.round(Math.min(width, height) * 0.064);
  const catText = (opts.category || "KURUMSAL DUYURU").toLocaleUpperCase(
    "tr-TR"
  );
  const categoryIcon = opts.categoryIcon ?? "megaphone";
  const hasCatIcon = categoryIcon !== "none";
  const headlineText = opts.headline.trim() || "TARGET TTO Duyurusu";
  const bodyText = opts.body.trim();
  const footerText =
    opts.footerNote?.trim() ||
    "Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi";

  if (template === "editorial") {
    // 1. Modern Swiss Editorial (Crisp white + hairline border + subtle grid feel)
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);

    const inset = Math.round(Math.min(width, height) * 0.032);
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 2;
    drawRoundedRect(
      ctx,
      inset,
      inset,
      width - inset * 2,
      height - inset * 2,
      16
    );
    ctx.stroke();

    // Top thin navy & red split bar
    ctx.fillStyle = "#14284B";
    ctx.fillRect(inset, inset, Math.round((width - inset * 2) * 0.78), 6);
    ctx.fillStyle = "#E30613";
    ctx.fillRect(
      inset + Math.round((width - inset * 2) * 0.78),
      inset,
      Math.round((width - inset * 2) * 0.22),
      6
    );

    // Subtle artistic GAÜN institutional seal watermark
    await drawGaunWatermark(ctx, width, height, "dark");

    await drawTargetLogo(ctx, pad, pad, logoH, "dark");

    // Top-right category tag
    const catSize = Math.max(15, Math.round(width * 0.017));
    ctx.font = `700 ${catSize}px ${fontStack}`;
    const catIconSize = hasCatIcon ? Math.round(catSize * 1.1) : 0;
    const catIconGap = hasCatIcon ? Math.round(catSize * 0.45) : 0;
    const catW =
      ctx.measureText(catText).width +
      catSize * 1.4 +
      catIconSize +
      catIconGap;
    const catH = Math.round(catSize * 2);
    const catPillX = width - pad - catW;
    const catPillY = pad + 4;
    ctx.fillStyle = "#FEF2F2";
    drawRoundedRect(ctx, catPillX, catPillY, catW, catH, 8);
    ctx.fill();
    if (hasCatIcon) {
      await drawCategoryIcon(
        ctx,
        categoryIcon,
        catPillX + Math.round(catSize * 0.65),
        catPillY + Math.round((catH - catIconSize) / 2),
        catIconSize,
        "#DC2626"
      );
    }
    ctx.fillStyle = "#DC2626";
    ctx.fillText(
      catText,
      catPillX + Math.round(catSize * 0.65) + catIconSize + catIconGap,
      catPillY + Math.round(catSize * 1.32)
    );

    // Headline
    const headSize = Math.max(36, Math.round(width * 0.049));
    const headLineH = Math.round(headSize * 1.22);
    ctx.font = `800 ${headSize}px ${fontStack}`;
    ctx.fillStyle = "#0F172A";
    const maxW = width - pad * 2;
    const headLines = wrapLines(ctx, headlineText, maxW, 4);
    let y = Math.round(height * 0.34);
    for (const line of headLines) {
      ctx.fillText(line, pad, y);
      y += headLineH;
    }

    // Hairline divider
    y += Math.round(headSize * 0.25);
    ctx.fillStyle = "#E2E8F0";
    ctx.fillRect(pad, y, maxW, 2);
    y += Math.round(headSize * 0.85);

    if (bodyText) {
      const bodySize = Math.max(21, Math.round(width * 0.025));
      const bodyLineH = Math.round(bodySize * 1.44);
      drawRichBodyLines(
        ctx,
        bodyText,
        pad,
        y,
        maxW,
        bodySize,
        bodyLineH,
        4,
        fontStack,
        "#475569"
      );
    }

    // Clean footer bar
    const fSize = Math.max(16, Math.round(width * 0.018));
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(
      inset + 2,
      height - pad - Math.round(fSize * 1.8),
      width - (inset + 2) * 2,
      pad + Math.round(fSize * 1.8) - inset - 2
    );
    ctx.font = `600 ${fSize}px ${fontStack}`;
    ctx.fillStyle = "#64748B";
    ctx.fillText(footerText, pad, height - pad + 4);
  } else if (template === "split") {
    // 2. Two-Tone Split Architectural Layout (Navy side column + crisp white canvas)
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, width, height);

    const sideW = Math.round(width * 0.24);
    const sideGrad = ctx.createLinearGradient(0, 0, 0, height);
    sideGrad.addColorStop(0, "#0E1D38");
    sideGrad.addColorStop(1, "#183361");
    ctx.fillStyle = sideGrad;
    ctx.fillRect(0, 0, sideW, height);

    // Thin vertical red accent line separating the two panels
    ctx.fillStyle = "#E30613";
    ctx.fillRect(sideW, 0, Math.max(5, Math.round(width * 0.006)), height);

    // Subtle artistic GAÜN institutional seal watermark on right white canvas
    await drawGaunWatermark(ctx, width, height, "dark", 0.84, 0.78);

    // White logo directly on navy panel
    const sidePad = Math.round(sideW * 0.12);
    await drawTargetLogo(
      ctx,
      sidePad,
      pad,
      Math.round(Math.min(width, height) * 0.05),
      "white"
    );

    // Content column on right
    const contentX = sideW + Math.round(width * 0.065);
    const contentMaxW = width - contentX - pad;

    const catSize = Math.max(16, Math.round(width * 0.018));
    const catY = Math.round(height * 0.24);
    const catIconSize = hasCatIcon ? Math.round(catSize * 1.15) : 0;
    const catIconGap = hasCatIcon ? Math.round(catSize * 0.45) : 0;
    if (hasCatIcon) {
      await drawCategoryIcon(
        ctx,
        categoryIcon,
        contentX,
        catY - Math.round(catIconSize * 0.85),
        catIconSize,
        "#E30613"
      );
    }
    ctx.font = `700 ${catSize}px ${fontStack}`;
    ctx.fillStyle = "#E30613";
    ctx.fillText(catText, contentX + catIconSize + catIconGap, catY);

    const headSize = Math.max(34, Math.round(width * 0.046));
    const headLineH = Math.round(headSize * 1.22);
    ctx.font = `800 ${headSize}px ${fontStack}`;
    ctx.fillStyle = "#0F172A";
    let y = Math.round(height * 0.34);
    for (const line of wrapLines(ctx, headlineText, contentMaxW, 4)) {
      ctx.fillText(line, contentX, y);
      y += headLineH;
    }

    y += Math.round(headSize * 0.55);
    if (bodyText) {
      const bodySize = Math.max(20, Math.round(width * 0.024));
      const bodyLineH = Math.round(bodySize * 1.44);
      drawRichBodyLines(
        ctx,
        bodyText,
        contentX,
        y,
        contentMaxW,
        bodySize,
        bodyLineH,
        5,
        fontStack,
        "#475569"
      );
    }

    const fSize = Math.max(15, Math.round(width * 0.017));
    ctx.font = `600 ${fSize}px ${fontStack}`;
    ctx.fillStyle = "#64748B";
    ctx.fillText(footerText, contentX, height - pad);
  } else if (template === "spotlight") {
    // 3. Spotlight Matte Charcoal with Crimson Left Accent Bar
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, "#111827");
    bgGrad.addColorStop(1, "#1E293B");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    const inset = Math.round(Math.min(width, height) * 0.036);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 1.5;
    drawRoundedRect(
      ctx,
      inset,
      inset,
      width - inset * 2,
      height - inset * 2,
      18
    );
    ctx.stroke();

    // Subtle artistic GAÜN institutional seal watermark
    await drawGaunWatermark(ctx, width, height, "white");

    await drawTargetLogo(ctx, pad, pad, logoH, "white");

    // Category text next to icon or red dot
    const catY = Math.round(height * 0.28);
    const catSize = Math.max(16, Math.round(width * 0.018));
    let catTextOffset = 22;
    if (hasCatIcon) {
      const catIconSize = Math.round(catSize * 1.18);
      await drawCategoryIcon(
        ctx,
        categoryIcon,
        pad,
        catY - Math.round(catIconSize * 0.85),
        catIconSize,
        "#E30613"
      );
      catTextOffset = catIconSize + Math.round(catSize * 0.5);
    } else {
      ctx.fillStyle = "#E30613";
      ctx.beginPath();
      ctx.arc(pad + 6, catY - Math.round(catSize * 0.35), 6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = `700 ${catSize}px ${fontStack}`;
    ctx.fillStyle = "rgba(226, 232, 240, 0.9)";
    ctx.fillText(catText, pad + catTextOffset, catY);

    // Headline with vertical red quote/accent bar
    const headSize = Math.max(36, Math.round(width * 0.048));
    const headLineH = Math.round(headSize * 1.24);
    ctx.font = `800 ${headSize}px ${fontStack}`;
    const barGap = Math.round(width * 0.03);
    const maxW = width - pad * 2 - barGap;
    const headLines = wrapLines(ctx, headlineText, maxW, 4);

    const headStartY = catY + Math.round(headSize * 1.15);
    const barHeight = headLines.length * headLineH - Math.round(headSize * 0.25);

    ctx.fillStyle = "#E30613";
    drawRoundedRect(
      ctx,
      pad,
      headStartY - Math.round(headSize * 0.85),
      Math.max(6, Math.round(width * 0.007)),
      Math.max(40, barHeight),
      4
    );
    ctx.fill();

    ctx.fillStyle = "#FFFFFF";
    let y = headStartY;
    for (const line of headLines) {
      ctx.fillText(line, pad + barGap, y);
      y += headLineH;
    }

    y += Math.round(headSize * 0.5);
    if (bodyText) {
      const bodySize = Math.max(21, Math.round(width * 0.025));
      const bodyLineH = Math.round(bodySize * 1.44);
      drawRichBodyLines(
        ctx,
        bodyText,
        pad + barGap,
        y,
        maxW,
        bodySize,
        bodyLineH,
        4,
        fontStack,
        "rgba(203, 213, 225, 0.92)"
      );
    }

    const fSize = Math.max(16, Math.round(width * 0.018));
    ctx.font = `600 ${fSize}px ${fontStack}`;
    ctx.fillStyle = "rgba(148, 163, 184, 0.9)";
    ctx.fillText(footerText, pad, height - pad);
  } else {
    // 4. Executive TARGET Navy
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, "#0D1B35");
    bgGrad.addColorStop(1, "#183361");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.035)";
    ctx.beginPath();
    ctx.arc(
      width * 0.92,
      height * 0.12,
      Math.min(width, height) * 0.34,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.beginPath();
    ctx.arc(
      width * 0.08,
      height * 0.92,
      Math.min(width, height) * 0.25,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "#E30613";
    ctx.fillRect(0, 0, width, Math.max(8, Math.round(height * 0.01)));

    // Subtle artistic GAÜN institutional seal watermark
    await drawGaunWatermark(ctx, width, height, "white");

    await drawTargetLogo(ctx, pad, pad, logoH, "white");

    const catY = Math.round(height * 0.25);
    const catSize = Math.max(17, Math.round(width * 0.019));
    ctx.font = `700 ${catSize}px ${fontStack}`;
    const catMetrics = ctx.measureText(catText);
    const catIconSize = hasCatIcon ? Math.round(catSize * 1.12) : 0;
    const catIconGap = hasCatIcon ? Math.round(catSize * 0.45) : 0;
    const pillW = Math.min(
      width - pad * 2,
      catMetrics.width + catSize * 1.6 + catIconSize + catIconGap
    );
    const pillH = Math.round(catSize * 2.1);

    ctx.fillStyle = "#E30613";
    drawRoundedRect(ctx, pad, catY, pillW, pillH, 10);
    ctx.fill();

    if (hasCatIcon) {
      await drawCategoryIcon(
        ctx,
        categoryIcon,
        pad + Math.round(catSize * 0.75),
        catY + Math.round((pillH - catIconSize) / 2),
        catIconSize,
        "#FFFFFF"
      );
    }

    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(
      catText,
      pad + Math.round(catSize * 0.75) + catIconSize + catIconGap,
      catY + Math.round(catSize * 1.38)
    );

    const headSize = Math.max(36, Math.round(width * 0.048));
    const headLineH = Math.round(headSize * 1.24);
    ctx.font = `800 ${headSize}px ${fontStack}`;
    ctx.fillStyle = "#FFFFFF";

    const maxTextW = width - pad * 2;
    const headLines = wrapLines(ctx, headlineText, maxTextW, 4);
    let cursorY = catY + pillH + Math.round(headSize * 1.15);

    for (const line of headLines) {
      ctx.fillText(line, pad, cursorY);
      cursorY += headLineH;
    }

    cursorY += Math.round(headSize * 0.2);
    ctx.fillStyle = "#E30613";
    drawRoundedRect(ctx, pad, cursorY, Math.round(width * 0.12), 6, 3);
    ctx.fill();
    cursorY += Math.round(headSize * 0.9);

    if (bodyText) {
      const bodySize = Math.max(22, Math.round(width * 0.025));
      const bodyLineH = Math.round(bodySize * 1.42);
      drawRichBodyLines(
        ctx,
        bodyText,
        pad,
        cursorY,
        maxTextW,
        bodySize,
        bodyLineH,
        5,
        fontStack,
        "rgba(226, 232, 240, 0.92)"
      );
    }

    const footerSize = Math.max(17, Math.round(width * 0.019));
    ctx.font = `600 ${footerSize}px ${fontStack}`;
    ctx.fillStyle = "rgba(148, 163, 184, 0.9)";
    ctx.fillText(footerText, pad, height - pad);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Afiş dışa aktarılamadı."))),
      "image/jpeg",
      0.94
    );
  });
}

export async function renderStoryCardFromPhoto(
  photo: UploadedPhoto,
  opts: {
    headline: string;
    subline?: string;
  }
): Promise<PlatformCropInfo> {
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Story tuvali oluşturulamadı.");
  }

  const imgSrc =
    photo.platformCrops?.instagram?.url ||
    photo.platformCrops?.linkedin?.url ||
    photo.url;
  const img = await loadImageElement(imgSrc);
  const nw = img.naturalWidth || img.width || 1080;
  const nh = img.naturalHeight || img.height || 1080;
  const ratio = nw / Math.max(1, nh);

  // Full-bleed vertical image if already ~9:16
  if (ratio <= 0.62) {
    ctx.drawImage(img, 0, 0, width, height);
  } else {
    // Rich TARGET Navy backdrop + subtle blurred photo wash
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, "#0D1B35");
    bgGrad.addColorStop(1, "#183361");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.filter = "blur(24px)";
    const bgScale = Math.max(width / nw, height / nh);
    const bw = nw * bgScale;
    const bh = nh * bgScale;
    ctx.drawImage(img, (width - bw) / 2, (height - bh) / 2, bw, bh);
    ctx.restore();

    await drawGaunWatermark(ctx, width, height, "white", 0.84, 0.84);
    await drawTargetLogo(ctx, 72, 110, 62, "white", true);

    // Centered crisp rounded photo card without cutting edges
    const maxCardW = width - 112;
    const maxCardH = 1040;
    const fitScale = Math.min(maxCardW / nw, maxCardH / nh);
    const drawW = Math.round(nw * fitScale);
    const drawH = Math.round(nh * fitScale);
    const drawX = Math.round((width - drawW) / 2);
    const drawY = Math.round(310 + (maxCardH - drawH) / 2);

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 16;
    drawRoundedRect(ctx, drawX, drawY, drawW, drawH, 28);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, drawX, drawY, drawW, drawH, 28);
    ctx.clip();
    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();

    // Bottom corporate headline & location block
    const fontStack =
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const textX = 72;
    const textMaxW = width - 144;
    let cursorY = 1440;

    ctx.fillStyle = "#E30613";
    drawRoundedRect(ctx, textX, cursorY, 96, 8, 4);
    ctx.fill();
    cursorY += 56;

    const headText =
      opts.headline.trim() || "Gaziantep Üniversitesi TARGET TTO";
    const headSize = 46;
    ctx.font = `800 ${headSize}px ${fontStack}`;
    ctx.fillStyle = "#FFFFFF";
    for (const line of wrapLines(ctx, headText, textMaxW, 3)) {
      ctx.fillText(line, textX, cursorY);
      cursorY += 58;
    }

    const subText = (opts.subline || "").trim();
    if (subText) {
      cursorY += 10;
      ctx.font = `500 28px ${fontStack}`;
      ctx.fillStyle = "rgba(226, 232, 240, 0.9)";
      ctx.fillText(subText, textX, cursorY);
    }

    ctx.font = `600 22px ${fontStack}`;
    ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
    ctx.fillText("Gaziantep Üniversitesi TARGET TTO", textX, height - 96);
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Story görseli üretilemedi."))),
      "image/jpeg",
      0.92
    );
  });

  const uploaded = await uploadBlobAsPhoto(blob, "target-story-9x16.jpg");
  return {
    url: uploaded.url,
    filename: uploaded.filename,
    width,
    height,
    ratioId: "9:16",
    ratioLabel: "9:16 Story",
  };
}

export async function generateBrandedPosterSet(params: {
  category: string;
  categoryIcon?: CategoryIconId;
  headline: string;
  body: string;
  footerNote?: string;
  template: PosterTemplateId;
  services: string[];
}): Promise<UploadedPhoto> {
  const sizesByService: Record<
    string,
    { w: number; h: number; ratioId: string; ratioLabel: string }
  > = {
    instagram: { w: 1080, h: 1350, ratioId: "4:5", ratioLabel: "4:5 Afiş" },
    linkedin: { w: 1200, h: 628, ratioId: "1.91:1", ratioLabel: "1.91:1 Afiş" },
    facebook: { w: 1200, h: 628, ratioId: "1.91:1", ratioLabel: "1.91:1 Afiş" },
    twitter: { w: 1280, h: 720, ratioId: "16:9", ratioLabel: "16:9 Afiş" },
  };

  const baseBlob = await renderPosterBlob({
    ...params,
    width: 1080,
    height: 1080,
  });
  const baseUploaded = await uploadBlobAsPhoto(
    baseBlob,
    "target-duyuru-afisi.jpg"
  );

  const platformCrops: Record<string, PlatformCropInfo> = {};
  const cache = new Map<string, PlatformCropInfo>();

  for (const svc of Array.from(new Set(params.services))) {
    const spec = sizesByService[svc] || {
      w: 1200,
      h: 628,
      ratioId: "1.91:1",
      ratioLabel: "1.91:1 Afiş",
    };
    const key = `${spec.w}x${spec.h}`;
    if (cache.has(key)) {
      platformCrops[svc] = cache.get(key)!;
      continue;
    }

    const blob = await renderPosterBlob({
      ...params,
      width: spec.w,
      height: spec.h,
    });
    const uploaded = await uploadBlobAsPhoto(
      blob,
      `target-afis-${svc}-${spec.w}x${spec.h}.jpg`
    );
    const info: PlatformCropInfo = {
      url: uploaded.url,
      filename: uploaded.filename,
      width: spec.w,
      height: spec.h,
      ratioId: spec.ratioId,
      ratioLabel: spec.ratioLabel,
    };
    platformCrops[svc] = info;
    cache.set(key, info);
  }

  const storyBlob = await renderPosterBlob({
    ...params,
    width: 1080,
    height: 1920,
  });
  const storyUploaded = await uploadBlobAsPhoto(
    storyBlob,
    "target-afis-story-1080x1920.jpg"
  );

  return {
    ...baseUploaded,
    width: 1080,
    height: 1080,
    quality: {
      width: 1080,
      height: 1080,
      aspectRatio: 1,
      sharpness: 95,
      brightness: 128,
      score: 100,
      status: "good",
      issues: [],
    },
    platformCrops,
    storyCrop: {
      url: storyUploaded.url,
      filename: storyUploaded.filename,
      width: 1080,
      height: 1920,
      ratioId: "9:16",
      ratioLabel: "9:16 Story Afiş",
    },
  };
}
