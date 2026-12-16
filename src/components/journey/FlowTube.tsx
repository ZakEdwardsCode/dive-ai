"use client";

import { useEffect, useMemo } from "react";
import type { RefObject } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uReveal;
  uniform float uPulses;
  uniform float uSpeed;
  uniform float uDirection;
  uniform float uBase;
  varying vec2 vUv;

  void main() {
    float along = vUv.x;
    float shown = smoothstep(uReveal + 0.012, uReveal - 0.012, along);
    float phase = fract((along * uPulses - uTime * uSpeed * uDirection) + 20.0);
    float pulse = exp(-pow((phase - 0.5) * 5.0, 2.0));
    float glow = uBase + pulse * 1.9;
    vec3 col = uColor * glow;
    float alpha = (uBase * 1.3 + pulse * 0.85) * uOpacity * shown;
    if (alpha < 0.002) discard;
    gl_FragColor = vec4(col, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface FlowTubeProps {
  curve: THREE.Curve<THREE.Vector3>;
  color: string;
  radius?: number;
  opacity?: number;
  pulses?: number;
  speed?: number;
  /** Static reveal (0..1). Ignored when revealRef is given. */
  reveal?: number;
  revealRef?: RefObject<number>;
  /** When true, pulses flow from the end of the curve toward the start. */
  reverse?: boolean;
  base?: number;
  segments?: number;
  radialSegments?: number;
  timeOffset?: number;
}

export default function FlowTube({
  curve,
  color,
  radius = 0.02,
  opacity = 0.9,
  pulses = 5,
  speed = 1,
  reveal = 1,
  revealRef,
  reverse = false,
  base = 0.22,
  segments = 190,
  radialSegments = 6,
  timeOffset = 0,
}: FlowTubeProps) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color(color) },
          uTime: { value: 0 },
          uOpacity: { value: opacity },
          uReveal: { value: reveal },
          uPulses: { value: pulses },
          uSpeed: { value: speed },
          uDirection: { value: reverse ? -1 : 1 },
          uBase: { value: base },
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    // Only construct once per mounted tube; uniforms are updated in effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useEffect(() => {
    const u = material.uniforms;
    u.uColor.value.set(color);
    u.uOpacity.value = opacity;
    u.uPulses.value = pulses;
    u.uSpeed.value = speed;
    u.uDirection.value = reverse ? -1 : 1;
    u.uBase.value = base;
  }, [material, color, opacity, pulses, speed, reverse, base]);

  useEffect(() => {
    if (!revealRef) material.uniforms.uReveal.value = reveal;
  }, [material, reveal, revealRef]);

  useFrame(({ clock }) => {
    const u = material.uniforms;
    u.uTime.value = clock.elapsedTime + timeOffset;
    if (revealRef) u.uReveal.value = revealRef.current ?? 0;
  });

  return (
    <mesh frustumCulled={false} renderOrder={4}>
      <tubeGeometry args={[curve, segments, radius, radialSegments, false]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}
