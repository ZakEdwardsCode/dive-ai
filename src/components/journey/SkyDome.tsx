"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";

const VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uGlowDir;
  uniform float uIntensity;
  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    float h = clamp(dir.y, 0.0, 1.0);
    vec3 col = mix(uHorizon, uTop, pow(h, 0.5));
    float d = max(dot(dir, normalize(uGlowDir)), 0.0);
    col += uGlow * pow(d, 34.0) * uIntensity * 0.55;
    col += uGlow * exp(-h * 62.0) * 0.085 * uIntensity;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface SkyDomeProps {
  top: string;
  horizon: string;
  glow: string;
  glowDir?: [number, number, number];
  intensity?: number;
  radius?: number;
}

/** Procedural dusk/night sky dome. Renders from inside. */
export default function SkyDome({
  top,
  horizon,
  glow,
  glowDir = [-0.6, 0.08, -0.75],
  intensity = 0.5,
  radius = 58,
}: SkyDomeProps) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTop: { value: new THREE.Color(top) },
          uHorizon: { value: new THREE.Color(horizon) },
          uGlow: { value: new THREE.Color(glow) },
          uGlowDir: { value: new THREE.Vector3(...glowDir) },
          uIntensity: { value: intensity },
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    // Static scene backdrop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const u = material.uniforms;
    u.uTop.value.set(top);
    u.uHorizon.value.set(horizon);
    u.uGlow.value.set(glow);
    u.uGlowDir.value.set(...glowDir);
    u.uIntensity.value = intensity;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [material, top, horizon, glow, intensity, glowDir[0], glowDir[1], glowDir[2]]);

  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[radius, 32, 20]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
