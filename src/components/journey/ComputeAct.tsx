"use client";

import { useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getStageAt, routeStyle } from "@/lib/passage";
import { clamp, easeInOutCubic, lerp, smoothstep } from "@/lib/geo";
import type { Passage } from "@/lib/types";
import type { ActProps, SceneClock } from "./types";
import PacketOrb from "./PacketOrb";
import SkyDome from "./SkyDome";
import PromptMotifs from "./PromptMotifs";
import { getGlowTexture, mulberry32 } from "./utils";

/** Where the exterior push-in cuts to the GPU hall. Must match the overlay flash. */
export const COMPUTE_CUT = 0.36;

function mixColor(a: string, b: string, t: number): string {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
}

/* ================================================================== */
/* Shaders                                                             */
/* ================================================================== */

const STEAM_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aSpread;
  attribute float aSize;
  varying float vAlpha;
  void main() {
    float age = fract(aPhase + uTime * aSpeed * 0.068);
    vec3 p = position;
    p.y += age * 5.7;
    p.x += aSpread * age * 2.5 + sin(uTime * 0.42 + aPhase * 21.0 + age * 4.5) * 0.32 * age;
    p.z += cos(uTime * 0.36 + aPhase * 15.0 + age * 3.0) * 0.28 * age;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(
      (34.0 + age * 88.0) * aSize * uPixelRatio * (19.0 / max(6.0, -mv.z)),
      5.0,
      132.0
    );
    vAlpha = smoothstep(0.0, 0.12, age) * pow(1.0 - age, 1.35);
  }
`;

const STEAM_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uSteam;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float soft = smoothstep(0.5, 0.02, d);
    float a = soft * soft * vAlpha * (0.11 + 0.17 * uSteam);
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor, a);
    #include <colorspace_fragment>
  }
`;

const LED_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uCompute;
  uniform float uFocal;
  uniform float uEnergy;
  attribute float aSeed;
  attribute float aDepth;
  varying float vLit;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float start = aDepth * 0.24 + aSeed * 0.16;
    float ramp = smoothstep(start, start + 0.22, uCompute * (0.86 + 0.14 * uEnergy));
    float blink = 0.64 + 0.36 * sin(uTime * (2.0 + aSeed * 5.0) + aSeed * 39.0);
    float spike = step(0.91 - 0.05 * uEnergy, fract(aSeed * 13.7 + floor(uTime * (1.4 + aSeed * 2.0)) * 0.37));
    vLit = ramp * clamp(blink + spike * 0.55, 0.12, 1.35);
    vSeed = aSeed;
    vDepth = aDepth;
    gl_PointSize = clamp((0.008 + 0.0058 * vLit) * uFocal / max(0.8, -mv.z), 1.3, 10.5);
  }
`;

const LED_FRAG = /* glsl */ `
  uniform vec3 uAccent;
  uniform vec3 uWarm;
  uniform float uCompute;
  varying float vLit;
  varying float vSeed;
  varying float vDepth;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float core = smoothstep(0.42, 0.1, d);
    float halo = smoothstep(0.5, 0.0, d) * 0.4;
    vec3 col = mix(uAccent, uWarm, smoothstep(0.48, 0.98, vSeed * 0.5 + uCompute * 0.62));
    col = mix(col, vec3(1.0, 0.96, 0.9), core * 0.16);
    float alpha = (core * 1.2 + halo * 0.8) * clamp(vLit, 0.0, 1.25) * (1.0 - vDepth * 0.22);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col * (0.62 + core * 1.35), alpha);
    #include <colorspace_fragment>
  }
`;

const PANEL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PANEL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uLevel;
  uniform vec3 uAccent;
  uniform vec3 uWarm;
  varying vec2 vUv;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  void main() {
    // Seven tall illuminated blades with fine horizontal fins, filling from the bottom.
    float cols = 7.0;
    float gx = vUv.x * cols;
    float cx = floor(gx);
    float fx = fract(gx);
    float blade = smoothstep(0.16, 0.25, fx) * smoothstep(0.84, 0.75, fx);
    float colSeed = hash(vec2(cx, 3.7));
    float colWave = 0.84 + 0.16 * sin(uTime * 1.5 + cx * 0.9);
    float reach = uLevel * (0.9 + colSeed * 0.34) * colWave;
    float d = vUv.y - reach;
    float lit = smoothstep(0.035, -0.06, d);
    float edge = exp(-pow(d * 26.0, 2.0));
    float fine = fract(vUv.y * 46.0 + cx * 0.17);
    float vent = smoothstep(0.16, 0.3, fine) * smoothstep(0.86, 0.7, fine);
    float pulse = 0.76 + 0.24 * sin(uTime * 3.6 + vUv.y * 22.0 - cx * 1.6);
    float perBlade = 0.5 + 0.5 * hash(vec2(cx, 9.1));
    vec3 base = mix(uAccent, uWarm, smoothstep(0.04, 0.96, vUv.y * 0.82 + colSeed * 0.18));
    vec3 col = base * blade * (0.06 + lit * vent * (0.55 + 0.7 * pulse) * (0.75 + perBlade * 0.6) * 1.55);
    col += vec3(1.0, 0.94, 0.85) * blade * edge * (0.85 + perBlade * 0.5);
    float alpha = 0.035 + blade * (0.13 + lit * (0.18 + vent * 0.42) + edge * 0.5);
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

const TUBE_BUBBLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uCompute;
  uniform float uFocal;
  attribute float aSpeed;
  attribute float aSeed;
  varying float vSeed;
  void main() {
    float travel = mod(position.y + uTime * (0.3 + uCompute * 1.5) * (0.5 + aSpeed * 0.75), 3.1);
    vec3 p = vec3(
      position.x + sin(uTime * 2.4 + aSeed * 21.0 + travel * 3.4) * 0.05,
      0.22 + travel,
      position.z + cos(uTime * 2.0 + aSeed * 15.0 + travel * 2.8) * 0.05
    );
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp((0.026 + aSeed * 0.038) * uFocal / max(0.8, -mv.z), 1.6, 26.0);
    vSeed = aSeed;
  }
`;

