"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  sakuraConfig,
  SEASON_ORDER,
  type ParticleShape,
  type SeasonLook,
} from "@/src/config/sakura.config";
import { createRng, glsl } from "./procedural";
import {
  createLeafTexture,
  createPetalTexture,
  createSnowflakeTexture,
  createSoftDotTexture,
} from "./proceduralTextures";
import { useSakura, type SakuraStore, type SeasonIndex } from "./sakuraStore";

type WindLook = SeasonLook["background"];

const BG = sakuraConfig.backgroundParticles;
const LOOKS: WindLook[] = SEASON_ORDER.map((name) => sakuraConfig.seasons.looks[name].background);
const SHAPE_ID: Record<ParticleShape, number> = { petal: 0, leaf: 1, snow: 2 };
const WIND_ANGLE = THREE.MathUtils.degToRad(sakuraConfig.wind.angleDeg);

interface WindState {
  shown: SeasonIndex;
  amount: number;
}

type WindUniforms = Record<string, THREE.IUniform>;

function applyLook(u: WindUniforms, look: WindLook) {
  u.uShape.value = SHAPE_ID[look.shape];
  u.uSpeed.value = look.speed;
  u.uSize.value = look.size;
  u.uTumble.value = look.tumble;
  (["uColA", "uColB", "uColC", "uColD"] as const).forEach((k, i) => (u[k].value as THREE.Color).set(look.colors[i]));
}

/**
 * One season at a time: when the season changes, the current particles fade out completely,
 * the look switches, and the new season's particles fade back in with staggered timing.
 */
function stepWind(state: WindState, u: WindUniforms, store: SakuraStore, camera: THREE.PerspectiveCamera, delta: number) {
  const dt = store.clock.paused ? 0 : Math.min(delta, 0.05);
  const target = store.season.to;
  if (target !== state.shown) {
    state.amount = Math.max(0, state.amount - dt / BG.fadeOutSeconds);
    if (state.amount === 0) {
      state.shown = target;
      applyLook(u, LOOKS[target]);
    }
  } else {
    state.amount = Math.min(1, state.amount + dt / BG.fadeInSeconds);
  }
  u.uAmt.value = state.amount;
  u.uTanH.value = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  u.uAspect.value = camera.aspect;
}

interface Props {
  count: number;
}

/**
 * Screen-relative 45° wind: leaves, petals or snow stream from the upper-left to the lower-right
 * across the whole view. Particles live in camera space at real depths, so nearer ones move
 * faster (parallax) and the tree correctly occludes the ones behind it.
 */
