import fs from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { getEffectiveGeminiKey, getSettingValue } from "@/lib/settings";
import { DEFAULT_ORG_PROFILE } from "@/db/seed-data";
import type {
  PlatformVariants,
  PostAnswer,
  PostTypeItem,
  UploadedPhoto,
} from "@/lib/types";

export interface GenerationInput {
  postType: PostTypeItem;
  answers: PostAnswer[];
  photos: UploadedPhoto[];
  locationName?: string;
  authorNote?: string;
  revisionInstruction?: string;
  currentVariants?: PlatformVariants;
}

export interface GenerationOutput {
  title: string;
  suggestedLocation: string;
  variants: PlatformVariants;
  modelUsed: string;
  isDemo?: boolean;
}

function normalizeHashtags(tags: unknown, maxCount: number): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of tags) {
    const cleaned = String(raw || "")
      .trim()
      .replace(/\s+/g, "");
    if (!cleaned) continue;
    const formatted = cleaned.startsWith("#") ? cleaned : `#${cleaned}`;
    const lower = formatted.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      result.push(formatted);
    }
    if (result.length >= maxCount) break;
  }

  return result;
}

function enforceXLimit(text: string, hashtags: string[]): {
  text: string;
  hashtags: string[];
} {
  const trimmedTags = hashtags.slice(0, 3);
  const tagBlock = trimmedTags.length > 0 ? `\n\n${trimmedTags.join(" ")}` : "";
  const maxTextLen = Math.max(80, 280 - tagBlock.length);

  let cleanText = text.trim();
  if (cleanText.length > maxTextLen) {
    cleanText = `${cleanText.slice(0, maxTextLen - 1).trimEnd()}…`;
  }

  return { text: cleanText, hashtags: trimmedTags };
}

async function loadPhotoBlocks(photos: UploadedPhoto[]) {
  const blocks: Array<{
    type: "image";
    data: string;
    mime_type: string;
  }> = [];

  const uploadsDir = path.join(process.cwd(), "uploads");

  for (const photo of photos.slice(0, 4)) {
    try {
      const safeFilename = path.basename(photo.filename);
      const fileBuffer = await fs.readFile(path.join(uploadsDir, safeFilename));
      blocks.push({
        type: "image",
        data: fileBuffer.toString("base64"),
        mime_type: photo.mimeType || "image/jpeg",
      });
    } catch {
      // Skip unreadable local image gracefully
    }
  }

  return blocks;
}

export async function generateWithGemini(
  params: GenerationInput
): Promise<GenerationOutput> {
  const { apiKey } = await getEffectiveGeminiKey();
  if (!apiKey) {
    const err = new Error(
      "Google AI Studio Gemini API anahtarı henüz girilmemiş. Bağlantılar & Ayarlar ekranından API anahtarınızı kaydedebilirsiniz."
    );
    (err as Error & { code?: string }).code = "GEMINI_KEY_MISSING";
    throw err;
  }

  const model =
    (await getSettingValue("gemini_model")).trim() || "gemini-4-hydrogen";
  const orgProfile =
    (await getSettingValue("organization_profile")).trim() ||
    DEFAULT_ORG_PROFILE;

  const ai = new GoogleGenAI({ apiKey });

  const systemInstruction = `${orgProfile}

Görevin: Yetkilinin kabaca yazdığı kısa notları ve (varsa) yüklenen etkinlik fotoğraflarını analiz ederek Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi (TARGET TTO) adına profesyonel, kurumsal, akıcı ve hatasız Türkçe sosyal medya paylaşımları üretmektir.

Kurallar:
1. Asla uydurma tarih, isim veya rakam ekleme; yalnızca verilen yanıtlara ve görsellerdeki genel bağlama sadık kal.
2. Kurumsal saygınlığı koru; yapay veya abartılı reklam sloganlarından kaçın, yalın ve güçlü bir kurumsal Türkçe kullan.
3. Her platformun doğasına uygun 3 ayrı uyarlama üret:
   - LinkedIn: Kurumsal, akademik ve sanayi iş birliği vizyonunu yansıtan, paragraf yapısı düzenli (2-3 kısa paragraf) metin ve 4-6 kurumsal hashtag.
   - Instagram: Görseli tamamlayan, samimi ama kurumsal çizgiyi bozmayan akıcı anlatım ve 6-9 ilgili hashtag.
   - X (Twitter): Vurucu, net tek paragraf özet. Metin + boşluk + hashtag'lerin TOPLAM uzunluğu kesinlikle 275 karakteri geçmemelidir (2-3 hashtag).
4. Hashtag'leri metnin içine gömme; yalnızca 'hashtags' dizisi içinde '#' ile başlayacak şekilde döndür (ör. ["#GaziantepÜniversitesi", "#TARGETTTO"]).`;

  const answeredLines = params.answers
    .filter((a) => a.value.trim().length > 0)
    .map((a) => `- ${a.label}\n  Yanıt: ${a.value.trim()}`)
    .join("\n");

  let promptText = `Paylaşım Türü: ${params.postType.name} (${params.postType.description})
Tür Rehberi: ${params.postType.promptHint}
${params.locationName ? `Seçilen Konum: ${params.locationName}` : "Konum henüz seçilmedi; içeriğe göre uygun bir Gaziantep/kurum konumu öner."}
${params.authorNote ? `Ek Not: ${params.authorNote}` : ""}

Yetkilinin Verdiği Yanıtlar:
${answeredLines || "- Henüz detay girilmedi."}`;

  if (params.revisionInstruction && params.currentVariants) {
    promptText += `

MEVCUT TASLAK METİNLER:
[LinkedIn]: ${params.currentVariants.linkedin.text}
[Instagram]: ${params.currentVariants.instagram.text}
[X]: ${params.currentVariants.x.text}

YÖNETİCİ REVİZE TALEBİ (Bu talimatı eksiksiz uygula):
"${params.revisionInstruction}"`;
  }

  const imageBlocks = await loadPhotoBlocks(params.photos);

  const interaction = await ai.interactions.create({
    model,
    system_instruction: systemInstruction,
    input: [
      {
        type: "text",
        text: promptText,
      },
      ...imageBlocks,
    ],
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          title: {
            type: "string",
            description: "Onay listesinde görünecek 4-8 kelimelik öz başlık",
          },
          suggestedLocation: {
            type: "string",
            description: "Paylaşım için önerilen kurum veya mekan konumu",
          },
          linkedin: {
            type: "object",
            properties: {
              text: { type: "string" },
              hashtags: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["text", "hashtags"],
          },
          instagram: {
            type: "object",
            properties: {
              text: { type: "string" },
              hashtags: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["text", "hashtags"],
          },
          x: {
            type: "object",
            properties: {
              text: { type: "string" },
              hashtags: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["text", "hashtags"],
          },
        },
        required: [
          "title",
          "suggestedLocation",
          "linkedin",
          "instagram",
          "x",
        ],
      },
    },
  });

  const rawText = interaction.output_text || "{}";
  const parsed = JSON.parse(rawText);

  const xNormalized = enforceXLimit(
    String(parsed.x?.text || ""),
    normalizeHashtags(parsed.x?.hashtags, 3)
  );

  return {
    title:
      String(parsed.title || "").trim() ||
      `${params.postType.name} Paylaşımı`,
    suggestedLocation:
      params.locationName?.trim() ||
      String(parsed.suggestedLocation || "").trim() ||
      "Gaziantep Üniversitesi TARGET TTO",
    variants: {
      linkedin: {
        text: String(parsed.linkedin?.text || "").trim(),
        hashtags: normalizeHashtags(parsed.linkedin?.hashtags, 6),
      },
      instagram: {
        text: String(parsed.instagram?.text || "").trim(),
        hashtags: normalizeHashtags(parsed.instagram?.hashtags, 10),
      },
      x: xNormalized,
    },
    modelUsed: model,
  };
}

