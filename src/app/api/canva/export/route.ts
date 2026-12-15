import { exportCanvaDesignToPhoto } from "@/lib/canva";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const designId = String(body.designId || "").trim();
    const title = typeof body.title === "string" ? body.title.trim() : undefined;

    if (!designId) {
      return Response.json(
        { error: "Dışa aktarılacak Canva tasarım kimliği gereklidir." },
        { status: 400 }
      );
    }

    const photo = await exportCanvaDesignToPhoto(designId, title);
    return Response.json({ photo });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Canva görseli platforma aktarılamadı.";
    return Response.json({ error: message }, { status: 400 });
  }
}
