"use client";

import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, ReactNode } from "react";
import { ArrowRight, SkipForward } from "lucide-react";
import { getStageAt, routeBrief, routeStyle } from "@/lib/passage";
import { clamp } from "@/lib/geo";
import type { JourneyOverlayProps, StageId } from "@/lib/types";
import SceneCanvas from "./journey/SceneCanvas";
import type { MarkerRefs, SceneClock } from "./journey/types";
import "./journey/journey.css";

/* ------------------------------------------------------------------ */
/* Error boundary: a broken WebGL context should never break the story */
/* ------------------------------------------------------------------ */

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    if (typeof console !== "undefined") {
      console.warn("Dive passage switched to its 2D fallback.", error);
    }
  }

  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

interface HudState {
  elapsedMs: number;
  stageIndex: number;
  progress: number;
  overall: number;
}

const COMPUTE_STAT_STAGES: StageId[] = ["compute", "return-ocean", "return-backbone"];

function displayTitle(title: string): string {
  return title
    .replace(/\beuropean\b/g, "European")
    .replace(/\bnorth american\b/g, "North American")
    .replace(/\bsouth american\b/g, "South American")
    .replace(/\basian\b/g, "Asian")
    .replace(/\boceanian\b/g, "Oceanian");
}

function excerptFromMarkdown(text: string, limit = 170): string {
  const flat = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_`~|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (flat.length <= limit) return flat;
  const cut = flat.slice(0, limit);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > limit * 0.65 ? lastSpace : limit).trim()}…`;
}

