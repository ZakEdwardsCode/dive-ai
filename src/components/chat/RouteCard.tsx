"use client";

import { useState } from "react";
import { ChevronDown, RotateCcw } from "lucide-react";
import { formatKm, formatMeters } from "@/lib/geo";
import { buildComputeModel } from "@/lib/passage";
import type { ChatMessage, PassageRoute } from "@/lib/types";

interface RouteCardProps {
  message: ChatMessage;
  route: PassageRoute;
  onReplay: (message: ChatMessage) => void;
  replayDisabled?: boolean;
}

function estimatedFootprint(route: PassageRoute) {
  // Keep the post-answer strip in step with the passage overlay's modeled figures.
  const model = buildComputeModel(route.campus);
  return {
    tokens: model.tokensTarget,
    waterMl: model.waterMl,
    energyWh: model.energyWh,
  };
}

export default function RouteCard({
  message,
  route,
  onReplay,
  replayDisabled = false,
}: RouteCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { campus, cable } = route;
  const footprint = estimatedFootprint(route);

  return (
    <section className="route-card" aria-label="Passage route details">
      <div className="route-card__top">
        <div className="route-card__top-left">
          <span className="route-card__kicker">The passage</span>
          <span className="route-card__chip">{route.domainLabel}</span>
          <span className="route-card__chip route-card__chip--ghost">Simulated route</span>
        </div>
        <button
          type="button"
          className="route-card__replay"
          onClick={() => onReplay(message)}
          disabled={replayDisabled}
          title={replayDisabled ? "Available once the answer finishes" : "Replay this passage"}
        >
          <RotateCcw size={13} aria-hidden="true" />
          Replay passage
        </button>
      </div>

      <div className="route-card__path" aria-label={`${route.origin.label} to ${campus.name}`}>
        <div className="route-node">
          <span className="route-node__kicker">From</span>
          <span className="route-node__name">{route.origin.label}</span>
        </div>

        <div className="route-track" aria-hidden="true">
          <span className="route-track__line" />
          <span className="route-track__dot route-track__dot--start" />
          <span className="route-track__dot route-track__dot--mid" />
          <span className="route-track__dot route-track__dot--end" />
          <span className="route-track__packet" />
        </div>

        <div className="route-node route-node--end">
          <span className="route-node__kicker">{campus.city}, {campus.countryCode}</span>
          <span className="route-node__name">{campus.name}</span>
        </div>
      </div>

      <div className="route-card__stats">
        <div className="route-stat">
          <span className="route-stat__label">Modeled distance</span>
          <span className="route-stat__value">{formatKm(route.distanceKm)}</span>
        </div>
        <div className="route-stat">
          <span className="route-stat__label">Round trip</span>
          <span className="route-stat__value">~{route.rttMs} ms</span>
        </div>
        <div className="route-stat">
          <span className="route-stat__label">Cooling water</span>
          <span className="route-stat__value">{footprint.waterMl} mL</span>
        </div>
        <div className="route-stat">
          <span className="route-stat__label">Compute energy</span>
          <span className="route-stat__value">{footprint.energyWh} Wh</span>
        </div>
      </div>

      <div className="route-card__more">
        <button
          type="button"
          className="route-card__details-toggle"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
        >
          {expanded ? "Hide route notes" : "Route notes"}
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={expanded ? "is-flipped" : undefined}
          />
        </button>
        <span className="route-card__approx">
          {campus.tagline}
        </span>
      </div>

      {expanded ? (
        <div className="route-card__details">
          <p className="route-card__rationale">{route.rationale}</p>

          <div className="route-detail-grid">
            <div className="route-detail">
              <span className="route-detail__label">Path</span>
              <ol className="route-via">
                {route.via.map((stop, index) => (
                  <li key={`${stop}-${index}`}>
                    <span className="route-via__dot" aria-hidden="true" />
                    {stop}
                  </li>
                ))}
              </ol>
            </div>

            {cable ? (
              <div className="route-detail">
                <span className="route-detail__label">Subsea leg</span>
                <dl className="route-facts">
                  <div>
                    <dt>Corridor</dt>
                    <dd>{cable.name}</dd>
                  </div>
                  <div>
                    <dt>Water</dt>
                    <dd>{cable.water}</dd>
                  </div>
                  <div>
                    <dt>Depth</dt>
                    <dd>{formatMeters(cable.depthM)}</dd>
                  </div>
                  <div>
                    <dt>Repeaters</dt>
                    <dd>{cable.repeaters}</dd>
                  </div>
                  <div>
                    <dt>Fiber pairs</dt>
                    <dd>{cable.fiberPairs}</dd>
                  </div>
                  <div>
                    <dt>Design capacity</dt>
                    <dd>{cable.capacityTbps} Tbps</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="route-detail">
                <span className="route-detail__label">Terrestrial leg</span>
                <dl className="route-facts">
                  <div>
                    <dt>Land route</dt>
                    <dd>{formatKm(route.landKm)}</dd>
                  </div>
                  <div>
                    <dt>Domain</dt>
                    <dd>{route.domainLabel}</dd>
                  </div>
                  <div>
                    <dt>Outbound</dt>
                    <dd>~{route.latencyOutMs} ms</dd>
                  </div>
                  <div>
                    <dt>Return</dt>
                    <dd>~{route.latencyReturnMs} ms</dd>
                  </div>
                  <div>
                    <dt>Water source</dt>
                    <dd>{campus.waterSource}</dd>
                  </div>
                  <div>
                    <dt>PUE</dt>
                    <dd>{campus.pue}</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          <div className="route-card__footnote">
            <span>Estimate for ~{footprint.tokens} tokens · PUE {campus.pue}</span>
            <span>Illustrative model, not live network or facility telemetry.</span>
          </div>
        </div>
      ) : null}
    </section>
  );
}
