import { disconnectCanvaAccount } from "@/lib/canva";

export async function POST() {
  await disconnectCanvaAccount();
  return Response.json({ ok: true });
}
