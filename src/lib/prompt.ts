import { CAMPUS_BY_ID, CAMPUSES, DOMAIN_LABELS, DOMAIN_TO_CAMPUS } from "./catalog";
import type {
  ComputeCampus,
  Domain,
  Motif,
  PromptBrief,
  SceneStyle,
} from "./types";

/* ------------------------------------------------------------------ */
/* Prompt classification                                               */
/* ------------------------------------------------------------------ */

interface DomainRule {
  domain: Exclude<Domain, "general">;
  strong: RegExp;
  weak?: RegExp;
}

const DOMAIN_RULES: DomainRule[] = [
  {
    domain: "live",
    strong:
      /\b(f1|formula\s*1|grand\s+prix|motogp|premier\s+league|champions\s+league|nba|nfl|football|soccer|cricket|rugby|tennis|olympics|fixtures?|scores?|standings|elections?|headlines?|news|weather|forecast|who\s+won|live|transfer\s+news)\b/i,
    weak:
      /\b(calendar|schedule|matches?|races?|today|tonight|yesterday|tomorrow|this\s+week|this\s+weekend|latest|game|results?)\b/i,
  },
  {
    domain: "code",
    strong:
      /\b(code|coding|programming|javascript|typescript|python|rust|golang|java|sql|react|next\.?js|css|html|api|debug|debugging|bug|refactor|algorithm|regex|git|docker|kubernetes|script|component|database|server|function|compile|stack\s+trace|error|exception|math|equation|calculus|algebra|prove|proof|theorem|integral|derivative|matrix|geometry|probability)\b/i,
    weak:
      /\b(program|developer|software|endpoint|query|logic|syntax|library|framework|terminal|types?|web\s*app)\b/i,
  },
  {
    domain: "science",
    strong:
      /\b(physics|chemistry|biology|climate|ocean|marine|astronomy|planet|galaxy|black\s+hole|dna|gene|genetics|cell|brain|neuroscience|medicine|vaccine|quantum|evolution|ecosystem|coral|bioluminescen\w*|optics|photon|fiber\s+optics|fibre\s+optics|gravity|relativity|atom|molecule|species|volcano|earthquake|photosynthesis|protein|virus|immune)\b/i,
    weak:
      /\b(science|space|stars?|sea|sky|rainbow|moon|sunlight|health|disease|glow|experiment|research|nature|organ|light)\b/i,
  },
  {
    domain: "finance",
    strong:
      /\b(stock|stocks|shares?|invest|investing|investment|portfolio|economy|economic|inflation|interest\s+rates?|bitcoin|crypto|ethereum|finance|financial|tax|taxes|mortgage|gdp|startup|startups|funding|revenue|valuation|profit|savings|pension|etf|markets?)\b/i,
    weak:
      /\b(money|price|pricing|budget|trade|business|company|salary|loan|debt|bank|cost)\b/i,
  },
  {
    domain: "travel",
    strong:
      /\b(itinerary|flights?|hotels?|vacation|holiday|road\s+trip|city\s+break|kyoto|tokyo|osaka|japan|paris|rome|london|lisbon|iceland|barcelona|amsterdam|restaurant|recipe|museum|translate|visa|backpacking)\b/i,
    weak:
      /\b(travel|trip|visit|weekend|tour|food|culture|architecture|guide|beach|island|hike|train)\b/i,
  },
  {
    domain: "creative",
    strong:
      /\b(poem|poetry|haiku|sonnet|lyrics|song|story|short\s+story|screenplay|novel|slogan|tagline|logo|joke|essay|speech|toast|caption|character|fiction|fairy\s+tale|script\s+for|brand\s+name|name\s+ideas)\b/i,
    weak:
      /\b(write|rewrite|draft|imagine|creative|brainstorm|design|brand|branding|art|bio|copy|letter|email)\b/i,
  },
];

