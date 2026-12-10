import { connection } from "next/server";
import { getCurrentSession } from "@/lib/auth";

export async function GET() {
  await connection();
  const session = await getCurrentSession();

  if (!session) {
    return Response.json({ authenticated: false, user: null });
  }

  return Response.json({
    authenticated: true,
    user: {
      id: session.sub,
      username: session.username,
      displayName: session.displayName,
      role: session.role,
    },
  });
}
