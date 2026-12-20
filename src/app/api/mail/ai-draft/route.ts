import { GoogleGenAI } from "@google/genai";
import { DEFAULT_ORG_PROFILE } from "@/db/seed-data";
import { getEffectiveGeminiKey, getSettingValue } from "@/lib/settings";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const topic = String(body.topic || "").trim();
    const audience = String(body.audience || "Kurumsal Paydaşlar").trim();
    const details = String(body.details || "").trim();
    const includeEnglish = Boolean(body.includeEnglish);

    if (!topic && !details) {
      return Response.json(
        { error: "Lütfen e-postanın konusunu veya kısa notlarınızı yazın." },
        { status: 400 }
      );
    }

    const { apiKey } = await getEffectiveGeminiKey();

    if (!apiKey) {
      // Graceful fallback when text generation API key is not configured
      const subject = `${topic || "Kurumsal Bilgilendirme"} — GAÜN TARGET TTO`;
      const draftBody = `Sayın {{ad}},

Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi olarak **${topic || "yeni dönem çalışmalarımız"}** kapsamında siz değerli paydaşlarımızı bilgilendirmek isteriz.${details ? `\n\n${details}` : ""}

Detaylı bilgi ve başvuru süreçleri için ofisimizle iletişime geçebilir veya aşağıdaki bağlantıyı ziyaret edebilirsiniz.${
        includeEnglish
          ? `\n\n---\n\nDear {{ad}},\n\nAs Gaziantep University TARGET Technology Transfer Office, we are pleased to share updates regarding **${topic || "our upcoming program"}**.${details ? ` ${details}` : ""}`
          : ""
      }`;

      return Response.json({
        subject,
        preheader: `${audience} için kurumsal bilgilendirme ve duyuru.`,
        eyebrow: "KURUMSAL DUYURU",
        heading: topic || "GAÜN TARGET TTO Kurumsal Bilgilendirme",
        body: draftBody,
        ctaLabel: "Detayları İncele",
        isFallback: true,
      });
    }

    const model =
      (await getSettingValue("gemini_model")).trim() || "gemini-4-hydrogen";
    const orgProfile =
      (await getSettingValue("organization_profile")).trim() ||
      DEFAULT_ORG_PROFILE;

    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = `${orgProfile}

Görevin: Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi (GAÜN TARGET TTO) adına toplu kurumsal e-posta (bülten, duyuru, etkinlik daveti veya iş birliği yazısı) metni hazırlamaktır.

Kurallar:
1. Metne mutlaka "Sayın {{ad}}," hitabıyla başla ({{ad}} kişiselleştirme etiketini aynen koru; alıcının adı otomatik yerleşecektir). Gerektiğinde {{kurum}} etiketini de doğal biçimde kullanabilirsin.
2. Asla uydurma tarih, saat veya rakam ekleme; yalnızca kullanıcının verdiği bilgilere sadık kal.
3. E-posta gövdesinde (body) önemli ifadeleri **kalın** işaretleyebilir, maddeleri "- " ile listeleyebilirsin. HTML etiketi kullanma, temiz düz metin/markdown paragrafları üret.
4. Abartılı pazarlama veya spam ifadelerinden kaçın; güven veren, modern, yalın ve saygın bir kurumsal Türkçe kullan.${
      includeEnglish
        ? "\n5. ULUSLARARASI ÇİFT DİLLİ MOD AKTİF: Türkçe e-posta metninin altına '---' ayıracı koyarak aynı içeriğin profesyonel, kurumsal İngilizce (EN) versiyonunu ('Dear {{ad}},' ile başlayan) ekle."
        : ""
    }`;

    const prompt = `Konu / Başlık: ${topic || "Belirtilmedi"}
Hedef Alıcı Grubu: ${audience}
Detaylar / Notlar: ${details || "Genel kurumsal bilgilendirme"}`;

    const interaction = await ai.interactions.create({
      model,
      system_instruction: systemInstruction,
      input: prompt,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            subject: {
              type: "string",
              description: "E-posta konu satırı (50-75 karakter arası net kurumsal konu)",
            },
            preheader: {
              type: "string",
              description: "Gelen kutusunda konu yanında görünen 1 cümlelik önizleme metni",
            },
            eyebrow: {
              type: "string",
              description: "2-3 kelimelik büyük harf üst kategori etiketi (ör. PROJE ÇAĞRISI, ETKİNLİK DAVETİ)",
            },
            heading: {
              type: "string",
              description: "E-posta içindeki ana başlık",
            },
            body: {
              type: "string",
              description: "Sayın {{ad}}, ile başlayan kurumsal e-posta gövdesi",
            },
            ctaLabel: {
              type: "string",
              description: "Yönlendirme butonu için 2-4 kelimelik metin (ör. Başvuru Detayları)",
            },
          },
          required: [
            "subject",
            "preheader",
            "eyebrow",
            "heading",
            "body",
            "ctaLabel",
          ],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text || "{}");
    return Response.json({
      subject: String(parsed.subject || topic).trim(),
      preheader: String(parsed.preheader || "").trim(),
      eyebrow: String(parsed.eyebrow || "KURUMSAL DUYURU").trim(),
      heading: String(parsed.heading || topic).trim(),
      body: String(parsed.body || "").trim(),
      ctaLabel: String(parsed.ctaLabel || "Detayları İncele").trim(),
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "E-posta metni oluşturulamadı.";
    return Response.json({ error: message }, { status: 500 });
  }
}
