"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  LoaderCircle,
  LocateFixed,
  MapPin,
  Search,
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

type GeoFailureCode =
  | "insecure"
  | "unsupported"
  | "denied"
  | "unavailable"
  | "timeout"
  | "unknown";

class GeoFailure extends Error {
  code: GeoFailureCode;
  constructor(code: GeoFailureCode) {
    super(code);
    this.code = code;
  }
}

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
      candidate.source === "manual" ||
      candidate.source === "approximate" ||
      candidate.source === "demo")
  );
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

function getGpsPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      reject(new GeoFailure("insecure"));
      return;
    }
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new GeoFailure("unsupported"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position),
      (geoError) => {
        if (geoError.code === geoError.PERMISSION_DENIED) {
          reject(new GeoFailure("denied"));
        } else if (geoError.code === geoError.TIMEOUT) {
          reject(new GeoFailure("timeout"));
        } else if (geoError.code === geoError.POSITION_UNAVAILABLE) {
          reject(new GeoFailure("unavailable"));
        } else {
          reject(new GeoFailure("unknown"));
        }
      },
      // Network-based fixes resolve faster indoors and are plenty accurate
      // for placing a starting point on the map. Timeout stays generous for phones.
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    );
  });
}

function geoFailureMessage(failure: unknown): string {
  const code = failure instanceof GeoFailure ? failure.code : "unknown";
  switch (code) {
    case "insecure":
      return "Location needs a secure HTTPS connection. Enter your town or postcode below.";
    case "unsupported":
      return "This browser does not share location. Enter your town or postcode below.";
    case "denied":
      return "Location access is off for this site. On iPhone or iPad: tap the “aA” or “…” menu in the address bar, open Website Settings, set Location to Allow, then try again. Or enter your town or postcode below.";
    case "timeout":
      return "Your device took too long to get a fix. Try again, or enter your town or postcode below.";
    case "unavailable":
      return "Your device could not get a position right now. Try again, or enter your town or postcode below.";
    default:
      return "We could not read your location just now. Try again, or enter your town or postcode below.";
  }
}

async function reverseGeocode(lat: number, lon: number): Promise<Place | null> {
  try {
    const response = await fetch(
      `/api/place?lat=${encodeURIComponent(lat.toFixed(5))}&lon=${encodeURIComponent(lon.toFixed(5))}`,
      { cache: "no-store", signal: timeoutSignal(6500) },
    );
    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (data && typeof data === "object") {
      const place = (data as { place?: unknown }).place;
      if (looksLikePlace(place)) return place;
    }
  } catch {
    // Naming the place is optional; raw coordinates still work.
  }
  return null;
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
          region: data.region.replace(/\s*·\s*approximate$/i, ""),
          source: data.source === "demo" ? "demo" : "approximate",
        };
      }
    }
  } catch {
    // Network or API unavailable: fall back to the demo origin below.
  }

  return getDemoOrigin();
}

function modeText(pref: LocationPreference | null): string {
  if (!pref) return "";
  if (pref.origin.source === "precise" || pref.mode === "precise") return "Exact";
  if (pref.origin.source === "manual" || pref.mode === "manual") return "Chosen place";
  if (pref.mode === "approximate" && pref.origin.source !== "demo") return "Approximate";
  return "Sample origin";
}

function precisionLine(place: Place): string {
  if (place.source === "precise") {
    if (typeof place.accuracyM === "number" && Number.isFinite(place.accuracyM)) {
      const accuracy =
        place.accuracyM >= 1000
          ? `${(place.accuracyM / 1000).toFixed(1)} km`
          : `${Math.max(1, Math.round(place.accuracyM))} m`;
      return `Exact location · within about ${accuracy}`;
    }
    return "Exact location";
  }
  if (place.source === "manual") return "Chosen place";
  if (place.source === "approximate") return "Approximate region";
  return "Sample origin";
}

