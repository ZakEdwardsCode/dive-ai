"use client";

import { memo, Suspense } from "react";
import type { RefObject } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { routeStyle } from "@/lib/passage";
import type { ActKind, Passage, StageDirection } from "@/lib/types";
import type { MarkerRefs, SceneClock } from "./types";
import HomeAct from "./HomeAct";
import GlobeAct from "./GlobeAct";
import OceanAct from "./OceanAct";
import ComputeAct from "./ComputeAct";

export interface SceneCanvasProps {
  passage: Passage;
  clockRef: RefObject<SceneClock>;
  markersRef: MarkerRefs;
  /** `${act}:${direction}` — changes at act boundaries. */
  worldKey: string;
}

interface SceneContentProps {
  act: ActKind;
  direction: StageDirection;
  passage: Passage;
  clockRef: RefObject<SceneClock>;
  markersRef: MarkerRefs;
}

function SceneContent({ act, direction, passage, clockRef, markersRef }: SceneContentProps) {
  if (act === "home") {
    return (
      <HomeAct
        passage={passage}
        clockRef={clockRef}
        markersRef={markersRef}
        direction={direction === "arrive" ? "arrive" : "out"}
      />
    );
  }
  if (act === "globe") {
    return (
      <GlobeAct
        passage={passage}
        clockRef={clockRef}
        markersRef={markersRef}
        direction={direction === "return" ? "return" : "out"}
      />
    );
  }
  if (act === "ocean") {
    return (
      <OceanAct
        passage={passage}
        clockRef={clockRef}
        markersRef={markersRef}
        direction={direction === "return" ? "return" : "out"}
      />
    );
  }
  return <ComputeAct passage={passage} clockRef={clockRef} markersRef={markersRef} />;
}

function SceneCanvasInner({ passage, clockRef, markersRef, worldKey }: SceneCanvasProps) {
  const [act, direction] = worldKey.split(":") as [ActKind, StageDirection];

  return (
    <Canvas
      className="jv-canvas"
      dpr={[1, 1.6]}
      gl={{
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        stencil: false,
      }}
      camera={{ fov: 42, near: 0.05, far: 260, position: [0, 2.5, 9] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.14;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.setClearColor(routeStyle(passage.route).deep, 1);
      }}
    >
      <Suspense fallback={null}>
        <SceneContent
          key={worldKey}
          act={act}
          direction={direction}
          passage={passage}
          clockRef={clockRef}
          markersRef={markersRef}
        />
      </Suspense>
    </Canvas>
  );
}

const SceneCanvas = memo(SceneCanvasInner);
SceneCanvas.displayName = "SceneCanvas";

export default SceneCanvas;
