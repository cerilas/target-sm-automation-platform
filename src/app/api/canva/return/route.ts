import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const reqUrl = new URL(request.url);
  const correlationJwt = reqUrl.searchParams.get("correlation_jwt") || "";

  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Canva'dan Dönüş · TARGET TTO</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { max-width: 420px; width: 100%; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 24px; text-align: center; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08); }
    h1 { font-size: 16px; margin: 0 0 8px; }
    p { font-size: 13px; color: #475569; margin: 0 0 16px; }
    a { display: inline-block; background: #14284b; color: #fff; text-decoration: none; border-radius: 10px; padding: 10px 18px; font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>TARGET TTO Platformuna Dönüldü</h1>
    <p>Canva tasarımınızı platformdaki "Tasarımı Şimdi İçe Aktar" butonuyla doğrudan paylaşımınıza alabilirsiniz.</p>
    <a href="/">Platforma Git</a>
  </div>
  <script>
    (function () {
      try {
        if (window.opener) {
          window.opener.postMessage({ type: "canva-design-returned", correlationJwt: ${JSON.stringify(correlationJwt)} }, "*");
          setTimeout(function () { window.close(); }, 600);
          return;
        }
      } catch (e) {}
      setTimeout(function () { window.location.href = "/?canva_returned=1"; }, 800);
    })();
  </script>
</body>
</html>`;

  if (reqUrl.searchParams.get("redirect") === "1") {
    return NextResponse.redirect(new URL("/?canva_returned=1", reqUrl.origin));
  }

  return new Response(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
