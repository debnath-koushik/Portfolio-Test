"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { sakuraConfig } from "@/src/config/sakura.config";
import { glsl } from "./procedural";
import type { SpriteCloud } from "./TreeGenerator";
import { createLeafTexture } from "./proceduralTextures";
import { SPRITE_SHADE } from "./BlossomParticles";
import { useSakura } from "./sakuraStore";

interface Props {
  cloud: SpriteCloud;
  crownY: number;
  sizeScale: number;
}

/**
 * Leaf sprites between the blossom clusters. Density and colour follow the season
 * (sparse fresh green → dense summer green → autumn mix → nearly bare).
 */
export default function SeasonalFoliage({ cloud, crownY, sizeScale }: Props) {
  const { uniforms: U } = useSakura();

  const res = useMemo(() => {
    const L = sakuraConfig.leaves;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(cloud.position, 3));
    g.setAttribute("aS", new THREE.BufferAttribute(cloud.dist, 1));
    g.setAttribute("aR", new THREE.BufferAttribute(cloud.rand, 1));
    g.setAttribute("aC", new THREE.BufferAttribute(cloud.color, 3));
    const tex = createLeafTexture();
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uBloom: U.uBloom,
        uTime: U.uTime,
        uPx: U.uPx,
        uLeafAmt: U.uLeafAmt,
        uLeafA: U.uLeafA,
        uLeafB: U.uLeafB,
        uLeafC: U.uLeafC,
        uWind: U.uWind,
        uEnv: U.uEnv,
        uTex: { value: tex },
        uCrownY: { value: crownY },
      },
      transparent: false,
      depthWrite: true,
      vertexShader: /* glsl */ `
        attribute float aS;
        attribute float aR;
        attribute vec3 aC;
        uniform float uBloom;
        uniform float uTime;
        uniform float uPx;
        uniform float uLeafAmt;
        uniform float uWind;
        uniform float uCrownY;
        uniform vec3 uLeafA;
        uniform vec3 uLeafB;
        uniform vec3 uLeafC;
        varying vec3 vC;
        varying float vA;
        varying float vRot;
        ${SPRITE_SHADE}
        void main() {
          float t0 = aS * .8 + aR * .15 + .02;
          float open = smoothstep(t0, t0 + .1, uBloom);
          float k = fract(aR * 5.71 + .13);
          float season = smoothstep(k * .92, k * .92 + .08, uLeafAmt);
          vA = open * season;
          float h = aC.x;
          vec3 col = h < .5 ? mix(uLeafA, uLeafB, h * 2.) : mix(uLeafB, uLeafC, (h - .5) * 2.);
          vec3 p = position + vec3(sin(uTime * 1.6 + aR * 25.), sin(uTime * 2.1 + aR * 13.) * .5, cos(uTime * 1.2 + aR * 17.)) * ${glsl(L.sway)} * uWind;
          vec4 world = modelMatrix * vec4(p, 1.);
          vC = col * aC.y * spriteShade(world.xyz, uCrownY);
          vec4 mv = viewMatrix * world;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(
            (${glsl(L.size)} + aR * ${glsl(L.sizeVariance)}) * ${glsl(sizeScale)} * vA * uPx * .55 / -mv.z,
            ${glsl(L.maxPixelSize)} * uPx / 596.
          );
          vRot = aC.z * 6.283 + sin(uTime * 1.7 + aR * 40.) * .25 * uWind;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        uniform float uEnv;
        varying vec3 vC;
        varying float vA;
        varying float vRot;
        void main() {
          if (vA < .01) discard;
          vec2 c = gl_PointCoord - .5;
          float s = sin(vRot), co = cos(vRot);
          c = mat2(co, -s, s, co) * c;
          vec4 t = texture2D(uTex, c + .5);
          if (t.a < .5) discard;
          gl_FragColor = vec4(t.rgb * vC * (.5 + .5 * uEnv), 1.);
        }
      `,
    });
    return { g, m, tex };
  }, [cloud, crownY, sizeScale, U]);

  useEffect(
    () => () => {
      res.g.dispose();
      res.m.dispose();
      res.tex.dispose();
    },
    [res],
  );

  return <points geometry={res.g} material={res.m} renderOrder={5} frustumCulled={false} />;
}