const TUBE_BUBBLE_FRAG = /* glsl */ `
  uniform vec3 uAccent;
  uniform vec3 uWarm;
  uniform float uCompute;
  varying float vSeed;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float core = smoothstep(0.44, 0.1, d);
    float halo = smoothstep(0.5, 0.0, d) * 0.34;
    vec3 col = mix(uAccent, uWarm, uCompute * (0.5 + vSeed * 0.5));
    col = mix(col, vec3(1.0), core * 0.7);
    float alpha = (core + halo) * (0.5 + 0.5 * uCompute);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

const HEAT_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uCompute;
  uniform float uFocal;
  attribute float aSpeed;
  attribute float aSeed;
  attribute float aSpread;
  varying float vAge;
  void main() {
    float age = fract(position.y + uTime * (0.045 + uCompute * 0.08) * aSpeed);
    vec3 p = vec3(
      position.x + aSpread * age * 1.9 + sin(uTime * 0.7 + aSeed * 24.0 + age * 5.0) * 0.28 * age,
      2.66 + age * 3.9,
      position.z + cos(uTime * 0.52 + aSeed * 17.0) * 0.3 * age
    );
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp((0.045 + age * 0.13) * uFocal / max(0.8, -mv.z), 1.5, 96.0);
    vAge = age;
  }
`;

