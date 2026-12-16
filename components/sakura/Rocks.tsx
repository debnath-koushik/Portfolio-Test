"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { sakuraConfig } from "@/src/config/sakura.config";
import { createRng, groundHeightAt, inRange, smoothstep, type Rng } from "./procedural";
import { useSakura } from "./sakuraStore";

const RC = sakuraConfig.rocks;
const ROCK_TONES = RC.tones.map((h) => new THREE.Color(h));

export interface RockPlacement {
  x: number;
  z: number;
  size: number;
}

/** Deterministic rock layout around the trunk, shared with the grass so patches hug the stones. */
export function layoutRocks(seed = 88): RockPlacement[] {
  const R = createRng(seed);
  const rocks: RockPlacement[] = [];
  let guard = 0;
  while (rocks.length < RC.count && guard++ < 400) {
    const a = R() * Math.PI * 2;
    const r = inRange(RC.distance, Math.pow(R(), 0.8));
    const size = inRange(rocks.length < RC.largeCount ? RC.largeSize : RC.smallSize, R());
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (rocks.some((o) => Math.hypot(o.x - x, o.z - z) < (o.size + size) * 1.5)) continue;
    rocks.push({ x, z, size });
  }
  return rocks;
}

function lumpy(R: Rng) {
  const waves = Array.from({ length: 5 }, () => ({
    k: new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(1.5 + R() * 3),
    p: R() * Math.PI * 2,
    a: 0.05 + R() * 0.09,
  }));
  return (n: THREE.Vector3) => 1 + waves.reduce((s, w) => s + Math.sin(n.dot(w.k) + w.p) * w.a, 0);
}

function buildRock(R: Rng, placement: RockPlacement) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const pos = g.attributes.position;
  const shape = lumpy(R);
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    n.fromBufferAttribute(pos, i).normalize();
    const d = shape(n);
    pos.setXYZ(i, n.x * d, n.y * d, n.z * d);
  }
  const s = placement.size;
  g.scale(s * (0.9 + R() * 0.5), s * (0.5 + R() * 0.3), s * (0.8 + R() * 0.4));
  g.rotateZ((R() - 0.5) * 0.4);
  g.rotateY(R() * Math.PI * 2);
  g.translate(placement.x, groundHeightAt(placement.x, placement.z) - s * 0.18, placement.z);
  g.computeVertexNormals();

  const tone = ROCK_TONES[(R() * ROCK_TONES.length) | 0];
  const col = new Float32Array(pos.count * 3);
  const nor = g.attributes.normal;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    // One shade per face keeps the faceted, weathered look.
    const ny = (nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2)) / 3;
    const k = (0.72 + R() * 0.2) * (0.75 + 0.4 * smoothstep(-0.4, 1, ny));
    c.copy(tone).multiplyScalar(k);
    for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (i + j) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

interface Props {
  rocks: RockPlacement[];
  pebbles: number;
  shadows: boolean;
}

export default function Rocks({ rocks, pebbles, shadows }: Props) {
  const { uniforms: U } = useSakura();

  const res = useMemo(() => {
    const R = createRng(512);
    const parts = rocks.map((p) => buildRock(R, p));
    const geo = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    if (!geo) throw new Error("rock merge failed");

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
      flatShading: true,
      transparent: true,
    });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uSnow = U.uSnow;
      sh.uniforms.uEnv = U.uEnv;
      sh.vertexShader =
        "varying float vUp;\n" +
        sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvUp = normal.y;");
      sh.fragmentShader =
        "uniform float uSnow;\nuniform float uEnv;\nvarying float vUp;\n" +
        sh.fragmentShader.replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .53, .58), uSnow * smoothstep(.45, .85, vUp));
          diffuseColor.a *= uEnv;`,
        );
    };
    mat.customProgramCacheKey = () => "sakura-rock";

    const wire = new THREE.ShaderMaterial({
      uniforms: { uGrow: U.uGrow, uWood: U.uWood },
      wireframe: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: /* glsl */ `
        uniform float uGrow;
        uniform float uWood;
        void main() {
          float a = smoothstep(0., .12, uGrow) * (1. - smoothstep(.25, .8, uWood)) * .55;
          if (a < .01) discard;
          gl_FragColor = vec4(.42, 1., .54, a);
        }
      `,
    });

    const pebbleGeo = new THREE.DodecahedronGeometry(1, 0);
    pebbleGeo.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(pebbleGeo.attributes.position.count * 3).fill(1), 3),
    );
    const pebbleMesh = new THREE.InstancedMesh(pebbleGeo, mat, pebbles);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const sc = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i < pebbles; i++) {
      const near = rocks[(R() * rocks.length) | 0];
      const cluster = R() < 0.6;
      const a = R() * Math.PI * 2;
      const r = cluster ? near.size * 1.2 + R() * 0.45 : 0.4 + Math.sqrt(R()) * 2.6;
      const x = (cluster ? near.x : 0) + Math.cos(a) * r;
      const z = (cluster ? near.z : 0) + Math.sin(a) * r;
      const s = inRange(RC.pebbleSize, Math.pow(R(), 2));
      p.set(x, groundHeightAt(x, z) + s * 0.2, z);
      q.setFromEuler(e.set(R() * 3, R() * 3, R() * 3));
      sc.set(s * (1 + R() * 0.5), s * (0.5 + R() * 0.4), s);
      pebbleMesh.setMatrixAt(i, m.compose(p, q, sc));
      pebbleMesh.setColorAt(i, ROCK_TONES[(R() * ROCK_TONES.length) | 0].clone().multiplyScalar(0.8 + R() * 0.3));
    }
    pebbleMesh.castShadow = false;
    pebbleMesh.receiveShadow = shadows;

    return { geo, mat, wire, pebbleGeo, pebbleMesh };
  }, [rocks, pebbles, shadows, U]);

  useEffect(
    () => () => {
      res.geo.dispose();
      res.mat.dispose();
      res.wire.dispose();
      res.pebbleGeo.dispose();
      res.pebbleMesh.dispose();
    },
    [res],
  );

  return (
    <group>
      <mesh geometry={res.geo} material={res.mat} castShadow={shadows} receiveShadow={shadows} renderOrder={1} />
      <mesh geometry={res.geo} material={res.wire} renderOrder={3} />
      <primitive object={res.pebbleMesh} />
    </group>
  );
}
