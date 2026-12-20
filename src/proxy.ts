import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

const PUBLIC_PATHS = new Set([
  "/login",
  "/api/auth/login",
  "/api/auth/logout",
  "/api/auth/session",
  "/api/canva/callback",
  "/api/canva/return",
  "/api/mail/unsubscribe",
]);

function isPublicRequest(request: NextRequest): boolean {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.has(pathname)) {
    return true;
  }

  // Uploaded media GET must remain publicly readable so social media schedulers can fetch image URLs
  if (
    request.method === "GET" &&
    pathname.startsWith("/api/uploads/")
  ) {
    return true;
  }

  return false;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (pathname === "/login") {
    if (session) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (isPublicRequest(request)) {
    return NextResponse.next();
  }

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return Response.json(
        { error: "Devam etmek için oturum açmanız gerekiyor." },
        { status: 401 }
      );
    }

    const loginUrl = new URL("/login", request.url);
    const targetPath = `${pathname}${search}`;
    if (targetPath && targetPath !== "/") {
      loginUrl.searchParams.set("next", targetPath);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|target-logo.png|robots.txt|sitemap.xml).*)",
  ],
};
