"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { sakuraConfig } from "@/src/config/sakura.config";
import { glsl } from "./procedural";
import type { SpriteCloud } from "./TreeGenerator";
import { createFlowerTexture } from "./proceduralTextures";
import { useSakura } from "./sakuraStore";

/** Shared lighting helper for canopy sprites: brighter on the key-light side and the crown. */
export const SPRITE_SHADE = /* glsl */ `
  float spriteShade(vec3 world, float crownY) {
    vec3 L = normalize(vec3(.55, .75, .45));
    vec3 outward = normalize(vec3(world.x, (world.y - crownY) * .7, world.z) + 1e-4);
    float side = max(dot(outward, L), 0.);
    float top = smoothstep(crownY - 2.2, crownY + 1.6, world.y);
    return .62 + .3 * side + .12 * top;
  }
`;

interface Props {
  cloud: SpriteCloud;
  crownY: number;
  /** Tree scale, so sprites grow and shrink with the branches. */
  sizeScale: number;
}

export default function BlossomParticles({ cloud, crownY, sizeScale }: Props) {
  const { uniforms: U } = useSakura();

  const res = useMemo(() => {
    const B = sakuraConfig.blossoms;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(cloud.position, 3));
    g.setAttribute("aS", new THREE.BufferAttribute(cloud.dist, 1));
    g.setAttribute("aR", new THREE.BufferAttribute(cloud.rand, 1));
    g.setAttribute("aC", new THREE.BufferAttribute(cloud.color, 3));
    const tex = createFlowerTexture();
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uBloom: U.uBloom,
        uTime: U.uTime,
        uPx: U.uPx,
        uBlossomAmt: U.uBlossomAmt,
        uBlossomTint: U.uBlossomTint,
        uWind: U.uWind,
        uTex: { value: tex },
        uCrownY: { value: crownY },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aS;
        attribute float aR;
        attribute vec3 aC;
        uniform float uBloom;
        uniform float uTime;
        uniform float uPx;
        uniform float uBlossomAmt;
        uniform float uWind;
        uniform float uCrownY;
        varying vec3 vC;
        varying float vA;
        varying float vRot;
        varying float vShade;
        ${SPRITE_SHADE}
        void main() {
          float t0 = aS * .75 + aR * .22;
          float open = smoothstep(t0, t0 + .08, uBloom);
          float k = fract(aR * 7.137 + .31);
          float season = smoothstep(k * .9, k * .9 + .1, uBlossomAmt);
          vA = open * season;
          vC = aC;
          vec3 p = position + vec3(sin(uTime * 1.3 + aR * 30.), 0., cos(uTime * 1.1 + aR * 20.)) * ${glsl(B.sway)} * uWind;
          vec4 world = modelMatrix * vec4(p, 1.);
          vShade = spriteShade(world.xyz, uCrownY);
          vec4 mv = viewMatrix * world;
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(
            (${glsl(B.size)} + aR * ${glsl(B.sizeVariance)}) * ${glsl(sizeScale)} * vA * uPx * .55 / -mv.z,
            ${glsl(B.maxPixelSize)} * uPx / 596.
          );
          vRot = aR * 6.283 + uTime * .2;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        uniform vec3 uBlossomTint;
        varying vec3 vC;
        varying float vA;
        varying float vRot;
        varying float vShade;
        void main() {
          if (vA < .01) discard;
          vec2 c = gl_PointCoord - .5;
          float s = sin(vRot), co = cos(vRot);
          c = mat2(co, -s, s, co) * c;
          vec4 t = texture2D(uTex, c + .5);
          if (t.a < .05) discard;
          gl_FragColor = vec4(t.rgb * vC * uBlossomTint * vShade * 1.05, t.a * vA);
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

  return <points geometry={res.g} material={res.m} renderOrder={6} frustumCulled={false} />;
}
