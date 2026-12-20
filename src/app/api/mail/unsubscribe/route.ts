import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mailContacts } from "@/db/schema";
import { verifyUnsubscribeToken } from "@/lib/mailer";

async function performUnsubscribe(email: string, sig: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase();
  if (!verifyUnsubscribeToken(normalized, sig)) {
    return false;
  }
  const db = await getDb();
  await db
    .update(mailContacts)
    .set({ subscribed: false, updatedAt: new Date() })
    .where(eq(mailContacts.email, normalized));
  return true;
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const email = url.searchParams.get("email") || "";
  const sig = url.searchParams.get("sig") || "";
  const ok = await performUnsubscribe(email, sig);
  if (!ok) {
    return Response.json({ error: "Geçersiz bağlantı." }, { status: 400 });
  }
  return Response.json({ ok: true });
}

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const email = url.searchParams.get("email") || "";
  const sig = url.searchParams.get("sig") || "";
  const ok = await performUnsubscribe(email, sig);

  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>E-Posta Tercihleri — GAÜN TARGET TTO</title>
</head>
<body style="margin:0;padding:40px 16px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;text-align:center;">
  <div style="max-width:440px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px 24px;">
    <h1 style="margin:0 0 10px 0;font-size:18px;color:#14284B;">
      ${ok ? "E-Posta Listesinden Ayrıldınız" : "Geçersiz veya Süresi Dolmuş Bağlantı"}
    </h1>
    <p style="margin:0;font-size:14px;line-height:1.6;color:#475569;">
      ${
        ok
          ? "E-posta adresiniz GAÜN TARGET TTO toplu bilgilendirme listesinden çıkarılmıştır."
          : "Bağlantı doğrulanamadı. Talebiniz için doğrudan gönderici adresine yanıt verebilirsiniz."
      }
    </p>
  </div>
</body>
</html>`;

  return new Response(html, {
    status: ok ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