export function buildDemoPreview(params: GenerationInput): GenerationOutput {
  const values = params.answers
    .map((a) => a.value.trim())
    .filter((v) => v.length > 0);
  const first = values[0] || params.postType.name;
  const second = values[1] || "üniversite-sanayi iş birliği süreçleri";
  const third =
    values[2] ||
    "ortak Ar-Ge ve teknoloji transferi adımlarının güçlendirilmesi";
  const fourth = values[3] ? ` ${values[3]} katılımıyla gerçekleştirilen süreçte,` : "";

  const revSuffix = params.revisionInstruction
    ? `\n\n(${params.revisionInstruction.trim()} doğrultusunda güncellendi.)`
    : "";

  const linkedinText = `Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi olarak, ${first} kapsamında önemli bir adımı hayata geçirdik.${fourth} ${second} odağında verimli değerlendirmelerde bulunduk.\n\nGerçekleştirilen çalışma sonucunda ${third} yönünde somut iş birliği adımları planlandı. Bölgesel inovasyon ve nitelikli bilgi transferi ekosistemimizi paydaşlarımızla birlikte büyütmeye devam ediyoruz.${revSuffix}`;

  const instagramText = `TARGET TTO olarak ${first} ile bir aradaydık.\n\n${second} çerçevesinde gerçekleştirdiğimiz buluşmada; ${third} üzerine verimli çıktılar elde ettik. Gaziantep Üniversitesi'nin bilimsel birikimini iş dünyası ve girişimcilik ekosistemiyle buluşturmayı sürdürüyoruz.${revSuffix}`;

  const xRaw = `GAÜN TARGET TTO olarak ${first} kapsamında ${second} odağında bir araya geldik; ${third} doğrultusunda yeni adımları kararlaştırdık.`;
  const xTags = ["#GAÜN", "#TARGETTTO", "#TeknolojiTransferi"];

  return {
    title: `${first.slice(0, 55)} — ${params.postType.name}`,
    suggestedLocation:
      params.locationName?.trim() || "Gaziantep Üniversitesi TARGET TTO",
    variants: {
      linkedin: {
        text: linkedinText,
        hashtags: [
          "#GaziantepÜniversitesi",
          "#TARGETTTO",
          "#TeknolojiTransferOfisi",
          "#ÜniversiteSanayiİşBirliği",
          "#ArGe",
        ],
      },
      instagram: {
        text: instagramText,
        hashtags: [
          "#GaziantepÜniversitesi",
          "#GAÜN",
          "#TARGETTTO",
          "#TeknolojiTransferi",
          "#İnovasyon",
          "#ArGe",
          "#Gaziantep",
        ],
      },
      x: enforceXLimit(xRaw, xTags),
    },
    modelUsed: "demo-preview",
    isDemo: true,
  };
}
