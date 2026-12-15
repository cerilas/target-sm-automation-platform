import { connection } from "next/server";
import { getCanvaConnectionSummary, resolveCanvaAppOrigin } from "@/lib/canva";

export async function GET(request: Request) {
  await connection();
  const origin = resolveCanvaAppOrigin(request);
  const summary = await getCanvaConnectionSummary(origin);
  return Response.json(summary);
}
