import { GoogleGenAI } from "@google/genai";
import { getEffectiveGeminiKey, getSettingValue } from "@/lib/settings";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const target = String(body.target || "");

    if (target === "gemini") {
      const candidateKey = String(body.apiKey || "").trim();
      const effective = candidateKey || (await getEffectiveGeminiKey()).apiKey;

      if (!effective) {
        return Response.json(
          { error: "Test edilecek Gemini API anahtarı bulunamadı." },
          { status: 400 }
        );
      }

      const model =
        String(body.model || "").trim() ||
        (await getSettingValue("gemini_model")).trim() ||
        "gemini-4-hydrogen";

      const ai = new GoogleGenAI({ apiKey: effective });
      const interaction = await ai.interactions.create({
        model,
        input: "Yalnızca 'TARGET TTO bağlantısı başarılı' yaz.",
      });

      return Response.json({
        ok: true,
        message: `Gemini (${model}) yanıt verdi: ${interaction.output_text?.trim() || "Aktif"}`,
      });
    }

    if (target === "webhook") {
      const webhookUrl =
        String(body.webhookUrl || "").trim() ||
        (await getSettingValue("global_webhook_url")).trim();

      if (!webhookUrl) {
        return Response.json(
          { error: "Test edilecek Webhook URL adresi girilmedi." },
          { status: 400 }
        );
      }

      const secret = (await getSettingValue("webhook_secret")).trim();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (secret) {
        headers["X-Target-Webhook-Secret"] = secret;
      }

      const res = await fetch(webhookUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          event: "target_tto.webhook.test",
          timestamp: new Date().toISOString(),
          organization: "Gaziantep Üniversitesi TARGET TTO",
          sample: true,
        }),
      });

      if (!res.ok) {
        return Response.json(
          {
            error: `Webhook uç noktası HTTP ${res.status} döndürdü.`,
          },
          { status: 400 }
        );
      }

      return Response.json({
        ok: true,
        message: "Webhook bağlantısı başarıyla doğrulandı (HTTP 200).",
      });
    }

    return Response.json({ error: "Geçersiz test hedefi." }, { status: 400 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Bağlantı testi başarısız oldu.";
    return Response.json({ error: message }, { status: 500 });
  }
}
