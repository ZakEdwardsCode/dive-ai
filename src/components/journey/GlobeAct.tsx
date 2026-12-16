"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getStageAt } from "@/lib/passage";
import {
  clamp,
  easeInOutCubic,
  greatCirclePoint,
  haversineKm,
  latLonToVec3,
} from "@/lib/geo";
import type { StageDirection } from "@/lib/types";
import type { ActProps } from "./types";
import FlowTube from "./FlowTube";
import PacketOrb from "./PacketOrb";
import {
  getGlowTexture,
  getWorldLayers,
  mulberry32,
  placeMarker,
  tangentQuaternion,
} from "./utils";

const R = 2.35;
const OUT_COLOR = "#7ff0cf";
const RETURN_COLOR = "#ffb36b";

const ATMOS_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ATMOS_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec3 vNormal;
  void main() {
    float intensity = pow(clamp(0.62 - dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 3.0);
    gl_FragColor = vec4(uColor, 1.0) * intensity * uOpacity;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const _pos = new THREE.Vector3();
const _camDir = new THREE.Vector3();

export interface GlobeActProps extends ActProps {
  direction: Extract<StageDirection, "out" | "return">;
}

export default function GlobeAct({ passage, clockRef, markersRef, direction }: GlobeActProps) {
  const { origin, campus } = passage.route;
  const isReturn = direction === "return";
  const accent = isReturn ? RETURN_COLOR : OUT_COLOR;

  const world = useMemo(() => getWorldLayers(R), []);

  const stars = useMemo(() => {
    const rng = mulberry32(421);
    const count = 700;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const u = rng() * 2 - 1;
      const theta = rng() * Math.PI * 2;
      const r = 16 + rng() * 34;
      const s = Math.sqrt(1 - u * u);
      positions[i * 3] = Math.cos(theta) * s * r;
      positions[i * 3 + 1] = u * r;
      positions[i * 3 + 2] = Math.sin(theta) * s * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, []);
  useEffect(() => () => stars.dispose(), [stars]);

  const atmosphere = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color("#5adfff") },
          uOpacity: { value: 1.55 },
        },
        vertexShader: ATMOS_VERTEX,
        fragmentShader: ATMOS_FRAGMENT,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => atmosphere.dispose(), [atmosphere]);

  const globeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#041924",
        roughness: 0.62,
        metalness: 0.26,
        emissive: "#03121c",
        emissiveIntensity: 0.85,
      }),
    [],
  );
  useEffect(() => () => globeMat.dispose(), [globeMat]);

  // Route endpoints and camera basis.
  const route = useMemo(() => {
    const oDir = new THREE.Vector3(...latLonToVec3(origin.lat, origin.lon, 1)).normalize();
    const dDir = new THREE.Vector3(...latLonToVec3(campus.lat, campus.lon, 1)).normalize();
    const oAnchor = oDir.clone().multiplyScalar(R + 0.02);
    const dAnchor = dDir.clone().multiplyScalar(R + 0.02);
    const oPin = oDir.clone().multiplyScalar(R + 0.42);
    const dPin = dDir.clone().multiplyScalar(R + 0.42);
    const mid = greatCirclePoint(origin.lat, origin.lon, campus.lat, campus.lon, 0.5);
    const m = new THREE.Vector3(...latLonToVec3(mid.lat, mid.lon, 1)).normalize();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const side = new THREE.Vector3().crossVectors(m, worldUp);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const up = new THREE.Vector3().crossVectors(side, m).normalize();

    const angular = haversineKm(origin.lat, origin.lon, campus.lat, campus.lon) / 6371;
    const lift = 0.28 + Math.min(1.05, angular * 0.52);
    const points: THREE.Vector3[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const gc = greatCirclePoint(origin.lat, origin.lon, campus.lat, campus.lon, t);
      const radius = R + 0.035 + Math.sin(Math.PI * t) * lift;
      const p = latLonToVec3(gc.lat, gc.lon, radius);
      points.push(new THREE.Vector3(p[0], p[1], p[2]));
    }
    const arc = new THREE.CatmullRomCurve3(points, false, "centripetal", 0.5);
    return {
      oDir,
      dDir,
      oAnchor,
      dAnchor,
      oPin,
      dPin,
      oQuat: tangentQuaternion(oDir),
      dQuat: tangentQuaternion(dDir),
      midDir: m,
      side,
      up,
      arc,
    };
  }, [origin.lat, origin.lon, campus.lat, campus.lon]);

  const orbRef = useRef<THREE.Group>(null);
  const trailRefs = useRef<(THREE.Sprite | null)[]>([]);
  const revealRef = useRef(0);
  const originRingRef = useRef<THREE.Mesh>(null);
  const destRingRef = useRef<THREE.Mesh>(null);
  const originGlowRef = useRef<THREE.Sprite>(null);
  const destGlowRef = useRef<THREE.Sprite>(null);
  const starsRef = useRef<THREE.Group>(null);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);

  useFrame((state) => {
    const clock = clockRef.current;
    const elapsed = clock?.elapsedMs ?? 0;
    const info = getStageAt(passage, elapsed);
    const p = info.progress;
    const time = state.clock.elapsedTime;
    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / Math.max(1, state.size.height);
    const fit = aspect < 1.18 ? 1 + (1.18 - aspect) * 0.78 : 1;

    const e = isReturn ? 1 - easeInOutCubic(p) * 0.55 : easeInOutCubic(p);
    const camDir = route.midDir
      .clone()
      .addScaledVector(route.side, 0.37 - 0.17 * e)
      .addScaledVector(route.up, 0.22 - 0.05 * e)
      .normalize();
    const dist = (9.05 - 0.7 * e) * fit;
    camera.position.copy(camDir).multiplyScalar(dist);
    camera.lookAt(0, 0.06, 0);
    const fov = aspect < 1.0 ? 44 : 39;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    _camDir.copy(camera.position).normalize();

    if (keyLightRef.current) {
      keyLightRef.current.position.copy(camera.position).multiplyScalar(1.4);
      keyLightRef.current.position.y += 3.5;
    }
    if (starsRef.current) {
      starsRef.current.rotation.y = time * 0.005;
      starsRef.current.rotation.x = Math.sin(time * 0.03) * 0.015;
    }

    // Packet travels along the great-circle arc.
    const travel = easeInOutCubic(clamp(p));
    const t = isReturn ? 1 - travel : travel;
    const tOrb = clamp(t, 0.004, 0.996);
    route.arc.getPointAt(tOrb, _pos);
    const orb = orbRef.current;
    if (orb) {
      orb.position.copy(_pos);
      const pulse = 0.92 + 0.13 * Math.sin(time * 7.4) + Math.sin(Math.PI * travel) * 0.16;
      orb.scale.setScalar(pulse);
    }
    revealRef.current = isReturn ? 1 : clamp(travel + 0.045, 0.012, 1);

    const dirSign = isReturn ? -1 : 1;
    for (let k = 0; k < 3; k += 1) {
      const sprite = trailRefs.current[k];
      if (!sprite) continue;
      const tt = clamp(t - dirSign * (k + 1) * 0.032, 0.002, 0.998);
      route.arc.getPointAt(tt, _pos);
      sprite.position.copy(_pos);
      const fade = 1 - (k + 1) / 4.4;
      const mat = sprite.material as THREE.SpriteMaterial;
      mat.opacity = fade * 0.36;
      const s = 0.62 - k * 0.12;
      sprite.scale.set(s, s, 1);
    }

    // Marker pulse.
    const pulse = 1 + 0.26 * Math.sin(time * 3.1);
    if (originRingRef.current) originRingRef.current.scale.setScalar(pulse);
    if (destRingRef.current) destRingRef.current.scale.setScalar(1 + 0.26 * Math.sin(time * 3.1 + 1.8));
    const og = originGlowRef.current;
    if (og) {
      const s = 0.52 + 0.1 * Math.sin(time * 2.4);
      og.scale.set(s, s, 1);
    }
    const dg = destGlowRef.current;
    if (dg) {
      const s = 0.6 + 0.1 * Math.sin(time * 2.4 + 1.4);
      dg.scale.set(s, s, 1);
    }

    // Project labels.
    placeMarker(
      markersRef.origin.current,
      route.oPin,
      camera,
      state.size.width,
      state.size.height,
      route.oDir.dot(_camDir) > 0.04,
    );
    placeMarker(
      markersRef.dest.current,
      route.dPin,
      camera,
      state.size.width,
      state.size.height,
      route.dDir.dot(_camDir) > 0.04,
    );
  });

  return (
    <>
      <color attach="background" args={["#02060c"]} />
      <ambientLight intensity={0.85} color="#6e9fc4" />
      <directionalLight ref={keyLightRef} position={[6, 7, 8]} intensity={1.9} color="#c2e4ff" />
      <directionalLight position={[-7, -4, -5]} intensity={0.55} color="#2c87a7" />

      {/* Stars */}
      <group ref={starsRef}>
        <points geometry={stars} frustumCulled={false}>
          <pointsMaterial
            map={getGlowTexture()}
            color="#c6e8ff"
            size={0.24}
            sizeAttenuation
            transparent
            opacity={0.78}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </points>
      </group>

      {/* Globe */}
      <mesh renderOrder={0}>
        <sphereGeometry args={[R, 72, 52]} />
        <primitive object={globeMat} attach="material" />
      </mesh>
      <mesh renderOrder={1} frustumCulled={false}>
        <sphereGeometry args={[R * 1.085, 48, 32]} />
        <primitive object={atmosphere} attach="material" />
      </mesh>
      <lineSegments renderOrder={2} frustumCulled={false}>
        <primitive object={world.graticule} attach="geometry" />
        <lineBasicMaterial
          color="#6ed9cd"
          transparent
          opacity={0.11}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </lineSegments>
      <points renderOrder={2} frustumCulled={false}>
        <primitive object={world.dots} attach="geometry" />
        <pointsMaterial
          map={getGlowTexture()}
          color="#57d9c2"
          size={0.07}
          sizeAttenuation
          transparent
          opacity={0.86}
          depthWrite={false}
          toneMapped={false}
        />
      </points>
      <lineSegments renderOrder={3} frustumCulled={false}>
        <primitive object={world.coast} attach="geometry" />
        <lineBasicMaterial
          color="#9affea"
          transparent
          opacity={0.58}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </lineSegments>

      {/* Great-circle arc */}
      <FlowTube
        curve={route.arc}
        color={accent}
        radius={0.018}
        opacity={1}
        pulses={5}
        speed={1.2}
        revealRef={isReturn ? undefined : revealRef}
        reverse={isReturn}
        base={0.34}
        segments={220}
        radialSegments={7}
      />
      <FlowTube
        curve={route.arc}
        color={accent}
        radius={0.062}
        opacity={0.13}
        pulses={3}
        speed={0.65}
        revealRef={isReturn ? undefined : revealRef}
        reverse={isReturn}
        base={0.35}
        segments={160}
        radialSegments={6}
      />

      {/* Origin beacon */}
      <group>
        <mesh
          ref={originRingRef}
          position={route.oAnchor}
          quaternion={route.oQuat}
          renderOrder={3}
        >
          <torusGeometry args={[0.1, 0.013, 8, 36]} />
          <meshBasicMaterial color="#8bffe8" toneMapped={false} />
        </mesh>
        <mesh position={route.oDir.clone().multiplyScalar(R + 0.19)} quaternion={route.oQuat}>
          <cylinderGeometry args={[0.007, 0.007, 0.36, 6]} />
          <meshBasicMaterial color="#7ff0cf" transparent opacity={0.75} toneMapped={false} />
        </mesh>
        <mesh position={route.oPin}>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshBasicMaterial color="#b9fff0" toneMapped={false} />
        </mesh>
        <sprite ref={originGlowRef} position={route.oPin} scale={[0.52, 0.52, 1]} renderOrder={4}>
          <spriteMaterial
            map={getGlowTexture()}
            color="#7ff0cf"
            transparent
            opacity={0.85}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      </group>

      {/* Destination beacon */}
      <group>
        <mesh
          ref={destRingRef}
          position={route.dAnchor}
          quaternion={route.dQuat}
          renderOrder={3}
        >
          <torusGeometry args={[0.11, 0.014, 8, 36]} />
          <meshBasicMaterial color="#ffe0b0" toneMapped={false} />
        </mesh>
        <mesh position={route.dDir.clone().multiplyScalar(R + 0.19)} quaternion={route.dQuat}>
          <cylinderGeometry args={[0.007, 0.007, 0.36, 6]} />
          <meshBasicMaterial color={campus.accent} transparent opacity={0.78} toneMapped={false} />
        </mesh>
        <mesh position={route.dPin}>
          <sphereGeometry args={[0.045, 12, 12]} />
          <meshBasicMaterial color="#fff2d8" toneMapped={false} />
        </mesh>
        <sprite ref={destGlowRef} position={route.dPin} scale={[0.6, 0.6, 1]} renderOrder={4}>
          <spriteMaterial
            map={getGlowTexture()}
            color={campus.accent}
            transparent
            opacity={0.9}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      </group>

      {/* Packet and its little trail */}
      <group ref={orbRef}>
        <PacketOrb color={accent} size={1.02} glow={1.0} haloOpacity={0.8} />
        <pointLight color={accent} intensity={7} distance={5} decay={2} />
      </group>
      {[0, 1, 2].map((i) => (
        <sprite
          key={i}
          ref={(el) => {
            trailRefs.current[i] = el;
          }}
          scale={[0.5, 0.5, 1]}
          renderOrder={3}
        >
          <spriteMaterial
            map={getGlowTexture()}
            color={accent}
            transparent
            opacity={0.3}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
      ))}
    </>
  );
}
