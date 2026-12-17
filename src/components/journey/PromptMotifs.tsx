"use client";

import { useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clamp, smoothstep } from "@/lib/geo";
import type { Motif } from "@/lib/types";
import { mulberry32 } from "./utils";

export interface PromptMotifsProps {
  motif: Motif;
  accent: string;
  accentSoft: string;
  secondary: string;
  variation: number;
  energy: number;
  progressRef: RefObject<number>;
}

interface ShapeProps {
  accent: string;
  accentSoft: string;
  secondary: string;
  variation: number;
  energy: number;
}

/** Shared additive material for the holographic motifs. */
function glowMat(color: string, opacity: number) {
  return (
    <meshBasicMaterial
      color={color}
      transparent
      opacity={opacity}
      blending={THREE.AdditiveBlending}
      depthWrite={false}
      toneMapped={false}
    />
  );
}

/* ------------------------------------------------------------------ */
/* signal — live prompts: concentric pulse rings                       */
/* ------------------------------------------------------------------ */

function SignalMotif({ accent, accentSoft, secondary, energy }: ShapeProps) {
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const core = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const speed = 0.55 + energy * 0.35;
    rings.current.forEach((ring, i) => {
      if (!ring) return;
      const phase = (t * speed * 0.22 + i * 0.19) % 1;
      ring.scale.setScalar(0.74 + phase * 0.38);
    });
    if (core.current) core.current.scale.setScalar(1 + 0.18 * Math.sin(t * 3.2));
  });

  return (
    <group scale={[1, 0.5, 1]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh
          key={i}
          ref={(el) => {
            rings.current[i] = el;
          }}
        >
          <torusGeometry args={[0.52 + i * 0.16, i === 0 ? 0.022 : 0.017, 8, 72]} />
          {glowMat(i % 2 === 0 ? accent : i === 1 ? secondary : accentSoft, 0.9 - i * 0.14)}
        </mesh>
      ))}
      <mesh ref={core}>
        <sphereGeometry args={[0.07, 16, 16]} />
        {glowMat(accentSoft, 0.95)}
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* code — columns of glowing bars between two brackets                 */
/* ------------------------------------------------------------------ */

