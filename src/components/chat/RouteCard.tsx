"use client";

import { useState } from "react";
import { ArrowRight, ChevronDown, RotateCcw } from "lucide-react";
import { formatKm, formatMeters } from "@/lib/geo";
import { buildComputeModel, routeBrief, routeStyle } from "@/lib/passage";
import type { ChatMessage, PassageRoute } from "@/lib/types";

interface RouteCardProps {
  message: ChatMessage;
  route: PassageRoute;
  onReplay: (message: ChatMessage) => void;
  replayDisabled?: boolean;
}

function sourceLabel(source: PassageRoute["origin"]["source"]): string {
  if (source === "precise") return "Exact coordinates";
  if (source === "manual") return "Chosen place";
  if (source === "approximate") return "Approximate region";
  return "Sample origin";
}

function coords(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lon).toFixed(2)}° ${ew}`;
}

export default function RouteCard({
  message,
  route,
  onReplay,
  replayDisabled = false,
}: RouteCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { campus, cable, origin } = route;
  const brief = routeBrief(route);
  const style = routeStyle(route);
  const tokens = Math.max(120, Math.round(message.content.trim().length / 4)) || 760;
  const footprint = buildComputeModel(campus, tokens, style.energy);

  return (
    <section className="route" aria-label="Passage route details">
      <div className="route__bar">
        <div className="route__summary">
          <span className="route__path">
            <span>{origin.label}</span>
            <ArrowRight size={11} aria-hidden="true" />
            <span>{campus.city}</span>
          </span>
          <span className="route__meta">
            {brief.shortLabel} · modeled route · {formatKm(route.distanceKm)} · ~
            {route.rttMs} ms
          </span>
        </div>
        <div className="route__actions">
          <button
            type="button"
            className="route__btn"
            onClick={() => onReplay(message)}
            disabled={replayDisabled}
            title={replayDisabled ? "Available once the answer finishes" : "Replay this passage"}
          >
            <RotateCcw size={13} aria-hidden="true" />
            Replay
          </button>
          <button
            type="button"
            className="route__btn"
            onClick={() => setExpanded((previous) => !previous)}
            aria-expanded={expanded}
          >
            {expanded ? "Hide details" : "Details"}
            <ChevronDown
              size={14}
              aria-hidden="true"
              className={expanded ? "is-flipped" : undefined}
            />
          </button>
        </div>
      </div>

      {expanded ? (
        <div className="route__details">
          <p className="route__rationale">{route.rationale}</p>

          <div className="route__grid">
            <div className="route__cell">
              <span className="route__label">From</span>
              <span className="route__value">
                {origin.label}
                {origin.region ? `, ${origin.region}` : ""}
              </span>
              <span className="route__sub">
                {sourceLabel(origin.source)} · {coords(origin.lat, origin.lon)}
              </span>
            </div>

            <div className="route__cell">
              <span className="route__label">Campus</span>
              <span className="route__value">{campus.name}</span>
              <span className="route__sub">
                {campus.city}, {campus.country} · {campus.focus}
              </span>
            </div>

            {cable ? (
              <div className="route__cell">
                <span className="route__label">Subsea leg</span>
                <span className="route__value">
                  {cable.name} · {cable.water}
                </span>
                <span className="route__sub">
                  {formatMeters(cable.depthM)} deep · {cable.repeaters} repeaters ·{" "}
                  {cable.fiberPairs} fiber pairs · {cable.capacityTbps} Tbps modeled
                </span>
              </div>
            ) : (
              <div className="route__cell">
                <span className="route__label">Terrestrial leg</span>
                <span className="route__value">{formatKm(route.landKm)} land route</span>
                <span className="route__sub">{campus.waterSource}</span>
              </div>
            )}

            <div className="route__cell">
              <span className="route__label">Footprint (modeled)</span>
              <span className="route__value">
                {footprint.waterMl.toLocaleString("en-US")} mL water · {footprint.energyWh} Wh
              </span>
              <span className="route__sub">
                ~{footprint.tokensTarget.toLocaleString("en-US")} tokens · PUE{" "}
                {campus.pue} · {campus.waterSource}
              </span>
            </div>
          </div>

          <p className="route__via">Path: {route.via.join(" → ")}</p>
          <p className="route__footnote">
            Illustrative model, not live network or facility telemetry. Your
            prompt goes to the configured AI provider, not to the pictured campus.
          </p>
        </div>
      ) : null}
    </section>
  );
}
