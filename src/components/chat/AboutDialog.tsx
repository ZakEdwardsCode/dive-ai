"use client";

import { X } from "lucide-react";
import { useDialog } from "./useDialog";

interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
}

const REAL_THINGS = [
  "Your prompt, and the AI's answer.",
  "The answer streaming in, live.",
  "Elapsed time and approximate token count.",
  "The starting point you choose: exact or approximate.",
  "The prompt reading that shapes the route and visuals.",
];

const MODELED_THINGS = [
  "The chosen campus and its details.",
  "Cable name, depth and exact path.",
  "Network latency and routing.",
  "Water and energy figures.",
  "The adaptive visuals and motifs along the way.",
];

export default function AboutDialog({ open, onClose }: AboutDialogProps) {
  const dialogRef = useDialog<HTMLDivElement>(open, onClose);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal about-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <header className="about-head">
          <div>
            <h2 id="about-title" className="modal-title">
              What&apos;s real, and what&apos;s modeled
            </h2>
            <p className="modal-lead">
              Dive pairs a real AI answer with a visual model of how a prompt
              might travel.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close"
            data-autofocus
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="about-body">
          <div className="about-cols">
            <section className="about-col">
              <h3>
                <span className="about-dot" aria-hidden="true" />
                Real
              </h3>
              <ul>
                {REAL_THINGS.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>

            <section className="about-col">
              <h3>
                <span className="about-dot about-dot--modeled" aria-hidden="true" />
                Modeled
              </h3>
              <ul>
                {MODELED_THINGS.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          </div>

          <p className="about-note">
            Your prompt goes to the configured AI provider, not to the pictured
            campus. Dive is an AI wrapper, not an internet provider. Nothing here
            is live network telemetry.
          </p>
        </div>

        <footer className="about-foot">
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </div>
  );
}