function LogoMark() {
  return (
    <svg
      className="jv-logo-svg"
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="14" stroke="currentColor" strokeOpacity="0.22" />
      <path
        d="M5.5 18.6c4.2-7.8 8.1-7.8 12.2-1.7 3.6 5.2 6.6 4.6 8.8-1.4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="2.1" fill="var(--jv-accent, #7ff0cf)" />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Overlay                                                             */
/* ------------------------------------------------------------------ */

export default function JourneyOverlay({
  passage,
  mode,
  answerText,
  answerDone,
  onArrive,
  onFinish,
  onSkip,
}: JourneyOverlayProps) {
  const { route } = passage;
  const { origin, campus, cable } = route;
  const compute = passage.compute;
  const style = routeStyle(route);
  const brief = routeBrief(route);
  const accent = style.accent;
  const accentSoft = style.accentSoft;
  const accent2 = style.secondary;

  const initInfo = getStageAt(passage, 0);
  const [hud, setHud] = useState<HudState>({
    elapsedMs: 0,
    stageIndex: initInfo.index,
    progress: initInfo.progress,
    overall: initInfo.overall,
  });
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [webglOk, setWebglOk] = useState(true);

  const rootRef = useRef<HTMLDivElement>(null);
  const routerMarkerRef = useRef<HTMLDivElement>(null);
  const originMarkerRef = useRef<HTMLDivElement>(null);
  const destMarkerRef = useRef<HTMLDivElement>(null);

  const markersRef = useMemo<MarkerRefs>(
    () => ({
      router: routerMarkerRef,
      origin: originMarkerRef,
      dest: destMarkerRef,
    }),
    [],
  );

  // Shared mutable clock: the overlay writes it, the WebGL acts read it in useFrame.
  const clockRef = useRef<SceneClock>({
    elapsedMs: 0,
    answerChars: 0,
    answerDone: false,
  });
  clockRef.current.answerChars = answerText.length;
  clockRef.current.answerDone = answerDone;

  const elapsedRef = useRef(0);
  const speedRef = useRef<1 | 2>(1);
  const stopRef = useRef(false);

  const passageRef = useRef(passage);
  passageRef.current = passage;
  const answerRef = useRef({ text: answerText, done: answerDone });
  answerRef.current = { text: answerText, done: answerDone };
  const onArriveRef = useRef(onArrive);
  onArriveRef.current = onArrive;
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const onSkipRef = useRef(onSkip);
  onSkipRef.current = onSkip;

  const passageId = passage.id;
  const passageTotalMs = passage.totalMs;

  /* ---------- WebGL capability probe ---------- */
  useEffect(() => {
    try {
      const probe = document.createElement("canvas");
      const ctx = probe.getContext("webgl2") ?? probe.getContext("webgl");
      if (!ctx) setWebglOk(false);
    } catch {
      setWebglOk(false);
    }
  }, []);

  /* ---------- Page scroll lock + initial focus ---------- */
  useEffect(() => {
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    rootRef.current?.focus({ preventScroll: true });
    return () => {
      document.documentElement.style.overflow = prevOverflow;
    };
  }, []);

  /* ---------- Wall-clock timeline ---------- */
  useEffect(() => {
    const currentPassage = passageRef.current;
    elapsedRef.current = 0;
    clockRef.current.elapsedMs = 0;
    speedRef.current = 1;
    stopRef.current = false;
    setSpeed(1);

    const startInfo = getStageAt(currentPassage, 0);
    setHud({
      elapsedMs: 0,
      stageIndex: startInfo.index,
      progress: startInfo.progress,
      overall: startInfo.overall,
    });

    const arrivalStage = currentPassage.stages.find((s) => s.direction === "arrive");
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    let prevStage: StageId = startInfo.stage.id;
    let arrived = false;
    let finished = false;

    const loop = (now: number) => {
      if (finished || stopRef.current) return;
      const dt = Math.max(0, now - last);
      last = now;

      const next = Math.min(
        currentPassage.totalMs,
        elapsedRef.current + dt * speedRef.current,
      );
      elapsedRef.current = next;

      const clock = clockRef.current;
      clock.elapsedMs = next;
      clock.answerChars = answerRef.current.text.length;
      clock.answerDone = answerRef.current.done;

      const info = getStageAt(currentPassage, next);

      if (arrivalStage && !arrived && next >= arrivalStage.startMs) {
        arrived = true;
        onArriveRef.current();
      }

      const stageChanged = info.stage.id !== prevStage;
      if (stageChanged) prevStage = info.stage.id;

      if (stageChanged || now - lastUi >= 40) {
        lastUi = now;
        setHud({
          elapsedMs: next,
          stageIndex: info.index,
          progress: info.progress,
          overall: info.overall,
        });
      }

      if (next >= currentPassage.totalMs) {
        finished = true;
        stopRef.current = true;
        setHud({
          elapsedMs: currentPassage.totalMs,
          stageIndex: info.index,
          progress: 1,
          overall: 1,
        });
        onFinishRef.current();
        return;
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      stopRef.current = true;
      cancelAnimationFrame(raf);
    };
  }, [passageId, passageTotalMs]);

  /* ---------- Skip / Escape ---------- */
  const handleSkip = useCallback(() => {
    stopRef.current = true;
    onSkipRef.current();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleSkip();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSkip]);

  const changeSpeed = useCallback((next: 1 | 2) => {
    speedRef.current = next;
    setSpeed(next);
  }, []);

  /* ---------- Derived HUD values ---------- */
  const stage = passage.stages[Math.min(hud.stageIndex, passage.stages.length - 1)];
  const isArrival = stage.direction === "arrive";
  const isCompute = stage.act === "compute";
  const showOcean = stage.act === "ocean" && cable !== null;
  const showComputeStats = COMPUTE_STAT_STAGES.includes(stage.id);
  const fading = hud.elapsedMs >= passage.totalMs - 480;

  const answerChars = answerRef.current.text.length;
  const answerTokens = Math.round(answerChars / 4);
  const streamFrac = clamp(answerChars / Math.max(1, compute.tokensTarget * 4), 0, 1.15);

  let heat = 0;
  let tokens = Math.min(answerTokens, compute.tokensTarget);
  if (stage.id === "compute") {
    heat = clamp(0.06 + Math.pow(hud.progress, 0.86) * 0.94, 0, 1);
    const ramp = Math.round(
      compute.tokensTarget *
        clamp(0.06 + hud.progress * 0.92, 0, 1) *
        (0.82 + 0.18 * Math.min(1, streamFrac + 0.12)),
    );
    tokens = Math.max(ramp, Math.min(compute.tokensTarget, answerTokens));
  } else if (showComputeStats || isArrival) {
    heat = 1;
    tokens = Math.max(answerTokens, compute.tokensTarget);
  } else if (stage.id === "backbone" || stage.id === "ocean") {
    // On the way out the answer naturally does not exist yet.
    tokens = 0;
  }

  const waterMl = Math.round(compute.waterMl * heat);
  const energyWh = (compute.energyWh * heat).toFixed(1);
  const coolantC = Math.round(compute.coolantTempC + 17 * heat);

  const computeFlash = isCompute
    ? Math.exp(-Math.pow((hud.progress - 0.36) / 0.07, 2)) * 0.34
    : 0;

  const excerpt = excerptFromMarkdown(answerText);
  const worldKey = `${stage.act}:${stage.direction}`;
  const activeAct = stage.act;

  const modeLabel =
    stage.act === "ocean"
      ? "Subsea · fiber"
      : stage.act === "globe"
        ? stage.direction === "return"
          ? "Return · backbone"
          : "Backbone · long haul"
        : stage.act === "home"
          ? "Home edge · router"
          : stage.id === "compute" && hud.progress < 0.36
            ? "Compute · campus"
            : "Compute · GPU hall";

  const rootStyle = {
    "--jv-accent": accent,
    "--jv-accent-soft": accentSoft,
    "--jv-accent-2": accent2,
    "--jv-progress": `${(hud.overall * 100).toFixed(2)}%`,
  } as CSSProperties;

  const totalStages = passage.stages.length;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Prompt passage"
      className={[
        "jv",
        `jv--act-${stage.act}`,
        `jv--dir-${stage.direction}`,
        fading ? "jv--fading" : "",
        mode === "replay" ? "jv--replay" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={rootStyle}
    >
      {/* 2D backdrop: visible during startup and whenever WebGL is unavailable. */}
      <div className={`jv-fallback jv-fallback--${stage.act}`} aria-hidden="true">
        <div className="jv-fallback-grid" />
        <div className="jv-fallback-beam jv-fallback-beam--a" />
        <div className="jv-fallback-beam jv-fallback-beam--b" />
        <div className="jv-fallback-orb" />
      </div>

      {/* WebGL scene */}
      <div className="jv-canvas-wrap" aria-hidden="true">
        {webglOk ? (
          <SceneBoundary>
            <SceneCanvas
              passage={passage}
              clockRef={clockRef}
              markersRef={markersRef}
              worldKey={worldKey}
            />
          </SceneBoundary>
        ) : null}
      </div>

      {/* Cinematic overlays */}
      <div className="jv-vignette" aria-hidden="true" />
      <div className="jv-letterbox jv-letterbox--top" aria-hidden="true" />
      <div className="jv-letterbox jv-letterbox--bottom" aria-hidden="true" />
      <div key={`${passage.id}-${stage.id}`} className="jv-wipe" aria-hidden="true" />
      <div
        className="jv-cut-flash"
        style={{ opacity: computeFlash }}
        aria-hidden="true"
      />

      {/* Projected scene labels (positioned by the WebGL acts each frame) */}
      <div className="jv-markers" aria-hidden="true">
        {activeAct === "home" ? (
          <div ref={routerMarkerRef} className="jv-marker jv-marker--router">
            <span className="jv-marker-pill">
              <em>Your router</em>
              <strong>{origin.label}</strong>
            </span>
          </div>
        ) : null}
        {activeAct === "globe" ? (
          <>
            <div ref={originMarkerRef} className="jv-marker jv-marker--origin">
              <span className="jv-marker-pill">
                <em>Origin</em>
                <strong>{origin.label}</strong>
              </span>
            </div>
            <div ref={destMarkerRef} className="jv-marker jv-marker--dest">
              <span className="jv-marker-pill">
                <em>Destination</em>
                <strong>{campus.city}</strong>
              </span>
            </div>
          </>
        ) : null}
      </div>

      {/* Top bar */}
      <header className="jv-topbar">
        <div className="jv-brand">
          <LogoMark />
          <span className="jv-wordmark">dive</span>
          <span className="jv-mode-pill">
            <i className="jv-pulse-dot" aria-hidden="true" />
            {mode === "replay" ? "Replay" : "Live passage"}
          </span>
        </div>

        <div className="jv-prompt" title={passage.prompt}>
          <span className="jv-prompt-label">Prompt</span>
          <span className="jv-prompt-text">“{passage.prompt}”</span>
        </div>

        <div className="jv-controls">
          <div className="jv-speed" role="group" aria-label="Playback speed">
            <button
              type="button"
              className={speed === 1 ? "is-active" : ""}
              aria-pressed={speed === 1}
              aria-label="Play at normal speed"
              onClick={() => changeSpeed(1)}
            >
              1×
            </button>
            <button
              type="button"
              className={speed === 2 ? "is-active" : ""}
              aria-pressed={speed === 2}
              aria-label="Play at double speed"
              onClick={() => changeSpeed(2)}
            >
              2×
            </button>
          </div>
          <button
            type="button"
            className="jv-skip"
            onClick={handleSkip}
            aria-label="Skip passage and show the answer"
          >
            <span className="jv-skip-label">Skip passage</span>
            <SkipForward size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Scene caption */}
      <section className="jv-caption" key={stage.id} aria-live="polite">
        <div className="jv-kicker">
          <span className="jv-kicker-line" aria-hidden="true" />
          {stage.kicker}
        </div>
        <div className="jv-tags" aria-label="How this prompt is being read">
          <span className="jv-tag jv-tag--strong">{brief.shortLabel}</span>
          {brief.keywords.slice(0, 3).map((word) => (
            <span key={word} className="jv-tag">
              {word}
            </span>
          ))}
        </div>
        <h1 className="jv-title">{displayTitle(stage.title)}</h1>
        <p className="jv-subtitle">{stage.subtitle}</p>
      </section>

      {/* Right-hand live card: telemetry on the road, answer excerpt on arrival */}
      {isArrival ? (
        <aside className="jv-answer-card" aria-live="polite">
          <div className="jv-answer-head">
            <span className="jv-pulse-dot" aria-hidden="true" />
            <span className="jv-answer-title">
              {answerDone ? "Answer received" : "Answer arriving"}
            </span>
            {!answerDone ? (
              <span className="jv-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            ) : null}
            <span className="jv-badge">{mode === "replay" ? "Replay" : "Live"}</span>
          </div>
          <p className="jv-answer-excerpt">
            {excerpt ||
              (answerDone
                ? "Your answer is ready."
                : "Decoding the last few tokens…")}
          </p>
          <div className="jv-answer-foot">
            <span>{tokens.toLocaleString("en-US")} tokens</span>
            <span className="jv-answer-cta">
              Opening in chat
              <ArrowRight size={12} strokeWidth={2} aria-hidden="true" />
            </span>
          </div>
        </aside>
      ) : (
        <aside className="jv-telemetry" aria-label="Modeled passage telemetry">
          <div className="jv-tel-head">
            <span className="jv-pulse-dot" aria-hidden="true" />
            <span className="jv-tel-mode">{modeLabel}</span>
            <span className="jv-badge">Modeled</span>
          </div>
          <div className="jv-tel-route">
            <span>{origin.label}</span>
            <ArrowRight size={12} strokeWidth={2} aria-hidden="true" />
            <span>{campus.city}</span>
          </div>
          <div className="jv-tel-grid">
            <div className="jv-tel-cell">
              <span>Elapsed</span>
              <strong>{(hud.elapsedMs / 1000).toFixed(1)}s</strong>
            </div>
            <div className="jv-tel-cell">
              <span>Round trip</span>
              <strong>{route.rttMs.toFixed(1)} ms</strong>
            </div>

            {showOcean && cable ? (
              <>
                <div className="jv-tel-cell">
                  <span>Depth</span>
                  <strong>{cable.depthM.toLocaleString("en-US")} m</strong>
                </div>
                <div className="jv-tel-cell">
                  <span>Repeaters</span>
                  <strong>{cable.repeaters}</strong>
                </div>
                {stage.id === "ocean" ? (
                  <>
                    <div className="jv-tel-cell">
                      <span>Fiber pairs</span>
                      <strong>{cable.fiberPairs}</strong>
                    </div>
                    <div className="jv-tel-cell">
                      <span>Capacity</span>
                      <strong>{cable.capacityTbps} Tbps</strong>
                    </div>
                  </>
                ) : null}
              </>
            ) : null}

            {showComputeStats ? (
              <>
                <div className="jv-tel-cell jv-tel-cell--tokens">
                  <span>Tokens</span>
                  <strong>{tokens.toLocaleString("en-US")}</strong>
                </div>
                <div className="jv-tel-cell">
                  <span>GPUs</span>
                  <strong>{compute.gpusActive} active</strong>
                </div>
                <div className="jv-tel-cell">
                  <span>Coolant</span>
                  <strong>{coolantC}°C</strong>
                </div>
                <div className="jv-tel-cell jv-tel-cell--water">
                  <span>Water</span>
                  <strong>{waterMl.toLocaleString("en-US")} mL</strong>
                </div>
                <div className="jv-tel-cell">
                  <span>Energy</span>
                  <strong>{energyWh} Wh</strong>
                </div>
              </>
            ) : null}
          </div>
          <div className="jv-tel-foot">
            <span>PUE {compute.pue.toFixed(2)}</span>
            <span>{stage.direction === "return" ? "Light homebound" : "Light in glass"}</span>
          </div>
        </aside>
      )}

      {/* Progress rail */}
      <footer className="jv-rail" aria-label="Passage progress">
        <div className="jv-rail-track">
          <div className="jv-rail-fill" style={{ width: `${hud.overall * 100}%` }} />
          {passage.stages.slice(1).map((s) => (
            <span
              key={s.id}
              className={`jv-rail-tick${s.id === stage.id ? " is-active" : ""}`}
              style={{ left: `${(s.startMs / passage.totalMs) * 100}%` }}
              aria-hidden="true"
            />
          ))}
          <span
            className="jv-rail-thumb"
            style={{ left: `${(hud.overall * 100).toFixed(2)}%` }}
            aria-hidden="true"
          />
        </div>

        <div className="jv-rail-labels" aria-hidden="true">
          {passage.stages.map((s, i) => (
            <span
              key={s.id}
              className={[
                "jv-rail-label",
                s.id === stage.id ? "is-active" : "",
                i === totalStages - 1 ? "is-last" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={
                i === totalStages - 1
                  ? undefined
                  : { left: `${(s.startMs / passage.totalMs) * 100}%` }
              }
            >
              {s.chapter}
            </span>
          ))}
        </div>

        <div className="jv-rail-legal">
          Illustrative route and telemetry · not live network data
        </div>
      </footer>
    </div>
  );
}
