import { NextResponse } from "next/server";
import { completeCanvaOAuthCallback } from "@/lib/canva";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderPopupHtml(params: {
  ok: boolean;
  title: string;
  message: string;
  userName?: string | null;
}) {
  const payload = JSON.stringify({
    type: params.ok ? "canva-auth-success" : "canva-auth-error",
    userName: params.userName || null,
    error: params.ok ? null : params.message,
  });

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { max-width: 420px; width: 100%; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; text-align: center; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08); }
    h1 { font-size: 16px; margin: 0 0 8px; }
    p { font-size: 13px; color: #475569; margin: 0 0 16px; line-height: 1.5; }
    button { background: #14284b; color: #fff; border: 0; border-radius: 10px; padding: 10px 18px; font-size: 13px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtml(params.title)}</h1>
    <p>${escapeHtml(params.message)}</p>
    <button type="button" onclick="window.close()">Pencereyi Kapat</button>
  </div>
  <script>
    (function () {
      try {
        if (window.opener) {
          window.opener.postMessage(${payload}, "*");
        }
      } catch (e) {}
      if (${params.ok ? "true" : "false"}) {
        setTimeout(function () { window.close(); }, 900);
      }
    })();
  </script>
</body>
</html>`;
}

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const errorParam = reqUrl.searchParams.get("error");
  const errorDesc = reqUrl.searchParams.get("error_description");
  const code = reqUrl.searchParams.get("code") || "";
  const state = reqUrl.searchParams.get("state") || "";

  if (errorParam) {
    const msg = errorDesc || "Canva yetkilendirmesi kullanıcı tarafından iptal edildi.";
    return new Response(
      renderPopupHtml({
        ok: false,
        title: "Canva Bağlantısı İptal Edildi",
        message: msg,
      }),
      { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  if (!code || !state) {
    return new Response(
      renderPopupHtml({
        ok: false,
        title: "Eksik Yetkilendirme Bilgisi",
        message: "Canva tarafından yetkilendirme kodu dönmedi.",
      }),
      { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }

  try {
    const result = await completeCanvaOAuthCallback({ code, state });

    if (result.popup) {
      return new Response(
        renderPopupHtml({
          ok: true,
          title: "Canva Hesabı Bağlandı",
          message: `${result.userName || "Canva hesabınız"} TARGET TTO platformuna bağlandı. Pencere kapanıyor…`,
          userName: result.userName,
        }),
        { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    const safePath = result.returnTo.startsWith("/") ? result.returnTo : "/";
    const baseOrigin = result.returnOrigin || reqUrl.origin;
    const redirectUrl = new URL(safePath, baseOrigin);
    redirectUrl.searchParams.set("canva", "connected");
    return NextResponse.redirect(redirectUrl);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Canva girişi tamamlanamadı.";
    return new Response(
      renderPopupHtml({
        ok: false,
        title: "Canva Bağlantısı Kurulamadı",
        message,
      }),
      { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } }
    );
  }
}