const REGION_OVERRIDES: { campusId: string; pattern: RegExp }[] = [
  {
    campusId: "tokyo",
    pattern:
      /\b(japan|japanese|tokyo|kyoto|osaka|sapporo|okinawa|hiroshima|nagoya|anime|manga|sushi|ramen|shinkansen)\b/i,
  },
  {
    campusId: "singapore",
    pattern:
      /\b(singapore|asean|malaysia|indonesia|equator|southeast\s+asia|coral\s+reef|monsoon)\b/i,
  },
  {
    campusId: "saopaulo",
    pattern:
      /\b(brazil|brasil|brazilian|s[aã]o\s+paulo|rio\s+de\s+janeiro|portuguese|carnival|amazon\s+rainforest)\b/i,
  },
  {
    campusId: "dublin",
    pattern:
      /\b(ireland|irish|dublin|european|europe|euro|eu\b|european\s+union|london|united\s+kingdom|britain|british|france|germany|spain|italy)\b/i,
  },
];

const DOMAIN_KEYWORDS: Record<Domain, string[]> = {
  live: ["f1", "calendar", "schedule", "fixtures", "scores", "news", "weather", "today", "latest", "match"],
  code: ["code", "python", "typescript", "javascript", "react", "sql", "debug", "function", "api", "algorithm"],
  science: ["ocean", "fiber", "optics", "quantum", "climate", "space", "biology", "physics", "brain", "glow"],
  finance: ["stock", "market", "bitcoin", "inflation", "invest", "tax", "budget", "economy", "price"],
  travel: ["kyoto", "tokyo", "weekend", "itinerary", "flight", "hotel", "restaurant", "recipe", "trip"],
  creative: ["poem", "haiku", "story", "lyrics", "slogan", "tagline", "brand", "essay", "speech", "joke"],
  general: [],
};

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "than", "so", "to", "of", "in", "on", "at",
  "for", "from", "by", "with", "about", "into", "over", "after", "before", "between", "under",
  "is", "are", "was", "were", "be", "been", "being", "am", "do", "does", "did", "done", "have",
  "has", "had", "having", "can", "could", "will", "would", "shall", "should", "may", "might",
  "must", "i", "me", "my", "we", "us", "our", "you", "your", "he", "she", "it", "its", "they",
  "them", "their", "this", "that", "these", "those", "what", "whats", "which", "who", "whom",
  "whose", "when", "where", "why", "how", "there", "here", "not", "no", "nor", "too", "very",
  "just", "also", "some", "any", "all", "both", "each", "few", "more", "most", "other", "such",
  "only", "own", "same", "as", "up", "out", "off", "again", "further", "once", "please", "tell",
  "give", "show", "make", "made", "need", "want", "like", "explain", "write", "plan", "help",
  "know", "think", "really", "actually", "using", "use", "used", "get", "got", "one", "two",
]);

function countMatches(text: string, pattern: RegExp): number {
  const matches = text.match(new RegExp(pattern.source, "gi"));
  return matches ? matches.length : 0;
}

export function classifyDomain(prompt: string): Domain {
  let best: { domain: Exclude<Domain, "general">; score: number } | null = null;
  for (const rule of DOMAIN_RULES) {
    const score =
      countMatches(prompt, rule.strong) * 3 +
      (rule.weak ? countMatches(prompt, rule.weak) : 0);
    if (score > 0 && (!best || score > best.score)) {
      best = { domain: rule.domain, score };
    }
  }
  return best?.domain ?? "general";
}

/* ------------------------------------------------------------------ */
/* Brief: subject, keywords, intent                                    */
/* ------------------------------------------------------------------ */

