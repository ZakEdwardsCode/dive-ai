import { chooseCampus, hashString } from "./prompt";
import {
  formatKm,
  formatMeters,
  haversineKm,
} from "./geo";
import type {
  CableModel,
  ChatMessage,
  ComputeCampus,
  Conversation,
  LocationPreference,
  Passage,
  PassageComputeModel,
  PassageRoute,
  PassageStage,
  Place,
} from "./types";

const OCEAN_PAIRS: Record<
  string,
  { name: string; water: string; from: string; to: string }
> = {
  "NA>EU": {
    name: "North Atlantic trunk",
    water: "North Atlantic",
    from: "North American landing",
    to: "European landing",
  },
  "EU>NA": {
    name: "North Atlantic trunk",
    water: "North Atlantic",
    from: "European landing",
    to: "North American landing",
  },
  "NA>AS": {
    name: "Trans-Pacific trunk",
    water: "Pacific Ocean",
    from: "North American landing",
    to: "Asian landing",
  },
  "AS>NA": {
    name: "Trans-Pacific trunk",
    water: "Pacific Ocean",
    from: "Asian landing",
    to: "North American landing",
  },
  "EU>AS": {
    name: "Europe–Asia trunk",
    water: "Mediterranean and Indian Ocean",
    from: "European landing",
    to: "Asian landing",
  },
  "AS>EU": {
    name: "Europe–Asia trunk",
    water: "Mediterranean and Indian Ocean",
    from: "Asian landing",
    to: "European landing",
  },
  "SA>EU": {
    name: "South Atlantic trunk",
    water: "South Atlantic",
    from: "South American landing",
    to: "European landing",
  },
  "EU>SA": {
    name: "South Atlantic trunk",
    water: "South Atlantic",
    from: "European landing",
    to: "South American landing",
  },
  "SA>NA": {
    name: "Americas trunk",
    water: "Caribbean Sea",
    from: "South American landing",
    to: "North American landing",
  },
  "NA>SA": {
    name: "Americas trunk",
    water: "Caribbean Sea",
    from: "North American landing",
    to: "South American landing",
  },
  "AS>OC": {
    name: "Southern Cross trunk",
    water: "Indian Ocean",
    from: "Asian landing",
    to: "Oceanian landing",
  },
  "OC>AS": {
    name: "Southern Cross trunk",
    water: "Indian Ocean",
    from: "Oceanian landing",
    to: "Asian landing",
  },
};

