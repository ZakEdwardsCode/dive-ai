"use client";

import { Check, Compass, X } from "lucide-react";
import { useDialog } from "./useDialog";

interface AboutDialogProps {
  open: boolean;
  onClose: () => void;
}

const REAL_THINGS = [
  "Your prompt, and the AI's answer.",
  "The answer streaming in, live.",
  "Elapsed time and approximate token count.",
  "Straight-line distance and a light-in-fiber estimate.",
];

const MODELED_THINGS = [
  "The chosen campus and its details.",
  "Cable name, depth and exact path.",
  "Network latency and routing.",
  "Water and energy figures.",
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
        className="about-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <button
          type="button"
          className="modal__close"
          onClick={onClose}
          aria-label="Close"
          data-autofocus
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div className="modal__glow" aria-hidden="true" />

        <header className="about__header">
          <span className="modal__eyebrow">
            <span className="modal__eyebrow-dot" aria-hidden="true" />
            The honest bit
          </span>
          <h2 id="about-title" className="modal__title">
            What&apos;s real. <em>What&apos;s theatre.</em>
          </h2>
          <p className="modal__lead">
            Dive pairs a real AI answer with a cinematic model of how a prompt
            might travel. Both matter, so here is the line between them.
          </p>
        </header>

        <div className="about__grid">
          <section className="about__panel about__panel--real">
            <div className="about__panel-head">
              <span className="about__panel-icon" aria-hidden="true">
                <Check size={14} strokeWidth={2.6} />
              </span>
              <div>
                <h3>Real</h3>
                <p>Happening for this answer, right now.</p>
              </div>
            </div>
            <ul className="about__list">
              {REAL_THINGS.map((item) => (
                <li key={item}>
                  <span className="about__bullet about__bullet--real" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </section>

          <section className="about__panel about__panel--modeled">
            <div className="about__panel-head">
              <span className="about__panel-icon about__panel-icon--coral" aria-hidden="true">
                <Compass size={14} strokeWidth={2.2} />
              </span>
              <div>
                <h3>Modeled</h3>
                <p>An informed visual story, not a sensor feed.</p>
              </div>
            </div>
            <ul className="about__list">
              {MODELED_THINGS.map((item) => (
                <li key={item}>
                  <span className="about__bullet about__bullet--modeled" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        </div>

        <p className="about__note">
          Your prompt goes to the configured AI provider, not to the pictured
          campus. Dive is an AI wrapper, not an internet provider. Nothing here
          is live network telemetry.
        </p>

        <div className="about__actions">
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Back to the deep end
          </button>
        </div>
      </div>
    </div>
  );
}
