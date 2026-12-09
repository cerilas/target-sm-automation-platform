import { GoogleGenAI } from "@google/genai";
import { fetchLiveBufferChannels } from "@/lib/buffer";
import { getEffectiveGeminiKey, getSettingValue } from "@/lib/settings";
import { getServiceMeta } from "@/lib/types";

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

    if (target === "buffer") {
      const candidateKey = String(body.apiKey || "").trim();
      const state = await fetchLiveBufferChannels(candidateKey || undefined);

      if (!state.configured) {
        return Response.json(
          { error: "Test edilecek Buffer API anahtarı bulunamadı." },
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
          : "Henüz bağlı kanal yok";

      return Response.json({
        ok: true,
        channels: state.channels,
        message: `Buffer bağlantısı başarılı (${state.channels.length} kanal aktif: ${summary}).`,
      });
    }

    return Response.json({ error: "Geçersiz test hedefi." }, { status: 400 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Bağlantı testi başarısız oldu.";
    return Response.json({ error: message }, { status: 500 });
  }
}
