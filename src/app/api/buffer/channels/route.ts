import { connection } from "next/server";
import { fetchLiveBufferChannels } from "@/lib/buffer";

export async function GET() {
  await connection();
  const result = await fetchLiveBufferChannels();
  return Response.json(result);
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const candidateKey = String(body.apiKey || "").trim();
    const result = await fetchLiveBufferChannels(candidateKey || undefined);
    return Response.json(result);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Buffer kanalları sorgulanamadı.";
    return Response.json({ error: message }, { status: 500 });
  }
}