function coordsText(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lon).toFixed(2)}° ${ew}`;
}

export default function LocationModal({
  open,
  mode: dialogMode,
  initial,
  busy = false,
  onClose,
  onConfirm,
}: LocationModalProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Place | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [approxBusy, setApproxBusy] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  const pending = gpsBusy || approxBusy || busy;
  const dialogRef = useDialog<HTMLDivElement>(open, onClose, !pending);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setResults([]);
    setSearchBusy(false);
    setSearched(false);
    setSearchError(null);
    setSelected(null);
    setGpsBusy(false);
    setApproxBusy(false);
    setGeoError(null);
    setConsent(dialogMode === "settings" ? Boolean(initial) : false);
  }, [open, dialogMode, initial]);

  // Search towns and postcodes as the user types.
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearched(false);
      setSearchBusy(false);
      setSearchError(null);
      return;
    }

    const controller = new AbortController();
    setSearchBusy(true);
    setSearchError(null);
    setSearched(false);

    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/place?q=${encodeURIComponent(q)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const detail =
            data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string"
              ? (data as { error: string }).error
              : "Place search is unavailable right now.";
          throw new Error(detail);
        }
        const rawList =
          data && typeof data === "object" && Array.isArray((data as { results?: unknown }).results)
            ? ((data as { results: unknown[] }).results)
            : [];
        const list = rawList.filter(looksLikePlace).slice(0, 5);
        if (controller.signal.aborted) return;
        setResults(list);
        setSearched(true);
      } catch (error) {
        if (controller.signal.aborted) return;
        setResults([]);
        setSearched(true);
        setSearchError(
          error instanceof Error && error.message
            ? error.message
            : "Place search is unavailable right now.",
        );
      } finally {
        if (!controller.signal.aborted) setSearchBusy(false);
      }
    }, 400);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query, open]);

  if (!open) return null;

  const isFirstRun = dialogMode === "first-run";

  const choosePlace = (place: Place) => {
    setSelected(place);
    setGeoError(null);
  };

  const handleUseGps = async () => {
    if (pending) return;
    setGeoError(null);
    setGpsBusy(true);
    try {
      const position = await getGpsPosition();
      const latitude = position.coords.latitude;
      const longitude = position.coords.longitude;
      const accuracy = position.coords.accuracy;

      let place = await reverseGeocode(latitude, longitude);
      if (!place) {
        place = placeFromCoords(latitude, longitude, "precise");
      }

      const precise: Place = {
        ...place,
        lat: latitude,
        lon: longitude,
        source: "precise",
        accuracyM:
          typeof accuracy === "number" && Number.isFinite(accuracy)
            ? Math.round(accuracy)
            : undefined,
      };

      if (!openRef.current) return;
      setSelected(precise);
      setQuery("");
      setResults([]);
      setSearched(false);
    } catch (error) {
      if (!openRef.current) return;
      setGeoError(geoFailureMessage(error));
    } finally {
      if (openRef.current) setGpsBusy(false);
    }
  };

  const handleUseApprox = async () => {
    if (pending) return;
    setGeoError(null);
    setApproxBusy(true);
    try {
      const place = await resolveApproximateLocation();
      if (!openRef.current) return;
      setSelected(place);
      setGeoError(null);
    } finally {
      if (openRef.current) setApproxBusy(false);
    }
  };

  const canContinue = Boolean(selected) && consent && !pending;

  const handleContinue = () => {
    if (!selected || !consent || pending) return;
    onConfirm({
      origin: selected,
      mode: selected.source,
      consentAt: Date.now(),
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending) onClose();
      }}
    >
      <div
        className="modal loc-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-title"
        aria-describedby="location-desc"
        aria-busy={gpsBusy || approxBusy}
        ref={dialogRef}
        tabIndex={-1}
      >
        <header className="loc-head">
          <div>
            <h2 id="location-title" className="loc-title">
              {isFirstRun ? "Where are you sending from?" : "Starting point"}
            </h2>
            <p id="location-desc" className="loc-lead">
              Dive starts each passage at your router. Use your exact location, or
              choose a town.
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close location settings"
            disabled={pending}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <div className="loc-body">
          {initial && initial.origin ? (
            <p className="loc-current">
              <MapPin size={14} aria-hidden="true" />
              Currently starting from <strong>{initial.origin.label}</strong>
              <span>· {modeText(initial)}</span>
            </p>
          ) : null}

          <button
            type="button"
            className="btn btn--primary loc-gps"
            onClick={() => void handleUseGps()}
            disabled={pending}
          >
            {gpsBusy ? (
              <LoaderCircle size={17} className="spin" aria-hidden="true" />
            ) : (
              <LocateFixed size={17} aria-hidden="true" />
            )}
            {gpsBusy ? "Finding your location…" : "Use my current location"}
          </button>
          {geoError ? (
            <div className="loc-error" role="alert">
              <TriangleAlert size={16} aria-hidden="true" />
              <span>{geoError}</span>
            </div>
          ) : null}

          <div className="loc-or" aria-hidden="true">
            <span>or search for a town or postcode</span>
          </div>

          <div className="loc-search">
            <label htmlFor="dive-place-search" className="sr-only">
              Town, city or postcode
            </label>
            <div className="loc-search__field">
              <Search size={16} aria-hidden="true" />
              <input
                id="dive-place-search"
                type="text"
                inputMode="search"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="e.g. Stoke-on-Trent or SW1A"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (selected && selected.source === "manual") setSelected(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    if (results[0]) {
                      choosePlace(results[0]);
                      setQuery("");
                      setResults([]);
                      setSearched(false);
                    }
                  }
                }}
                aria-controls="dive-place-results"
                disabled={pending}
              />
              {searchBusy ? (
                <LoaderCircle size={15} className="spin loc-search__spin" aria-hidden="true" />
              ) : null}
            </div>

            {results.length > 0 ? (
              <ul id="dive-place-results" className="loc-results" role="listbox" aria-label="Matching places">
                {results.map((place) => (
                  <li key={place.id} role="option" aria-selected={selected?.id === place.id}>
                    <button
                      type="button"
                      className="loc-result"
                      onClick={() => {
                        choosePlace(place);
                        setQuery("");
                        setResults([]);
                        setSearched(false);
                      }}
                    >
                      <MapPin size={15} aria-hidden="true" />
                      <span className="loc-result__text">
                        <strong>{place.label}</strong>
                        <span>{place.region}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}

            {searchError ? (
              <p className="loc-note loc-note--error" role="status">
                {searchError}
              </p>
            ) : null}
            {!searchBusy &&
            searched &&
            !searchError &&
            results.length === 0 &&
            query.trim().length >= 2 ? (
              <p className="loc-note" role="status">
                No places matched. Try a nearby town or postcode.
              </p>
            ) : null}
          </div>

          {selected ? (
            <div className="loc-selected" role="status">
              <span className="loc-selected__icon" aria-hidden="true">
                <Check size={15} strokeWidth={2.6} />
              </span>
              <div className="loc-selected__text">
                <strong>{selected.label}</strong>
                <span>{selected.region}</span>
                <span className="loc-selected__meta">
                  {precisionLine(selected)}
                  {selected.source === "precise"
                    ? ` · ${coordsText(selected.lat, selected.lon)}`
                    : ""}
                </span>
              </div>
            </div>
          ) : null}

          <div className="loc-secondary">
            <button
              type="button"
              className="text-btn"
              onClick={() => void handleUseApprox()}
              disabled={pending}
            >
              {approxBusy ? (
                <LoaderCircle size={13} className="spin" aria-hidden="true" />
              ) : null}
              Use an approximate region instead
            </button>
          </div>

          <p className="loc-privacy">
            <ShieldCheck size={14} aria-hidden="true" />
            Saved in this browser only. Coordinates go to OpenStreetMap just to
            name your place; Dive does not store them.
          </p>
        </div>

        <footer className="loc-foot">
          <label className="loc-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              disabled={busy}
            />
            <span className="loc-consent__box" aria-hidden="true">
              <Check size={12} strokeWidth={3} />
            </span>
            <span>
              I understand the route, campus and water figures are an illustrative
              model, not live data.
            </span>
          </label>

          <div className="loc-actions">
            <button type="button" className="btn btn--ghost" onClick={onClose} disabled={pending}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={handleContinue}
              disabled={!canContinue}
            >
              {isFirstRun ? "Start passage" : "Save starting point"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
