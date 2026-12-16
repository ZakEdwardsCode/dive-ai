import type { RefObject } from "react";
import type { Passage } from "@/lib/types";

/** Shared, mutable clock that the overlay updates and the R3F acts read in useFrame. */
export interface SceneClock {
  elapsedMs: number;
  answerChars: number;
  answerDone: boolean;
}

/** DOM handles used by the 3D acts to pin labels to projected world points. */
export interface MarkerRefs {
  router: RefObject<HTMLDivElement | null>;
  origin: RefObject<HTMLDivElement | null>;
  dest: RefObject<HTMLDivElement | null>;
}

export interface ActProps {
  passage: Passage;
  clockRef: RefObject<SceneClock>;
  markersRef: MarkerRefs;
}
