import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { GoogleGenAI } from "@google/genai";
import { getDb } from "@/db";
import { uploadedMedia } from "@/db/schema";
import { getEffectiveGeminiKey, getSettingValue } from "@/lib/settings";
import { DEFAULT_ORG_PROFILE } from "@/db/seed-data";
import {
  getServiceMeta,
  normalizeServiceKey,
  type PlatformVariant,
  type PlatformVariants,
  type PostAnswer,
  type PostTypeItem,
  type UploadedPhoto,
} from "@/lib/types";

export interface GenerationInput {
  postType: PostTypeItem;
  answers: PostAnswer[];
  photos: UploadedPhoto[];
  services: string[]; // Dynamic list of active Buffer services, e.g. ["facebook", "instagram", "linkedin"]
  locationName?: string;
  authorNote?: string;
  revisionInstruction?: string;
  currentVariants?: PlatformVariants;
  includeEnglish?: boolean;
}

export interface GenerationOutput {
  title: string;
  suggestedLocation: string;
  photoAdvice?: string;
  variants: PlatformVariants;
  modelUsed: string;
  isDemo?: boolean;
}

function getUniqueServices(services: string[]): string[] {
  const list = services
    .map(normalizeServiceKey)
    .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);
  return list.length > 0 ? list : ["linkedin", "instagram", "facebook"];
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

function enforceCharLimit(
  service: string,
  text: string,
  hashtags: string[]
): PlatformVariant {
  const meta = getServiceMeta(service);
  const maxTags =
    service === "twitter"
      ? 3
      : service === "instagram"
        ? 9
        : service === "linkedin"
          ? 6
          : 5;
  const trimmedTags = hashtags.slice(0, maxTags);
  const tagBlock = trimmedTags.length > 0 ? `\n\n${trimmedTags.join(" ")}` : "";
  const maxTextLen = Math.max(80, meta.charLimit - tagBlock.length - 5);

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
    const safeFilename = path.basename(photo.filename);
    try {
      const fileBuffer = await fs.readFile(path.join(uploadsDir, safeFilename));
      blocks.push({
        type: "image",
        data: fileBuffer.toString("base64"),
        mime_type: photo.mimeType || "image/jpeg",
      });
    } catch {
      try {
        const db = await getDb();
        const [row] = await db
          .select()
          .from(uploadedMedia)
          .where(eq(uploadedMedia.filename, safeFilename))
          .limit(1);
        if (row) {
          blocks.push({
            type: "image",
            data: row.base64Data,
            mime_type: row.mimeType || photo.mimeType || "image/jpeg",
          });
        }
      } catch {
        // Skip unreadable image gracefully
      }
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
      "Metin üretim API anahtarı henüz girilmemiş. Bağlantılar & Ayarlar ekranından anahtarınızı kaydedebilirsiniz."
    );
    (err as Error & { code?: string }).code = "GEMINI_KEY_MISSING";
    throw err;
  }

  const activeServices = getUniqueServices(params.services);
  const model =
    (await getSettingValue("gemini_model")).trim() || "gemini-4-hydrogen";
  const orgProfile =
    (await getSettingValue("organization_profile")).trim() ||
    DEFAULT_ORG_PROFILE;

  const ai = new GoogleGenAI({ apiKey });

  const serviceRules = activeServices
    .map((svc) => `   - ${getServiceMeta(svc).promptRule}`)
    .join("\n");

  const systemInstruction = `${orgProfile}

Görevin: Yetkilinin kabaca yazdığı kısa notları ve (varsa) yüklenen etkinlik fotoğraflarını analiz ederek Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi (TARGET TTO) adına profesyonel, kurumsal, akıcı ve hatasız Türkçe sosyal medya paylaşımları üretmektir.

Kurallar:
1. Asla uydurma tarih, isim veya rakam ekleme; yalnızca verilen yanıtlara ve görsellerdeki genel bağlama sadık kal.
2. Kurumsal saygınlığı koru; yapay veya abartılı reklam sloganlarından kaçın, yalın ve güçlü bir kurumsal Türkçe kullan.
3. Bağlı her sosyal medya platformunun doğasına uygun ayrı bir uyarlama üret:
${serviceRules}
4. Hashtag'leri metnin içine gömme; yalnızca ilgili platformun 'hashtags' dizisi içinde '#' ile başlayacak şekilde döndür (ör. ["#GaziantepÜniversitesi", "#TARGETTTO"]).${
    params.includeEnglish
      ? `