function CodeMotif({ accent, accentSoft, secondary, variation, energy }: ShapeProps) {
  const cols = useRef<(THREE.Group | null)[]>([]);
  const colors = useMemo(() => [accent, secondary, accentSoft], [accent, secondary, accentSoft]);

  const layout = useMemo(() => {
    const rng = mulberry32(Math.floor(variation * 9999) + 41);
    const columns: { x: number; bars: { w: number; y: number; c: number }[] }[] = [];
    for (let c = 0; c < 5; c += 1) {
      const rows = 3 + Math.floor(rng() * 3);
      const indent = c === 0 || c === 4 ? 0 : Math.floor(rng() * 2);
      const bars = Array.from({ length: rows }, (_, r) => ({
        w: 0.2 + rng() * 0.15,
        y: 0.3 - r * 0.145,
        c: (c + r) % 5 === 0 ? 1 : (c + r) % 3 === 0 ? 2 : 0,
      }));
      columns.push({ x: -0.86 + c * 0.43 + indent * 0.04, bars });
    }
    return columns;
  }, [variation]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    cols.current.forEach((col, i) => {
      if (col) col.position.y = Math.sin(t * (0.9 + energy * 0.4) + i * 0.8) * 0.028;
    });
  });

  return (
    <group>
      {/* Left bracket */}
      <group position={[-1.16, 0, 0]}>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.045, 0.64, 0.035]} />
          {glowMat(accent, 0.82)}
        </mesh>
        <mesh position={[0.075, 0.3, 0]}>
          <boxGeometry args={[0.15, 0.045, 0.035]} />
          {glowMat(accent, 0.82)}
        </mesh>
        <mesh position={[0.075, -0.3, 0]}>
          <boxGeometry args={[0.15, 0.045, 0.035]} />
          {glowMat(accent, 0.82)}
        </mesh>
      </group>

      {/* Right bracket */}
      <group position={[1.16, 0, 0]}>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[0.045, 0.64, 0.035]} />
          {glowMat(secondary, 0.78)}
        </mesh>
        <mesh position={[-0.075, 0.3, 0]}>
          <boxGeometry args={[0.15, 0.045, 0.035]} />
          {glowMat(secondary, 0.78)}
        </mesh>
        <mesh position={[-0.075, -0.3, 0]}>
          <boxGeometry args={[0.15, 0.045, 0.035]} />
          {glowMat(secondary, 0.78)}
        </mesh>
      </group>

      {/* Lines of "code" */}
      {layout.map((col, ci) => (
        <group
          key={ci}
          ref={(el) => {
            cols.current[ci] = el;
          }}
          position={[col.x, 0, 0]}
        >
          {col.bars.map((bar, bi) => (
            <mesh key={bi} position={[bar.w / 2, bar.y, 0.02]}>
              <boxGeometry args={[bar.w, 0.058, 0.035]} />
              {glowMat(colors[bar.c] ?? accent, bar.c === 0 ? 0.86 : 0.66)}
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* orbit — science prompts: tilted orbits around a bright nucleus      */
/* ------------------------------------------------------------------ */

function OrbitMotif({ accent, accentSoft, secondary, energy }: ShapeProps) {
  const orbits = useRef<(THREE.Group | null)[]>([]);
  const nucleus = useRef<THREE.Mesh>(null);

  const shells = useMemo(
    () => [
      { r: 0.92, tilt: 0.28, color: accent, op: 0.85 },
      { r: 0.76, tilt: -0.55, color: secondary, op: 0.7 },
      { r: 0.58, tilt: 1.08, color: accentSoft, op: 0.6 },
    ],
    [accent, secondary, accentSoft],
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    orbits.current.forEach((group, i) => {
      if (!group) return;
      const dir = i % 2 === 0 ? 1 : -1;
      group.rotation.z = t * (0.2 + i * 0.06) * dir * (0.8 + energy * 0.35);
    });
    if (nucleus.current) nucleus.current.scale.setScalar(1 + 0.14 * Math.sin(t * 2.8));
  });

  return (
    <group>
      <mesh ref={nucleus}>
        <sphereGeometry args={[0.075, 16, 16]} />
        {glowMat(accentSoft, 0.95)}
      </mesh>
      {shells.map((shell, i) => (
        <group key={i} rotation-z={shell.tilt}>
          <group
            ref={(el) => {
              orbits.current[i] = el;
            }}
            scale={[1, 0.46, 1]}
          >
            <mesh>
              <torusGeometry args={[shell.r, 0.016, 8, 80]} />
              {glowMat(shell.color, shell.op)}
            </mesh>
            <mesh position={[shell.r, 0, 0]}>
              <sphereGeometry args={[0.045, 10, 10]} />
              {glowMat(shell.color, 0.95)}
            </mesh>
            <mesh position={[-shell.r, 0, 0]}>
              <sphereGeometry args={[0.03, 10, 10]} />
              {glowMat(shell.color, 0.8)}
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* ticker — finance prompts: rising line and candlestick bars          */
/* ------------------------------------------------------------------ */

function TickerMotif({ accent, accentSoft, secondary, variation }: ShapeProps) {
  const dot = useRef<THREE.Mesh>(null);

  const layout = useMemo(() => {
    const rng = mulberry32(Math.floor(variation * 9973) + 73);
    const count = 8;
    const candles: { x: number; h: number; up: boolean; base: number }[] = [];
    let trend = -0.24;
    for (let i = 0; i < count; i += 1) {
      const up = i === 0 ? true : rng() > 0.32;
      const h = 0.1 + rng() * 0.24;
      trend = clamp(trend + (up ? 0.028 + rng() * 0.03 : -0.02 - rng() * 0.022), -0.3, 0.12);
      candles.push({ x: -1.02 + i * 0.29, h, up, base: trend });
    }
    const points = candles.map((c) => new THREE.Vector3(c.x, c.base + c.h + 0.07, 0.08));
    const segments: { x: number; y: number; len: number; angle: number }[] = [];
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      segments.push({
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        len: a.distanceTo(b),
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      });
    }
    const end = points[points.length - 1];
    return { candles, segments, end };
  }, [variation]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (dot.current) dot.current.scale.setScalar(1 + 0.3 * Math.sin(t * 3.4));
  });

  return (
    <group>
      <mesh position={[0, -0.36, 0]}>
        <boxGeometry args={[2.3, 0.014, 0.02]} />
        {glowMat(accentSoft, 0.3)}
      </mesh>
      {layout.candles.map((c, i) => (
        <group key={i} position={[c.x, 0, 0]}>
          <mesh position={[0, c.base + c.h / 2, 0]}>
            <boxGeometry args={[0.03, c.h + 0.13, 0.03]} />
            {glowMat(c.up ? accent : secondary, c.up ? 0.7 : 0.55)}
          </mesh>
          <mesh position={[0, c.base + c.h / 2, 0.015]}>
            <boxGeometry args={[0.115, c.h, 0.04]} />
            {glowMat(c.up ? accent : secondary, c.up ? 0.9 : 0.68)}
          </mesh>
        </group>
      ))}
      {layout.segments.map((s, i) => (
        <mesh key={i} position={[s.x, s.y, 0.1]} rotation-z={s.angle}>
          <boxGeometry args={[s.len, 0.028, 0.028]} />
          {glowMat(accentSoft, 0.7)}
        </mesh>
      ))}
      <mesh ref={dot} position={[layout.end.x, layout.end.y, 0.1]}>
        <sphereGeometry args={[0.055, 12, 12]} />
        {glowMat(accentSoft, 0.95)}
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* ink — creative prompts: flowing ribbon curves                       */
/* ------------------------------------------------------------------ */

function InkMotif({ accent, accentSoft, secondary, variation, energy }: ShapeProps) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const colors = useMemo(() => [accent, secondary, accentSoft], [accent, secondary, accentSoft]);
  const opacities = [0.85, 0.62, 0.45];

  const ribbons = useMemo(() => {
    const rng = mulberry32(Math.floor(variation * 7919) + 17);
    return [0, 1, 2].map((i) => {
      const points: THREE.Vector3[] = [];
      const phase = rng() * Math.PI * 2;
      const amp = 0.2 - i * 0.045;
      const freq = 2.1 + i * 0.7 + rng() * 0.4;
      const y0 = 0.17 - i * 0.17;
      for (let k = 0; k <= 22; k += 1) {
        const x = -1.2 + (k / 22) * 2.4;
        points.push(
          new THREE.Vector3(
            x,
            y0 + Math.sin(x * freq + phase) * amp,
            Math.cos(x * freq * 0.6 + phase) * 0.1,
          ),
        );
      }
      const curve = new THREE.CatmullRomCurve3(points, false, "centripetal", 0.5);
      return new THREE.TubeGeometry(curve, 56, i === 0 ? 0.028 : 0.02, 6, false);
    });
  }, [variation]);

  useEffect(() => () => ribbons.forEach((geo) => geo.dispose()), [ribbons]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    refs.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.position.x = Math.sin(t * (0.32 + energy * 0.12) + i * 1.4) * 0.07;
      mesh.position.y = Math.sin(t * 0.55 + i * 1.1) * 0.025;
      mesh.rotation.z = Math.sin(t * 0.3 + i * 0.9) * 0.03;
    });
  });

  return (
    <group>
      {ribbons.map((geo, i) => (
        <mesh
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
        >
          <primitive object={geo} attach="geometry" />
          {glowMat(colors[i] ?? accent, opacities[i] ?? 0.5)}
        </mesh>
      ))}
      {[
        [-1.05, 0.35],
        [1.02, 0.18],
        [0.2, -0.36],
      ].map(([x, y], i) => (
        <mesh key={`dot-${i}`} position={[x, y, 0.12]}>
          <sphereGeometry args={[0.032, 10, 10]} />
          {glowMat(i === 1 ? secondary : accentSoft, 0.75)}
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* trail — travel prompts: dashed route arc with pins and a packet     */
/* ------------------------------------------------------------------ */

function TrailMotif({ accent, accentSoft, secondary, variation, energy }: ShapeProps) {
  const token = useRef<THREE.Mesh>(null);

  const layout = useMemo(() => {
    const rng = mulberry32(Math.floor(variation * 6841) + 29);
    const lift = 0.12 + rng() * 0.18;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.1, -0.26, 0),
      new THREE.Vector3(-0.62, -0.12 + lift * 0.5, 0.06),
      new THREE.Vector3(-0.12, 0.02 + lift, 0.03),
      new THREE.Vector3(0.42, 0.06 + lift * 0.6, -0.04),
      new THREE.Vector3(0.95, 0.2, 0),
    ]);
    const dashes: { x: number; y: number; angle: number }[] = [];
    for (let i = 0; i < 13; i += 1) {
      if (i % 3 === 2) continue;
      const t = 0.06 + (i / 12) * 0.8;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      dashes.push({ x: p.x, y: p.y, angle: Math.atan2(tan.y, tan.x) });
    }
    return {
      curve,
      dashes,
      start: curve.getPointAt(0.02),
      end: curve.getPointAt(0.96),
    };
  }, [variation]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const u = (t * (0.09 + energy * 0.05) + variation) % 1;
    if (token.current) {
      const p = layout.curve.getPointAt(0.03 + u * 0.9);
      token.current.position.set(p.x, p.y, p.z + 0.14);
      token.current.scale.setScalar(0.85 + 0.25 * Math.sin(t * 5));
    }
  });

  return (
    <group>
      {layout.dashes.map((dash, i) => (
        <mesh key={i} position={[dash.x, dash.y, 0.04]} rotation-z={dash.angle}>
          <boxGeometry args={[0.13, 0.03, 0.03]} />
          {glowMat(accent, 0.82)}
        </mesh>
      ))}
      <group position={layout.start}>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.075, 0.018, 8, 32]} />
          {glowMat(accentSoft, 0.9)}
        </mesh>
        <mesh>
          <sphereGeometry args={[0.032, 10, 10]} />
          {glowMat(accentSoft, 0.95)}
        </mesh>
      </group>
      <group position={layout.end}>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.13, 0.02, 8, 36]} />
          {glowMat(secondary, 0.85)}
        </mesh>
        <mesh>
          <sphereGeometry args={[0.06, 12, 12]} />
          {glowMat(secondary, 0.95)}
        </mesh>
      </group>
      <mesh ref={token} position={[layout.start.x, layout.start.y, 0.14]}>
        <sphereGeometry args={[0.045, 12, 12]} />
        {glowMat(accentSoft, 0.95)}
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* tide — general prompts: layered sine-wave ribbons                   */
/* ------------------------------------------------------------------ */

function TideMotif({ accent, accentSoft, secondary, variation, energy }: ShapeProps) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const colors = useMemo(() => [accent, secondary, accentSoft], [accent, secondary, accentSoft]);
  const opacities = [0.82, 0.55, 0.42];

  const waves = useMemo(() => {
    const rng = mulberry32(Math.floor(variation * 5227) + 11);
    return [0, 1, 2].map((i) => {
      const points: THREE.Vector3[] = [];
      const phase = rng() * Math.PI * 2;
      const amp = 0.13 - i * 0.028;
      const freq = 2.6 + i * 0.55;
      const y0 = 0.2 - i * 0.2;
      for (let k = 0; k <= 28; k += 1) {
        const x = -1.2 + (k / 28) * 2.4;
        points.push(new THREE.Vector3(x, y0 + Math.sin(x * freq + phase) * amp, 0));
      }
      const curve = new THREE.CatmullRomCurve3(points, false, "centripetal", 0.5);
      return new THREE.TubeGeometry(curve, 64, i === 0 ? 0.024 : 0.016, 5, false);
    });
  }, [variation]);

  useEffect(() => () => waves.forEach((geo) => geo.dispose()), [waves]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    refs.current.forEach((mesh, i) => {
      if (!mesh) return;
      mesh.position.x = Math.sin(t * (0.36 + energy * 0.1) + i * 1.3) * 0.06;
      mesh.position.y = Math.sin(t * 0.7 + i * 0.9) * 0.022;
    });
  });

  return (
    <group>
      {waves.map((geo, i) => (
        <mesh
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
        >
          <primitive object={geo} attach="geometry" />
          {glowMat(colors[i] ?? accent, opacities[i] ?? 0.5)}
        </mesh>
      ))}
      {[
        [-0.55, 0.3],
        [0.5, 0.1],
        [-0.1, -0.1],
        [0.8, -0.28],
      ].map(([x, y], i) => (
        <mesh key={i} position={[x, y, 0.1]}>
          <sphereGeometry args={[0.028, 10, 10]} />
          {glowMat(i % 2 === 0 ? accentSoft : secondary, 0.65)}
        </mesh>
      ))}
    </group>
  );
}

function Shape({ motif, ...props }: ShapeProps & { motif: Motif }) {
  switch (motif) {
    case "signal":
      return <SignalMotif {...props} />;
    case "code":
      return <CodeMotif {...props} />;
    case "orbit":
      return <OrbitMotif {...props} />;
    case "ticker":
      return <TickerMotif {...props} />;
    case "ink":
      return <InkMotif {...props} />;
    case "trail":
      return <TrailMotif {...props} />;
    case "tide":
    default:
      return <TideMotif {...props} />;
  }
}

/**
 * A compact holographic emblem suspended above the hero rack in the GPU hall.
 * Its shape comes from the prompt's motif, its palette from the prompt's style,
 * and it brightens as compute rises.
 */
export default function PromptMotifs({
  motif,
  accent,
  accentSoft,
  secondary,
  variation,
  energy,
  progressRef,
}: PromptMotifsProps) {
  const rootRef = useRef<THREE.Group>(null);

  const layout = useMemo(() => {
    const rng = mulberry32(Math.floor(variation * 1000) + 7);
    return {
      baseX: (rng() - 0.5) * 0.42,
      baseY: 3.48,
      baseZ: -4.72,
      rotY: (rng() - 0.5) * 0.34,
      tilt: (rng() - 0.5) * 0.07,
      baseScale: 1.02,
    };
  }, [variation]);

  // Capture each material's authored opacity once so the frame loop can fade them together.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        const fade = mat as THREE.Material & { opacity: number };
        if (typeof fade.opacity === "number" && mat.userData.baseOpacity === undefined) {
          mat.userData.baseOpacity = fade.opacity;
          mat.transparent = true;
          mat.depthWrite = false;
        }
      }
    });
  }, [motif]);

  useFrame((state) => {
    const root = rootRef.current;
    if (!root) return;
    const t = state.clock.elapsedTime;
    const compute = clamp(progressRef.current ?? 0, 0, 1);
    const lit = 0.12 + 0.88 * smoothstep(0.03, 0.62, compute);
    const grow = 0.88 + 0.12 * smoothstep(0, 0.8, compute);

    root.scale.setScalar(layout.baseScale * grow);
    root.position.set(
      layout.baseX + Math.sin(t * 0.33 + variation * 5.2) * 0.04,
      layout.baseY + Math.sin(t * 0.46 + variation * 3.1) * 0.03,
      layout.baseZ,
    );
    root.rotation.set(
      0,
      layout.rotY + Math.sin(t * 0.21 + variation * 4) * 0.025,
      layout.tilt + Math.sin(t * 0.27 + variation * 2.4) * 0.012,
    );
    root.visible = lit > 0.02;

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        const fade = mat as THREE.Material & {
          opacity: number;
          userData: { baseOpacity?: number };
        };
        const base = fade.userData.baseOpacity;
        if (base !== undefined) fade.opacity = base * lit;
      }
    });
  });

  return (
    <group ref={rootRef} position={[layout.baseX, layout.baseY, layout.baseZ]}>
      <Shape
        motif={motif}
        accent={accent}
        accentSoft={accentSoft}
        secondary={secondary}
        variation={variation}
        energy={energy}
      />
    </group>
  );
}
