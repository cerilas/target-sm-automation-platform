import { GoogleGenAI } from "@google/genai";
import { fetchLiveBufferChannels } from "@/lib/buffer";
import { resolveCanvaAppOrigin } from "@/lib/canva";
import { sendTestCorporateEmail, verifySmtpConnection } from "@/lib/mailer";
import { getEffectiveGeminiKey, getSettingValue } from "@/lib/settings";
import { getServiceMeta, type SmtpPresetId } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const target = String(body.target || "");

    if (target === "gemini") {
      const candidateKey = String(body.apiKey || "").trim();
      const effective = candidateKey || (await getEffectiveGeminiKey()).apiKey;

      if (!effective) {
        return Response.json(
          { error: "Test edilecek API anahtarı bulunamadı." },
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
        message: `Dil modeli bağlantısı doğrulandı (${interaction.output_text?.trim() || "Aktif"}).`,
      });
    }

    if (target === "buffer") {
      const candidateKey = String(body.apiKey || "").trim();
      const state = await fetchLiveBufferChannels(candidateKey || undefined);

      if (!state.configured) {
        return Response.json(
          { error: "Test edilecek bağlantı anahtarı bulunamadı." },
          { status: 400 }
        );
      }

      if (state.error) {
        return Response.json({ error: state.error }, { status: 400 });
      }

      const summary =
        state.channels.length > 0
          ? state.channels
              .map(
                (c) => `${c.displayName} (${getServiceMeta(c.service).label})`
              )
              .join(", ")
          : "Henüz bağlı hesap yok";

      return Response.json({
        ok: true,
        channels: state.channels,
        message: `Bağlantı doğrulandı (${state.channels.length} hesap aktif: ${summary}).`,
      });
    }

    if (target === "smtp" || target === "smtp_send_test") {
      const smtpOverrides = {
        preset: (body.smtpPreset as SmtpPresetId) || undefined,
        host:
          typeof body.smtpHost === "string" ? body.smtpHost.trim() : undefined,
        port: body.smtpPort !== undefined ? Number(body.smtpPort) : undefined,
        secure:
          typeof body.smtpSecure === "boolean" ? body.smtpSecure : undefined,
        user:
          typeof body.smtpUser === "string" ? body.smtpUser.trim() : undefined,
        pass:
          typeof body.smtpPass === "string" && body.smtpPass.trim()
            ? body.smtpPass.trim()
            : undefined,
        fromName:
          typeof body.smtpFromName === "string"
            ? body.smtpFromName.trim()
            : undefined,
        fromEmail:
          typeof body.smtpFromEmail === "string"
            ? body.smtpFromEmail.trim()
            : undefined,
        replyTo:
          typeof body.smtpReplyTo === "string"
            ? body.smtpReplyTo.trim()
            : undefined,
      };

      if (target === "smtp") {
        const result = await verifySmtpConnection(smtpOverrides);
        return Response.json({
          ok: true,
          message: result.message,
        });
      }

      const testEmail = String(body.testEmail || "").trim();
      const sent = await sendTestCorporateEmail({
        toEmail: testEmail,
        appOrigin: resolveCanvaAppOrigin(request),
        smtpOverrides,
      });

      return Response.json({
        ok: true,
        message: `Test e-postası başarıyla gönderildi: ${sent.toEmail}`,
      });
    }

    return Response.json({ error: "Geçersiz test hedefi." }, { status: 400 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Bağlantı testi başarısız oldu.";
    return Response.json({ error: message }, { status: 500 });
  }
}
