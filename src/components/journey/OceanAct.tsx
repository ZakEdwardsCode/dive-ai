"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { getStageAt, routeStyle } from "@/lib/passage";
import { clamp, easeInOutCubic, smoothstep } from "@/lib/geo";
import type { StageDirection } from "@/lib/types";
import type { ActProps } from "./types";
import FlowTube from "./FlowTube";
import PacketOrb from "./PacketOrb";
import {
  alignYTo,
  buildSeabedGeometry,
  getGlowTexture,
  mulberry32,
  seabedY,
} from "./utils";

const SURFACE_Y = 4.75;
const RETURN_ACCENT = "#ffb36b";
const CORE_RETURN = "#fff0d8";

function mixColor(a: string, b: string, t: number): string {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
}

const CABLE_CURVE = new THREE.CatmullRomCurve3(
  [
    new THREE.Vector3(-15, -2.3, 1.9),
    new THREE.Vector3(-11.5, -2.5, 0.9),
    new THREE.Vector3(-8, -2.65, 0.1),
    new THREE.Vector3(-4.5, -2.6, 0.5),
    new THREE.Vector3(-1, -2.5, -0.15),
    new THREE.Vector3(2.5, -2.62, 0.45),
    new THREE.Vector3(6, -2.5, -0.2),
    new THREE.Vector3(9.5, -2.36, 0.55),
    new THREE.Vector3(13, -2.22, 0.15),
    new THREE.Vector3(16, -2.12, 0.8),
  ],
  false,
  "centripetal",
  0.5,
);

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */

