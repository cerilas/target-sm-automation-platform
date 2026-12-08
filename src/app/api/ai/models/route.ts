import { connection } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getEffectiveGeminiKey } from "@/lib/settings";

export interface GeminiModelOption {
  id: string;
  label: string;
}

export const FALLBACK_GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen (Önerilen · Hızlı & Çok Modlu)",
  },
  {
    id: "gemini-4-argon",
    label: "Gemini 4 Argon (Dengeli Üretim & Muhakeme)",
  },
  {
    id: "gemini-4-neon",
    label: "Gemini 4 Neon (Üst Düzey Kurumsal Dil)",
  },
  {
    id: "gemini-4-carbon",
    label: "Gemini 4 Carbon (En Güçlü Derin Muhakeme)",
  },
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite (Ultra Hızlı / Ekonomik)",
  },
];

function isTextCapableGenerationModel(
  id: string,
  supportedActions?: string[]
): boolean {
  const lower = id.toLowerCase();

  // Only include Gemini & Gemma model families
  if (!lower.startsWith("gemini-") && !lower.startsWith("gemma-")) {
    return false;
  }

  // Exclude legacy deprecated 1.x / 2.x generations
  if (
    lower.startsWith("gemini-1.") ||
    lower.startsWith("gemini-1-") ||
    lower.startsWith("gemini-2.") ||
    lower.startsWith("gemini-2-") ||
    lower === "gemini-pro" ||
    lower === "gemini-pro-vision"
  ) {
    return false;
  }

  // Exclude non-text specialized endpoints (embeddings, TTS, transcription, image/video/audio/decision/live-only)
  const excludedTokens = [
    "embedding",
    "-tts",
    "transcribe",
    "-image",
    "banana",
    "-live",
    "omni-",
    "decision",
    "lyria",
    "genie",
    "veo",
    "imagen",
    "aqa",
  ];
  if (excludedTokens.some((tok) => lower.includes(tok))) {
    return false;
  }

  if (
    Array.isArray(supportedActions) &&
    supportedActions.length > 0 &&
    !supportedActions.some(
      (act) =>
        act.toLowerCase().includes("generate") ||
        act.toLowerCase().includes("interaction")
    )
  ) {
    return false;
  }

  return true;
}

async function fetchLiveGeminiModels(apiKey: string): Promise<{
  models: GeminiModelOption[];
  source: "live" | "fallback";
}> {
  if (!apiKey) {
    return { models: FALLBACK_GEMINI_MODELS, source: "fallback" };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const pager = await ai.models.list({ config: { pageSize: 100 } });

    const discovered = new Map<string, GeminiModelOption>();

    for await (const model of pager) {
      const rawName = (model.name || "").trim();
      const id = rawName.replace(/^models\//, "");
      if (!id) continue;

      if (!isTextCapableGenerationModel(id, model.supportedActions)) {
        continue;
      }

      const display = (model.displayName || "").trim();
      const label =
        id === "gemini-4-hydrogen"
          ? `${display || "Gemini 4 Hydrogen"} (${id} · Önerilen)`
          : display && display.toLowerCase() !== id.toLowerCase()
            ? `${display} (${id})`
            : id;

      discovered.set(id, { id, label });
    }

    if (discovered.size === 0) {
      return { models: FALLBACK_GEMINI_MODELS, source: "fallback" };
    }

    // Sort with newest Gemini versions first, prioritizing gemini-4-hydrogen at the top
    const sorted = Array.from(discovered.values()).sort((a, b) => {
      if (a.id === "gemini-4-hydrogen") return -1;
      if (b.id === "gemini-4-hydrogen") return 1;
      return b.id.localeCompare(a.id, undefined, { numeric: true });
    });

    return { models: sorted, source: "live" };
  } catch {
    return { models: FALLBACK_GEMINI_MODELS, source: "fallback" };
  }
}

export async function GET() {
  await connection();
  const { apiKey } = await getEffectiveGeminiKey();
  const result = await fetchLiveGeminiModels(apiKey);
  return Response.json(result);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const candidateKey = String(body.apiKey || "").trim();
    const effectiveKey =
      candidateKey || (await getEffectiveGeminiKey()).apiKey;
    const result = await fetchLiveGeminiModels(effectiveKey);
    return Response.json(result);
  } catch {
    return Response.json({
      models: FALLBACK_GEMINI_MODELS,
      source: "fallback",
    });
  }
}
