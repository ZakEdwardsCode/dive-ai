import * as THREE from "three";
import { feature } from "topojson-client";
import landTopo from "world-atlas/land-110m.json";
import { latLonToVec3 } from "@/lib/geo";

/* ------------------------------------------------------------------ */
/* Deterministic randomness                                            */
/* ------------------------------------------------------------------ */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ */
/* Soft radial glow texture (procedural, cached)                       */
/* ------------------------------------------------------------------ */

let glowTexture: THREE.Texture | null = null;

export function getGlowTexture(): THREE.Texture {
  if (glowTexture) return glowTexture;
  if (typeof document === "undefined") return new THREE.Texture();
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.16, "rgba(255,255,255,0.88)");
    g.addColorStop(0.36, "rgba(255,255,255,0.36)");
    g.addColorStop(0.66, "rgba(255,255,255,0.09)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  glowTexture = tex;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Project a world point to the overlay and place a DOM marker         */
/* ------------------------------------------------------------------ */

const _projectVec = new THREE.Vector3();

export function placeMarker(
  el: HTMLDivElement | null,
  worldPoint: THREE.Vector3,
  camera: THREE.Camera,
  width: number,
  height: number,
  visible = true,
): void {
  if (!el) return;
  _projectVec.copy(worldPoint).project(camera);
  const onScreen =
    visible &&
    _projectVec.z > -1 &&
    _projectVec.z < 1 &&
    Math.abs(_projectVec.x) < 1.08 &&
    Math.abs(_projectVec.y) < 1.08;
  if (!onScreen) {
    el.style.opacity = "0";
    return;
  }
  const x = (_projectVec.x * 0.5 + 0.5) * width;
  const y = (-_projectVec.y * 0.5 + 0.5) * height;
  el.style.opacity = "1";
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
}

/* ------------------------------------------------------------------ */
/* World geography (Natural Earth 110m land)                           */
/* ------------------------------------------------------------------ */

type Ring = number[][];

interface TopoLike {
  objects: { land: unknown };
}

function pointInRing(lon: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export interface WorldLayers {
  coast: THREE.BufferGeometry;
  dots: THREE.BufferGeometry;
  graticule: THREE.BufferGeometry;
}

const worldCache = new Map<number, WorldLayers>();

export function getWorldLayers(radius: number): WorldLayers {
  const cached = worldCache.get(radius);
  if (cached) return cached;

  const topo = landTopo as unknown as TopoLike;
  const collection = feature(topo as never, topo.objects.land as never) as unknown as {
    geometry?: { type: string; coordinates: number[][][][] };
    features?: { geometry: { type: string; coordinates: number[][][][] } }[];
  };
  const geometries =
    collection.features?.map((f) => f.geometry) ??
    (collection.geometry ? [collection.geometry] : []);

  const polygons: Ring[] = [];
  for (const geometry of geometries) {
    if (geometry.type === "MultiPolygon") {
      for (const poly of geometry.coordinates) {
        if (poly[0]) polygons.push(poly[0] as Ring);
      }
    } else if (geometry.type === "Polygon") {
      const poly = geometry.coordinates as unknown as Ring[];
      if (poly[0]) polygons.push(poly[0]);
    }
  }

  // Coastline segments.
  const coastPos: number[] = [];
  for (const ring of polygons) {
    for (let i = 0; i < ring.length - 1; i += 1) {
      const a = ring[i];
      const b = ring[i + 1];
      if (Math.abs(a[0] - b[0]) > 180) continue;
      const p1 = latLonToVec3(a[1], a[0], radius * 1.004);
      const p2 = latLonToVec3(b[1], b[0], radius * 1.004);
      coastPos.push(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    }
  }

  // Bounding boxes for fast land tests.
  const ringBoxes = polygons.map((ring) => {
    let minLon = 180;
    let maxLon = -180;
    let minLat = 90;
    let maxLat = -90;
    for (const p of ring) {
      if (p[0] < minLon) minLon = p[0];
      if (p[0] > maxLon) maxLon = p[0];
      if (p[1] < minLat) minLat = p[1];
      if (p[1] > maxLat) maxLat = p[1];
    }
    return { ring, minLon, maxLon, minLat, maxLat };
  });

  // Dot matrix over land (evenly spaced in latitude bands).
  const dotPos: number[] = [];
  const rng = mulberry32(1837);
  for (let lat = -56; lat <= 80; lat += 1.85) {
    const cosLat = Math.max(0.22, Math.cos((lat * Math.PI) / 180));
    const dLon = 2.05 / cosLat;
    for (let lon = -180; lon < 180; lon += dLon) {
      let onLand = false;
      for (const box of ringBoxes) {
        if (lon < box.minLon || lon > box.maxLon || lat < box.minLat || lat > box.maxLat) {
          continue;
        }
        if (pointInRing(lon, lat, box.ring)) {
          onLand = true;
          break;
        }
      }
      if (onLand) {
        const jitter = 0.12;
        const la = lat + (rng() - 0.5) * jitter;
        const lo = lon + (rng() - 0.5) * jitter;
        const p = latLonToVec3(la, lo, radius * 1.008);
        dotPos.push(p[0], p[1], p[2]);
      }
    }
  }

  // Graticule.
  const gratPos: number[] = [];
  const gratR = radius * 1.0018;
  for (let lat = -60; lat <= 60; lat += 30) {
    let prev: number[] | null = null;
    for (let lon = -180; lon <= 180; lon += 5) {
      const p = latLonToVec3(lat, lon, gratR);
      if (prev) gratPos.push(prev[0], prev[1], prev[2], p[0], p[1], p[2]);
      prev = p;
    }
  }
  for (let lon = -180; lon < 180; lon += 30) {
    let prev: number[] | null = null;
    for (let lat = -80; lat <= 80; lat += 4) {
      const p = latLonToVec3(lat, lon, gratR);
      if (prev) gratPos.push(prev[0], prev[1], prev[2], p[0], p[1], p[2]);
      prev = p;
    }
  }

  const makeGeo = (positions: number[]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.computeBoundingSphere();
    return geo;
  };

  const layers: WorldLayers = {
    coast: makeGeo(coastPos),
    dots: makeGeo(dotPos),
    graticule: makeGeo(gratPos),
  };
  worldCache.set(radius, layers);
  return layers;
}

/* ------------------------------------------------------------------ */
/* Ocean seabed                                                       */
/* ------------------------------------------------------------------ */

export function seabedY(x: number, z: number): number {
  const away = Math.min(1, Math.max(0, (Math.abs(z) - 0.7) / 5.5));
  const smoothAway = away * away * (3 - 2 * away);
  const base =
    -2.86 +
    Math.sin(x * 0.28 + z * 0.35) * 0.16 +
    Math.sin(x * 0.74 - z * 0.45 + 1.7) * 0.1 +
    Math.cos(z * 1.05 + x * 0.14) * 0.08;
  const ridge =
    smoothAway *
    (0.55 +
      Math.sin(x * 0.22 + z * 0.85) * 0.42 +
      Math.cos(x * 0.5 - z * 0.6) * 0.26 +
      Math.sin(z * 1.7 + x * 0.1) * 0.12);
  return base + ridge * 1.25;
}

export function buildSeabedGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(62, 34, 124, 68);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const deep = new THREE.Color("#061a23");
  const mid = new THREE.Color("#0c313b");
  const crest = new THREE.Color("#17535c");
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = seabedY(x, z);
    pos.setY(i, y);
    const h = Math.min(1, Math.max(0, (y + 3.3) / 2.4));
    tmp.copy(deep).lerp(mid, Math.min(1, h * 1.6));
    tmp.lerp(crest, Math.max(0, h - 0.42) * 1.45);
    const shade = 0.9 + Math.sin(x * 1.7 + z * 2.1) * 0.07;
    colors[i * 3] = tmp.r * shade;
    colors[i * 3 + 1] = tmp.g * shade;
    colors[i * 3 + 2] = tmp.b * shade;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/* ------------------------------------------------------------------ */
/* Misc geometry helpers                                              */
/* ------------------------------------------------------------------ */

/** Torus/ring orientation quaternion so the ring lies tangent to a sphere at `dir`. */
export function tangentQuaternion(dir: THREE.Vector3): THREE.Quaternion {
  return new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize(),
  );
}

/** Quaternion aligning local +Y with a tangent direction. */
export function alignYTo(dir: THREE.Vector3): THREE.Quaternion {
  return new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.clone().normalize(),
  );
}