const BACKDROP_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BACKDROP_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uTop;
  varying vec2 vUv;
  void main() {
    float h = clamp(vUv.y, 0.0, 1.0);
    vec3 col = mix(uDeep, uMid, smoothstep(0.0, 0.55, h));
    col = mix(col, uTop, smoothstep(0.45, 1.0, h));
    float bands = sin(vUv.x * 15.0 + uTime * 0.18 + vUv.y * 7.0) * 0.5 + 0.5;
    col += uTop * bands * 0.16 * smoothstep(0.25, 1.0, h);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const SURFACE_VERT = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying float vWave;
  void main() {
    vUv = uv;
    vec3 p = position;
    float w = sin(p.x * 0.52 + uTime * 1.02) * 0.32
            + sin(p.y * 0.37 - uTime * 0.82) * 0.27
            + sin((p.x + p.y) * 0.91 + uTime * 1.35) * 0.12;
    p.z += w;
    vWave = w;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const SURFACE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform vec3 uDeep;
  uniform vec3 uBright;
  uniform vec3 uGlow;
  varying vec2 vUv;
  varying float vWave;
  void main() {
    vec2 uv = vUv * vec2(30.0, 30.0);
    float t = uTime * 0.55;
    float c1 = sin(uv.x * 1.25 + t + sin(uv.y * 1.05 + t * 0.7) * 1.7);
    float c2 = sin(uv.y * 1.65 - t * 0.8 + sin(uv.x * 0.9 - t * 0.6) * 1.45);
    float c = c1 * c2;
    float caustic = smoothstep(0.1, 0.95, c * 0.5 + 0.5);
    float streak = pow(smoothstep(0.35, 1.0, c1 * 0.5 + 0.5), 3.0);
    vec3 col = mix(uDeep, uBright, caustic * 0.72 + streak * 0.36);
    col += uGlow * caustic * 0.42;
    float alpha = 0.3 + caustic * 0.34 + streak * 0.2;
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

const RAY_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vSeed;
  void main() {
    vUv = uv;
    vSeed = modelMatrix[3].x * 0.37 + modelMatrix[3].z * 0.23;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const RAY_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uTip;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  varying float vSeed;
  void main() {
    float sides = smoothstep(0.0, 0.36, vUv.x) * smoothstep(1.0, 0.64, vUv.x);
    float lengthFade = smoothstep(0.0, 0.2, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
    float flicker = 0.58 + 0.42 * sin(uTime * 0.6 + vSeed * 11.0 + vUv.x * 4.5);
    float fine = 0.72 + 0.28 * sin(vUv.x * 17.0 + vSeed * 4.0 + uTime * 0.35);
    vec3 col = mix(uColor, uTip, smoothstep(0.25, 1.0, vUv.y));
    float a = sides * lengthFade * flicker * fine * uOpacity;
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }
`;

const BUBBLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSpeed;
  attribute float aSeed;
  varying float vAlpha;
  void main() {
    float y = mod(position.y + uTime * (0.22 + aSpeed * 0.62), 5.4);
    vec3 p = position;
    p.y = -2.55 + y;
    p.x += sin(uTime * (0.6 + aSeed * 0.9) + aSeed * 24.0 + y * 1.3) * 0.17;
    p.z += cos(uTime * 0.5 + aSeed * 17.0 + y * 0.9) * 0.13;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp((2.2 + aSeed * 4.4) * uPixelRatio * (7.5 / max(1.5, -mv.z)), 1.0, 15.0);
    vAlpha = smoothstep(0.0, 0.22, y) * smoothstep(5.4, 4.6, y);
  }
`;

const BUBBLE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.08, d);
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColor * (0.75 + a * 0.6), a * vAlpha * uOpacity);
    #include <colorspace_fragment>
  }
`;

const _orbPos = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _target = new THREE.Vector3();

export interface OceanActProps extends ActProps {
  direction: Extract<StageDirection, "out" | "return">;
}

export default function OceanAct({ passage, clockRef, direction }: OceanActProps) {
  const style = routeStyle(passage.route);
  const routeSeed = passage.route.seed;
  const { energy, variation } = style;
  const isReturn = direction === "return";
  const accent = isReturn ? RETURN_ACCENT : style.accent;
  const coreColor = isReturn ? CORE_RETURN : style.accentSoft;
  const { gl } = useThree();

  const seabedGeo = useMemo(() => buildSeabedGeometry(), []);
  useEffect(() => () => seabedGeo.dispose(), [seabedGeo]);

  /* ---------- shader materials ---------- */
  const backdropMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uDeep: { value: new THREE.Color(mixColor(style.deep, "#03101a", 0.25)) },
          uMid: { value: new THREE.Color(mixColor(style.sea, "#0a3c4a", 0.35)) },
          uTop: { value: new THREE.Color(mixColor(style.sky, "#176273", 0.35)) },
        },
        vertexShader: BACKDROP_VERT,
        fragmentShader: BACKDROP_FRAG,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    [style.deep, style.sea, style.sky],
  );
  const surfaceMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uDeep: { value: new THREE.Color(mixColor(style.sea, "#0a4f5e", 0.45)) },
          uBright: { value: new THREE.Color(style.accentSoft) },
          uGlow: { value: new THREE.Color("#e8fff8") },
        },
        vertexShader: SURFACE_VERT,
        fragmentShader: SURFACE_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      }),
    [style.sea, style.accentSoft],
  );
  const rayMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uColor: { value: new THREE.Color(mixColor(style.accent, "#43d8c5", 0.35)) },
          uTip: { value: new THREE.Color(mixColor(style.accentSoft, "#e6fff8", 0.5)) },
          uOpacity: { value: 0.3 },
        },
        vertexShader: RAY_VERT,
        fragmentShader: RAY_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      }),
    [style.accent, style.accentSoft],
  );

  /* ---------- bubbles points ---------- */
  const bubbleGeo = useMemo(() => {
    const rng = mulberry32(311 + (routeSeed % 997));
    const count = Math.round(88 + energy * 56);
    const pos = new Float32Array(count * 3);
    const speed = new Float32Array(count);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = -15 + rng() * 31;
      pos[i * 3 + 1] = rng() * 5.4;
      pos[i * 3 + 2] = -2.6 + rng() * 5.6;
      speed[i] = (0.35 + rng() * 0.9) * (0.72 + 0.36 * energy);
      seed[i] = rng();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSpeed", new THREE.BufferAttribute(speed, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 30);
    return geo;
  }, [routeSeed, energy]);
  const bubbleMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uPixelRatio: { value: 1 },
          uColor: { value: new THREE.Color(style.accentSoft) },
          uOpacity: { value: 0.7 },
        },
        vertexShader: BUBBLE_VERT,
        fragmentShader: BUBBLE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [style.accentSoft],
  );
  useEffect(() => {
    return () => {
      backdropMat.dispose();
      surfaceMat.dispose();
      rayMat.dispose();
      bubbleMat.dispose();
    };
  }, [backdropMat, surfaceMat, rayMat, bubbleMat]);
  useEffect(() => () => bubbleGeo.dispose(), [bubbleGeo]);

  /* ---------- marine snow ---------- */
  const snowGeo = useMemo(() => {
    const rng = mulberry32(912 + (routeSeed % 883));
    const count = Math.round(220 + energy * 160);
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = -16 + rng() * 32;
      pos[i * 3 + 1] = -2.3 + rng() * 6.6;
      pos[i * 3 + 2] = -4.5 + rng() * 8.0;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return geo;
  }, [routeSeed, energy]);
  useEffect(() => () => snowGeo.dispose(), [snowGeo]);

  /* ---------- rocks ---------- */
  const rocks = useMemo(() => {
    const rng = mulberry32(606 + (routeSeed % 773));
    const arr: { x: number; y: number; z: number; s: number; rx: number; ry: number; rz: number }[] = [];
    for (let i = 0; i < 34; i += 1) {
      const x = -16 + rng() * 32;
      const side = rng() > 0.5 ? 1 : -1;
      const z = side * (1.7 + rng() * 5.4);
      const s = 0.18 + rng() * rng() * 0.9;
      arr.push({
        x,
        y: seabedY(x, z) + s * 0.24,
        z,
        s,
        rx: rng() * Math.PI,
        ry: rng() * Math.PI,
        rz: rng() * Math.PI,
      });
    }
    return arr;
  }, [routeSeed]);
  const rockRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = rockRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    rocks.forEach((r, i) => {
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(r.rx, r.ry, r.rz);
      dummy.scale.set(r.s, r.s * (0.65 + (i % 3) * 0.14), r.s * (0.85 + (i % 4) * 0.1));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [rocks]);

  /* ---------- repeaters ---------- */
  const repeaters = useMemo(() => {
    const count = 5 + (routeSeed % 4);
    return Array.from({ length: count }, (_, i) => {
      const t = 0.12 + (i / (count - 1)) * 0.78;
      const pos = CABLE_CURVE.getPointAt(t);
      const tan = CABLE_CURVE.getTangentAt(t);
      return { pos, quat: alignYTo(tan) };
    });
  }, [routeSeed]);

  const rays = useMemo(() => {
    const rng = mulberry32(1201 + (routeSeed % 541));
    const base = [
      { x: -15.5, z: -4.6, w: 3.4, rz: -0.13, ry: 0.2 },
      { x: -11.5, z: -3.9, w: 2.6, rz: 0.06, ry: -0.15 },
      { x: -7.5, z: -5.3, w: 4.2, rz: -0.08, ry: 0.12 },
      { x: -3.2, z: -4.1, w: 2.8, rz: 0.1, ry: -0.22 },
      { x: 1.2, z: -5.4, w: 3.8, rz: -0.1, ry: 0.16 },
      { x: 5.4, z: -3.8, w: 2.5, rz: 0.14, ry: -0.12 },
      { x: 9.5, z: -5.1, w: 4.0, rz: -0.06, ry: 0.2 },
      { x: 13.6, z: -4.0, w: 3.0, rz: 0.09, ry: -0.18 },
    ];
    return base.map((ray) => ({
      x: ray.x + (rng() - 0.5) * 0.9,
      z: ray.z + (rng() - 0.5) * 0.5,
      w: ray.w * (0.82 + rng() * 0.45),
      rz: ray.rz + (rng() - 0.5) * 0.07,
      ry: ray.ry + (rng() - 0.5) * 0.1,
    }));
  }, [routeSeed]);

  const orbRef = useRef<THREE.Group>(null);
  const orbLightRef = useRef<THREE.PointLight>(null);
  const causticA = useRef<THREE.PointLight>(null);
  const causticB = useRef<THREE.PointLight>(null);
  const snowRef = useRef<THREE.Points>(null);
  const camReadyRef = useRef(false);

  useFrame((state) => {
    const clock = clockRef.current;
    const elapsed = clock?.elapsedMs ?? 0;
    const info = getStageAt(passage, elapsed);
    const p = info.progress;
    const time = state.clock.elapsedTime;
    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const fit = aspect < 1.12 ? 1 + (1.12 - aspect) * 0.62 : 1;

    // Camera rides beside the packet; starts near the surface, descends to the seabed.
    // On the return it climbs back toward the light for the landfall feel.
    const intro = isReturn ? smoothstep(0.72, 1, p) : 1 - smoothstep(0.0, 0.38, p);
    const travel = easeInOutCubic(clamp(p));
    const t = isReturn ? 0.972 - 0.944 * travel : 0.028 + 0.944 * travel;
    CABLE_CURVE.getPointAt(t, _orbPos);
    CABLE_CURVE.getTangentAt(t, _tangent);

    const orb = orbRef.current;
    if (orb) {
      orb.position.copy(_orbPos);
      const pulse = 0.96 + 0.14 * Math.sin(time * 7.0) + 0.06 * Math.sin(time * 13.0);
      orb.scale.setScalar(pulse);
    }
    if (orbLightRef.current) {
      orbLightRef.current.position.copy(_orbPos);
      orbLightRef.current.intensity = 24 + 6 * Math.sin(time * 5.0);
    }

    // Chase camera.
    _camPos
      .copy(_orbPos)
      .addScaledVector(_tangent, -0.16)
      .add(
        new THREE.Vector3(
          (variation - 0.5) * 0.7,
          1.2 * (0.72 + 0.28 * fit) + intro * 3.2,
          3.5 * fit + intro * 0.7 + variation * 0.3,
        ),
      );
    _target
      .copy(_orbPos)
      .addScaledVector(_tangent, 0.85 * (1 - intro * 0.35))
      .add(new THREE.Vector3(0, 0.3 + intro * 6.0, 0));
    if (!camReadyRef.current) {
      camera.position.copy(_camPos);
      camReadyRef.current = true;
    } else {
      camera.position.lerp(_camPos, 0.22);
    }
    camera.lookAt(_target);

    const fov = aspect < 0.9 ? 51 : aspect < 1.2 ? 46 : 42;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    // Shader time + pixel ratio.
    backdropMat.uniforms.uTime.value = time;
    surfaceMat.uniforms.uTime.value = time;
    rayMat.uniforms.uTime.value = time;
    bubbleMat.uniforms.uTime.value = time;
    bubbleMat.uniforms.uPixelRatio.value = Math.min(gl.getPixelRatio(), 1.6);
    // Slight warm shift on the return so the way home feels different.
    bubbleMat.uniforms.uColor.value.set(isReturn ? "#fff0dc" : style.accentSoft);

    if (snowRef.current) {
      snowRef.current.position.y = Math.sin(time * 0.28) * 0.22;
      snowRef.current.position.x = Math.sin(time * 0.16) * 0.35;
    }
    if (causticA.current) {
      causticA.current.position.set(Math.sin(time * 0.34) * 9.5, 2.4, 1.4 + Math.sin(time * 0.22 + 1.2) * 1.4);
      causticA.current.intensity = 13 + 5 * Math.sin(time * 0.9);
    }
    if (causticB.current) {
      causticB.current.position.set(Math.sin(time * 0.27 + 2.4) * 8.8, 2.2, -0.8 + Math.cos(time * 0.31) * 1.1);
      causticB.current.intensity = 11 + 4 * Math.sin(time * 0.72 + 2.0);
    }
  });

  return (
    <>
      <color attach="background" args={[mixColor(style.deep, "#03101a", 0.25)]} />
      <fogExp2 attach="fog" args={[mixColor(style.deep, "#041a26", 0.3), 0.03]} />

      {/* Lighting */}
      <ambientLight intensity={0.52} color={mixColor(style.sea, "#4d9cb3", 0.4)} />
      <hemisphereLight args={[mixColor(style.accent, "#66e4d8", 0.45), "#021018", 1.15]} />
      <directionalLight position={[5, 11, 4]} intensity={2.2} color={style.accentSoft} />
      <pointLight ref={causticA} position={[0, 2.5, 1]} intensity={14} distance={17} decay={2} color={style.accent} />
      <pointLight
        ref={causticB}
        position={[5, 2.5, -1]}
        intensity={12}
        distance={17}
        decay={2}
        color={mixColor(style.secondary, "#67e8ff", 0.4)}
      />

      {/* Deep-water backdrop */}
      <mesh position={[0, 3, -22]} renderOrder={-10} frustumCulled={false}>
        <planeGeometry args={[150, 80]} />
        <primitive object={backdropMat} attach="material" />
      </mesh>

      {/* Water surface, seen from below */}
      <mesh position={[0, SURFACE_Y, 0]} rotation-x={Math.PI / 2} renderOrder={-2} frustumCulled={false}>
        <planeGeometry args={[120, 120, 72, 72]} />
        <primitive object={surfaceMat} attach="material" />
      </mesh>

      {/* God rays */}
      {rays.map((ray, i) => (
        <mesh
          key={i}
          position={[ray.x, SURFACE_Y - 6.9, ray.z]}
          rotation={[0, ray.ry, ray.rz]}
          renderOrder={-1}
          frustumCulled={false}
        >
          <planeGeometry args={[ray.w, 14.5]} />
          <primitive object={rayMat} attach="material" />
        </mesh>
      ))}

      {/* Seabed */}
      <mesh geometry={seabedGeo} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.92} metalness={0.08} />
      </mesh>

      {/* Rocks */}
      <instancedMesh ref={rockRef} args={[undefined, undefined, rocks.length]} frustumCulled={false}>
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#0c2c35" roughness={0.94} metalness={0.06} flatShading />
      </instancedMesh>

      {/* The cable */}
      <FlowTube
        curve={CABLE_CURVE}
        color={accent}
        radius={0.1}
        opacity={0.95}
        pulses={Math.round(7 + energy * 3)}
        speed={1.55}
        reverse={isReturn}
        base={0.24}
        segments={420}
        radialSegments={8}
      />
      <FlowTube
        curve={CABLE_CURVE}
        color={accent}
        radius={0.25}
        opacity={0.15}
        pulses={Math.round(5 + energy * 2)}
        speed={1.3}
        reverse={isReturn}
        base={0.26}
        segments={300}
        radialSegments={6}
      />
      <FlowTube
        curve={CABLE_CURVE}
        color={coreColor}
        radius={0.03}
        opacity={0.5}
        pulses={Math.round(10 + energy * 3)}
        speed={2.0}
        reverse={isReturn}
        base={0.14}
        segments={420}
        radialSegments={5}
      />

      {/* Repeaters */}
      {repeaters.map((rep, i) => (
        <group key={i} position={rep.pos} quaternion={rep.quat}>
          <mesh>
            <cylinderGeometry args={[0.2, 0.2, 0.56, 20]} />
            <meshStandardMaterial color="#0a222b" roughness={0.32} metalness={0.78} />
          </mesh>
          {[-0.2, 0.2].map((off) => (
            <mesh key={off} position={[0, off, 0]} rotation-x={Math.PI / 2}>
              <torusGeometry args={[0.205, 0.017, 8, 28]} />
              <meshBasicMaterial color={accent} toneMapped={false} />
            </mesh>
          ))}
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.22, 0.03, 8, 28]} />
            <meshBasicMaterial
              color={accent}
              transparent
              opacity={0.34}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Marine snow */}
      <points ref={snowRef} geometry={snowGeo} frustumCulled={false}>
        <pointsMaterial
          map={getGlowTexture()}
          color={style.accentSoft}
          size={0.075}
          sizeAttenuation
          transparent
          opacity={0.42}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </points>

      {/* Bubbles / plankton */}
      <points geometry={bubbleGeo} material={bubbleMat} frustumCulled={false} />

      {/* Packet */}
      <group ref={orbRef}>
        <PacketOrb color={accent} size={1.18} glow={1.12} haloOpacity={0.82} />
        <pointLight ref={orbLightRef} color={accent} intensity={24} distance={11} decay={2} />
      </group>
    </>
  );
}
