export interface Suggestion {
  id: string;
  text: string;
  /** Short label used to group the suggestion on the welcome screen. */
  tag: string;
}

export const SUGGESTIONS: Suggestion[] = [
  {
    id: "f1",
    text: "What's on the F1 calendar in 2027?",
    tag: "Live",
  },
  {
    id: "fiber",
    text: "Explain how fiber optics carry a message",
    tag: "Science",
  },
  {
    id: "kyoto",
    text: "Plan a quiet weekend in Kyoto",
    tag: "Travel",
  },
  {
    id: "glow",
    text: "Why does the ocean glow at night?",
    tag: "Science",
  },
];
