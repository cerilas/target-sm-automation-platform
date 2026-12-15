import { connection } from "next/server";
import { createCanvaDesign, listCanvaDesigns } from "@/lib/canva";

export async function GET() {
  await connection();
  try {
    const designs = await listCanvaDesigns(18);
    return Response.json({ designs });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Canva tasarımları listelenemedi.";
    return Response.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim()
        : "TARGET TTO Sosyal Medya Tasarımı";
    const width = Number(body.width) || 1080;
    const height = Number(body.height) || 1350;

    const design = await createCanvaDesign({ title, width, height });
    return Response.json({ design }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Canva tasarımı oluşturulamadı.";
    return Response.json({ error: message }, { status: 400 });
  }
}