5. ULUSLARARASI ÇİFT DİLLİ (TR + EN) MOD AKTİF: LinkedIn, Instagram ve Facebook metinlerinde Türkçe kurumsal metnin hemen ardından bir boş satır, "---" ayıracı ve akıcı, kurumsal-akademik İngilizce (EN) çevirisini ekle. X (Twitter) gibi 280 karakter sınırlı mecralarda ise 275 karakteri aşmadan kısa çift dilli (TR / EN) veya net bir İngilizce-Türkçe özet üret; İngilizce birkaç kurumsal hashtag de (#UniversityIndustryCollaboration, #TechnologyTransfer gibi) ekleyebilirsin.`
      : ""
  }`;

  const answeredLines = params.answers
    .filter((a) => a.value.trim().length > 0)
    .map((a) => `- ${a.label}\n  Yanıt: ${a.value.trim()}`)
    .join("\n");

  let promptText = `Paylaşım Türü: ${params.postType.name} (${params.postType.description})
Tür Rehberi: ${params.postType.promptHint}
Hedef Platformlar: ${activeServices.map((s) => getServiceMeta(s).label).join(", ")}
${params.locationName ? `Seçilen Konum: ${params.locationName}` : "Konum henüz seçilmedi; içeriğe göre uygun bir Gaziantep/kurum konumu öner."}
${params.authorNote ? `Ek Not: ${params.authorNote}` : ""}

Yetkilinin Verdiği Yanıtlar:
${answeredLines || "- Henüz detay girilmedi."}`;

  if (params.revisionInstruction && params.currentVariants) {
    const existingSummary = activeServices
      .map(
        (svc) =>
          `[${getServiceMeta(svc).label}]: ${params.currentVariants?.[svc]?.text || ""}`
      )
      .join("\n");

    promptText += `

MEVCUT TASLAK METİNLER:
${existingSummary}

