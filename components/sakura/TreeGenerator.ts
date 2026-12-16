import * as THREE from "three";
import { sakuraConfig } from "@/src/config/sakura.config";
import { createRng, lerp, smoothstep, type Rng } from "./procedural";

export interface Branch {
  points: THREE.Vector3[];
  /** Path distance from the root for every point. */
  dist: number[];
  r0: number;
  r1: number;
  depth: number;
}

export interface Tip {
  position: THREE.Vector3;
  dist: number;
  dir: THREE.Vector3;
  depth: number;
}

export interface TreeOptions {
  seed: number;
  maxDepth: number;
  trunkLength: number;
  trunkRadius: number;
  /** Outward pull for the mid-level limbs; higher gives a wider canopy. */
  spread: number;
  /** Probability of extra side twigs along mid-level branches. */
  twigChance: number;
}

export interface TreeData {
  branches: Branch[];
  tips: Tip[];
  maxDist: number;
  height: number;
  radius: number;
}

const T = sakuraConfig.tree;

export const DEFAULT_TREE: TreeOptions = {
  seed: T.seed,
  maxDepth: T.maxDepth.high,
  trunkLength: T.trunk.height,
  trunkRadius: T.trunk.thickness,
  spread: T.branches.spread,
  twigChance: T.branches.twigChance,
};

/** Rendered thickness multiplier for a branch level (trunk, primary, secondary, tertiary, finer). */
function levelThickness(depth: number) {
  const t = T.branches.thickness;
  return depth === 0 ? t.trunk : depth === 1 ? t.primary : depth === 2 ? t.secondary : depth === 3 ? t.tertiary : t.fine;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * Recursive branching. Every point records its distance along the branch path from the
 * root, which later drives the growth front in the shaders.
 */
export function generateTree(options: TreeOptions): TreeData {
  const R = createRng(options.seed);
  const branches: Branch[] = [];
  const tips: Tip[] = [];
  let maxDist = 0;
  const tmp = new THREE.Vector3();

  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number, s0: number) => {
    const steps = depth < 2 ? 10 : depth < 5 ? 6 : 3;
    const pts = [p.clone()];
    const dist = [s0];
    let cur = p.clone();
    const dir = d.clone();
    for (let i = 1; i <= steps; i++) {
      const wig = depth < 2 ? 0.14 : 0.32;
      dir.add(tmp.set((R() - 0.5) * wig, (R() - 0.5) * wig, (R() - 0.5) * wig));
      if (depth < 2) {
        dir.add(tmp.set(Math.sin(i * 0.8 + depth) * 0.12, 0.06, Math.cos(i * 0.6) * 0.08));
      } else if (depth < 6) {
        const out = V(dir.x, 0, dir.z);
        if (out.lengthSq() > 1e-6) dir.add(out.normalize().multiplyScalar(options.spread));
        dir.y += 0.025;
      } else {
        dir.y -= 0.035;
      }
      dir.normalize();
      cur = cur.clone().addScaledVector(dir, len / steps);
      pts.push(cur);
      dist.push(s0 + (len * i) / steps);
    }
    const s1 = s0 + len;
    maxDist = Math.max(maxDist, s1);
    const k = levelThickness(depth);
    branches.push({ points: pts, dist, r0: rad * k, r1: rad * T.branches.taper * k, depth });

    if (depth >= options.maxDepth || rad < 0.006) {
      tips.push({ position: cur, dist: s1, dir: dir.clone(), depth });
      return;
    }

    const n = depth < 3 ? 3 : R() < 0.38 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const axis = V(R() - 0.5, R() - 0.5, R() - 0.5).cross(dir).normalize();
      const ang = (depth === 0 ? 0.6 : 0.42) + R() * 0.45;
      const nd = dir.clone().applyAxisAngle(axis, ang).applyAxisAngle(dir, i * 2.1 + R());
      if (depth < 4) nd.y = Math.max(nd.y, 0.14);
      nd.normalize();
      grow(cur, nd, len * (0.7 + R() * 0.12), rad * (0.6 + R() * 0.08), depth + 1, s1);
    }

    if (depth >= 4 && depth < options.maxDepth - 1 && R() < options.twigChance) {
      const k = 1 + ((R() * (pts.length - 2)) | 0);
      const nd = dir
        .clone()
        .applyAxisAngle(V(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), 0.9)
        .normalize();
      grow(pts[k], nd, len * 0.55, rad * 0.45, depth + 2, dist[k]);
    }
  };

  // Starts below the soil so the trunk emerges from the ground with no visible roots.
  const [dx, dy, dz] = T.trunk.direction;
  grow(V(0, T.trunk.startDepth, 0), V(dx, dy, dz).normalize(), options.trunkLength, options.trunkRadius, 0, 0);

  let height = 0;
  let radius = 0;
  for (const t of tips) {
    height = Math.max(height, t.position.y);
    radius = Math.max(radius, Math.hypot(t.position.x, t.position.z));
  }
  return { branches, tips, maxDist, height: height + 0.2, radius: radius + 0.2 };
}

