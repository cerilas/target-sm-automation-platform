import { NextResponse } from "next/server";
import { createCanvaAuthorizeUrl, resolveCanvaAppOrigin } from "@/lib/canva";

export async function GET(request: Request) {
  try {
    const reqUrl = new URL(request.url);
    const popup = reqUrl.searchParams.get("popup") === "1";
    const returnTo = reqUrl.searchParams.get("returnTo") || "/";
    const origin = resolveCanvaAppOrigin(request);
    const referer = request.headers.get("referer");
    let returnOrigin = origin;
    if (referer) {
      try {
        returnOrigin = new URL(referer).origin;
      } catch {
        returnOrigin = origin;
      }
    }

    const authorizeUrl = await createCanvaAuthorizeUrl({
      origin,
      returnOrigin,
      popup,
      returnTo,
    });

    return NextResponse.redirect(authorizeUrl);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Canva OAuth başlatılamadı.";
    return Response.json({ error: message }, { status: 400 });
  }
}
