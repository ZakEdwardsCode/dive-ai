"use client";

import { useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getStageAt, routeStyle } from "@/lib/passage";
import { clamp, easeInOutCubic, easeOutCubic, lerp, smoothstep } from "@/lib/geo";
import type { StageDirection } from "@/lib/types";
import type { ActProps } from "./types";
import FlowTube from "./FlowTube";
import PacketOrb from "./PacketOrb";
import SkyDome from "./SkyDome";
import { getGlowTexture, mulberry32, placeMarker } from "./utils";

const ROUTER = new THREE.Vector3(1.32, 0.16, 1.5);
const ROUTER_TOP = new THREE.Vector3(1.32, 0.38, 1.5);
const ROUTER_MARKER = new THREE.Vector3(1.32, 0.78, 1.5);

const WIFI_ARC = Math.PI * 0.82;
const WIFI_ROT = (Math.PI - WIFI_ARC) / 2;

const WARM_COLOR = "#ffb36b";

function mixColor(a: string, b: string, t: number): string {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
}

const _curvePos = new THREE.Vector3();

interface HouseSpec {
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  lit: boolean;
}

const MINI_HOUSES: HouseSpec[] = [
  { x: -4.1, z: -3.85, w: 1.25, h: 0.78, d: 0.95, lit: true },
  { x: -2.45, z: -4.35, w: 1.4, h: 0.88, d: 1.0, lit: false },
  { x: 2.3, z: -4.15, w: 1.3, h: 0.82, d: 1.0, lit: true },
  { x: 3.75, z: -3.35, w: 1.1, h: 0.68, d: 0.9, lit: true },
  { x: -4.95, z: -2.15, w: 0.95, h: 0.62, d: 0.85, lit: false },
];

const HILLS: { pos: [number, number, number]; scale: [number, number, number]; rot: number }[] = [
  { pos: [-5.6, 0.05, -4.6], scale: [2.0, 1.35, 1.5], rot: 0.4 },
  { pos: [-6.45, -0.05, -2.0], scale: [1.3, 0.9, 1.15], rot: 1.1 },
  { pos: [5.55, 0.0, -4.45], scale: [2.15, 1.2, 1.55], rot: 2.2 },
  { pos: [6.5, -0.1, -1.9], scale: [1.15, 0.72, 1.05], rot: 0.8 },
];

const TREES: [number, number, number][] = [
  [-3.55, 0.55, 0.95],
  [-4.65, 0.7, -0.55],
  [-5.2, 0.6, 1.8],
  [-2.95, 0.5, 2.7],
  [3.9, 0.65, 1.0],
  [4.85, 0.72, 0.05],
  [4.4, 0.6, 2.55],
  [5.55, 0.55, 1.9],
  [0.3, 0.5, -4.6],
  [-0.85, 0.55, -4.8],
  [1.2, 0.45, -3.85],
  [-5.35, 0.6, -2.9],
];

const GROUND_RINGS = [2.6, 4.5, 6.2];
const SEA_RINGS = [8.55, 9.35, 10.2, 11.05];

export interface HomeActProps extends ActProps {
  direction: Extract<StageDirection, "out" | "arrive">;
}