const DOMESTIC_FALLBACK = {
  name: "Ocean trunk",
  water: "Open ocean",
  from: "Coastal landing",
  to: "Coastal landing",
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function shouldCrossOcean(origin: Place, campus: ComputeCampus, distanceKm: number): boolean {
  if (distanceKm < 1600) return false;
  if (origin.continent === "XX" || origin.continent === "AN") return distanceKm > 2600;
  return origin.continent !== campus.continent;
}

export function buildRoute(prompt: string, origin: Place): PassageRoute {
  const seed = hashString(`${prompt.trim().toLowerCase()}|${origin.id}|${origin.lat.toFixed(2)}`);
  const choice = chooseCampus(prompt, seed);
  const { campus, domain, domainLabel, rationale } = choice;
  const distanceKm = Math.max(12, Math.round(haversineKm(origin.lat, origin.lon, campus.lat, campus.lon)));
  const crossesOcean = shouldCrossOcean(origin, campus, distanceKm);

  let cable: CableModel | null = null;
  let oceanKm = 0;
  let landKm = distanceKm;
  let latencyOutMs: number;
  let latencyReturnMs: number;

  if (crossesOcean) {
    const base = OCEAN_PAIRS[`${origin.continent}>${campus.continent}`] ?? DOMESTIC_FALLBACK;
    oceanKm = Math.round(distanceKm * 0.62);
    landKm = Math.max(0, distanceKm - oceanKm);
    const depthM = 2600 + (seed % 27) * 100;
    cable = {
      name: base.name,
      water: base.water,
      lengthKm: Math.round(oceanKm * 1.14),
      oceanKm,
      depthM,
      repeaters: Math.max(3, Math.floor(oceanKm / 78)),
      fiberPairs: 8 + (seed % 5) * 2,
      capacityTbps: 96 + (seed % 6) * 32,
      landingOrigin: base.from,
      landingDestination: base.to,
    };
    latencyOutMs = round1(distanceKm / 200 + 2.6 + 1.4 + (seed % 7) * 0.1);
    latencyReturnMs = round1(latencyOutMs + 0.3);
  } else {
    latencyOutMs = round1(distanceKm / 200 + 2.1 + 0.8 + (seed % 7) * 0.1);
    latencyReturnMs = round1(latencyOutMs + 0.2);
  }

  const rttMs = round1(latencyOutMs + latencyReturnMs);
  const via = [
    origin.label,
    "Local exchange",
    crossesOcean ? (cable?.landingOrigin ?? "Coastal landing") : "Long-haul junction",
    campus.city,
    "GPU hall",
    "Your router",
  ];

  return {
    origin,
    campus,
    domain,
    domainLabel,
    distanceKm,
    crossesOcean,
    oceanKm,
    landKm,
    cable,
    latencyOutMs,
    latencyReturnMs,
    rttMs,
    rationale,
    via,
    seed,
  };
}

export function buildStages(route: PassageRoute): { stages: PassageStage[]; totalMs: number } {
  const { origin, campus, cable, crossesOcean, distanceKm, landKm } = route;
  const stages: PassageStage[] = [];
  let cursor = 0;

  const add = (
    stage: Omit<PassageStage, "startMs" | "endMs">,
    durationMs: number,
  ) => {
    const startMs = cursor;
    cursor += durationMs;
    stages.push({ ...stage, startMs, endMs: cursor });
  };

  add(
    {
      id: "departure",
      act: "home",
      direction: "out",
      kicker: "Departure",
      chapter: "Home",
      title: `Packet leaves ${origin.label}`,
      subtitle: "Through your router, into the local exchange.",
    },
    1750,
  );

  if (crossesOcean && cable) {
    add(
      {
        id: "backbone",
        act: "globe",
        direction: "out",
        kicker: "Open road",
        chapter: "Backbone",
        title: `Racing to the ${cable.landingOrigin.toLowerCase()}`,
        subtitle: `${formatKm(distanceKm)} of glass, light and quiet routing.`,
      },
      1750,
    );

    add(
      {
        id: "ocean",
        act: "ocean",
        direction: "out",
        kicker: "The deep",
        chapter: "Subsea",
        title: cable.name,
        subtitle: `${formatMeters(cable.depthM)} down · ${cable.repeaters} repeaters keep the light alive.`,
      },
      3050,
    );

    add(
      {
        id: "compute",
        act: "compute",
        direction: "compute",
        kicker: "Compute",
        chapter: "Landfall",
        title: campus.name,
        subtitle: `${campus.city}, ${campus.country}. Racks ignite; ${campus.waterSource} carries the heat away.`,
      },
      3200,
    );

    add(
      {
        id: "return-ocean",
        act: "ocean",
        direction: "return",
        kicker: "Return current",
        chapter: "Homeward",
        title: "Warm light, homeward bound",
        subtitle: `Back up ${cable.name}, carrying the answer.`,
      },
      2350,
    );

    add(
      {
        id: "return-backbone",
        act: "globe",
        direction: "return",
        kicker: "Homeward",
        chapter: "Return",
        title: `Closing on ${origin.label}`,
        subtitle: "Across the map, through the last exchange.",
      },
      1550,
    );

    add(
      {
        id: "arrival",
        act: "home",
        direction: "arrive",
        kicker: "Arrival",
        chapter: "Arrival",
        title: "Back through your router",
        subtitle: "Prompt in. Answer out. Right on cue.",
      },
      2150,
    );
  } else {
    add(
      {
        id: "backbone",
        act: "globe",
        direction: "out",
        kicker: "Open road",
        chapter: "Backbone",
        title: `Across to ${campus.city}`,
        subtitle: `${formatKm(distanceKm)} of glass, light and quiet routing.`,
      },
      2650,
    );

    add(
      {
        id: "compute",
        act: "compute",
        direction: "compute",
        kicker: "Compute",
        chapter: "Compute",
        title: campus.name,
        subtitle: `${campus.city}, ${campus.country}. Racks ignite; ${campus.waterSource} carries the heat away.`,
      },
      3300,
    );

    add(
      {
        id: "return-backbone",
        act: "globe",
        direction: "return",
        kicker: "Homeward",
        chapter: "Return",
        title: `Closing on ${origin.label}`,
        subtitle: `${formatKm(landKm)} back. The answer is already on your street.`,
      },
      2250,
    );

    add(
      {
        id: "arrival",
        act: "home",
        direction: "arrive",
        kicker: "Arrival",
        chapter: "Arrival",
        title: "Back through your router",
        subtitle: "Prompt in. Answer out. Right on cue.",
      },
      2150,
    );
  }

  return { stages, totalMs: cursor };
}

export function buildComputeModel(campus: ComputeCampus, tokensTarget = 760): PassageComputeModel {
  const pue = campus.pue;
  const clampedTokens = Math.max(80, Math.round(tokensTarget));
  return {
    tokensTarget: clampedTokens,
    gpusActive: 8,
    racksLit: Math.min(4, Math.max(2, Math.round(campus.racks / 4))),
    // Illustrative figures, loosely based on published ranges for LLM inference.
    waterMl: Math.round(clampedTokens * 0.42 * pue),
    energyWh: Math.round(clampedTokens * 0.0028 * pue * 10) / 10,
    pue,
    coolantTempC: 44,
  };
}

function makePassageId(seed: number): string {
  return `psg_${Date.now().toString(36)}_${seed.toString(36)}_${Math.floor(Math.random() * 46656)
    .toString(36)
    .padStart(3, "0")}`;
}

export function createPassage(prompt: string, origin: Place, tokensTarget = 760): Passage {
  const route = buildRoute(prompt, origin);
  return createPassageFromRoute(prompt, route, tokensTarget);
}

export function createPassageFromRoute(
  prompt: string,
  route: PassageRoute,
  tokensTarget = 760,
): Passage {
  const { stages, totalMs } = buildStages(route);
  return {
    id: makePassageId(route.seed),
    prompt,
    route,
    stages,
    totalMs,
    startedAt: Date.now(),
    compute: buildComputeModel(route.campus, tokensTarget),
  };
}

export function getStageAt(passage: Passage, elapsedMs: number): {
  stage: PassageStage;
  index: number;
  progress: number;
  elapsedMs: number;
  totalMs: number;
  overall: number;
} {
  const totalMs = passage.totalMs;
  const elapsed = Math.max(0, Math.min(totalMs, elapsedMs));
  let index = passage.stages.length - 1;
  for (let i = 0; i < passage.stages.length; i += 1) {
    if (elapsed < passage.stages[i].endMs) {
      index = i;
      break;
    }
  }
  const stage = passage.stages[index];
  const span = Math.max(1, stage.endMs - stage.startMs);
  return {
    stage,
    index,
    progress: Math.max(0, Math.min(1, (elapsed - stage.startMs) / span)),
    elapsedMs: elapsed,
    totalMs,
    overall: Math.max(0, Math.min(1, elapsed / totalMs)),
  };
}

export function getDemoOrigin(): Place {
  return {
    id: "demo-bristol",
    label: "Bristol",
    region: "United Kingdom",
    countryCode: "GB",
    lat: 51.4545,
    lon: -2.5879,
    continent: "EU",
    source: "demo",
  };
}

export function getDemoLocationPreference(): LocationPreference {
  return {
    origin: getDemoOrigin(),
    mode: "demo",
    consentAt: Date.now(),
  };
}

export function createConversation(title: string): Conversation {
  const now = Date.now();
  return {
    id: `conv_${now.toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`,
    title,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function extractHistory(messages: ChatMessage[], limit = 12): { role: "user" | "assistant"; content: string }[] {
  return messages
    .filter((m) => m.content.trim().length > 0 && m.status !== "error")
    .slice(-limit)
    .map((m) => ({ role: m.role, content: m.content }));
}

export function routeSummaryLine(route: PassageRoute): string {
  return `${route.origin.label} → ${route.campus.city} · ${formatKm(route.distanceKm)} · ${route.rttMs} ms round trip`;
}
