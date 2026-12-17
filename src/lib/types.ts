export type Role = "user" | "assistant";

export type Continent = "NA" | "SA" | "EU" | "AF" | "AS" | "OC" | "AN" | "XX";

export type LocationSource = "precise" | "manual" | "approximate" | "demo";

export interface Place {
  id: string;
  label: string;
  region: string;
  countryCode?: string;
  lat: number;
  lon: number;
  continent: Continent;
  source: LocationSource;
  /** GPS accuracy in metres, when the browser reports one. */
  accuracyM?: number;
}

/** Visual motif that fits the kind of prompt being answered. */
export type Motif = "signal" | "code" | "orbit" | "ticker" | "ink" | "trail" | "tide";

/** A compact, deterministic reading of the prompt used by copy and scenes. */
export interface PromptBrief {
  /** Core of the prompt with question/intent words stripped, e.g. "F1 calendar in 2027". */
  subject: string;
  /** Up to three salient words shown as chips in the passage. */
  keywords: string[];
  intent: string;
  cue: string;
  shortLabel: string;
  /** e.g. "code question" — used in "A {angle} bound for ...". */
  angle: string;
}

/** Palette and motion parameters derived from the prompt and its campus. */
export interface SceneStyle {
  motif: Motif;
  accent: string;
  accentSoft: string;
  secondary: string;
  deep: string;
  sea: string;
  sky: string;
  /** 0.7–1.15: drives particle speed, rack lighting and steam. */
  energy: number;
  /** 0–1: deterministic per-prompt variation for layouts and camera offsets. */
  variation: number;
}

export type Domain =
  | "live"
  | "code"
  | "travel"
  | "science"
  | "finance"
  | "creative"
  | "general";

export type Biome = "basin" | "woodland" | "coast" | "island" | "tropics" | "highland";

export interface ComputeCampus {
  id: string;
  name: string;
  city: string;
  region: string;
  country: string;
  countryCode: string;
  continent: Continent;
  lat: number;
  lon: number;
  /** Which kind of prompt this campus is tuned for. */
  domain: Domain;
  focus: string;
  tagline: string;
  accent: string;
  accentSoft: string;
  biome: Biome;
  cooling: string;
  waterSource: string;
  pue: number;
  racks: number;
  gpusPerRack: number;
  elevationM: number;
}

export interface CableModel {
  name: string;
  water: string;
  lengthKm: number;
  oceanKm: number;
  depthM: number;
  repeaters: number;
  fiberPairs: number;
  capacityTbps: number;
  landingOrigin: string;
  landingDestination: string;
}

export interface PassageRoute {
  origin: Place;
  campus: ComputeCampus;
  domain: Domain;
  domainLabel: string;
  distanceKm: number;
  crossesOcean: boolean;
  oceanKm: number;
  landKm: number;
  cable: CableModel | null;
  latencyOutMs: number;
  latencyReturnMs: number;
  rttMs: number;
  rationale: string;
  via: string[];
  seed: number;
  brief?: PromptBrief;
  style?: SceneStyle;
}

export type StageId =
  | "departure"
  | "backbone"
  | "ocean"
  | "compute"
  | "return-ocean"
  | "return-backbone"
  | "arrival";

export type ActKind = "home" | "globe" | "ocean" | "compute";

export type StageDirection = "out" | "return" | "compute" | "arrive";

export interface PassageStage {
  id: StageId;
  act: ActKind;
  direction: StageDirection;
  startMs: number;
  endMs: number;
  kicker: string;
  chapter: string;
  title: string;
  subtitle: string;
}

export interface PassageComputeModel {
  tokensTarget: number;
  gpusActive: number;
  racksLit: number;
  waterMl: number;
  energyWh: number;
  pue: number;
  coolantTempC: number;
}

export interface Passage {
  id: string;
  prompt: string;
  route: PassageRoute;
  stages: PassageStage[];
  totalMs: number;
  startedAt: number;
  compute: PassageComputeModel;
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  passageId?: string;
  route?: PassageRoute;
  model?: string;
  demo?: boolean;
  latencyMs?: number;
  status?: "streaming" | "done" | "error" | "stopped";
  error?: string;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface LocationPreference {
  origin: Place;
  mode: LocationSource;
  consentAt: number;
}

export type StreamEvent =
  | { type: "meta"; model: string; demo: boolean }
  | { type: "delta"; text: string }
  | { type: "done"; tokens?: number }
  | { type: "error"; message: string };

export interface ChatRequestMessage {
  role: "user" | "assistant";
  content: string;
}

export interface JourneyOverlayProps {
  passage: Passage;
  mode: "live" | "replay";
  /** The assistant answer as it streams in. */
  answerText: string;
  answerDone: boolean;
  /** Called once when the arrival scene begins. */
  onArrive: () => void;
  /** Called once when the whole passage has played out. */
  onFinish: () => void;
  /** Called when the user skips the passage. */
  onSkip: () => void;
}
