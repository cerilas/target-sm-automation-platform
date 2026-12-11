import { loadImageElement, uploadBlobAsPhoto } from "@/lib/image-tools";
import type { PlatformCropInfo, UploadedPhoto } from "@/lib/types";

export type PosterTheme = "navy" | "light" | "slate";

export interface BrandFrameOptions {
  headline: string;
  subline?: string;
  category?: string;
}

export interface PosterRenderOptions {
  category: string;
  headline: string;
  body: string;
  footerNote?: string;
  theme: PosterTheme;
  width: number;
  height: number;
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

export async function applyBrandFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: BrandFrameOptions
) {
  const pad = Math.round(width * 0.045);

  // 1. Bottom corporate gradient overlay
  const gradHeight = Math.round(height * 0.42);
  const grad = ctx.createLinearGradient(0, height - gradHeight, 0, height);
  grad.addColorStop(0, "rgba(15, 29, 54, 0)");
  grad.addColorStop(0.42, "rgba(15, 29, 54, 0.72)");
  grad.addColorStop(1, "rgba(15, 29, 54, 0.94)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, height - gradHeight, width, gradHeight);

  // 2. Top-left frosted TARGET logo pill
  try {
    const logo = await loadImageElement("/target-logo.png");
    const logoH = Math.round(Math.min(width, height) * 0.052);
    const logoW = Math.round((logo.naturalWidth / Math.max(1, logo.naturalHeight)) * logoH);
    const pillPadX = Math.round(logoH * 0.45);
    const pillPadY = Math.round(logoH * 0.28);

    ctx.save();
    ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    ctx.shadowColor = "rgba(15, 23, 42, 0.18)";
    ctx.shadowBlur = 16;
    drawRoundedRect(
      ctx,
      pad,
      pad,
      logoW + pillPadX * 2,
      logoH + pillPadY * 2,
      Math.round(logoH * 0.35)
    );
    ctx.fill();
    ctx.restore();

    ctx.drawImage(logo, pad + pillPadX, pad + pillPadY, logoW, logoH);
  } catch {
    // Graceful skip if logo fails to load
  }

  // 3. Category badge (if provided) + Red accent bar + Headline + Subline
  const textMaxW = width - pad * 2;
  const subSize = Math.max(18, Math.round(width * 0.022));
  const headSize = Math.max(26, Math.round(width * 0.036));

  ctx.font = `700 ${headSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const headlineText = opts.headline.trim() || "Gaziantep Üniversitesi TARGET TTO";
  const headLines = wrapLines(ctx, headlineText, textMaxW, 2);

  const sublineText = (opts.subline || "").trim();
  const hasSub = sublineText.length > 0;
  const lineH = Math.round(headSize * 1.24);
  const blockH =
    headLines.length * lineH + (hasSub ? Math.round(subSize * 1.6) : 0);

  let cursorY = height - pad - blockH;

  // Signature TARGET red accent bar
  ctx.fillStyle = "#E30613";
  drawRoundedRect(ctx, pad, cursorY - Math.round(headSize * 0.48), Math.round(width * 0.08), Math.max(4, Math.round(width * 0.005)), 3);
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

  // Draw headline
  ctx.font = `700 ${headSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = "#FFFFFF";
  for (const line of headLines) {
    ctx.fillText(line, pad, cursorY + headSize * 0.85);
    cursorY += lineH;
  }

  // Draw subline
  if (hasSub) {
    ctx.font = `500 ${subSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = "rgba(226, 232, 240, 0.92)";
    ctx.fillText(sublineText, pad, cursorY + Math.round(subSize * 0.95));
  }
}

export async function renderPosterBlob(
  opts: PosterRenderOptions
): Promise<Blob> {
  const { width, height, theme } = opts;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Afiş tuvali oluşturulamadı.");
  }

  const isNavy = theme === "navy";
  const isSlate = theme === "slate";

  // Background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  if (isNavy) {
    bgGrad.addColorStop(0, "#0E1D38");
    bgGrad.addColorStop(1, "#183361");
  } else if (isSlate) {
    bgGrad.addColorStop(0, "#18181B");
    bgGrad.addColorStop(1, "#27272A");
  } else {
    bgGrad.addColorStop(0, "#FFFFFF");
    bgGrad.addColorStop(1, "#F1F5F9");
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric corner accents
  ctx.save();
  ctx.fillStyle = isNavy || isSlate ? "rgba(255,255,255,0.035)" : "rgba(20,40,75,0.04)";
  ctx.beginPath();
  ctx.arc(width * 0.92, height * 0.12, Math.min(width, height) * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(width * 0.08, height * 0.92, Math.min(width, height) * 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Top red brand stripe
  ctx.fillStyle = "#E30613";
  ctx.fillRect(0, 0, width, Math.max(8, Math.round(height * 0.01)));

  const pad = Math.round(width * 0.075);

  // Logo header
  try {
    const logo = await loadImageElement("/target-logo.png");
    const logoH = Math.round(Math.min(width, height) * 0.068);
    const logoW = Math.round((logo.naturalWidth / Math.max(1, logo.naturalHeight)) * logoH);

    if (isNavy || isSlate) {
      const pillPadX = Math.round(logoH * 0.45);
      const pillPadY = Math.round(logoH * 0.28);
      ctx.fillStyle = "#FFFFFF";
      drawRoundedRect(ctx, pad, pad, logoW + pillPadX * 2, logoH + pillPadY * 2, 14);
      ctx.fill();
      ctx.drawImage(logo, pad + pillPadX, pad + pillPadY, logoW, logoH);
    } else {
      ctx.drawImage(logo, pad, pad, logoW, logoH);
    }
  } catch {
    // ignore logo load issues
  }

  // Category pill
  const catY = Math.round(height * 0.25);
  const catSize = Math.max(18, Math.round(width * 0.02));
  ctx.font = `700 ${catSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const catText = (opts.category || "KURUMSAL DUYURU").toLocaleUpperCase("tr-TR");
  const catMetrics = ctx.measureText(catText);
  const pillW = Math.min(width - pad * 2, catMetrics.width + catSize * 1.6);
  const pillH = Math.round(catSize * 2.1);

  ctx.fillStyle = isNavy || isSlate ? "rgba(227, 6, 19, 0.92)" : "#14284B";
  drawRoundedRect(ctx, pad, catY, pillW, pillH, 10);
  ctx.fill();

  ctx.fillStyle = "#FFFFFF";
  ctx.fillText(catText, pad + Math.round(catSize * 0.8), catY + Math.round(catSize * 1.38));

  // Main Headline
  const headSize = Math.max(36, Math.round(width * 0.048));
  const headLineH = Math.round(headSize * 1.24);
  ctx.font = `800 ${headSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = isNavy || isSlate ? "#FFFFFF" : "#0F172A";

  const maxTextW = width - pad * 2;
  const headLines = wrapLines(ctx, opts.headline || "TARGET TTO Duyurusu", maxTextW, 4);
  let cursorY = catY + pillH + Math.round(headSize * 1.15);

  for (const line of headLines) {
    ctx.fillText(line, pad, cursorY);
    cursorY += headLineH;
  }

  // Accent divider
  cursorY += Math.round(headSize * 0.2);
  ctx.fillStyle = "#E30613";
  drawRoundedRect(ctx, pad, cursorY, Math.round(width * 0.12), 6, 3);
  ctx.fill();
  cursorY += Math.round(headSize * 0.9);

  // Body summary
  if (opts.body.trim()) {
    const bodySize = Math.max(22, Math.round(width * 0.026));
    const bodyLineH = Math.round(bodySize * 1.42);
    ctx.font = `400 ${bodySize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = isNavy || isSlate ? "rgba(226, 232, 240, 0.92)" : "#334155";

    const bodyLines = wrapLines(ctx, opts.body.trim(), maxTextW, 5);
    for (const line of bodyLines) {
      ctx.fillText(line, pad, cursorY);
      cursorY += bodyLineH;
    }
  }

  // Footer strip
  const footerSize = Math.max(17, Math.round(width * 0.019));
  ctx.font = `600 ${footerSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  ctx.fillStyle = isNavy || isSlate ? "rgba(148, 163, 184, 0.9)" : "#64748B";
  const footerText =
    opts.footerNote?.trim() || "Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi";
  ctx.fillText(footerText, pad, height - pad);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Afiş dışa aktarılamadı."))),
      "image/jpeg",
      0.94
    );
  });
}

export async function generateBrandedPosterSet(params: {
  category: string;
  headline: string;
  body: string;
  footerNote?: string;
  theme: PosterTheme;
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

  // Primary display poster (1:1 square looks clean everywhere as base thumbnail)
  const baseBlob = await renderPosterBlob({
    ...params,
    width: 1080,
    height: 1080,
  });
  const baseUploaded = await uploadBlobAsPhoto(baseBlob, "target-duyuru-afisi.jpg");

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
  };
}
