"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Globe2,
  LoaderCircle,
  LocateFixed,
  ShieldCheck,
  TriangleAlert,
  X,
} from "lucide-react";
import { placeFromCoords } from "@/lib/cities";
import { getDemoOrigin } from "@/lib/passage";
import type { LocationPreference, Place } from "@/lib/types";
import { useDialog } from "./useDialog";

interface LocationModalProps {
  open: boolean;
  mode: "first-run" | "settings";
  initial: LocationPreference | null;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (pref: LocationPreference) => void;
}

type Choice = "precise" | "approximate";

function looksLikePlace(value: unknown): value is Place {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.label === "string" &&
    candidate.label.length > 0 &&
    typeof candidate.region === "string" &&
    typeof candidate.lat === "number" &&
    Number.isFinite(candidate.lat) &&
    typeof candidate.lon === "number" &&
    Number.isFinite(candidate.lon) &&
    typeof candidate.id === "string" &&
    typeof candidate.continent === "string" &&
    (candidate.source === "precise" ||
      candidate.source === "approximate" ||
      candidate.source === "demo")
  );
}

function resolvePreciseLocation(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      reject(
        new Error(
          "This browser cannot share a precise location. Switch to approximate, or try again.",
        ),
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve(
          placeFromCoords(
            position.coords.latitude,
            position.coords.longitude,
            "precise",
          ),
        );
      },
      (geoError) => {
        if (geoError.code === geoError.PERMISSION_DENIED) {
          reject(
            new Error(
              "Location permission was blocked. Switch to approximate, or allow location in your browser and try again.",
            ),
          );
        } else if (geoError.code === geoError.TIMEOUT) {
          reject(
            new Error(
              "Your device took too long to find a precise fix. Switch to approximate, or try again.",
            ),
          );
        } else {
          reject(
            new Error(
              "We could not get a precise fix just now. Switch to approximate, or try again.",
            ),
          );
        }
      },
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 300000 },
    );
  });
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

async function resolveApproximateLocation(): Promise<Place> {
  let countryCode = "";

  try {
    const traceResponse = await fetch("/cdn-cgi/trace", {
      cache: "no-store",
      signal: timeoutSignal(3500),
    });
    if (traceResponse.ok) {
      const traceText = await traceResponse.text();
      const match = traceText.match(/^loc=([A-Z]{2})$/m);
      countryCode = match?.[1] ?? "";
    }
  } catch {
    // Trace is optional; the API and demo fallback cover the rest.
  }

  try {
    const query = countryCode ? `?cc=${encodeURIComponent(countryCode)}` : "";
    const response = await fetch(`/api/locate${query}`, {
      cache: "no-store",
      signal: timeoutSignal(4500),
    });
    if (response.ok) {
      const data: unknown = await response.json();
      if (looksLikePlace(data)) {
        return {
          ...data,
          source:
            data.source === "demo"
              ? "demo"
              : "approximate",
        };
      }
      if (data && typeof data === "object") {
        const coords = data as { lat?: unknown; lon?: unknown };
        if (typeof coords.lat === "number" && typeof coords.lon === "number") {
          return placeFromCoords(coords.lat, coords.lon, "approximate");
        }
      }
    }
  } catch {
    // Network or API unavailable: fall back to the demo origin below.
  }

  return getDemoOrigin();
}

function modeLabel(pref: LocationPreference | null): string {
  if (!pref) return "";
  if (pref.mode === "precise" || pref.origin.source === "precise") return "Precise";
  if (pref.mode === "approximate" && pref.origin.source !== "demo") return "Approximate";
  return "Demo origin";
}

