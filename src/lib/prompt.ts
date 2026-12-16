import { CAMPUS_BY_ID, CAMPUSES, DOMAIN_LABELS, DOMAIN_TO_CAMPUS } from "./catalog";
import type { ComputeCampus, Domain } from "./types";

const DOMAIN_RULES: { domain: Exclude<Domain, "general">; pattern: RegExp }[] = [
  {
    domain: "live",
    pattern:
      /\b(f1|formula\s*1|grand\s*prix|motogp|football|soccer|premier\s*league|champions\s*league|nba|nfl|cricket|rugby|tennis|olympics|score|scores|fixture|fixtures|schedule|calendar|match|matches|race|races|news|headline|headlines|today|tonight|yesterday|tomorrow|this\s+week|this\s+weekend|latest|weather|forecast|election|who\s+won|live|standings|transfer|transfers)\b/i,
  },
  {
    domain: "code",
    pattern:
      /\b(code|coding|program|programming|function|javascript|typescript|python|rust|golang|java|sql|react|next\.?js|css|html|api|debug|bug|error|refactor|algorithm|regex|git|docker|kubernetes|terminal|script|component|database|server|math|equation|calculus|algebra|prove|proof|logic|optics|fiber|fibre|encryption|security)\b/i,
  },
  {
    domain: "travel",
    pattern:
      /\b(travel|trip|itinerary|visit|weekend|holiday|vacation|hotel|flight|train|kyoto|tokyo|japan|osaka|paris|rome|lisbon|iceland|city\s+break|road\s+trip|restaurant|food|recipe|culture|museum|design|architecture|language|translate)\b/i,
  },
  {
    domain: "science",
    pattern:
      /\b(science|physics|chemistry|biology|climate|ocean|sea|marine|space|astronomy|planet|star|stars|galaxy|black\s+hole|dna|gene|cell|brain|neuroscience|medicine|health|disease|vaccine|energy|quantum|evolution|ecosystem|coral|glow|bioluminescen\w*|why\s+does|how\s+do(?:es)?\s+the\s+(?:ocean|sea|sky|earth|body|world))\b/i,
  },
  {
    domain: "finance",
    pattern:
      /\b(stock|stocks|share|shares|market|markets|invest|investing|investment|portfolio|economy|economic|inflation|interest\s+rate|bitcoin|crypto|ethereum|finance|financial|tax|taxes|budget|mortgage|gdp|trade|startup|business|funding|revenue|pricing|money)\b/i,
  },
  {
    domain: "creative",
    pattern:
      /\b(write|rewrite|poem|poetry|story|screenplay|script|lyrics|song|novel|character|brand|branding|slogan|tagline|design|logo|art|creative|imagine|draft|essay|speech|joke|caption|bio|name\s+ideas|brainstorm)\b/i,
  },
];

const REGION_OVERRIDES: { campusId: string; pattern: RegExp }[] = [
  {
    campusId: "tokyo",
    pattern: /\b(japan|japanese|tokyo|kyoto|osaka|sapporo|okinawa|hiroshima|nagoya|anime|manga|sushi|ramen|shinkansen)\b/i,
  },
  {
    campusId: "singapore",
    pattern: /\b(singapore|asean|malaysia|indonesia|equator|southeast\s+asia|coral\s+reef|monsoon)\b/i,
  },
  {
    campusId: "saopaulo",
    pattern: /\b(brazil|brasil|brazilian|s[aã]o\s+paulo|rio\s+de\s+janeiro|portuguese|carnival|amazon\s+rainforest)\b/i,
  },
  {
    campusId: "dublin",
    pattern: /\b(ireland|irish|dublin|european|europe|euro|eu\b|european\s+union|london|united\s+kingdom|britain|british|france|germany|spain|italy)\b/i,
  },
];

/** Stable 32-bit hash for deterministic prompt seeds. */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function classifyDomain(prompt: string): Domain {
  let best: { domain: Exclude<Domain, "general">; score: number } | null = null;
  for (const rule of DOMAIN_RULES) {
    const matches = prompt.match(new RegExp(rule.pattern.source, "gi"));
    const score = matches ? matches.length : 0;
    if (score > 0 && (!best || score > best.score)) {
      best = { domain: rule.domain, score };
    }
  }
  return best?.domain ?? "general";
}

export interface CampusChoice {
  campus: ComputeCampus;
  domain: Domain;
  domainLabel: string;
  rationale: string;
}

/** Pick the campus best suited to the prompt, with region hints and stable balance. */
export function chooseCampus(prompt: string, seed: number): CampusChoice {
  const clean = prompt.trim();
  let domain = classifyDomain(clean);

  // An explicit place in the prompt is a strong routing hint.
  let regionCampus: ComputeCampus | null = null;
  for (const rule of REGION_OVERRIDES) {
    if (rule.pattern.test(clean)) {
      regionCampus = CAMPUS_BY_ID[rule.campusId] ?? null;
      if (regionCampus) break;
    }
  }

  let campus: ComputeCampus;
  if (regionCampus && (domain === "general" || domain === "travel" || domain === "science")) {
    campus = regionCampus;
    if (domain === "general") domain = campus.domain;
  } else if (domain !== "general") {
    campus = CAMPUS_BY_ID[DOMAIN_TO_CAMPUS[domain]];
  } else {
    // Balanced placement: stable per prompt, different hubs for different prompts.
    campus = CAMPUSES[seed % CAMPUSES.length];
    domain = campus.domain;
  }

  const domainLabel = DOMAIN_LABELS[domain];
  const rationale =
    domain === "general" || !DOMAIN_TO_CAMPUS[domain as Exclude<Domain, "general">] ||
    DOMAIN_TO_CAMPUS[domain as Exclude<Domain, "general">] !== campus.id
      ? `Placed at ${campus.name} for ${campus.focus}.`
      : `${campus.name} is tuned for ${campus.focus}.`;

  return { campus, domain, domainLabel, rationale };
}

/** Turn a prompt into a short, calm conversation title. */
export function makeTitle(prompt: string): string {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (!clean) return "New passage";
  const words = clean.split(" ");
  const short = words.slice(0, 7).join(" ");
  return `${short}${words.length > 7 ? "…" : ""}`.replace(/[?.!]+$/, "");
}

export function countTokensApprox(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.round(text.trim().length / 4));
}
