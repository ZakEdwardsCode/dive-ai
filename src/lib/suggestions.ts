export interface Suggestion {
  id: string;
  text: string;
  tag: string;
  blurb: string;
  /** Domain used only for the route hint shown on the welcome screen. */
  domain: "live" | "code" | "travel" | "science";
}

export const SUGGESTIONS: Suggestion[] = [
  {
    id: "f1",
    text: "What's on the F1 calendar in 2027?",
    tag: "Live index",
    blurb: "Fresh facts, fetched at speed.",
    domain: "live",
  },
  {
    id: "fiber",
    text: "Explain how fiber optics carry a message",
    tag: "Code & reasoning",
    blurb: "A clear answer, lit from within.",
    domain: "code",
  },
  {
    id: "kyoto",
    text: "Plan a quiet weekend in Kyoto",
    tag: "Travel & culture",
    blurb: "Slow streets, sharp suggestions.",
    domain: "travel",
  },
  {
    id: "glow",
    text: "Why does the ocean glow at night?",
    tag: "Science & climate",
    blurb: "Curiosity, down to the last photon.",
    domain: "science",
  },
];