export default function HomeAct({ passage, clockRef, markersRef, direction }: HomeActProps) {
  const orbRef = useRef<THREE.Group>(null);
  const orbLightRef = useRef<THREE.PointLight>(null);
  const warmLightRef = useRef<THREE.PointLight>(null);
  const routerLightRef = useRef<THREE.PointLight>(null);
  const poolMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const flashMatRef = useRef<THREE.SpriteMaterial>(null);
  const flashRef = useRef<THREE.Sprite>(null);
  const burst0Ref = useRef<THREE.Mesh>(null);
  const burst1Ref = useRef<THREE.Mesh>(null);
  const burst2Ref = useRef<THREE.Mesh>(null);
  const burst0Mat = useRef<THREE.MeshBasicMaterial>(null);
  const burst1Mat = useRef<THREE.MeshBasicMaterial>(null);
  const burst2Mat = useRef<THREE.MeshBasicMaterial>(null);
  const wifiRefs = useRef<(THREE.Mesh | null)[]>([]);
  const ledRef = useRef<THREE.Mesh>(null);
  const ledRingRef = useRef<THREE.Mesh>(null);

  const style = routeStyle(passage.route);
  const { variation, energy } = style;
  const { seed } = passage.route;
  const isArrival = direction === "arrive";
  const orbColor = isArrival ? WARM_COLOR : style.accent;

  const windowMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffd3a1",
        emissive: "#ff9c50",
        emissiveIntensity: 1.1,
        roughness: 0.45,
        metalness: 0.0,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => windowMaterial.dispose(), [windowMaterial]);

  const orbCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        [
          ROUTER_TOP.clone(),
          new THREE.Vector3(1.7, 0.95, 1.32),
          new THREE.Vector3(2.85, 2.45, 0.55),
          new THREE.Vector3(5.15, 4.35, -2.7),
          new THREE.Vector3(
            10.8 + (variation - 0.5) * 1.8,
            6.3 + (variation - 0.5) * 0.8,
            -8.6,
          ),
        ],
        false,
        "catmullrom",
        0.45,
      ),
    [variation],
  );

  const wireCurve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-0.15, 0.055, 0.55),
          new THREE.Vector3(0.35, 0.055, 0.9),
          new THREE.Vector3(0.9, 0.06, 1.3),
          new THREE.Vector3(1.12, 0.2, 1.42),
          new THREE.Vector3(1.32, 0.27, 1.5),
        ],
        false,
        "catmullrom",
        0.4,
      ),
    [],
  );

  const grid = useMemo(() => {
    const helper = new THREE.GridHelper(
      13,
      26,
      new THREE.Color(mixColor(style.accent, "#1f6266", 0.45)),
      new THREE.Color(mixColor(style.sea, "#113840", 0.45)),
    );
    const mat = helper.material as THREE.LineBasicMaterial;
    mat.transparent = true;
    mat.opacity = 0.22 + energy * 0.06;
    mat.depthWrite = false;
    return helper;
  }, [style.accent, style.sea, energy]);
  useEffect(
    () => () => {
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
    },
    [grid],
  );

  const treeScales = useMemo(() => {
    const rng = mulberry32(19 + (seed % 503));
    return TREES.map(() => 0.78 + rng() * 0.42);
  }, [seed]);

  const litHouses = useMemo(() => {
    const rng = mulberry32(53 + (seed % 601));
    return MINI_HOUSES.map((h) => h.lit || rng() > 0.42);
  }, [seed]);

  useFrame((state) => {
    const clock = clockRef.current;
    const elapsed = clock?.elapsedMs ?? 0;
    const info = getStageAt(passage, elapsed);
    const p = info.progress;
    const time = state.clock.elapsedTime;
    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const fit =
      aspect < 1.25
        ? 1 + (1.25 - aspect) * 0.62 + Math.max(0, 0.8 - aspect) * 1.15
        : 1;

    let warm = 0;
    let orbScale = 1;
    let orbVisible = true;
    let orbGlow = 0;

    if (!isArrival) {
      const camE = easeInOutCubic(p);
      camera.position.set(
        lerp(8.2, 6.45, camE) * fit,
        lerp(5.35, 3.7, camE) * fit,
        lerp(9.6, 7.25, camE) * fit,
      );
      const launch = clamp((p - 0.12) / 0.88);
      const tt = 0.004 + easeInOutCubic(launch) * 0.996;
      orbCurve.getPointAt(clamp(tt, 0.001, 0.999), _curvePos);
      orbRef.current?.position.copy(_curvePos);
      if (launch <= 0.001) {
        orbRef.current?.position.set(
          ROUTER_TOP.x,
          ROUTER_TOP.y + 0.07 + Math.sin(time * 4.2) * 0.025,
          ROUTER_TOP.z,
        );
      }
      orbScale = 0.82 + 0.14 * Math.sin(time * 7.2) + smoothstep(0.0, 0.3, launch) * 0.22;
      orbGlow = smoothstep(0.0, 0.25, launch);
      const pan = easeInOutCubic(launch);
      camera.lookAt(
        lerp(-0.3, 1.3, camE) + pan * 1.5,
        lerp(0.48, 0.82, camE) + pan * 0.48,
        lerp(0.0, 0.4, camE) - pan * 0.5,
      );
      warm = 0.05 + 0.05 * Math.sin(time * 1.3);
    } else {
      const camE = easeInOutCubic(p);
      camera.position.set(
        lerp(9.0, 6.45, camE) * fit,
        lerp(6.0, 3.65, camE) * fit,
        lerp(10.0, 7.2, camE) * fit,
      );
      const travel = clamp(p / 0.6);
      const tt = 1 - easeInOutCubic(travel) * 0.952;
      orbCurve.getPointAt(clamp(tt, 0.001, 0.999), _curvePos);
      orbRef.current?.position.copy(_curvePos);
      if (p > 0.56) {
        const k = smoothstep(0.56, 0.64, p);
        orbRef.current?.position.lerp(ROUTER_TOP, k);
      }
      orbScale = (1 + 0.14 * Math.sin(time * 8.2) + smoothstep(0.58, 0.66, p) * 0.55) *
        (1 - smoothstep(0.65, 0.75, p));
      orbVisible = p < 0.76;
      orbGlow = 1;
      warm = smoothstep(0.57, 0.8, p);
      const focus = smoothstep(0.5, 0.86, p);
      camera.lookAt(
        lerp(-0.25, 0.25, focus),
        lerp(0.72, 0.42, focus),
        lerp(0.12, 0.48, focus),
      );
    }

    const fov = aspect < 1.0 ? 47 : 40;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    const orb = orbRef.current;
    if (orb) {
      orb.visible = orbVisible;
      const s = Math.max(0.001, orbScale);
      orb.scale.setScalar(s);
    }
    if (orbLightRef.current) {
      orbLightRef.current.intensity = orbVisible ? 11 + 8 * orbGlow + warm * 10 : 0;
    }

    // Warm domestic glow.
    windowMaterial.emissiveIntensity = 0.82 + warm * 1.25;
    if (warmLightRef.current) warmLightRef.current.intensity = 24 + warm * 58;
    if (routerLightRef.current) routerLightRef.current.intensity = 9 + warm * 15;
    if (poolMatRef.current) poolMatRef.current.opacity = 0.15 + warm * 0.34;

    // Router LED blink.
    if (ledRef.current) {
      const blink = 0.72 + 0.42 * Math.pow(0.5 + 0.5 * Math.sin(time * 5.8), 2);
      ledRef.current.scale.setScalar(blink + warm * 0.4);
    }
    if (ledRingRef.current?.material) {
      const mat = ledRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.62 + 0.3 * Math.sin(time * 3.2) + warm * 0.25;
    }

    // Wi-Fi rings ripple above the router.
    for (let i = 0; i < 3; i += 1) {
      const mesh = wifiRefs.current[i];
      if (!mesh) continue;
      const phase = (time * 0.62 + i / 3) % 1;
      const s = 0.42 + phase * 1.32;
      mesh.scale.set(s, s, 1);
      const mat = mesh.material as THREE.MeshBasicMaterial | undefined;
      if (!mat) continue;
      const boost = 0.62 + warm * 0.4;
      mat.opacity = Math.pow(1 - phase, 1.2) * boost;
    }

    // Arrival burst rings and flash.
    let flash = 0;
    if (isArrival) {
      const hitAt = 0.615;
      flash = Math.exp(-Math.pow((p - hitAt) / 0.032, 2));
      const rings: [RefObject<THREE.Mesh | null>, RefObject<THREE.MeshBasicMaterial | null>, number][] = [
        [burst0Ref, burst0Mat, 0.0],
        [burst1Ref, burst1Mat, 0.13],
        [burst2Ref, burst2Mat, 0.27],
      ];
      for (const [meshRef, matRef, delay] of rings) {
        const mesh = meshRef.current;
        const mat = matRef.current;
        if (!mesh || !mat) continue;
        const bp = clamp((p - hitAt - delay) / 0.34, 0, 1);
        const on = bp > 0 && bp < 1;
        mesh.visible = on;
        if (on) {
          const s = 0.35 + easeOutCubic(bp) * 4.1;
          mesh.scale.set(s, s, 1);
          mat.opacity = Math.pow(1 - bp, 1.5) * 0.9;
        }
      }
    } else {
      [burst0Ref, burst1Ref, burst2Ref].forEach((r) => {
        if (r.current) r.current.visible = false;
      });
    }
    if (flashMatRef.current) flashMatRef.current.opacity = flash * 0.95;
    if (flashRef.current) {
      const fs = 0.7 + flash * 5.2 + warm * 0.7;
      flashRef.current.scale.set(fs, fs, 1);
    }

    placeMarker(
      markersRef.router.current,
      ROUTER_MARKER,
      camera,
      state.size.width,
      state.size.height,
      true,
    );
  });

  return (
    <>
      <color attach="background" args={[mixColor(style.deep, "#030810", 0.35)]} />
      <SkyDome
        top={mixColor(style.deep, "#02060f", 0.35)}
        horizon={mixColor(style.sky, "#10304a", 0.45)}
        glow={mixColor("#ffab68", style.secondary, 0.18)}
        glowDir={[-0.74, 0.01, -0.68]}
        intensity={0.3 + variation * 0.06}
      />

      {/* Lighting */}
      <ambientLight intensity={0.42} color={mixColor(style.sky, "#7a9ab4", 0.45)} />
      <hemisphereLight args={[mixColor(style.sky, "#2e5068", 0.5), "#030709", 1.0]} />
      <directionalLight position={[-6.5, 9.5, 4.5]} intensity={2.0} color={style.accentSoft} />
      <directionalLight position={[6, 3, 5]} intensity={0.45} color="#ffbf8c" />
      <pointLight
        ref={warmLightRef}
        position={[-1.0, 1.65, 1.85]}
        intensity={26}
        distance={9}
        decay={2}
        color="#ffab63"
      />
      <pointLight
        ref={routerLightRef}
        position={[1.32, 0.95, 2.05]}
        intensity={9}
        distance={5}
        decay={2}
        color={style.accent}
      />

      {/* Diorama base */}
      <mesh position={[0, -0.5, 0]}>
        <cylinderGeometry args={[11.5, 11.8, 0.4, 96]} />
        <meshStandardMaterial color="#03121c" roughness={0.26} metalness={0.68} />
      </mesh>
      {SEA_RINGS.map((r) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position={[0, -0.292, 0]}>
          <ringGeometry args={[r - 0.012, r + 0.012, 120]} />
          <meshBasicMaterial
            color={mixColor(style.accent, "#57d9c8", 0.45)}
            transparent
            opacity={0.12}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
      <mesh position={[0, -0.21, 0]}>
        <cylinderGeometry args={[7.7, 7.94, 0.42, 96]} />
        <meshStandardMaterial color="#091a1f" roughness={0.84} metalness={0.22} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, -0.018, 0]}>
        <torusGeometry args={[7.73, 0.018, 8, 128]} />
        <meshBasicMaterial
          color={style.accent}
          transparent
          opacity={0.52}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Plot grid + contours */}
      <primitive object={grid} position={[0, 0.016, 0]} />
      {GROUND_RINGS.map((r) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position={[0, 0.022, 0]}>
          <ringGeometry args={[r - 0.01, r + 0.01, 110]} />
          <meshBasicMaterial
            color={mixColor(style.accent, "#67e3cf", 0.5)}
            transparent
            opacity={0.17}
            side={THREE.DoubleSide}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Hills */}
      {HILLS.map((hill, i) => (
        <mesh key={i} position={hill.pos} scale={hill.scale} rotation-y={hill.rot}>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#0b232c" roughness={0.92} metalness={0.08} flatShading />
        </mesh>
      ))}

      {/* Distant neighborhood */}
      {MINI_HOUSES.map((h, i) => (
        <group key={i} position={[h.x, 0, h.z]}>
          <mesh position={[0, h.h / 2, 0]}>
            <boxGeometry args={[h.w, h.h, h.d]} />
            <meshStandardMaterial color="#0c1c24" roughness={0.62} metalness={0.28} />
          </mesh>
          <mesh position={[0, h.h + 0.035, 0]}>
            <boxGeometry args={[h.w + 0.14, 0.07, h.d + 0.14]} />
            <meshStandardMaterial color="#17303a" roughness={0.5} metalness={0.35} />
          </mesh>
          <mesh position={[-h.w * 0.14, h.h * 0.46, h.d / 2 + 0.007]}>
            <planeGeometry args={[h.w * 0.32, h.h * 0.24]} />
            <meshBasicMaterial
              color={litHouses[i] ? "#ffd08b" : style.accentSoft}
              transparent
              opacity={litHouses[i] ? 0.82 : 0.4}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Trees */}
      {TREES.map((pos, i) => (
        <group key={i} position={pos} scale={treeScales[i]}>
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.04, 0.065, 0.46, 6]} />
            <meshStandardMaterial color="#0a1b1e" roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.62, 0]}>
            <coneGeometry args={[0.33, 0.62, 7]} />
            <meshStandardMaterial color="#0b282a" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.99, 0]}>
            <coneGeometry args={[0.23, 0.5, 7]} />
            <meshStandardMaterial color="#103538" roughness={0.88} />
          </mesh>
        </group>
      ))}

      {/* Warm light pool on the ground */}
      <mesh rotation-x={-Math.PI / 2} position={[-0.85, 0.028, 0.48]}>
        <planeGeometry args={[7.4, 5.6]} />
        <meshBasicMaterial
          ref={poolMatRef}
          map={getGlowTexture()}
          color="#ff9e5c"
          transparent
          opacity={0.17}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Main house */}
      <group position={[-1.35, 0, -0.35]}>
        {/* lower volume */}
        <mesh position={[0, 0.675, 0]}>
          <boxGeometry args={[2.7, 1.35, 2.0]} />
          <meshStandardMaterial color="#0c1c23" roughness={0.52} metalness={0.36} />
        </mesh>
        {/* garage / side volume */}
        <mesh position={[1.75, 0.41, -0.15]}>
          <boxGeometry args={[0.9, 0.82, 1.4]} />
          <meshStandardMaterial color="#0e2028" roughness={0.55} metalness={0.32} />
        </mesh>
        {/* upper cantilever */}
        <mesh position={[-0.55, 1.62, -0.12]}>
          <boxGeometry args={[2.0, 0.92, 1.8]} />
          <meshStandardMaterial color="#12262e" roughness={0.46} metalness={0.4} />
        </mesh>
        {/* roof slab */}
        <mesh position={[0.15, 2.17, -0.02]}>
          <boxGeometry args={[3.6, 0.12, 2.38]} />
          <meshStandardMaterial color="#1d343c" roughness={0.36} metalness={0.52} />
        </mesh>
        {/* roof under-glow */}
        <mesh position={[0.15, 2.105, 1.175]}>
          <boxGeometry args={[3.3, 0.018, 0.018]} />
          <meshBasicMaterial color="#ffc280" transparent opacity={0.55} toneMapped={false} />
        </mesh>
        {/* design fin on the left */}
        <mesh position={[-1.36, 1.55, -0.1]}>
          <boxGeometry args={[0.14, 1.45, 1.92]} />
          <meshStandardMaterial color="#18323b" roughness={0.45} metalness={0.48} />
        </mesh>
        <mesh position={[-1.36, 2.31, -0.1]}>
          <boxGeometry args={[0.16, 0.06, 1.98]} />
          <meshBasicMaterial color={style.accentSoft} transparent opacity={0.35} toneMapped={false} />
        </mesh>

        {/* lower window */}
        <mesh position={[0.22, 0.73, 1.008]}>
          <planeGeometry args={[1.72, 0.86]} />
          <primitive object={windowMaterial} attach="material" />
        </mesh>
        {[-0.38, 0.02, 0.42, 0.82].map((x) => (
          <mesh key={`lm-${x}`} position={[x, 0.73, 1.028]}>
            <boxGeometry args={[0.045, 0.88, 0.035]} />
            <meshStandardMaterial color="#091419" roughness={0.6} metalness={0.4} />
          </mesh>
        ))}
        {/* upper window */}
        <mesh position={[-0.52, 1.63, 0.788]}>
          <planeGeometry args={[1.45, 0.62]} />
          <primitive object={windowMaterial} attach="material" />
        </mesh>
        {[-1.04, -0.69, -0.34, 0.01].map((x) => (
          <mesh key={`um-${x}`} position={[x, 1.63, 0.805]}>
            <boxGeometry args={[0.042, 0.64, 0.035]} />
            <meshStandardMaterial color="#091419" roughness={0.6} metalness={0.4} />
          </mesh>
        ))}
        {/* entry sidelight */}
        <mesh position={[-0.98, 0.62, 1.01]}>
          <boxGeometry args={[0.16, 0.92, 0.03]} />
          <primitive object={windowMaterial} attach="material" />
        </mesh>
        {/* side window */}
        <mesh position={[1.356, 0.8, 0.3]} rotation-y={Math.PI / 2}>
          <planeGeometry args={[0.56, 0.72]} />
          <primitive object={windowMaterial} attach="material" />
        </mesh>
        {/* little roof mast */}
        <mesh position={[1.15, 2.52, -0.55]}>
          <boxGeometry args={[0.028, 0.62, 0.028]} />
          <meshStandardMaterial color="#27414a" roughness={0.5} metalness={0.6} />
        </mesh>
      </group>

      {/* Router plinth + router */}
      <mesh position={[ROUTER.x, 0.085, ROUTER.z]}>
        <boxGeometry args={[1.72, 0.17, 1.18]} />
        <meshStandardMaterial color="#0b1b22" roughness={0.48} metalness={0.5} />
      </mesh>
      <mesh position={[ROUTER.x, 0.175, ROUTER.z]}>
        <boxGeometry args={[1.76, 0.014, 1.22]} />
        <meshBasicMaterial color={style.accent} transparent opacity={0.25} toneMapped={false} />
      </mesh>
      <group position={ROUTER}>
        {/* body */}
        <mesh position={[0, 0.08, 0]}>
          <cylinderGeometry args={[0.46, 0.5, 0.15, 48]} />
          <meshStandardMaterial color="#0b1419" roughness={0.3} metalness={0.72} />
        </mesh>
        <mesh position={[0, 0.158, 0]}>
          <cylinderGeometry args={[0.385, 0.4, 0.022, 48]} />
          <meshStandardMaterial color="#14262e" roughness={0.35} metalness={0.6} />
        </mesh>
        {/* glowing top ring */}
        <mesh rotation-x={Math.PI / 2} position={[0, 0.174, 0]}>
          <torusGeometry args={[0.275, 0.017, 8, 56]} />
          <meshBasicMaterial
            ref={ledRingRef}
            color={style.accent}
            transparent
            opacity={0.75}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
        {/* status LED */}
        <mesh ref={ledRef} position={[0.3, 0.118, 0.395]}>
          <sphereGeometry args={[0.022, 10, 10]} />
          <meshBasicMaterial color="#eafff8" toneMapped={false} />
        </mesh>
        <mesh position={[0.22, 0.118, 0.43]}>
          <sphereGeometry args={[0.016, 10, 10]} />
          <meshBasicMaterial color="#ffb36b" toneMapped={false} />
        </mesh>
        {/* antennas */}
        {[
          [-0.32, -0.31, -0.24, 0.2],
          [0.32, -0.31, -0.24, -0.2],
          [-0.32, 0.31, 0.24, 0.2],
          [0.32, 0.31, 0.24, -0.2],
        ].map(([x, z, rx, rz], i) => (
          <mesh key={i} position={[x, 0.3, z]} rotation={[rx, 0, rz]}>
            <boxGeometry args={[0.036, 0.42, 0.036]} />
            <meshStandardMaterial color="#0d171c" roughness={0.4} metalness={0.55} />
          </mesh>
        ))}
        {/* Wi-Fi arcs over the router */}
        {[0, 1, 2].map((i) => (
          <mesh
            key={i}
            ref={(el) => {
              wifiRefs.current[i] = el;
            }}
            position={[0, 0.36, -0.05]}
            rotation-z={WIFI_ROT}
          >
            <torusGeometry args={[0.55, 0.013, 6, 44, WIFI_ARC]} />
            <meshBasicMaterial
              color={style.accent}
              transparent
              opacity={0.5}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>

      {/* Wire from house to router */}
      <FlowTube curve={wireCurve} color={style.accent} radius={0.022} opacity={0.9} pulses={3} speed={2.2} base={0.2} segments={48} />

      {/* Orb + its light */}
      <group ref={orbRef} position={ROUTER_TOP}>
        <PacketOrb color={orbColor} size={1.15} glow={1.25} />
        <pointLight
          ref={orbLightRef}
          color={orbColor}
          intensity={14}
          distance={6.5}
          decay={2}
        />
      </group>

      {/* Arrival flash */}
      <sprite ref={flashRef} position={ROUTER_TOP} scale={[0.7, 0.7, 1]} renderOrder={8}>
        <spriteMaterial
          ref={flashMatRef}
          map={getGlowTexture()}
          color="#ffd9a6"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>

      {/* Arrival burst rings */}
      {[
        [burst0Ref, burst0Mat, "#ffd08f"],
        [burst1Ref, burst1Mat, "#ffb36b"],
        [burst2Ref, burst2Mat, style.accent],
      ].map(([meshRef, matRef, color], i) => (
        <mesh
          key={i}
          ref={meshRef as RefObject<THREE.Mesh | null>}
          rotation-x={Math.PI / 2}
          position={[ROUTER.x, 0.33 + i * 0.02, ROUTER.z]}
          visible={false}
          renderOrder={7}
        >
          <torusGeometry args={[0.44, 0.016, 8, 64]} />
          <meshBasicMaterial
            ref={matRef as RefObject<THREE.MeshBasicMaterial | null>}
            color={color as string}
            transparent
            opacity={0.8}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </>
  );
}
