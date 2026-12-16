"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { sakuraConfig } from "@/src/config/sakura.config";
import { createRng, glsl, groundHeightAt, groundRadiusAt, inRange } from "./procedural";
import type { RockPlacement } from "./Rocks";
import { useSakura } from "./sakuraStore";

const GC = sakuraConfig.grass;
const GREENS = GC.colors.map((h) => new THREE.Color(h));

function bladeGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 1, 4);
  g.translate(0, 0.5, 0);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) * (1 - y * 0.92));
  }
  g.computeVertexNormals();
  return g;
}

interface Props {
  count: number;
  rocks: RockPlacement[];
}

/** Clustered grass patches; blades sway in the vertex shader and grow in with the wood stage. */
export default function Grass({ count, rocks }: Props) {
  const { uniforms: U } = useSakura();

  const res = useMemo(() => {
    const R = createRng(616);
    const geo = bladeGeometry();
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uTime: U.uTime,
        uWind: U.uWind,
        uGrassGrow: U.uGrassGrow,
        uGrassTint: U.uGrassTint,
        uSnow: U.uSnow,
      });
      sh.vertexShader =
        "uniform float uTime;\nuniform float uWind;\nuniform float uGrassGrow;\nvarying float vH;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          /* glsl */ `#include <begin_vertex>
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float grow = clamp(uGrassGrow * 1.4 - fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5) * .4, 0., 1.);
          transformed.y *= grow;
          float h = transformed.y;
          float sway = sin(uTime * 1.8 + ip.x * 1.7 + ip.z * 1.3) * .5 + sin(uTime * 3.1 + ip.z * 4.) * .2;
          transformed.x += sway * h * h * ${glsl(GC.sway)} * uWind;
          transformed.z += cos(uTime * 1.4 + ip.x * 2.) * h * h * ${glsl(GC.sway * 0.34)} * uWind;
          vH = position.y;`,
        );
      sh.fragmentShader =
        "uniform vec3 uGrassTint;\nuniform float uSnow;\nvarying float vH;\n" +
        sh.fragmentShader.replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          diffuseColor.rgb *= uGrassTint * (.35 + .55 * vH);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .86, .94), uSnow * smoothstep(.4, 1., vH) * .7);`,
        );
    };
    mat.customProgramCacheKey = () => "sakura-grass";

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    const centers: { x: number; z: number; spread: number }[] = [];
    for (const r of rocks) centers.push({ x: r.x, z: r.z, spread: r.size + 0.35 });
    for (let i = 0; i < GC.patches; i++) {
      const a = R() * Math.PI * 2;
      const rr = 0.35 + Math.sqrt(R()) * groundRadiusAt(a) * 0.82;
      centers.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, spread: inRange(GC.patchSpread, R()) });
    }

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const ctr = centers[(R() * centers.length) | 0];
      let x = 0;
      let z = 0;
      for (let k = 0; k < 6; k++) {
        const a = R() * Math.PI * 2;
        const d = Math.abs((R() + R() + R()) / 3 - 0.5) * 2 * ctr.spread * 1.6;
        x = ctr.x + Math.cos(a) * d;
        z = ctr.z + Math.sin(a) * d;
        const tooClose = rocks.some((r) => Math.hypot(r.x - x, r.z - z) < r.size * 0.85);
        const ang = Math.atan2(z, x);
        if (!tooClose && Math.hypot(x, z) > 0.28 && Math.hypot(x, z) < groundRadiusAt(ang) * 1.05) break;
      }
      const h = inRange(GC.height, Math.pow(R(), 1.8));
      p.set(x, groundHeightAt(x, z) - 0.01, z);
      q.setFromEuler(e.set((R() - 0.5) * 0.5, R() * Math.PI * 2, (R() - 0.5) * 0.5));
      s.set(inRange(GC.width, R()), h, 1);
      mesh.setMatrixAt(i, m.compose(p, q, s));
      mesh.setColorAt(i, c.copy(GREENS[(R() * GREENS.length) | 0]).multiplyScalar(0.8 + R() * 0.35));
    }
    mesh.frustumCulled = false;
    return { geo, mat, mesh };
  }, [count, rocks, U]);

  useEffect(
    () => () => {
      res.geo.dispose();
      res.mat.dispose();
      res.mesh.dispose();
    },
    [res],
  );

  return <primitive object={res.mesh} />;
}
