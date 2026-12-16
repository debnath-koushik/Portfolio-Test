"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { sakuraConfig } from "@/src/config/sakura.config";
import { createRng, fbm2D, glsl, groundHeightAt, groundRadiusAt, smoothstep } from "./procedural";
import { createPetalTexture } from "./proceduralTextures";
import { useSakura } from "./sakuraStore";

const GROUND = sakuraConfig.ground;

const RINGS = 30;
const SEGMENTS = 144;

function buildGroundGeometry() {
  const vCount = 1 + RINGS * SEGMENTS;
  const pos = new Float32Array(vCount * 3);
  const col = new Float32Array(vCount * 4);
  const snow = new Float32Array(vCount);
  const soil = new THREE.Color(GROUND.colors.soil);
  const dark = new THREE.Color(GROUND.colors.dark);
  const light = new THREE.Color(GROUND.colors.light);
  const moss = new THREE.Color(GROUND.colors.moss);
  const tmp = new THREE.Color();

  const write = (i: number, x: number, z: number, f: number) => {
    const y = groundHeightAt(x, z);
    pos.set([x, y, z], i * 3);
    const n = fbm2D(x * 1.4 + 3, z * 1.4 + 7, 4);
    const m = fbm2D(x * 0.8 - 9, z * 0.8 + 1, 3);
    tmp.copy(soil).lerp(n < 0.5 ? dark : light, Math.abs(n - 0.5) * 1.6);
    tmp.lerp(moss, smoothstep(0.5, 0.68, m) * 0.75);
    col.set([tmp.r, tmp.g, tmp.b, 1 - smoothstep(GROUND.fadeStart, 1, f)], i * 4);
    snow[i] = 0.55 + fbm2D(x * 2.1 + 20, z * 2.1, 3) * 0.6;
  };

  write(0, 0, 0, 0);
  for (let r = 1; r <= RINGS; r++) {
    const f = r / RINGS;
    for (let s = 0; s < SEGMENTS; s++) {
      const a = (s / SEGMENTS) * Math.PI * 2;
      const outer = groundRadiusAt(a) * GROUND.outerScale;
      const rr = outer * Math.pow(f, 1.15);
      write(1 + (r - 1) * SEGMENTS + s, Math.cos(a) * rr, Math.sin(a) * rr, f);
    }
  }

  const idx: number[] = [];
  for (let s = 0; s < SEGMENTS; s++) idx.push(0, 1 + ((s + 1) % SEGMENTS), 1 + s);
  for (let r = 1; r < RINGS; r++) {
    for (let s = 0; s < SEGMENTS; s++) {
      const a = 1 + (r - 1) * SEGMENTS + s;
      const b = 1 + (r - 1) * SEGMENTS + ((s + 1) % SEGMENTS);
      const c = 1 + r * SEGMENTS + s;
      const d = 1 + r * SEGMENTS + ((s + 1) % SEGMENTS);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 4));
  g.setAttribute("aSnow", new THREE.BufferAttribute(snow, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

interface Props {
  canopyRadius: number;
  groundPetals: number;
  shadows: boolean;
}

export default function NaturalGround({ canopyRadius, groundPetals, shadows }: Props) {
  const { uniforms: U } = useSakura();

  const res = useMemo(() => {
    const ground = buildGroundGeometry();
    const groundMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      roughness: 1,
      metalness: 0,
    });
    groundMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uSnow: U.uSnow,
        uEnv: U.uEnv,
        uBlossomAmt: U.uBlossomAmt,
        uLeafAmt: U.uLeafAmt,
        uCanopyR: { value: canopyRadius },
      });
      sh.vertexShader =
        "attribute float aSnow;\nvarying float vSnow;\nvarying vec2 vLocal;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvSnow = aSnow; vLocal = position.xz;",
        );
      sh.fragmentShader =
        "uniform float uSnow;\nuniform float uEnv;\nuniform float uBlossomAmt;\nuniform float uLeafAmt;\nuniform float uCanopyR;\nvarying float vSnow;\nvarying vec2 vLocal;\n" +
        sh.fragmentShader.replace(
          "#include <color_fragment>",
          /* glsl */ `#include <color_fragment>
          float rr = length(vLocal);
          float canopy = (1. - smoothstep(.25 * uCanopyR, 1.1 * uCanopyR, rr)) * .55 * max(uBlossomAmt * .9, uLeafAmt) * uEnv;
          diffuseColor.rgb *= 1. - canopy;
          float snowMask = uSnow * smoothstep(.45, .8, vSnow + uSnow * .25);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .45, .5), snowMask);
          diffuseColor.a *= uEnv;`,
        );
    };
    groundMat.customProgramCacheKey = () => "sakura-ground";

    // Settled petals / leaves carpet.
    const R = createRng(31);
    const pp = new Float32Array(groundPetals * 3);
    const pr = new Float32Array(groundPetals);
    for (let i = 0; i < groundPetals; i++) {
      const a = R() * Math.PI * 2;
      const r = Math.sqrt(R()) * groundRadiusAt(a) * 0.95;
      const x = Math.cos(a) * r + 0.3;
      const z = Math.sin(a) * r;
      pp.set([x, groundHeightAt(x, z) + 0.025, z], i * 3);
      pr[i] = R();
    }
    const petalGeo = new THREE.BufferGeometry();
    petalGeo.setAttribute("position", new THREE.BufferAttribute(pp, 3));
    petalGeo.setAttribute("aR", new THREE.BufferAttribute(pr, 1));
    const petalTex = createPetalTexture();
    const petalMat = new THREE.ShaderMaterial({
      uniforms: {
        uPetals: U.uPetals,
        uGroundCover: U.uGroundCover,
        uSnow: U.uSnow,
        uPx: U.uPx,
        uFallA: U.uFallA,
        uFallB: U.uFallB,
        uFallC: U.uFallC,
        uTex: { value: petalTex },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aR;
        uniform float uPetals;
        uniform float uGroundCover;
        uniform float uSnow;
        uniform float uPx;
        uniform vec3 uFallA;
        uniform vec3 uFallB;
        uniform vec3 uFallC;
        varying float vA;
        varying vec3 vC;
        void main() {
          vA = step(aR, uPetals * uGroundCover * (1. - uSnow * .85));
          float h = fract(aR * 37.);
          vC = (h < .5 ? mix(uFallA, uFallB, h * 2.) : mix(uFallB, uFallC, (h - .5) * 2.)) * .55;
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = ${glsl(sakuraConfig.fallingParticles.settled.size)} * uPx * .55 / -mv.z * vA;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying float vA;
        varying vec3 vC;
        void main() {
          if (vA < .5) discard;
          vec4 t = texture2D(uTex, gl_PointCoord);
          if (t.a < .1) discard;
          gl_FragColor = vec4(t.rgb * vC, t.a * .85);
        }
      `,
    });

    return { ground, groundMat, petalGeo, petalMat, petalTex };
  }, [canopyRadius, groundPetals, U]);

  useEffect(
    () => () => {
      res.ground.dispose();
      res.groundMat.dispose();
      res.petalGeo.dispose();
      res.petalMat.dispose();
      res.petalTex.dispose();
    },
    [res],
  );

  return (
    <group>
      <mesh geometry={res.ground} material={res.groundMat} receiveShadow={shadows} renderOrder={0} />
      <points geometry={res.petalGeo} material={res.petalMat} renderOrder={2} frustumCulled={false} />
    </group>
  );
}