const HEAT_FRAG = /* glsl */ `
  uniform float uHeat;
  varying float vAge;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    float soft = smoothstep(0.5, 0.04, d);
    float a = soft * smoothstep(0.0, 0.14, vAge) * (1.0 - vAge) * uHeat * 0.5;
    if (a < 0.006) discard;
    vec3 col = mix(vec3(0.72, 0.9, 1.0), vec3(1.0, 0.7, 0.48), smoothstep(0.08, 0.82, vAge));
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;

/* ================================================================== */
/* Exterior campus                                                     */
/* ================================================================== */

function ExteriorCampus({ passage, clockRef }: { passage: Passage; clockRef: RefObject<SceneClock> }) {
  const style = routeStyle(passage.route);
  const accent = style.accent;
  const { energy, variation } = style;
  const portalMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const bandMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const portalLightRef = useRef<THREE.PointLight>(null);
  const beaconMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const steamGeo = useMemo(() => {
    const rng = mulberry32(555);
    const count = 150;
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const speed = new Float32Array(count);
    const spread = new Float32Array(count);
    const size = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const cluster = i % 2;
      const cx = cluster === 0 ? 3.72 : 5.28;
      const cz = cluster === 0 ? -5.2 : -5.02;
      pos[i * 3] = cx + (rng() - 0.5) * 1.0;
      pos[i * 3 + 1] = 4.55 + rng() * 0.25;
      pos[i * 3 + 2] = cz + (rng() - 0.5) * 0.7;
      phase[i] = rng();
      speed[i] = 0.62 + rng() * 0.75;
      spread[i] = rng() * 2 - 1;
      size[i] = 0.7 + rng() * 0.7;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
    geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
    geo.setAttribute("aSpread", new THREE.BufferAttribute(spread, 1));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(4.5, 7, -5), 12);
    return geo;
  }, []);
  const steamMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: 1 },
          uSteam: { value: 0.5 },
          uColor: { value: new THREE.Color("#d4e9f1") },
        },
        vertexShader: STEAM_VERT,
        fragmentShader: STEAM_FRAG,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => {
    return () => {
      steamGeo.dispose();
      steamMat.dispose();
    };
  }, [steamGeo, steamMat]);

  const drain = useMemo(() => {
    const rng = mulberry32(88);
    return Array.from({ length: 34 }, () => ({
      x: -11 + rng() * 22,
      z: 0.5 + rng() * 14,
      w: 0.6 + rng() * 2.8,
      d: 0.02 + rng() * 0.035,
      o: 0.05 + rng() * 0.12,
      warm: rng() > 0.56,
    }));
  }, []);

  useFrame((state) => {
    const elapsed = clockRef.current?.elapsedMs ?? 0;
    const p = getStageAt(passage, elapsed).progress;
    const ep = clamp(p / COMPUTE_CUT);
    const time = state.clock.elapsedTime;
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.0);
    steamMat.uniforms.uTime.value = time;
    steamMat.uniforms.uPixelRatio.value = Math.min(1.6, state.gl.getPixelRatio());
    steamMat.uniforms.uSteam.value = (0.4 + ep * 0.56) * (0.82 + 0.2 * energy);
    if (portalMatRef.current) {
      portalMatRef.current.opacity = 0.6 + 0.08 * pulse + ep * 0.14;
      portalMatRef.current.color.set("#ffd7a4");
    }
    if (bandMatRef.current) bandMatRef.current.opacity = 0.62 + 0.18 * Math.sin(time * 1.3);
    if (portalLightRef.current) portalLightRef.current.intensity = 42 + ep * 38 + pulse * 8;
    if (beaconMatRef.current) beaconMatRef.current.opacity = 0.35 + 0.65 * pulse;
  });

  const finsX = [-5.1, -4.0, -2.9, -1.8, 1.8, 2.9, 4.0, 5.1];

  return (
    <group>
      <SkyDome
        top={mixColor(style.deep, "#020711", 0.35)}
        horizon={mixColor(style.sky, "#14395a", 0.4)}
        glow={mixColor("#ffb160", style.secondary, 0.22)}
        glowDir={[-0.66 + (variation - 0.5) * 0.08, 0.012, -0.75]}
        intensity={0.54 + (energy - 0.9) * 0.2}
        radius={82}
      />

      {/* Lighting */}
      <ambientLight intensity={0.34} color={mixColor(style.sky, "#7394b4", 0.5)} />
      <hemisphereLight args={[mixColor(style.sky, "#355a78", 0.45), "#03070b", 0.85]} />
      <directionalLight position={[-9, 13, 7]} intensity={1.75} color="#93b9e2" />
      <directionalLight position={[8, 5, 10]} intensity={0.35} color="#ffb583" />
      <pointLight
        ref={portalLightRef}
        position={[0, 1.9, 4.2]}
        intensity={48}
        distance={15}
        decay={2}
        color={accent}
      />
      <pointLight position={[4.6, 3.4, -3.2]} intensity={36} distance={15} decay={2} color="#ff9a5e" />
      <pointLight position={[-7.8, 2.3, 1.2]} intensity={20} distance={11} decay={2} color={accent} />

      {/* Wet ground */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 3]}>
        <planeGeometry args={[130, 130]} />
        <meshStandardMaterial color="#050f16" roughness={0.25} metalness={0.8} />
      </mesh>
      {/* Light pooling on the wet apron */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.012, 4.6]}>
        <planeGeometry args={[9, 9]} />
        <meshBasicMaterial
          map={getGlowTexture()}
          color={accent}
          transparent
          opacity={0.2}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.014, 5.5]}>
        <planeGeometry args={[3.2, 8.5]} />
        <meshBasicMaterial
          map={getGlowTexture()}
          color="#ffe1b8"
          transparent
          opacity={0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {/* Puddle glints */}
      {drain.map((p, i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[p.x, 0.02, p.z]}>
          <planeGeometry args={[p.w, p.d * 30]} />
          <meshBasicMaterial
            color={p.warm ? "#ffbf8f" : accent}
            transparent
            opacity={p.o * 0.5}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}

      {/* Runway guide lights */}
      {[-4.1, 4.1].map((x) =>
        [4.4, 6.2, 8.0, 9.8].map((z) => (
          <mesh key={`${x}-${z}`} position={[x, 0.035, z]}>
            <boxGeometry args={[0.055, 0.025, 0.65]} />
            <meshBasicMaterial color={accent} transparent opacity={0.3} toneMapped={false} />
          </mesh>
        )),
      )}

      {/* Distant ridgeline */}
      <mesh position={[-23, 2.1, -32]} scale={[16, 4.2, 8]} rotation-y={0.4}>
        <coneGeometry args={[1, 1, 6]} />
        <meshStandardMaterial color="#081a28" roughness={1} flatShading />
      </mesh>
      <mesh position={[-7, 2.7, -35]} scale={[19, 5.4, 8.5]} rotation-y={1.1}>
        <coneGeometry args={[1, 1, 7]} />
        <meshStandardMaterial color="#071724" roughness={1} flatShading />
      </mesh>
      <mesh position={[10, 2.3, -33]} scale={[16, 4.6, 8]} rotation-y={0.8}>
        <coneGeometry args={[1, 1, 6]} />
        <meshStandardMaterial color="#081a28" roughness={1} flatShading />
      </mesh>
      <mesh position={[25, 1.9, -30]} scale={[13, 3.8, 7]} rotation-y={0.2}>
        <coneGeometry args={[1, 1, 6]} />
        <meshStandardMaterial color="#091c2a" roughness={1} flatShading />
      </mesh>

      {/* Main hall */}
      <mesh position={[0, 1.35, -0.6]}>
        <boxGeometry args={[12, 2.7, 5.6]} />
        <meshStandardMaterial color="#102733" roughness={0.48} metalness={0.42} />
      </mesh>
      <mesh position={[0, 2.78, -0.6]}>
        <boxGeometry args={[12.6, 0.16, 6.2]} />
        <meshStandardMaterial color="#1c3d4b" roughness={0.42} metalness={0.45} />
      </mesh>
      {/* Rooftop plant */}
      <mesh position={[-3.9, 2.98, -1.6]}>
        <boxGeometry args={[2.3, 0.34, 1.3]} />
        <meshStandardMaterial color="#0c1c24" roughness={0.45} metalness={0.55} />
      </mesh>
      <mesh position={[3.6, 2.96, -1.4]}>
        <boxGeometry args={[2.0, 0.3, 1.2]} />
        <meshStandardMaterial color="#0c1c24" roughness={0.45} metalness={0.55} />
      </mesh>
      <mesh position={[-3.9, 3.17, -1.6]}>
        <boxGeometry args={[2.05, 0.025, 1.05]} />
        <meshBasicMaterial color={accent} transparent opacity={0.6} toneMapped={false} />
      </mesh>
      {/* Roof light strips */}
      {[-4.3, -2.2, -0.2, 1.8].map((z) => (
        <mesh key={z} position={[0, 2.875, z]}>
          <boxGeometry args={[11.5, 0.045, 0.07]} />
          <meshBasicMaterial color={accent} toneMapped={false} />
        </mesh>
      ))}
      {/* Roof accent bars */}
      {[-5.2, 5.2].map((x) => (
        <mesh key={x} position={[x, 2.88, -0.6]}>
          <boxGeometry args={[0.06, 0.05, 5.6]} />
          <meshBasicMaterial color="#d6fff5" transparent opacity={0.55} toneMapped={false} />
        </mesh>
      ))}

      {/* Front glass band + fins */}
      <mesh position={[0, 1.58, 2.212]}>
        <planeGeometry args={[10.4, 0.38]} />
        <meshBasicMaterial
          ref={bandMatRef}
          color={style.accentSoft}
          transparent
          opacity={0.78}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, 2.18, 2.212]}>
        <boxGeometry args={[10.4, 0.055, 0.03]} />
        <meshBasicMaterial color="#ffd39c" transparent opacity={0.8} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.72, 2.212]}>
        <planeGeometry args={[10.4, 0.2]} />
        <meshBasicMaterial color={accent} transparent opacity={0.2} toneMapped={false} />
      </mesh>
      {finsX.map((x) => (
        <mesh key={x} position={[x, 1.46, 2.275]}>
          <boxGeometry args={[0.1, 2.16, 0.2]} />
          <meshStandardMaterial color="#142a33" roughness={0.36} metalness={0.58} />
        </mesh>
      ))}

      {/* Glowing entrance */}
      <mesh position={[0, 1.13, 2.235]}>
        <boxGeometry args={[2.75, 2.25, 0.12]} />
        <meshStandardMaterial color="#061014" roughness={0.3} metalness={0.65} />
      </mesh>
      <mesh position={[0, 1.05, 2.305]}>
        <planeGeometry args={[2.02, 1.82]} />
        <meshBasicMaterial
          ref={portalMatRef}
          color="#ffd7a4"
          transparent
          opacity={0.68}
          toneMapped={false}
        />
      </mesh>
      {[-0.52, 0, 0.52].map((x) => (
        <mesh key={`mullion-${x}`} position={[x, 1.05, 2.332]}>
          <boxGeometry args={[0.05, 1.82, 0.03]} />
          <meshBasicMaterial color="#0b171c" toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[0, 1.32, 2.332]}>
        <boxGeometry args={[2.02, 0.055, 0.03]} />
        <meshBasicMaterial color="#0b171c" toneMapped={false} />
      </mesh>
      <sprite position={[0, 1.2, 2.55]} scale={[5.6, 4.2, 1]} renderOrder={1}>
        <spriteMaterial
          map={getGlowTexture()}
          color="#ffcf9a"
          transparent
          opacity={0.2}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>
      {[-1.28, 1.28].map((x) => (
        <mesh key={x} position={[x, 1.12, 2.31]}>
          <boxGeometry args={[0.14, 2.28, 0.28]} />
          <meshStandardMaterial color="#18313a" roughness={0.32} metalness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 2.28, 2.31]}>
        <boxGeometry args={[2.72, 0.14, 0.28]} />
        <meshStandardMaterial color="#18313a" roughness={0.32} metalness={0.6} />
      </mesh>

      {/* Left wing */}
      <mesh position={[-7.7, 0.93, -1.5]}>
        <boxGeometry args={[5.2, 1.86, 4.2]} />
        <meshStandardMaterial color="#0f2531" roughness={0.48} metalness={0.42} />
      </mesh>
      <mesh position={[-7.7, 1.9, -1.5]}>
        <boxGeometry args={[5.5, 0.14, 4.5]} />
        <meshStandardMaterial color="#1a3947" roughness={0.42} metalness={0.46} />
      </mesh>
      <mesh position={[-7.7, 1.985, -1.1]}>
        <boxGeometry args={[4.6, 0.04, 0.065]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
      <mesh position={[-7.7, 1.05, 0.616]}>
        <planeGeometry args={[3.6, 0.16]} />
        <meshBasicMaterial color={mixColor(style.accent, "#8fe9db", 0.4)} transparent opacity={0.55} toneMapped={false} />
      </mesh>
      <mesh position={[-7.1, 0.52, 0.62]}>
        <planeGeometry args={[0.85, 0.56]} />
        <meshBasicMaterial color="#ffd19a" transparent opacity={0.55} toneMapped={false} />
      </mesh>

      {/* Right wing */}
      <mesh position={[7.45, 1.02, -1.7]}>
        <boxGeometry args={[4.5, 2.04, 4.0]} />
        <meshStandardMaterial color="#0f2531" roughness={0.48} metalness={0.42} />
      </mesh>
      <mesh position={[7.45, 2.08, -1.7]}>
        <boxGeometry args={[4.8, 0.14, 4.3]} />
        <meshStandardMaterial color="#1a3947" roughness={0.42} metalness={0.46} />
      </mesh>
      <mesh position={[7.45, 2.165, -1.3]}>
        <boxGeometry args={[3.9, 0.04, 0.065]} />
        <meshBasicMaterial color="#ffb36b" toneMapped={false} />
      </mesh>
      <mesh position={[7.45, 1.2, 0.316]}>
        <planeGeometry args={[3.0, 0.16]} />
        <meshBasicMaterial color="#ffd39d" transparent opacity={0.55} toneMapped={false} />
      </mesh>
      <mesh position={[7.45, 1.2, 0.32]}>
        <planeGeometry args={[0.02, 0.22]} />
        <meshBasicMaterial color="#081419" toneMapped={false} />
      </mesh>

      {/* Cooling towers */}
      <group>
        <mesh position={[3.72, 2.28, -5.2]}>
          <cylinderGeometry args={[0.84, 1.18, 4.4, 28]} />
          <meshStandardMaterial color="#12303d" roughness={0.5} metalness={0.44} />
        </mesh>
        <mesh position={[3.72, 4.5, -5.2]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.86, 0.04, 8, 32]} />
          <meshBasicMaterial color={accent} transparent opacity={0.8} toneMapped={false} />
        </mesh>
        <mesh position={[5.28, 2.28, -5.02]}>
          <cylinderGeometry args={[0.82, 1.14, 4.4, 28]} />
          <meshStandardMaterial color="#12303d" roughness={0.5} metalness={0.44} />
        </mesh>
        <mesh position={[5.28, 4.5, -5.02]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.84, 0.04, 8, 32]} />
          <meshBasicMaterial color={accent} transparent opacity={0.8} toneMapped={false} />
        </mesh>
        {[3.72, 5.28].map((x, i) => (
          <mesh key={i} position={[x, 3.45, -5.1 - i * 0.08]}>
            <cylinderGeometry args={[0.9, 0.98, 0.1, 28]} />
            <meshStandardMaterial color="#152d36" roughness={0.35} metalness={0.62} />
          </mesh>
        ))}
        {/* stack */}
        <mesh position={[1.85, 3.1, -5.5]}>
          <cylinderGeometry args={[0.28, 0.36, 6.2, 18]} />
          <meshStandardMaterial color="#0c1d25" roughness={0.48} metalness={0.52} />
        </mesh>
        <mesh position={[1.85, 6.25, -5.5]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.3, 0.035, 8, 28]} />
          <meshBasicMaterial color="#ffb36b" transparent opacity={0.8} toneMapped={false} />
        </mesh>
      </group>

      {/* Red aviation beacon on the roof */}
      <mesh position={[-5.8, 3.25, -2.9]}>
        <cylinderGeometry args={[0.02, 0.02, 0.75, 6]} />
        <meshStandardMaterial color="#223a42" roughness={0.5} metalness={0.6} />
      </mesh>
      <mesh position={[-5.8, 3.66, -2.9]}>
        <sphereGeometry args={[0.055, 12, 12]} />
        <meshBasicMaterial ref={beaconMatRef} color="#ff7a5a" transparent opacity={0.8} toneMapped={false} />
      </mesh>
      <sprite position={[-5.8, 3.66, -2.9]} scale={[0.55, 0.55, 1]}>
        <spriteMaterial
          map={getGlowTexture()}
          color="#ff7a5a"
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* Steam */}
      <points geometry={steamGeo} material={steamMat} frustumCulled={false} />
    </group>
  );
}

/* ================================================================== */
/* GPU hall                                                            */
/* ================================================================== */

const INNER_ROWS = [4.25, 3.1, 1.95, 0.8, -0.35, -1.5];
const OUTER_ROWS = [4.8, 3.65, 2.5, 1.35, 0.2, -0.95, -2.1];
const RACK_W = 0.96;
const RACK_H = 2.86;
const RACK_D = 1.04;
/** Cabinets turn slightly toward the aisle viewer so their lit faces read clearly. */
const RACK_ANGLE = 0.3;
const RACK_CENTER_Y = RACK_H / 2 + 0.02;
const TUBE_POSITIONS: [number, number][] = [
  [-1.16, -3.08],
  [1.16, -3.08],
];

interface RackSpec {
  x: number;
  z: number;
  side: number;
  col: number;
}

function buildRacks(): RackSpec[] {
  const list: RackSpec[] = [];
  for (const side of [-1, 1]) {
    INNER_ROWS.forEach((z) => {
      list.push({ x: side * 1.55, z, side, col: 0 });
    });
    OUTER_ROWS.forEach((z) => {
      list.push({ x: side * 3.0, z, side, col: 1 });
    });
  }
  return list;
}

const _accent = new THREE.Color();
const _warm = new THREE.Color();

function InteriorHall({ passage, clockRef }: { passage: Passage; clockRef: RefObject<SceneClock> }) {
  const style = routeStyle(passage.route);
  const accent = style.accent;
  const { energy, motif, variation, secondary, accentSoft } = style;
  const routeSeed = passage.route.seed;

  const rackGeo = useMemo(() => new THREE.BoxGeometry(RACK_W, RACK_H, RACK_D), []);
  const ventGeo = useMemo(() => new THREE.BoxGeometry(0.016, 0.012, 0.76), []);
  const ventMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [accent],
  );
  const rackMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#1f4555",
        roughness: 0.62,
        metalness: 0.2,
        emissive: "#123847",
        emissiveIntensity: 1.15,
      }),
    [],
  );
  const heroGeo = useMemo(() => new THREE.BoxGeometry(1.92, 3.05, 1.06), []);
  const heroMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#061015",
        roughness: 0.24,
        metalness: 0.84,
      }),
    [],
  );
  const tubeGeo = useMemo(() => new THREE.CylinderGeometry(0.15, 0.15, 3.3, 24, 1, true), []);
  const tubeGlowGeo = useMemo(() => new THREE.CylinderGeometry(0.25, 0.25, 3.36, 24, 1, true), []);
  const coreGeo = useMemo(() => new THREE.CylinderGeometry(0.058, 0.058, 3.26, 12), []);
  const collarGeo = useMemo(() => new THREE.CylinderGeometry(0.185, 0.185, 0.13, 20), []);
  const glassMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#c9f4ec",
        transparent: true,
        opacity: 0.2,
        roughness: 0.06,
        metalness: 0.12,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [],
  );
  const glassGlowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [accent],
  );
  const coreMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [accent],
  );
  const collarMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#1a343e",
        roughness: 0.32,
        metalness: 0.72,
      }),
    [],
  );
  const edgeMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [accent],
  );
  const stripMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.7,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [accent],
  );
  const ringMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [accent],
  );
  const haloMatRef = useRef<THREE.SpriteMaterial>(null);

  const racks = useMemo(() => buildRacks(), []);
  const ventRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = ventRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    let i = 0;
    for (const rack of racks) {
      const theta = rack.side * RACK_ANGLE;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      const lx = rack.side * (-(RACK_W / 2 + 0.011));
      for (let r = 0; r < 12; r += 1) {
        const y = 0.335 + r * 0.202;
        dummy.position.set(rack.x + lx * cosT, y, rack.z - lx * sinT);
        dummy.rotation.set(0, theta, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        i += 1;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [racks]);

  /* LED points */
  const ledGeo = useMemo(() => {
    const rng = mulberry32(733 + (routeSeed % 991));
    const perRack = { cols: 5, rows: 12 };
    const count = racks.length * perRack.cols * perRack.rows;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const depth = new Float32Array(count);
    let i = 0;
    for (const rack of racks) {
      const theta = rack.side * RACK_ANGLE;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      // Local offset from the cabinet centre to its aisle-facing front, just proud of the face.
      const lx = rack.side * (-(RACK_W / 2 + 0.022));
      for (let c = 0; c < perRack.cols; c += 1) {
        for (let r = 0; r < perRack.rows; r += 1) {
          const lz = (c - 2) * 0.145 + (rng() - 0.5) * 0.018;
          const y = 0.38 + r * 0.202 + (rng() - 0.5) * 0.014;
          const wx = rack.x + lx * cosT + lz * sinT;
          const wz = rack.z - lx * sinT + lz * cosT;
          pos[i * 3] = wx;
          pos[i * 3 + 1] = y;
          pos[i * 3 + 2] = wz;
          seed[i] = rng();
          const depthNorm = clamp((4.9 - rack.z) / 9.5, 0, 1);
          depth[i] = clamp(depthNorm + (rng() - 0.5) * 0.08, 0, 1);
          i += 1;
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    geo.setAttribute("aDepth", new THREE.BufferAttribute(depth, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 14);
    return geo;
  }, [racks, routeSeed]);

  const ledMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uCompute: { value: 0.05 },
          uFocal: { value: 1200 },
          uEnergy: { value: energy },
          uAccent: { value: new THREE.Color(accent) },
          uWarm: { value: new THREE.Color("#ffb36b") },
        },
        vertexShader: LED_VERT,
        fragmentShader: LED_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [accent, energy],
  );

  const panelMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uLevel: { value: 0.04 },
          uAccent: { value: new THREE.Color(accent) },
          uWarm: { value: new THREE.Color("#ffb36b") },
        },
        vertexShader: PANEL_VERT,
        fragmentShader: PANEL_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [accent],
  );

  /* Bubbles inside coolant tubes */
  const bubbleGeo = useMemo(() => {
    const rng = mulberry32(404 + (routeSeed % 859));
    const perTube = 48;
    const count = TUBE_POSITIONS.length * perTube;
    const pos = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    const seed = new Float32Array(count);
    let i = 0;
    for (const [tx, tz] of TUBE_POSITIONS) {
      for (let k = 0; k < perTube; k += 1) {
        pos[i * 3] = tx + (rng() - 0.5) * 0.19;
        pos[i * 3 + 1] = rng() * 3.08;
        pos[i * 3 + 2] = tz + (rng() - 0.5) * 0.19;
        speed[i] = 0.45 + rng() * 0.8;
        seed[i] = rng();
        i += 1;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.8, -2.5), 6);
    return geo;
  }, [routeSeed]);
  const bubbleMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uCompute: { value: 0.05 },
          uFocal: { value: 1200 },
          uAccent: { value: new THREE.Color(accent) },
          uWarm: { value: new THREE.Color("#ff8a54") },
        },
        vertexShader: TUBE_BUBBLE_VERT,
        fragmentShader: TUBE_BUBBLE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [accent],
  );

  /* Heat rising above the hero rack */
  const heatGeo = useMemo(() => {
    const rng = mulberry32(808 + (routeSeed % 811));
    const count = 112;
    const pos = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    const seed = new Float32Array(count);
    const spread = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = (rng() - 0.5) * 3.4;
      pos[i * 3 + 1] = rng();
      pos[i * 3 + 2] = -3.92 + rng() * 0.9;
      speed[i] = 0.72 + rng() * 0.65;
      seed[i] = rng();
      spread[i] = rng() * 2 - 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    geo.setAttribute("aSpread", new THREE.BufferAttribute(spread, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 4.2, -2.5), 6);
    return geo;
  }, [routeSeed]);
  const heatMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uCompute: { value: 0.05 },
          uHeat: { value: 0 },
          uFocal: { value: 1200 },
        },
        vertexShader: HEAT_VERT,
        fragmentShader: HEAT_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      [
        rackGeo,
        ventGeo,
        heroGeo,
        tubeGeo,
        tubeGlowGeo,
        coreGeo,
        collarGeo,
        ledGeo,
        bubbleGeo,
        heatGeo,
      ].forEach((g) => g.dispose());
      [
        rackMat,
        ventMat,
        heroMat,
        glassMat,
        glassGlowMat,
        coreMat,
        collarMat,
        edgeMat,
        stripMat,
        ringMat,
        ledMat,
        panelMat,
        bubbleMat,
        heatMat,
      ].forEach((m) => m.dispose());
    };
  }, [
    rackGeo,
    ventGeo,
    heroGeo,
    tubeGeo,
    tubeGlowGeo,
    coreGeo,
    collarGeo,
    ledGeo,
    bubbleGeo,
    heatGeo,
    rackMat,
    ventMat,
    heroMat,
    glassMat,
    glassGlowMat,
    coreMat,
    collarMat,
    edgeMat,
    stripMat,
    ringMat,
    ledMat,
    panelMat,
    bubbleMat,
    heatMat,
  ]);

  const heroLightRef = useRef<THREE.PointLight>(null);
  const warmLightRef = useRef<THREE.PointLight>(null);
  const orbRef = useRef<THREE.Group>(null);
  const orbLightRef = useRef<THREE.PointLight>(null);
  const ballastRef = useRef<THREE.Mesh>(null);
  const motifProgressRef = useRef(0);

  useFrame((state) => {
    const elapsed = clockRef.current?.elapsedMs ?? 0;
    const p = getStageAt(passage, elapsed).progress;
    const q = clamp((p - COMPUTE_CUT) / (1 - COMPUTE_CUT), 0, 1);
    const time = state.clock.elapsedTime;
    const camera = state.camera as THREE.PerspectiveCamera;
    const dpr = Math.min(1.6, state.gl.getPixelRatio());
    const focal =
      (state.size.height * dpr) / (2 * Math.tan(((camera.fov || 44) * Math.PI) / 360));

    const level = smoothstep(0.025, 0.82, q);
    const compute = clamp(level, 0, 1);
    const heat = smoothstep(0.12, 0.84, q);
    motifProgressRef.current = compute;

    // LEDs
    const lu = ledMat.uniforms;
    lu.uTime.value = time;
    lu.uCompute.value = compute;
    lu.uFocal.value = focal;
    lu.uEnergy.value = energy;

    // Hero rack panel
    const pu = panelMat.uniforms;
    pu.uTime.value = time;
    pu.uLevel.value = clamp(level * (0.86 + 0.16 * energy), 0, 1);
    pu.uAccent.value.set(accent);

    // Coolant tubes
    const bu = bubbleMat.uniforms;
    bu.uTime.value = time;
    bu.uCompute.value = compute;
    bu.uFocal.value = focal;
    bu.uAccent.value.set(accent);
    _accent.set(accent);
    _warm.set("#ff8a54");
    coreMat.color.copy(_accent).lerp(_warm, heat * 0.9);
    coreMat.opacity = 0.5 + compute * 0.5;
    glassGlowMat.color.copy(_accent).lerp(_warm, heat * 0.75);
    glassGlowMat.opacity = 0.08 + compute * 0.17;

    // Heat / steam
    const hu = heatMat.uniforms;
    hu.uTime.value = time;
    hu.uCompute.value = compute;
    hu.uHeat.value = heat;
    hu.uFocal.value = focal;

    // Edges and floor strips
    if (ventMat) {
      ventMat.color.copy(_accent).lerp(_warm, heat * 0.42);
      ventMat.opacity = 0.1 + compute * 0.34;
    }
    edgeMat.color.copy(_accent).lerp(_warm, heat * 0.65);
    edgeMat.opacity = 0.16 + 0.52 * compute;
    stripMat.opacity = 0.35 + 0.45 * compute + 0.07 * Math.sin(time * 4.4);
    ringMat.opacity = 0.1 + heat * 0.26;
    if (haloMatRef.current) haloMatRef.current.opacity = 0.08 + heat * 0.2;

    // Lights
    if (heroLightRef.current) {
      heroLightRef.current.intensity = 7 + compute * 8;
      heroLightRef.current.color.set(accent);
    }
    if (warmLightRef.current) warmLightRef.current.intensity = heat * 20;

    // Answer orb forms in front of the hero rack, then launches toward the viewer.
    const grow = smoothstep(0.8, 0.9, q);
    const launch = smoothstep(0.91, 0.998, q);
    const orb = orbRef.current;
    if (orb) {
      orb.visible = grow > 0.002;
      const s = grow * (0.8 + 0.1 * Math.sin(time * 6.5)) * (1 + launch * 0.3);
      orb.scale.setScalar(Math.max(0.001, s));
      orb.position.set(
        lerp(0, 0.16, launch),
        lerp(1.74, 2.02, launch) + Math.sin(Math.PI * launch) * 0.28,
        lerp(-3.28, 3.1, launch),
      );
    }
    if (orbLightRef.current) {
      orbLightRef.current.intensity = grow * 12 + launch * 6;
    }
    if (ballastRef.current) {
      // The halos ring behind the hero rack rotate very slowly.
      ballastRef.current.rotation.z = time * 0.04;
    }
  });

  return (
    <group>
      {/* Lighting */}
      <ambientLight intensity={0.48} color="#88a4bd" />
      <hemisphereLight args={["#3a627d", "#03080c", 0.95]} />
      <directionalLight position={[0, 6, 3]} intensity={0.95} color="#c6dcff" />
      <pointLight position={[-2.7, 2.8, 2.2]} intensity={5.5} distance={8} decay={2} color="#84b5dc" />
      <pointLight position={[2.7, 2.8, 0.4]} intensity={4.5} distance={8} decay={2} color="#84b5dc" />
      <pointLight
        ref={heroLightRef}
        position={[0, 1.75, -2.2]}
        intensity={9}
        distance={8}
        decay={2}
        color={accent}
      />
      <pointLight
        ref={warmLightRef}
        position={[0, 2.0, -2.5]}
        intensity={0}
        distance={10}
        decay={2}
        color="#ff9a5f"
      />

      {/* Floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, -1.0]}>
        <planeGeometry args={[24, 34]} />
        <meshStandardMaterial color="#071720" roughness={0.3} metalness={0.7} />
      </mesh>
      {/* Aisle runner */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.008, 1.08]}>
        <planeGeometry args={[2.06, 11.0]} />
        <meshStandardMaterial color="#091f29" roughness={0.38} metalness={0.62} />
      </mesh>
      {/* Aisle guide strips */}
      {[-0.94, 0.94].map((x) => (
        <mesh key={x} rotation-x={-Math.PI / 2} position={[x, 0.018, 1.05]} material={stripMat}>
          <planeGeometry args={[0.032, 10.2]} />
        </mesh>
      ))}
      {[6.1, 5.2, 4.3, 3.4, 2.5, 1.6, 0.7, -0.2, -1.1, -2.0, -2.9].map((z) => (
        <mesh key={z} rotation-x={-Math.PI / 2} position={[0, 0.02, z]}>
          <planeGeometry args={[0.26, 0.04]} />
          <meshBasicMaterial color="#d7fff7" transparent opacity={0.28} toneMapped={false} />
        </mesh>
      ))}

      {/* Racks */}
      {racks.map((rack, i) => (
        <mesh
          key={i}
          geometry={rackGeo}
          material={rackMat}
          position={[rack.x, RACK_CENTER_Y, rack.z]}
          rotation-y={rack.side * RACK_ANGLE}
        />
      ))}
      {/* Rack top caps catch a little light */}
      {racks.map((rack, i) => (
        <mesh
          key={`cap-${i}`}
          position={[rack.x, RACK_H + 0.045, rack.z]}
          rotation-y={rack.side * RACK_ANGLE}
        >
          <boxGeometry args={[RACK_W + 0.02, 0.035, RACK_D + 0.02]} />
          <meshStandardMaterial color="#2b5565" roughness={0.5} metalness={0.25} emissive="#0e2a36" emissiveIntensity={0.8} />
        </mesh>
      ))}

      {/* Horizontal vent lines give the cabinets real server-rack texture */}
      <instancedMesh
        ref={ventRef}
        args={[ventGeo, ventMat, racks.length * 12]}
        frustumCulled={false}
        renderOrder={3}
      />

      {/* LED points */}
      <points geometry={ledGeo} material={ledMat} frustumCulled={false} />

      {/* Ceiling light bars */}
      {[1.9, 0.3, -1.3, -2.9].map((z) => (
        <group key={z} position={[0, 3.76, z]}>
          <mesh>
            <boxGeometry args={[1.3, 0.07, 0.24]} />
            <meshStandardMaterial color="#0b1a21" roughness={0.4} metalness={0.65} />
          </mesh>
          <mesh position={[0, -0.048, 0]}>
            <boxGeometry args={[1.02, 0.025, 0.09]} />
            <meshBasicMaterial color="#c9ecff" transparent opacity={0.82} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Overhead conduits */}
      {[-1.24, 1.24].map((x) => (
        <mesh key={x} position={[x, 3.66, 0.8]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.045, 0.045, 6.4, 10]} />
          <meshStandardMaterial color="#132a33" roughness={0.36} metalness={0.64} />
        </mesh>
      ))}

      {/* Halo rings behind the hero rack */}
      <group ref={ballastRef} position={[0, 1.84, -5.5]}>
        <mesh material={ringMat}>
          <torusGeometry args={[1.62, 0.016, 8, 96]} />
        </mesh>
        <mesh rotation-z={Math.PI / 3} material={ringMat}>
          <torusGeometry args={[2.12, 0.011, 8, 96]} />
        </mesh>
      </group>
      <sprite position={[0, 1.84, -5.15]} scale={[5.4, 5.4, 1]} renderOrder={0}>
        <spriteMaterial
          ref={haloMatRef}
          map={getGlowTexture()}
          color={accent}
          transparent
          opacity={0.1}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </sprite>

      {/* Prompt motif: a holographic emblem shaped by the prompt's domain */}
      <PromptMotifs
        key={motif}
        motif={motif}
        accent={accent}
        accentSoft={accentSoft}
        secondary={secondary}
        variation={variation}
        energy={energy}
        progressRef={motifProgressRef}
      />

      {/* Distant back wall */}
      <mesh position={[0, 2.2, -6.2]}>
        <planeGeometry args={[18, 9]} />
        <meshBasicMaterial color="#04101a" toneMapped={false} />
      </mesh>
      {/* Wall wash behind the hero rack */}
      <mesh position={[0, 2.2, -6.15]}>
        <planeGeometry args={[13, 7]} />
        <meshBasicMaterial
          map={getGlowTexture()}
          color={accent}
          transparent
          opacity={0.12}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Hero rack */}
      <group>
        <mesh geometry={heroGeo} material={heroMat} position={[0, 1.535, -3.9]} />
        <mesh position={[0, 3.12, -3.9]}>
          <boxGeometry args={[2.1, 0.1, 1.24]} />
          <meshStandardMaterial color="#122a34" roughness={0.3} metalness={0.7} />
        </mesh>
        {/* glass front backing */}
        <mesh position={[0, 1.58, -3.362]}>
          <planeGeometry args={[1.56, 2.48]} />
          <meshBasicMaterial color="#010609" toneMapped={false} />
        </mesh>
        {/* live core display */}
        <mesh position={[0, 1.58, -3.355]} material={panelMat}>
          <planeGeometry args={[1.5, 2.42]} />
        </mesh>
        {/* frame edges */}
        {[-0.89, 0.89].map((x) => (
          <mesh key={x} position={[x, 1.56, -3.35]} material={edgeMat}>
            <boxGeometry args={[0.045, 2.7, 0.045]} />
          </mesh>
        ))}
        <mesh position={[0, 0.23, -3.35]} material={edgeMat}>
          <boxGeometry args={[1.82, 0.038, 0.045]} />
        </mesh>
        <mesh position={[0, 2.94, -3.35]} material={edgeMat}>
          <boxGeometry args={[1.82, 0.038, 0.045]} />
        </mesh>
        {/* side light seams */}
        {[-0.965, 0.965].map((x) => (
          <mesh key={`seam-${x}`} position={[x, 1.56, -3.9]}>
            <boxGeometry args={[0.012, 2.78, 0.9]} />
            <meshBasicMaterial color={accent} transparent opacity={0.22} toneMapped={false} />
          </mesh>
        ))}
      </group>

      {/* Coolant tubes */}
      {TUBE_POSITIONS.map(([x, z], i) => (
        <group key={i} position={[x, 1.78, z]}>
          <mesh geometry={tubeGeo} material={glassMat} renderOrder={2} />
          <mesh geometry={tubeGlowGeo} material={glassGlowMat} renderOrder={1} />
          <mesh geometry={coreGeo} material={coreMat} renderOrder={3} />
          <mesh geometry={collarGeo} material={collarMat} position={[0, 1.68, 0]} />
          <mesh geometry={collarGeo} material={collarMat} position={[0, -1.68, 0]} />
          {/* Warm glow caps make the coolant columns read at a glance */}
          <mesh position={[0, 1.74, 0]} renderOrder={1}>
            <cylinderGeometry args={[0.27, 0.27, 2.9, 20, 1, true]} />
            <meshBasicMaterial
              color="#ffb178"
              transparent
              opacity={0.055}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
      <points geometry={bubbleGeo} material={bubbleMat} frustumCulled={false} />

      {/* Heat rising above the rack */}
      <points geometry={heatGeo} material={heatMat} frustumCulled={false} />

      {/* Answer orb */}
      <group ref={orbRef} position={[0, 1.74, -3.28]} visible={false}>
        <PacketOrb color="#ffb36b" size={1.0} glow={0.95} />
        <pointLight ref={orbLightRef} color="#ffb36b" intensity={0} distance={9} decay={2} />
      </group>
    </group>
  );
}

/* ================================================================== */
/* Parent                                                              */
/* ================================================================== */

export default function ComputeAct({ passage, clockRef }: ActProps) {
  const extRef = useRef<THREE.Group>(null);
  const intRef = useRef<THREE.Group>(null);
  const style = routeStyle(passage.route);
  const extBg = mixColor(style.deep, "#050b12", 0.4);
  const extFog = mixColor(style.sea, "#0a1722", 0.45);
  const intBg = mixColor(style.deep, "#02070c", 0.5);
  const intFog = mixColor(style.sea, "#020a0f", 0.55);

  useFrame((state) => {
    const elapsed = clockRef.current?.elapsedMs ?? 0;
    const p = getStageAt(passage, elapsed).progress;
    const cut = p >= COMPUTE_CUT;
    if (extRef.current) extRef.current.visible = !cut;
    if (intRef.current) intRef.current.visible = cut;

    const scene = state.scene;
    if (scene.background instanceof THREE.Color) {
      scene.background.set(cut ? intBg : extBg);
    }
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.set(cut ? intFog : extFog);
      scene.fog.density = cut ? 0.025 : 0.012;
    }

    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / Math.max(1, state.size.height);

    if (!cut) {
      const ep = clamp(p / COMPUTE_CUT, 0, 1);
      // Hold a wide establishing view for the first half, then push through the entrance.
      const push = smoothstep(0.4, 1.0, ep);
      const e = easeInOutCubic(push);
      const fit = aspect < 1.25 ? 1 + (1.25 - aspect) * 0.55 : 1;
      const drift = Math.sin(ep * Math.PI) * 0.75;
      camera.position.set(
        lerp(8.9, 0.38, e) * fit + drift * (1 - e),
        lerp(4.9, 1.66, e) + Math.sin(ep * Math.PI) * 0.3,
        lerp(18.5, 4.9, e) * fit,
      );
      camera.lookAt(lerp(-1.2, 0.0, e), lerp(2.15, 1.48, e), lerp(-0.8, 1.9, e));
    } else {
      const q = clamp((p - COMPUTE_CUT) / (1 - COMPUTE_CUT), 0, 1);
      const qe = easeInOutCubic(q);
      const fit = aspect < 1.15 ? 1 + (1.15 - aspect) * 0.55 : 1;
      const sway = Math.sin(q * Math.PI * 1.1) * 0.12;
      camera.position.set(
        lerp(0.32, 0.1, qe) + sway,
        lerp(1.86, 1.76, qe) + Math.sin(q * Math.PI) * 0.04,
        lerp(6.8, 5.75, qe) * fit,
      );
      camera.lookAt(lerp(0, 0.04, q), lerp(1.66, 1.78, q), -3.55);
    }

    const fov = cut ? (aspect < 1.0 ? 52 : 42) : aspect < 1.0 ? 50 : 43;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  });

  return (
    <>
      <color attach="background" args={[extBg]} />
      <fogExp2 attach="fog" args={[extFog, 0.012]} />
      <group ref={extRef}>
        <ExteriorCampus passage={passage} clockRef={clockRef} />
      </group>
      <group ref={intRef} visible={false}>
        <InteriorHall passage={passage} clockRef={clockRef} />
      </group>
    </>
  );
}
