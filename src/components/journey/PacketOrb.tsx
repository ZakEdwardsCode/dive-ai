"use client";

import * as THREE from "three";
import { getGlowTexture } from "./utils";

export interface PacketOrbProps {
  color: string;
  size?: number;
  coreColor?: string;
  glow?: number;
  haloOpacity?: number;
}

/**
 * A small luminous packet: hot white core, colored shell and soft additive halo.
 * Position/scale is driven by the parent group.
 */
export default function PacketOrb({
  color,
  size = 1,
  coreColor = "#ffffff",
  glow = 1,
  haloOpacity = 0.92,
}: PacketOrbProps) {
  const s = size;
  return (
    <group>
      <mesh renderOrder={6}>
        <icosahedronGeometry args={[0.085 * s, 2]} />
        <meshBasicMaterial color={coreColor} toneMapped={false} />
      </mesh>
      <mesh renderOrder={5}>
        <sphereGeometry args={[0.16 * s, 18, 18]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.36}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <sprite scale={[0.95 * s * glow, 0.95 * s * glow, 1]} renderOrder={4}>
        <spriteMaterial
          map={getGlowTexture()}
          color={color}
          transparent
          opacity={haloOpacity}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest
          toneMapped={false}
        />
      </sprite>
      <sprite scale={[0.42 * s * glow, 0.42 * s * glow, 1]} renderOrder={7}>
        <spriteMaterial
          map={getGlowTexture()}
          color="#ffffff"
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
}
