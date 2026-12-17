import { NextResponse } from "next/server";
import { nearestCity } from "@/lib/cities";
import type { Continent, Place } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * Place lookup for exact locations.
 *
 * - `?lat=&lon=` reverse-geocodes GPS coordinates into a town/city name.
 * - `?q=` forward-geocodes a town, city or postcode into suggestions.
 *
 * Upstream is OpenStreetMap Nominatim. Results are cached in memory for a day.
 * Coordinates are not stored or logged by Dive.
 */

const NOMINATIM = "https://nominatim.openstreetmap.org";
const USER_AGENT =
  "Dive/1.0 (open-source AI chat wrapper; https://github.com/ZakEdwardsCode/dive-ai)";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MIN_INTERVAL_MS = 1100;

type CacheEntry = { at: number; value: unknown };
const cache = new Map<string, CacheEntry>();
let lastUpstreamCall = 0;
let upstreamQueue: Promise<void> = Promise.resolve();

function cacheGet<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function cacheSet(key: string, value: unknown): void {
  if (cache.size > 300) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
}

/** Respect Nominatim's 1 request/second usage policy across requests. */
async function pacedFetch(url: string): Promise<Response> {
  const run = upstreamQueue.then(async () => {
    const wait = Math.max(0, MIN_INTERVAL_MS - (Date.now() - lastUpstreamCall));
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastUpstreamCall = Date.now();
    return fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
  });
  upstreamQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

interface NominatimAddress {
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  hamlet?: string;
  suburb?: string;
  county?: string;
  state?: string;
  country?: string;
  country_code?: string;
}

interface NominatimPlace {
  place_id?: number;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  address?: NominatimAddress;
}

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .map((word) =>
      word.length > 0 && word === word.toLowerCase()
        ? word.charAt(0).toUpperCase() + word.slice(1)
        : word,
    )
    .join(" ");
}

function regionFromAddress(address: NominatimAddress | undefined): {
  region: string;
  country: string;
} {
  const country = address?.country?.trim() ?? "";
  const local = (address?.state ?? address?.county ?? "").trim();
  const region = [local, country]
    .filter((part, index, parts) => part && parts.indexOf(part) === index)
    .join(", ");
  return { region, country };
}

function continentFor(lat: number, lon: number, countryCode?: string): Continent {
  const { city } = nearestCity(lat, lon);
  if (!countryCode || city.countryCode === countryCode) return city.continent;
  // Different country from the closest listed city: fall back to the nearest
  // city's continent when reasonably close, else use coarse latitude bands.
  if (city.continent !== "AN" && Math.abs(lat) < 60) return city.continent;
  return "XX";
}

function placeFromReverse(data: NominatimPlace, lat: number, lon: number): Place | null {
  const address = data.address ?? {};
  const locality =
    address.city ||
    address.town ||
    address.village ||
    address.municipality ||
    address.hamlet ||
    address.suburb ||
    address.county ||
    data.name ||
    "";
  if (!locality.trim()) return null;
  const { region, country } = regionFromAddress(address);
  const countryCode = address.country_code?.toUpperCase();
  return {
    id: `geo-${lat.toFixed(3)}-${lon.toFixed(3)}`,
    label: titleCase(locality.trim()),
    region: region || country || "Exact location",
    countryCode,
    lat,
    lon,
    continent: continentFor(lat, lon, countryCode),
    source: "precise",
  };
}

function placeFromSearch(data: NominatimPlace): Place | null {
  const lat = Number.parseFloat(data.lat ?? "");
  const lon = Number.parseFloat(data.lon ?? "");
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const address = data.address ?? {};
  const fallbackName = data.display_name?.split(",")[0]?.trim() ?? "";
  const label = (data.name || fallbackName).trim();
  if (!label) return null;
  const { region } = regionFromAddress(address);
  const countryCode = address.country_code?.toUpperCase();
  return {
    id: `osm-${data.place_id ?? `${lat.toFixed(3)}-${lon.toFixed(3)}`}`,
    label: titleCase(label),
    region: region || "Exact location",
    countryCode,
    lat,
    lon,
    continent: continentFor(lat, lon, countryCode),
    source: "manual",
  };
}

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latRaw = searchParams.get("lat");
  const lonRaw = searchParams.get("lon");
  const queryRaw = searchParams.get("q");

  try {
    /* ---------- reverse: exact coordinates -> place name ---------- */
    if (latRaw !== null || lonRaw !== null) {
      const lat = Number.parseFloat(latRaw ?? "");
      const lon = Number.parseFloat(lonRaw ?? "");
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        Math.abs(lat) > 90 ||
        Math.abs(lon) > 180
      ) {
        return NextResponse.json(
          { error: "Send valid lat and lon values." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      const key = `rev:${lat.toFixed(4)},${lon.toFixed(4)}`;
      const cached = cacheGet<{ place: Place }>(key);
      if (cached) return NextResponse.json(cached, { headers: NO_STORE_HEADERS });

      const url = `${NOMINATIM}/reverse?format=jsonv2&lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&zoom=10&addressdetails=1&accept-language=en`;
      const upstream = await pacedFetch(url);
      if (!upstream.ok) throw new Error(`Nominatim reverse ${upstream.status}`);
      const data = (await upstream.json()) as NominatimPlace;
      const place = placeFromReverse(data, lat, lon);
      if (!place) throw new Error("No place name for these coordinates");
      const value = { place };
      cacheSet(key, value);
      return NextResponse.json(value, { headers: NO_STORE_HEADERS });
    }

    /* ---------- forward: town / postcode -> suggestions ---------- */
    const query = (queryRaw ?? "").replace(/\s+/g, " ").trim();
    if (query.length < 2 || query.length > 80) {
      return NextResponse.json(
        { error: "Type a town, city or postcode to search." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }
    const key = `search:${query.toLowerCase()}`;
    const cached = cacheGet<{ results: Place[] }>(key);
    if (cached) return NextResponse.json(cached, { headers: NO_STORE_HEADERS });

    const url = `${NOMINATIM}/search?format=jsonv2&addressdetails=1&limit=7&accept-language=en&q=${encodeURIComponent(query)}`;
    const upstream = await pacedFetch(url);
    if (!upstream.ok) throw new Error(`Nominatim search ${upstream.status}`);
    const raw = (await upstream.json()) as unknown;
    const list = Array.isArray(raw) ? (raw as NominatimPlace[]) : [];
    const seen = new Set<string>();
    const results: Place[] = [];
    for (const item of list) {
      const place = placeFromSearch(item);
      if (!place) continue;
      const dedupe = `${place.label}|${place.region}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      results.push(place);
      if (results.length >= 5) break;
    }
    const value = { results };
    cacheSet(key, value);
    return NextResponse.json(value, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error(
      "Place lookup failed",
      error instanceof Error ? error.message : "unknown error",
    );
    return NextResponse.json(
      {
        error:
          "The place lookup did not answer. Try again, or use an approximate location.",
      },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }
}
