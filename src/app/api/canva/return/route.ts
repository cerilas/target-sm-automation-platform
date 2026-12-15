import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { extractCanvaReturnDesignId } from "@/lib/canva";

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const correlationJwt = reqUrl.searchParams.get("correlation_jwt");
  const designId = await extractCanvaReturnDesignId(correlationJwt);
  const returnNonce = crypto.randomUUID();

  const fallbackPath = designId
    ? `/?canva_import=${encodeURIComponent(designId)}`
    : "/?canva=returned";

  if (reqUrl.searchParams.get("redirect") === "1") {
    return NextResponse.redirect(new URL(fallbackPath, reqUrl.origin));
  }

  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Canva Tasarımı Aktarılıyor · TARGET TTO</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { max-width: 420px; width: 100%; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; text-align: center; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08); }
    h1 { font-size: 16px; margin: 0 0 8px; }
    p { font-size: 13px; color: #475569; margin: 0 0 16px; line-height: 1.5; }
    a { display: inline-block; background: #14284b; color: #fff; text-decoration: none; border-radius: 10px; padding: 10px 18px; font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Tasarım Platforma Aktarılıyor…</h1>
    <p id="status-msg">Canva tasarımınız TARGET TTO paylaşım ekranına gönderiliyor. Bu sekme otomatik kapanmazsa aşağıdaki butona dokunun.</p>
    <a href="${fallbackPath}">Platforma Dön ve Görseli Al</a>
  </div>
  <script>
    (function () {
      var designId = ${JSON.stringify(designId)};
      var nonce = ${JSON.stringify(returnNonce)};
      var fallbackUrl = ${JSON.stringify(fallbackPath)};
      var acked = false;
      var msg = { type: "canva-design-returned", designId: designId, nonce: nonce };

      function markAcked() {
        if (acked) return;
        acked = true;
        var el = document.getElementById("status-msg");
        if (el) el.textContent = "Tasarımınız ana sekmeye aktarıldı. Bu sekmeyi kapatabilirsiniz.";
        setTimeout(function () { try { window.close(); } catch (e) {} }, 250);
      }

      try {
        if (typeof BroadcastChannel !== "undefined") {
          var ch = new BroadcastChannel("target-tto-canva");
          ch.onmessage = function (ev) {
            if (ev.data && ev.data.type === "canva-return-ack" && ev.data.nonce === nonce) {
              markAcked();
            }
          };
          ch.postMessage(msg);
        }
      } catch (e) {}

      try {
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
        }
      } catch (e) {}

      setTimeout(function () {
        if (!acked) {
          window.location.replace(fallbackUrl);
        } else {
          try { window.close(); } catch (e) {}
        }
      }, 950);
    })();
  </script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