/** Line segments for every branch, used for the glowing skeleton and the finest twigs. */
export function buildSkeletonGeometry(tree: TreeData) {
  const pos: number[] = [];
  const aS: number[] = [];
  const aD: number[] = [];
  for (const b of tree.branches) {
    for (let i = 1; i < b.points.length; i++) {
      const a = b.points[i - 1];
      const c = b.points[i];
      pos.push(a.x, a.y, a.z, c.x, c.y, c.z);
      aS.push(b.dist[i - 1] / tree.maxDist, b.dist[i] / tree.maxDist);
      aD.push(b.depth, b.depth);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aS", new THREE.Float32BufferAttribute(aS, 1));
  g.setAttribute("aD", new THREE.Float32BufferAttribute(aD, 1));
  return g;
}

/**
 * All tubes merged into one indexed BufferGeometry (one draw call). Each vertex carries
 * its normalized path distance (aS), branch depth (aD) and a per-branch random (aR).
 */
export function buildBranchTubes(tree: TreeData, minDepth: number, maxDepth: number, radialScale = 1) {
  const list = tree.branches.filter((b) => b.depth >= minDepth && b.depth <= maxDepth);
  const specs = list.map((b) => ({
    b,
    seg: Math.max(4, b.points.length * 3),
    rs: Math.max(4, Math.round((b.depth < 2 ? 14 : b.depth < 4 ? 9 : 6) * radialScale)),
  }));
  let vCount = 0;
  let iCount = 0;
  for (const s of specs) {
    vCount += (s.seg + 1) * (s.rs + 1);
    iCount += s.seg * s.rs * 6;
  }
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const aS = new Float32Array(vCount);
  const aD = new Float32Array(vCount);
  const aR = new Float32Array(vCount);
  const idx = new Uint32Array(iCount);
  const rand = createRng(99);
  const P = new THREE.Vector3();

  let v = 0;
  let ii = 0;
  for (const { b, seg, rs } of specs) {
    const curve = new THREE.CatmullRomCurve3(b.points, false, "centripetal");
    const frames = curve.computeFrenetFrames(seg, false);
    const d0 = b.dist[0];
    const d1 = b.dist[b.dist.length - 1];
    const around = Math.max(1, Math.round(b.r0 * 14));
    const br = rand();
    const base = v;
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      curve.getPointAt(u, P);
      let r = lerp(b.r0, b.r1, u);
      // Slight flare where the trunk meets the soil; no exposed roots.
      if (b.depth === 0) r *= 1 + T.trunk.baseFlare * (1 - smoothstep(0, 0.2, u));
      const N = frames.normals[i];
      const B = frames.binormals[i];
      const s = lerp(d0, d1, u);
      for (let j = 0; j <= rs; j++) {
        const a = (j / rs) * Math.PI * 2;
        const sin = Math.sin(a);
        const cos = -Math.cos(a);
        const nx = cos * N.x + sin * B.x;
        const ny = cos * N.y + sin * B.y;
        const nz = cos * N.z + sin * B.z;
        pos[v * 3] = P.x + nx * r;
        pos[v * 3 + 1] = P.y + ny * r;
        pos[v * 3 + 2] = P.z + nz * r;
        nor[v * 3] = nx;
        nor[v * 3 + 1] = ny;
        nor[v * 3 + 2] = nz;
        uv[v * 2] = (j / rs) * around;
        uv[v * 2 + 1] = s * 2.2;
        aS[v] = s / tree.maxDist;
        aD[v] = b.depth;
        aR[v] = br;
        v++;
      }
    }
    for (let i = 1; i <= seg; i++) {
      for (let j = 1; j <= rs; j++) {
        const a = base + (rs + 1) * (i - 1) + (j - 1);
        const bb = base + (rs + 1) * i + (j - 1);
        const c = base + (rs + 1) * i + j;
        const d = base + (rs + 1) * (i - 1) + j;
        idx[ii++] = a;
        idx[ii++] = bb;
        idx[ii++] = d;
        idx[ii++] = bb;
        idx[ii++] = c;
        idx[ii++] = d;
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("aS", new THREE.BufferAttribute(aS, 1));
  g.setAttribute("aD", new THREE.BufferAttribute(aD, 1));
  g.setAttribute("aR", new THREE.BufferAttribute(aR, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

export const PINKS = [
  "#e8407e", "#ff4f8b", "#ff6f9f", "#ff8fb5", "#ffa6c4",
  "#ffbcd3", "#ffd2e1", "#f7a1c0", "#f26fa0", "#d9467f", "#fff1f5", "#ffc9dc",
].map((h) => new THREE.Color(h));

export interface SpriteCloud {
  count: number;
  position: Float32Array;
  /** Normalized branch distance, drives inner-to-outer appearance. */
  dist: Float32Array;
  /** Per-sprite random. */
  rand: Float32Array;
  color: Float32Array;
}

/** Blossom sprites clustered at the twig tips (inner branches open first via `dist`). */
export function generateBlossoms(tree: TreeData, density: number, seed = 4242): SpriteCloud {
  const R = createRng(seed);
  const raw: number[][] = [];
  for (const tp of tree.tips) {
    const base = tp.depth >= 8 ? 3 : 2;
    const n = Math.max(1, Math.round(base * density + (R() < (base * density) % 1 ? 1 : 0)));
    for (let i = 0; i < n; i++) {
      raw.push([
        tp.position.x + (R() - 0.5) * 0.34,
        tp.position.y + (R() - 0.35) * 0.26,
        tp.position.z + (R() - 0.5) * 0.34,
        tp.dist / tree.maxDist,
        R(),
      ]);
    }
  }
  for (const b of tree.branches) {
    if (b.depth < 6) continue;
    for (let i = 1; i < b.points.length; i++) {
      if (R() > 0.3 * density) continue;
      const p = b.points[i];
      raw.push([p.x + (R() - 0.5) * 0.2, p.y + (R() - 0.5) * 0.16, p.z + (R() - 0.5) * 0.2, b.dist[i] / tree.maxDist, R()]);
    }
  }
  const count = raw.length;
  const position = new Float32Array(count * 3);
  const dist = new Float32Array(count);
  const rand = new Float32Array(count);
  const color = new Float32Array(count * 3);
  raw.forEach((b, i) => {
    position.set([b[0], b[1], b[2]], i * 3);
    dist[i] = b[3];
    rand[i] = b[4];
    // Shade varies in smooth patches per branch cluster plus a little per-flower jitter.
    const k =
      Math.floor(b[0] * 1.6) * 7 +
      Math.floor(b[1] * 1.6) * 13 +
      Math.floor(b[2] * 1.6) * 5 +
      (R() < 0.35 ? (R() * 4) | 0 : 0);
    const c = PINKS[((k % PINKS.length) + PINKS.length) % PINKS.length];
    color.set([c.r, c.g, c.b], i * 3);
  });
  return { count, position, dist, rand, color };
}

/** Small leaves around twigs; their colours come from the season palette in the shader. */
export function generateLeaves(tree: TreeData, density: number, seed = 777): SpriteCloud {
  const R = createRng(seed);
  const raw: number[][] = [];
  for (const tp of tree.tips) {
    const n = R() < density ? 2 : 1;
    for (let i = 0; i < n; i++) {
      raw.push([
        tp.position.x + (R() - 0.5) * 0.42,
        tp.position.y + (R() - 0.5) * 0.3,
        tp.position.z + (R() - 0.5) * 0.42,
        tp.dist / tree.maxDist,
        R(),
      ]);
    }
  }
  for (const b of tree.branches) {
    if (b.depth < 5) continue;
    for (let i = 1; i < b.points.length; i++) {
      if (R() > 0.4 * density) continue;
      const p = b.points[i];
      raw.push([p.x + (R() - 0.5) * 0.26, p.y + (R() - 0.5) * 0.2, p.z + (R() - 0.5) * 0.26, b.dist[i] / tree.maxDist, R()]);
    }
  }
  const count = raw.length;
  const position = new Float32Array(count * 3);
  const dist = new Float32Array(count);
  const rand = new Float32Array(count);
  const color = new Float32Array(count * 3);
  raw.forEach((b, i) => {
    position.set([b[0], b[1], b[2]], i * 3);
    dist[i] = b[3];
    rand[i] = b[4];
    // x: palette slot, y: brightness jitter, z: spare random.
    color.set([R(), 0.8 + R() * 0.4, R()], i * 3);
  });
  return { count, position, dist, rand, color };
}

/** Spawn points for falling petals, sampled from the blossom cloud and moved by the tree transform. */
export function samplePetalOrigins(
  blossoms: SpriteCloud,
  count: number,
  R: Rng,
  scale = 1,
  offset: readonly [number, number, number] = [0, 0, 0],
) {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = (R() * blossoms.count) | 0;
    out[i * 3] = blossoms.position[k * 3] * scale + offset[0];
    out[i * 3 + 1] = blossoms.position[k * 3 + 1] * scale + offset[1];
    out[i * 3 + 2] = blossoms.position[k * 3 + 2] * scale + offset[2];
  }
  return out;
}
