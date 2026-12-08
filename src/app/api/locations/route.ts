import { connection, type NextRequest } from "next/server";
import { GAZIANTEP_PRESET_LOCATIONS } from "@/lib/types";

export async function GET(request: NextRequest) {
  await connection();
  const query = (request.nextUrl.searchParams.get("q") || "").trim();

  if (!query) {
    return Response.json({ locations: GAZIANTEP_PRESET_LOCATIONS });
  }

  const localMatches = GAZIANTEP_PRESET_LOCATIONS.filter((loc) =>
    loc.name.toLowerCase().includes(query.toLowerCase())
  );

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", `${query}, Türkiye`);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "5");
    url.searchParams.set("accept-language", "tr");

    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent": "GAUN-TARGET-TTO-SocialPlatform/1.0",
      },
    });

    if (!res.ok) {
      return Response.json({ locations: localMatches });
    }

    const data = (await res.json()) as Array<{
      display_name: string;
      name?: string;
      lat: string;
      lon: string;
    }>;

    const remoteLocations = data.map((item) => {
      const parts = item.display_name.split(",").map((s) => s.trim());
      const conciseName =
        item.name && parts[1]
          ? `${item.name}, ${parts[1]}`
          : parts.slice(0, 2).join(", ");

      return {
        name: conciseName || item.display_name,
        lat: item.lat,
        lng: item.lon,
      };
    });

    const merged = [...localMatches];
    for (const loc of remoteLocations) {
      if (
        !merged.some((m) => m.name.toLowerCase() === loc.name.toLowerCase())
      ) {
        merged.push(loc);
      }
    }

    return Response.json({ locations: merged.slice(0, 7) });
  } catch {
    return Response.json({ locations: localMatches });
  }
}