const POLITE_LEAD =
  /^(?:(?:hey|hi|hello|ok|okay|so)[,!.\s]+|(?:please|pls)\s+|(?:can|could|would|will)\s+you\s+(?:please\s+)?|i\s+(?:want|need|would\s+like|'d\s+like)\s+(?:you\s+)?to\s+|help\s+me(?:\s+to)?\s+)/i;

const INTENT_LEAD =
  /^(?:what(?:'s|’s|\s+is|\s+are|\s+was|\s+were)|how\s+(?:do|does|did|can|would|should|to)|why\s+(?:do|does|did|is|are)|when\s+(?:is|was|are|did|does)|where\s+(?:is|are|can|should)|who\s+(?:is|was|are|won|leads?)|which\s+(?:is|are|one)|tell\s+me\s+(?:about|how|why|what)|explain|describe|define|summari[sz]e|write|create|make|draft|plan|give\s+me|show\s+me|list|compare|calculate|solve|build|debug|fix|rewrite|translate|recommend|suggest|find|brainstorm|design|outline|generate)\b[\s:,-]*/i;

const TELL_ME_LEAD = /^(?:tell|show|give)\s+me(?:\s+(?:a|an|the|some))?\s+/i;
const WH_LEAD = /^(?:how|why|what|when|where|who|which)\s+/i;
const PREP_LEAD = /^(?:about|on|of|for|into|regarding|to)\s+/i;
const ARTICLE_LEAD = /^(?:a|an|the|some|me|us|my)\s+/i;

/** Pull the core subject out of a prompt, without question or task framing. */
export function extractSubject(prompt: string): string {
  let text = prompt.replace(/\s+/g, " ").trim();
  text = text.replace(/^["“”'‘’]+|["“”'‘’]+$/g, "");
  const original = text.replace(/[?.!…]+$/g, "").replace(/\s+/g, " ").trim();
  for (let i = 0; i < 8; i += 1) {
    const before = text;
    text = text.replace(POLITE_LEAD, "");
    text = text.replace(TELL_ME_LEAD, "");
    text = text.replace(INTENT_LEAD, "");
    // After an intent verb, a bare question word often remains ("explain how ...").
    text = text.replace(WH_LEAD, "");
    text = text.replace(/^(?:me|us)\s+/i, "");
    if (text === before) break;
  }
  for (let i = 0; i < 4; i += 1) {
    const before = text;
    text = text.replace(PREP_LEAD, "").replace(ARTICLE_LEAD, "");
    if (text === before) break;
  }
  text = text.replace(/[?.!…]+$/g, "").replace(/\s+/g, " ").trim();
  if (!text) text = original;
  if (!text) return "";
  const words = text.split(" ");
  let short = words.length > 8 ? words.slice(0, 8).join(" ") : text;
  if (short.length > 48) {
    const cut = short.slice(0, 48);
    const space = cut.lastIndexOf(" ");
    short = `${cut.slice(0, space > 28 ? space : 48).trim()}…`;
  }
  return short;
}

const DOMAIN_TERMS: Record<Domain, Set<string>> = {
  live: new Set(DOMAIN_KEYWORDS.live),
  code: new Set(DOMAIN_KEYWORDS.code),
  science: new Set(DOMAIN_KEYWORDS.science),
  finance: new Set(DOMAIN_KEYWORDS.finance),
  travel: new Set(DOMAIN_KEYWORDS.travel),
  creative: new Set(DOMAIN_KEYWORDS.creative),
  general: new Set(),
};

/** Pick up to three words that carry the most meaning in the prompt. */
export function extractKeywords(prompt: string, domain: Domain): string[] {
  const matches = prompt.match(/[\p{L}\p{N}][\p{L}\p{N}'’+-]*/gu) ?? [];
  const terms = DOMAIN_TERMS[domain];
  const seen = new Set<string>();
  const candidates: { word: string; score: number; index: number }[] = [];

  matches.forEach((raw, index) => {
    const word = raw.replace(/^['’+-]+|['’+-]+$/g, "");
    const lower = word.toLowerCase();
    if (word.length < 2 || seen.has(lower) || STOPWORDS.has(lower)) return;
    seen.add(lower);
    if (word.length < 3 && !/\d/.test(word) && !terms.has(lower)) return;

    let score = Math.min(word.length, 12) * 0.12;
    if (index > 0 && /^[A-Z0-9]/.test(word)) score += 1.1;
    if (/\d/.test(word)) score += 0.9;
    if (terms.has(lower)) score += 2.2;
    if (lower.endsWith("ing") || lower.endsWith("tion")) score += 0.2;
    candidates.push({ word, score, index });
  });

  return candidates
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 3)
    .sort((a, b) => a.index - b.index)
    .map((candidate) => candidate.word);
}

const INTENT_RULES: { intent: string; pattern: RegExp }[] = [
  { intent: "fix", pattern: /\b(debug|fix|broken|not\s+working|bug|error|crash|failing|refactor|optimi[sz]e)\b/i },
  { intent: "plan", pattern: /\b(plan|itinerary|roadmap|organi[sz]e|steps\s+to|how\s+to\s+start|weekend\s+in)\b/i },
  {
    intent: "create",
    pattern:
      /\b(write|draft|compose|poem|haiku|story|song|lyrics|slogan|tagline|brand\s+name|name\s+ideas|rewrite|essay|speech|email|letter|script|brainstorm|design|caption|joke)\b/i,
  },
  {
    intent: "solve",
    pattern:
      /\b(calculate|solve|compute|equation|integral|derivative|prove|probability|how\s+many|how\s+much|convert|sum\s+of|percentage)\b/i,
  },
  { intent: "compare", pattern: /\b(compare|versus|\bvs\.?\b|difference\s+between|better\s+than|pros\s+and\s+cons)\b/i },
  { intent: "summarise", pattern: /\b(summari[sz]e|summary|tl;?dr|key\s+points|in\s+short)\b/i },
  { intent: "find", pattern: /\b(best|top\s+\d+|recommend|nearest|where\s+(?:can|to|should)|find|search|suggest)\b/i },
  {
    intent: "check",
    pattern:
      /\b(today|tonight|tomorrow|yesterday|latest|news|schedule|calendar|fixture|score|standings|weather|forecast|who\s+won|this\s+week|this\s+weekend|price\s+of|how\s+much\s+is|current)\b/i,
  },
  { intent: "explain", pattern: /\b(explain|why|how|what|define|meaning|work|works)\b/i },
];

export function detectIntent(prompt: string): string {
  for (const rule of INTENT_RULES) {
    if (rule.pattern.test(prompt)) return rule.intent;
  }
  return "ask";
}

export const DOMAIN_SHORT: Record<Domain, string> = {
  live: "Live",
  code: "Code",
  travel: "Travel",
  science: "Science",
  finance: "Money",
  creative: "Creative",
  general: "Open",
};

export const DOMAIN_ANGLE: Record<Domain, string> = {
  live: "live query",
  code: "code task",
  travel: "travel brief",
  science: "science question",
  finance: "money question",
  creative: "creative brief",
  general: "question",
};

export function buildBrief(prompt: string, domain: Domain): PromptBrief {
  const intent = detectIntent(prompt);
  const subject = extractSubject(prompt);
  const keywords = extractKeywords(prompt, domain);
  return {
    subject: subject || "your question",
    keywords,
    intent,
    cue: DOMAIN_LABELS[domain],
    shortLabel: `${DOMAIN_SHORT[domain]} · ${intent}`,
    angle: DOMAIN_ANGLE[domain],
  };
}

/* ------------------------------------------------------------------ */
/* Scene style: motif, palette, energy                                 */
/* ------------------------------------------------------------------ */

const MOTIF_BY_DOMAIN: Record<Domain, Motif> = {
  live: "signal",
  code: "code",
  science: "orbit",
  finance: "ticker",
  travel: "trail",
  creative: "ink",
  general: "tide",
};

const PALETTES: Record<Motif, { secondary: string; deep: string; sea: string; sky: string }> = {
  signal: { secondary: "#ffb26b", deep: "#071018", sea: "#0c4554", sky: "#1c5a7d" },
  code: { secondary: "#86d7ff", deep: "#040b16", sea: "#0b3c5a", sky: "#1d4d78" },
  orbit: { secondary: "#c3a6ff", deep: "#080b1c", sea: "#123b66", sky: "#3d4f96" },
  ticker: { secondary: "#ffd37a", deep: "#07110f", sea: "#104a45", sky: "#3c5f4b" },
  ink: { secondary: "#ff9fb4", deep: "#110a1c", sea: "#3a2b5c", sky: "#6a3f70" },
  trail: { secondary: "#ffb86b", deep: "#0e0a12", sea: "#174f63", sky: "#75506a" },
  tide: { secondary: "#7fd8ff", deep: "#040f18", sea: "#0c455c", sky: "#1c5c83" },
};

const DOMAIN_ENERGY: Record<Domain, number> = {
  live: 1.04,
  code: 1.06,
  science: 0.96,
  finance: 0.92,
  travel: 0.88,
  creative: 0.86,
  general: 0.93,
};

export function buildSceneStyle(campus: ComputeCampus, domain: Domain, seed: number): SceneStyle {
  const motif = MOTIF_BY_DOMAIN[domain];
  const palette = PALETTES[motif];
  const jitter = ((seed % 97) / 97 - 0.5) * 0.16;
  const energy = Math.min(1.15, Math.max(0.7, DOMAIN_ENERGY[domain] + jitter));
  const variation = ((seed >>> 8) % 1000) / 1000;
  return {
    motif,
    accent: campus.accent,
    accentSoft: campus.accentSoft,
    secondary: palette.secondary,
    deep: palette.deep,
    sea: palette.sea,
    sky: palette.sky,
    energy,
    variation,
  };
}

/* ------------------------------------------------------------------ */
/* Campus choice                                                       */
/* ------------------------------------------------------------------ */

/** Stable 32-bit hash for deterministic prompt seeds. */
export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface CampusChoice {
  campus: ComputeCampus;
  domain: Domain;
  domainLabel: string;
  rationale: string;
  brief: PromptBrief;
  style: SceneStyle;
}

/** Pick the campus best suited to the exact prompt, with region hints and stable balance. */
export function chooseCampus(prompt: string, seed: number): CampusChoice {
  const clean = prompt.trim();
  const domain = classifyDomain(clean);

  // An explicit place in the prompt is a strong routing hint.
  let regionCampus: ComputeCampus | null = null;
  for (const rule of REGION_OVERRIDES) {
    if (rule.pattern.test(clean)) {
      regionCampus = CAMPUS_BY_ID[rule.campusId] ?? null;
      if (regionCampus) break;
    }
  }

  const useRegion = Boolean(regionCampus) && (domain === "general" || domain === "travel" || domain === "science");
  let campus: ComputeCampus;

  if (useRegion && regionCampus) {
    campus = regionCampus;
  } else if (domain !== "general") {
    campus = CAMPUS_BY_ID[DOMAIN_TO_CAMPUS[domain]];
  } else {
    // Balanced placement: stable per prompt, different hubs for different prompts.
    campus = CAMPUSES[seed % CAMPUSES.length];
  }

  const domainLabel = DOMAIN_LABELS[domain];
  const brief = buildBrief(clean, domain);
  const style = buildSceneStyle(campus, domain, seed);

  let rationale: string;
  if (useRegion) {
    rationale = `Routed to ${campus.name} for the regional hint in “${brief.subject}”.`;
  } else if (domain !== "general" && DOMAIN_TO_CAMPUS[domain as Exclude<Domain, "general">] === campus.id) {
    rationale = `${campus.name} is tuned for ${campus.focus}.`;
  } else {
    rationale = `Placed at ${campus.name} (${campus.focus}) to balance this ${brief.angle}.`;
  }

  return { campus, domain, domainLabel, rationale, brief, style };
}

/** Turn a prompt into a short, calm conversation title. */
export function makeTitle(prompt: string): string {
  const subject = extractSubject(prompt);
  const clean = (subject || prompt).replace(/\s+/g, " ").trim();
  if (!clean) return "New chat";
  const words = clean.split(" ");
  const short = words.slice(0, 7).join(" ");
  return `${short}${words.length > 7 ? "…" : ""}`.replace(/[?.!]+$/, "");
}

export function countTokensApprox(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.round(text.trim().length / 4));
}
