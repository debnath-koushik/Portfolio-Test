"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sakuraConfig } from "@/src/config/sakura.config";
import { createRng, glsl } from "./procedural";
import { samplePetalOrigins, type SpriteCloud } from "./TreeGenerator";
import { createLeafTexture, createPetalTexture } from "./proceduralTextures";
import { useSakura, type SakuraStore } from "./sakuraStore";

/** Tree rotation history so each petal spawns where its blossom was when it detached. */
const HIST_SIZE = 112;
const HIST_STEP = 0.25;

interface RotationHistory {
  values: number[];
  lastSlot: number;
}

function recordRotation(hist: RotationHistory, store: SakuraStore) {
  const slot = Math.floor(store.clock.time / HIST_STEP);
  if (slot === hist.lastSlot) return;
  const rotation = store.clock.rotation;
  // Fill every slot crossed since the last frame (or the whole ring after a long gap).
  const from = slot - hist.lastSlot > HIST_SIZE || hist.lastSlot < 0 ? slot - HIST_SIZE + 1 : hist.lastSlot + 1;
  for (let s = from; s <= slot; s++) hist.values[((s % HIST_SIZE) + HIST_SIZE) % HIST_SIZE] = rotation;
  hist.lastSlot = slot;
}

interface Props {
  blossoms: SpriteCloud;
  count: number;
}

/**
 * Falling petals (spring) or leaves (summer/autumn). Every instance follows a looping
 * fall → land → fade cycle evaluated entirely on the GPU from the pausable clock.
 */
export default function FallingPetals({ blossoms, count }: Props) {
  const store = useSakura();
  const U = store.uniforms;

  const res = useMemo(() => {
    const hist: RotationHistory = { values: new Array<number>(HIST_SIZE).fill(0), lastSlot: -1 };
    const F = sakuraConfig.fallingParticles;
    const { ground, wind, tree } = sakuraConfig;
    const R = createRng(2024);
    const geo = new THREE.PlaneGeometry(F.width, F.height);
    const origins = samplePetalOrigins(blossoms, count, R, tree.scale, tree.position);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = R();
    geo.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(origins, 3));
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
    const petalTex = createPetalTexture();
    const leafTex = createLeafTexture();
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: U.uTime,
        uPetals: U.uPetals,
        uFallAmt: U.uFallAmt,
        uFallShape: U.uFallShape,
        uFallA: U.uFallA,
        uFallB: U.uFallB,
        uFallC: U.uFallC,
        uWind: U.uWind,
        uEnv: U.uEnv,
        uPetalTex: { value: petalTex },
        uLeafTex: { value: leafTex },
        uRotHist: { value: hist.values },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aOrigin;
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uPetals;
        uniform float uFallAmt;
        uniform float uFallShape;
        uniform float uWind;
        uniform vec3 uFallA;
        uniform vec3 uFallB;
        uniform vec3 uFallC;
        uniform float uRotHist[${HIST_SIZE}];
        varying vec2 vUv;
        varying vec3 vC;
        varying float vA;

        float rotationAt(float t) {
          float f = max(t, 0.) / ${HIST_STEP.toFixed(2)};
          float s0 = floor(f);
          int i0 = int(mod(s0, ${HIST_SIZE}.));
          int i1 = int(mod(s0 + 1., ${HIST_SIZE}.));
          return mix(uRotHist[i0], uRotHist[i1], fract(f));
        }

        mat3 rotXYZ(vec3 r) {
          float cx = cos(r.x), sx = sin(r.x), cy = cos(r.y), sy = sin(r.y), cz = cos(r.z), sz = sin(r.z);
          mat3 X = mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
          mat3 Y = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
          mat3 Z = mat3(cz, sz, 0., -sz, cz, 0., 0., 0., 1.);
          return Z * Y * X;
        }

        void main() {
          vUv = uv;
          float speed = ${glsl(F.fallSpeed.min)} + aSeed.z * ${glsl(F.fallSpeed.max - F.fallSpeed.min)};
          float landT = max((aOrigin.y - .1) / speed, .01);
          float period = landT + ${glsl(F.settleSeconds)} + aSeed.x * ${glsl(F.respawnJitter)};
          float life = mod(uTime + aSeed.y * period, period);
          float tt = min(life, landT);
          float settled = step(landT, life);
          float sw = ${glsl(F.sway.min)} + aSeed.x * ${glsl(F.sway.max - F.sway.min)};
          float ph = aSeed.y * 6.283;

          float th = rotationAt(uTime - life);
          float cs = cos(th), sn = sin(th);
          vec3 p = vec3(cs * aOrigin.x + sn * aOrigin.z, aOrigin.y, -sn * aOrigin.x + cs * aOrigin.z);
          p.y -= tt * speed;
          p.x += sin(tt * 1.3 + ph) * sw * .5 + tt * ${glsl(wind.petalDrift[0])} * uWind;
          p.z += cos(tt * 1.1 + ph) * sw * .35 + tt * ${glsl(wind.petalDrift[1])} * uWind;
          float groundY = ${glsl(ground.moundHeight)} * exp(-dot(p.xz, p.xz) * .9) + .03;
          p.y = mix(max(p.y, groundY), groundY, settled);

          vec3 rot = vec3(aSeed.x * 6. + tt * 2.1 * (.6 + aSeed.z), aSeed.y * 6. + tt * 1.4, ph + tt * 1.7);
          rot = mix(rot, vec3(1.5708, rot.y, 0.), settled);
          mat3 Rm = rotXYZ(rot);

          float appear = smoothstep(0., .6, life);
          float lie = 1. - smoothstep(0., ${glsl(F.settleSeconds * 0.85)}, life - landT);
          float onGround = 1. - smoothstep(${glsl(F.groundFadeRadius.min)}, ${glsl(F.groundFadeRadius.max)}, length(p.xz));
          float vis = mix(1., lie * onGround, settled) * appear;
          vA = vis * step(aSeed.w, uFallAmt) * uPetals;

          float h = fract(aSeed.w * 13.7 + aSeed.x * 3.1);
          vec3 col = h < .5 ? mix(uFallA, uFallB, h * 2.) : mix(uFallB, uFallC, (h - .5) * 2.);
          vec3 n = Rm * vec3(0., 0., 1.);
          vC = col * (.6 + .4 * abs(dot(n, normalize(vec3(.5, .8, .4)))));

          vec3 local = Rm * (position * mix(1., ${glsl(F.leafScale)}, uFallShape)) * step(.001, vA);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p + local, 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPetalTex;
        uniform sampler2D uLeafTex;
        uniform float uFallShape;
        uniform float uEnv;
        varying vec2 vUv;
        varying vec3 vC;
        varying float vA;
        void main() {
          if (vA < .01) discard;
          vec4 t = mix(texture2D(uPetalTex, vUv), texture2D(uLeafTex, vUv), uFallShape);
          if (t.a < .1) discard;
          gl_FragColor = vec4(t.rgb * vC * (.6 + .4 * uEnv), t.a * vA);
        }
      `,
    });
    return { geo, mat, petalTex, leafTex, hist };
  }, [blossoms, count, U]);

  useFrame(() => recordRotation(res.hist, store));

  useEffect(
    () => () => {
      res.geo.dispose();
      res.mat.dispose();
      res.petalTex.dispose();
      res.leafTex.dispose();
    },
    [res],
  );

  return <instancedMesh args={[res.geo, res.mat, count]} frustumCulled={false} renderOrder={7} />;
}
