import { NextResponse } from "next/server";
import { placeFromCountry } from "@/lib/cities";
import { getDemoOrigin } from "@/lib/passage";
import type { Place } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Approximate departure point.
 *
 * The browser reads Cloudflare's /cdn-cgi/trace to learn the visitor's country
 * code and passes it here as `cc`. Without a usable country code we return
 * Dive's demo origin (Bristol, UK). Precise coordinates never reach this route.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const headerCountry =
    request.headers.get("cf-ipcountry") ??
    request.headers.get("x-vercel-ip-country") ??
    request.headers.get("x-country-code");
  const raw = searchParams.get("cc") ?? headerCountry ?? "";
  const code = raw.trim().toUpperCase();

  // Cloudflare uses XX/T1 for unknown and Tor traffic.
  const usable = /^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "T1";
  const place: Place = (usable ? placeFromCountry(code) : null) ?? getDemoOrigin();

  return NextResponse.json(place, {
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