export default function LocationModal({
  open,
  mode: dialogMode,
  initial,
  busy = false,
  onClose,
  onConfirm,
}: LocationModalProps) {
  const [choice, setChoice] = useState<Choice>("approximate");
  const [consent, setConsent] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const openRef = useRef(open);
  openRef.current = open;

  const working = resolving || busy;
  const dialogRef = useDialog<HTMLDivElement>(open, onClose, !working);

  useEffect(() => {
    if (!open) return;
    setChoice(initial?.mode === "precise" ? "precise" : "approximate");
    setConsent(dialogMode === "settings" ? Boolean(initial) : false);
    setResolving(false);
    setError(null);
  }, [open, initial, dialogMode]);

  if (!open) return null;

  const handleLaunch = async () => {
    if (!consent || working) return;
    setError(null);
    setResolving(true);

    try {
      let origin: Place;
      if (choice === "precise") {
        origin = await resolvePreciseLocation();
      } else {
        origin = await resolveApproximateLocation();
      }

      if (!openRef.current) return;
      onConfirm({
        origin,
        mode: origin.source,
        consentAt: Date.now(),
      });
    } catch (err) {
      if (!openRef.current) return;
      setError(
        err instanceof Error
          ? err.message
          : "Something got in the way. Try again, or switch to approximate.",
      );
    } finally {
      if (openRef.current) setResolving(false);
    }
  };

  const isFirstRun = dialogMode === "first-run";

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !working) onClose();
      }}
    >
      <div
        className="loc-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-title"
        aria-describedby="location-desc"
        aria-busy={working}
        ref={dialogRef}
        tabIndex={-1}
      >
        <button
          type="button"
          className="modal__close"
          onClick={onClose}
          aria-label="Close location settings"
          disabled={working}
        >
          <X size={18} aria-hidden="true" />
        </button>

        <div className="modal__glow" aria-hidden="true" />

        <form
          className="loc-form"
          onSubmit={(event) => {
            event.preventDefault();
            void handleLaunch();
          }}
        >
          <header className="loc__header">
            <span className="modal__eyebrow">
              <span className="modal__eyebrow-dot" aria-hidden="true" />
              {isFirstRun ? "Before we dive" : "Journey settings"}
            </span>
            <h2 id="location-title" className="modal__title">
              Where should the <em>passage begin?</em>
            </h2>
            <p id="location-desc" className="modal__lead">
              Dive draws the route from your router to a compute campus. Choose
              how precisely we place your starting point.
            </p>
            {!isFirstRun && initial ? (
              <p className="loc__current">
                <span className="loc__current-dot" aria-hidden="true" />
                Currently starting from <strong>{initial.origin.label}</strong>{" "}
                <span>· {modeLabel(initial)}</span>
              </p>
            ) : null}
          </header>

          <fieldset className="loc__options" disabled={working}>
            <legend className="sr-only">Location precision</legend>

            <label
              className={`loc-option${choice === "precise" ? " is-selected" : ""}`}
            >
              <input
                type="radio"
                name="dive-location-choice"
                value="precise"
                className="loc-option__radio"
                checked={choice === "precise"}
                onChange={() => {
                  setChoice("precise");
                  setError(null);
                }}
                data-autofocus={choice === "precise" ? "" : undefined}
              />
              <span className="loc-option__indicator" aria-hidden="true">
                <span className="loc-option__indicator-dot" />
              </span>
              <span className="loc-option__icon" aria-hidden="true">
                <LocateFixed size={19} />
              </span>
              <span className="loc-option__copy">
                <span className="loc-option__title-row">
                  <span className="loc-option__title">Precise location</span>
                  <span className="loc-option__badge">Browser permission</span>
                </span>
                <span className="loc-option__desc">
                  Use this device&apos;s coordinates, so the trip starts at your
                  doorstep. Your browser will ask for permission.
                </span>
              </span>
            </label>

            <label
              className={`loc-option${choice === "approximate" ? " is-selected" : ""}`}
            >
              <input
                type="radio"
                name="dive-location-choice"
                value="approximate"
                className="loc-option__radio"
                checked={choice === "approximate"}
                onChange={() => {
                  setChoice("approximate");
                  setError(null);
                }}
                data-autofocus={choice === "approximate" ? "" : undefined}
              />
              <span className="loc-option__indicator" aria-hidden="true">
                <span className="loc-option__indicator-dot" />
              </span>
              <span className="loc-option__icon" aria-hidden="true">
                <Globe2 size={19} />
              </span>
              <span className="loc-option__copy">
                <span className="loc-option__title-row">
                  <span className="loc-option__title">Approximate location</span>
                  <span className="loc-option__badge loc-option__badge--soft">
                    No prompt
                  </span>
                </span>
                <span className="loc-option__desc">
                  Use your network region. Faster and less precise, with no
                  permission prompt.
                </span>
              </span>
            </label>
          </fieldset>

          {error ? (
            <div className="loc__error" role="alert">
              <TriangleAlert size={16} aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <label className="consent">
            <input
              type="checkbox"
              className="consent__input"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              disabled={working}
            />
            <span className="consent__box" aria-hidden="true">
              <Check size={13} strokeWidth={3} />
            </span>
            <span className="consent__text">
              I understand the route, campus, and water figures are an{" "}
              <strong>illustrative model</strong> — not live network or facility
              telemetry.
            </span>
          </label>

          <p className="loc__privacy">
            <ShieldCheck size={14} aria-hidden="true" />
            Your coordinates stay in this browser. Dive does not save your
            location on a server.
          </p>

          <div className="loc__actions">
            <button
              type="button"
              className="btn btn--ghost"
              onClick={onClose}
              disabled={working}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn--primary btn--wide"
              disabled={!consent || working}
            >
              {working ? (
                <>
                  <LoaderCircle size={16} className="spin" aria-hidden="true" />
                  Finding your starting point…
                </>
              ) : (
                <>
                  {isFirstRun ? "Launch the passage" : "Save starting point"}
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