YÖNETİCİ REVİZE TALEBİ (Bu talimatı tüm platform metinlerine eksiksiz uygula):
"${params.revisionInstruction}"`;
  }

  const imageBlocks = await loadPhotoBlocks(params.photos);

  const variantProperties: Record<string, unknown> = {};
  for (const svc of activeServices) {
    variantProperties[svc] = {
      type: "object",
      properties: {
        text: { type: "string" },
        hashtags: {
          type: "array",
          items: { type: "string" },
        },
      },
      required: ["text", "hashtags"],
    };
  }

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
          photoAdvice: {
            type: "string",
            description:
              "Yüklenen fotoğraflarda ciddi bir kalite, netlik, ters durma, ışık veya kadraj sorunu varsa tek cümlelik Türkçe uyarı yaz; fotoğraf uygunsa boş string döndür.",
          },
          variants: {
            type: "object",
            properties: variantProperties,
            required: activeServices,
          },
        },
        required: ["title", "suggestedLocation", "photoAdvice", "variants"],
      },
    },
  });

  const rawText = interaction.output_text || "{}";
  const parsed = JSON.parse(rawText);

  const outVariants: PlatformVariants = { ...(params.currentVariants || {}) };
  for (const svc of activeServices) {
    const rawVar = parsed.variants?.[svc] || {};
    outVariants[svc] = enforceCharLimit(
      svc,
      String(rawVar.text || ""),
      normalizeHashtags(rawVar.hashtags, 10)
    );
  }

  return {
    title:
      String(parsed.title || "").trim() || `${params.postType.name} Paylaşımı`,
    suggestedLocation:
      params.locationName?.trim() ||
      String(parsed.suggestedLocation || "").trim() ||
      "Gaziantep Üniversitesi TARGET TTO",
    photoAdvice: String(parsed.photoAdvice || "").trim() || undefined,
    variants: outVariants,
    modelUsed: model,
  };
}

export function buildDemoPreview(params: GenerationInput): GenerationOutput {
  const activeServices = getUniqueServices(params.services);
  const values = params.answers
    .map((a) => a.value.trim())
    .filter((v) => v.length > 0);
  const first = values[0] || params.postType.name;
  const second = values[1] || "üniversite-sanayi iş birliği süreçleri";
  const third =
    values[2] ||
    "ortak Ar-Ge ve teknoloji transferi adımlarının güçlendirilmesi";
  const fourth = values[3]
    ? ` ${values[3]} katılımıyla gerçekleştirilen süreçte,`
    : "";

  const revSuffix = params.revisionInstruction
    ? `\n\n(${params.revisionInstruction.trim()} doğrultusunda güncellendi.)`
    : "";
  const enBlock = params.includeEnglish
    ? `\n\n---\n\nAs Gaziantep University TARGET Technology Transfer Office (TARGET TTO), we held a productive engagement on ${first} focusing on ${second}, advancing concrete steps toward ${third}.`
    : "";

  const outVariants: PlatformVariants = { ...(params.currentVariants || {}) };

  for (const svc of activeServices) {
    if (svc === "linkedin") {
      outVariants[svc] = {
        text: `Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi olarak, ${first} kapsamında önemli bir adımı hayata geçirdik.${fourth} ${second} odağında verimli değerlendirmelerde bulunduk.\n\nGerçekleştirilen çalışma sonucunda ${third} yönünde somut iş birliği adımları planlandı. Bölgesel inovasyon ve nitelikli bilgi transferi ekosistemimizi paydaşlarımızla birlikte büyütmeye devam ediyoruz.${revSuffix}${enBlock}`,
        hashtags: [
          "#GaziantepÜniversitesi",
          "#TARGETTTO",
          "#TeknolojiTransferOfisi",
          "#ÜniversiteSanayiİşBirliği",
          ...(params.includeEnglish
            ? ["#TechnologyTransfer", "#Innovation"]
            : ["#ArGe"]),
        ],
      };
    } else if (svc === "instagram") {
      outVariants[svc] = {
        text: `TARGET TTO olarak ${first} kapsamında bir aradaydık.\n\n${second} çerçevesinde gerçekleştirdiğimiz buluşmada; ${third} üzerine verimli çıktılar elde ettik. Gaziantep Üniversitesi'nin bilimsel birikimini sanayi ve girişimcilik ekosistemiyle buluşturmayı sürdürüyoruz.${revSuffix}${enBlock}`,
        hashtags: [
          "#GaziantepÜniversitesi",
          "#GAÜN",
          "#TARGETTTO",
          "#TeknolojiTransferi",
          "#İnovasyon",
          "#ArGe",
          ...(params.includeEnglish ? ["#TechTransfer"] : ["#Gaziantep"]),
        ],
      };
    } else if (svc === "facebook") {
      outVariants[svc] = {
        text: `Gaziantep Üniversitesi TARGET Teknoloji Transfer Ofisi olarak ${first} çerçevesinde bir araya geldik.${fourth} ${second} gündemiyle yürütülen görüşmelerde ${third} konusunda ortak adımlar kararlaştırıldı.${revSuffix}${enBlock}`,
        hashtags: [
          "#GaziantepÜniversitesi",
          "#TARGETTTO",
          "#TeknolojiTransferOfisi",
          "#Gaziantep",
        ],
      };
    } else {
      const shortRaw = params.includeEnglish
        ? `GAÜN TARGET TTO: ${first} — ${second} | Advancing university-industry collaboration.`
        : `GAÜN TARGET TTO olarak ${first} kapsamında ${second} odağında bir araya geldik; ${third} doğrultusunda yeni adımları kararlaştırdık.`;
      outVariants[svc] = enforceCharLimit(svc, shortRaw, [
        "#GAÜN",
        "#TARGETTTO",
        "#TeknolojiTransferi",
      ]);
    }
  }

  return {
    title: `${first.slice(0, 55)} — ${params.postType.name}`,
    suggestedLocation:
      params.locationName?.trim() || "Gaziantep Üniversitesi TARGET TTO",
    variants: outVariants,
    modelUsed: "demo-preview",
    isDemo: true,
  };
}