export default function SeasonalWind({ count }: Props) {
  const store = useSakura();
  const U = store.uniforms;

  const res = useMemo(() => {
    const R = createRng(4545);
    const geo = new THREE.PlaneGeometry(1, 1);
    const s1 = new Float32Array(count * 4);
    const s2 = new Float32Array(count * 4);
    for (let i = 0; i < s1.length; i++) {
      s1[i] = R();
      s2[i] = R();
    }
    geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(s1, 4));
    geo.setAttribute("aSeed2", new THREE.InstancedBufferAttribute(s2, 4));

    const tex = {
      petal: createPetalTexture(),
      leaf: createLeafTexture(),
      dot: createSoftDotTexture(),
      flake: createSnowflakeTexture(),
    };
    const uniforms: WindUniforms = {
      uTime: U.uTime,
      uPetals: U.uPetals,
      uWind: U.uWind,
      uEnv: U.uEnv,
      uAmt: { value: 0 },
      uTanH: { value: 0.34 },
      uAspect: { value: 1.6 },
      uShape: { value: 0 },
      uSpeed: { value: 1 },
      uSize: { value: 0.08 },
      uTumble: { value: 1 },
      uColA: { value: new THREE.Color() },
      uColB: { value: new THREE.Color() },
      uColC: { value: new THREE.Color() },
      uColD: { value: new THREE.Color() },
      uPetalTex: { value: tex.petal },
      uLeafTex: { value: tex.leaf },
      uDotTex: { value: tex.dot },
      uFlakeTex: { value: tex.flake },
    };
    applyLook(uniforms, LOOKS[0]);

    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        attribute vec4 aSeed2;
        uniform float uTime;
        uniform float uPetals;
        uniform float uWind;
        uniform float uAmt;
        uniform float uTanH;
        uniform float uAspect;
        uniform float uShape;
        uniform float uSpeed;
        uniform float uSize;
        uniform float uTumble;
        uniform vec3 uColA;
        uniform vec3 uColB;
        uniform vec3 uColC;
        uniform vec3 uColD;
        varying vec2 vUv;
        varying vec3 vC;
        varying float vA;
        varying float vCrystal;

        const float NEAR = ${glsl(BG.depth.near)};
        const float FAR = ${glsl(BG.depth.far)};
        const vec2 DIR = vec2(${glsl(Math.cos(WIND_ANGLE))}, ${glsl(-Math.sin(WIND_ANGLE))});
        const vec2 PERP = vec2(${glsl(Math.sin(WIND_ANGLE))}, ${glsl(Math.cos(WIND_ANGLE))});

        mat3 rotXYZ(vec3 r) {
          float cx = cos(r.x), sx = sin(r.x), cy = cos(r.y), sy = sin(r.y), cz = cos(r.z), sz = sin(r.z);
          mat3 X = mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
          mat3 Y = mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy);
          mat3 Z = mat3(cz, sz, 0., -sz, cz, 0., 0., 0., 1.);
          return Z * Y * X;
        }

        void main() {
          vUv = uv;
          float z = mix(NEAR, FAR, pow(aSeed.x, .75));
          float halfH = z * uTanH;
          float ph = aSeed2.z * 6.2831;

          // Wrap box slightly larger than the frustum slice so particles enter and leave off-screen.
          vec2 box = vec2(uAspect, 1.) * 2.5;
          float worldSpeed = (${glsl(BG.speed.min)} + aSeed2.y * ${glsl(BG.speed.max - BG.speed.min)}) * uSpeed * (.85 + .25 * uWind);
          float travel = uTime * worldSpeed / halfH;
          float gust = sin(uTime * .23 + aSeed.x * 4.) * .35 + sin(uTime * .61 + ph) * .08;
          float sway = sin(uTime * (.6 + aSeed2.w * .5) + ph) * (.05 + .06 * uTumble);

          vec2 n = vec2(aSeed.y, aSeed.z) * box + DIR * (travel + gust * worldSpeed / halfH) + PERP * sway;
          n = mod(n, box) - box * .5;
          vec3 center = vec3(n * halfH, -z);

          float t = uTime * (.6 + aSeed2.w * .9);
          vec3 rot = vec3(t * 1.3 + ph, t * .9 + aSeed.y * 6., ph + t * .5) * uTumble;
          rot.z += uTime * .3 * (1. - uTumble) * (aSeed2.w - .5);
          mat3 Rm = rotXYZ(rot);

          float size = uSize * (${glsl(BG.sizeVariance.min)} + aSeed2.x * ${glsl(BG.sizeVariance.max - BG.sizeVariance.min)});
          vec2 shapeScale = uShape < .5 ? vec2(1., 1.4) : uShape < 1.5 ? vec2(.8, 1.1) : vec2(1.);
          vCrystal = step(1.5, uShape) * step(.82, aSeed2.w);
          size *= mix(1., 2.2, vCrystal);
          vec3 local = Rm * vec3(position.xy * shapeScale, 0.) * size;

          float h = fract(aSeed.w * 7.31 + aSeed2.z * 3.7);
          vec3 col = h < .25 ? uColA : h < .5 ? uColB : h < .75 ? uColC : uColD;
          vec3 nrm = Rm * vec3(0., 0., 1.);
          float shade = mix(1., .62 + .38 * abs(nrm.z), uTumble > 0. ? 1. : 0.);
          float depthDim = mix(1., .42, smoothstep(9., FAR, z));
          vC = col * shade * depthDim * ${glsl(BG.brightness)};

          float fade = smoothstep(aSeed.w * .8, aSeed.w * .8 + .2, uAmt);
          vA = fade * uPetals * mix(.9, .55, smoothstep(12., FAR, z));

          gl_Position = projectionMatrix * vec4(center + local * step(.001, vA), 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uPetalTex;
        uniform sampler2D uLeafTex;
        uniform sampler2D uDotTex;
        uniform sampler2D uFlakeTex;
        uniform float uShape;
        uniform float uEnv;
        varying vec2 vUv;
        varying vec3 vC;
        varying float vA;
        varying float vCrystal;
        void main() {
          if (vA < .01) discard;
          vec4 t;
          if (uShape < .5) t = texture2D(uPetalTex, vUv);
          else if (uShape < 1.5) t = texture2D(uLeafTex, vUv);
          else t = mix(texture2D(uDotTex, vUv), texture2D(uFlakeTex, vUv), vCrystal);
          if (t.a < .08) discard;
          gl_FragColor = vec4(t.rgb * vC * (.65 + .35 * uEnv), t.a * vA);
        }
      `,
    });

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    mesh.renderOrder = 9;
    const state: WindState = { shown: 0, amount: 0 };
    return { geo, mat, mesh, tex, state, uniforms };
  }, [count, U]);

  useFrame((s, delta) => stepWind(res.state, res.uniforms, store, s.camera as THREE.PerspectiveCamera, delta));

  useEffect(
    () => () => {
      res.geo.dispose();
      res.mat.dispose();
      res.mesh.dispose();
      Object.values(res.tex).forEach((t) => t.dispose());
    },
    [res],
  );

  return <primitive object={res.mesh} />;
}
