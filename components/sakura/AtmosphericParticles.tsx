"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { sakuraConfig } from "@/src/config/sakura.config";
import { createRng, glsl } from "./procedural";

const D = sakuraConfig.atmosphere.dust;
const S = sakuraConfig.atmosphere.snow;
import { createSoftDotTexture } from "./proceduralTextures";
import { useSakura } from "./sakuraStore";

interface Props {
  dust: number;
  snow: number;
}

/** Sky dome gradient, floating dust motes and seasonal snowfall, all in world space. */
export default function AtmosphericParticles({ dust, snow }: Props) {
  const { uniforms: U } = useSakura();

  const res = useMemo(() => {
    const R = createRng(9001);
    const dot = createSoftDotTexture();

    const skyGeo = new THREE.SphereGeometry(80, 48, 24);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: { uSkyTop: U.uSkyTop, uSkyGlow: U.uSkyGlow, uEnv: U.uEnv },
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSkyTop;
        uniform vec3 uSkyGlow;
        uniform float uEnv;
        varying vec3 vDir;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          vec3 d = normalize(vDir);
          float horizon = exp(-pow(d.y - .06, 2.) * 9.);
          float behind = .55 + .45 * smoothstep(-.2, 1., -d.z);
          float glow = horizon * behind * (.35 + .65 * uEnv);
          vec3 col = mix(uSkyTop, uSkyGlow, glow);
          col *= 1. - .5 * smoothstep(.2, -.6, d.y);
          col += (hash(gl_FragCoord.xy) - .5) / 255.;
          gl_FragColor = vec4(col, 1.);
        }
      `,
    });

    const dustPos = new Float32Array(dust * 3);
    const dustSeed = new Float32Array(dust);
    for (let i = 0; i < dust; i++) {
      dustPos.set([(R() - 0.5) * D.area[0], R() * D.area[1], (R() - 0.5) * D.area[2]], i * 3);
      dustSeed[i] = R();
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    dustGeo.setAttribute("aR", new THREE.BufferAttribute(dustSeed, 1));
    const dustMat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uPx: U.uPx, uDust: U.uDust, uTex: { value: dot } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aR;
        uniform float uTime;
        uniform float uPx;
        varying float vTw;
        void main() {
          vec3 p = position;
          p.y = mod(p.y + uTime * (${glsl(D.riseSpeed.min)} + aR * ${glsl(D.riseSpeed.max - D.riseSpeed.min)}), ${glsl(D.area[1])});
          p.x += sin(uTime * .2 + aR * 40.) * .4;
          p.z += cos(uTime * .17 + aR * 30.) * .4;
          vTw = .5 + .5 * sin(uTime * (1. + aR * 2.) + aR * 60.);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (${glsl(D.size.min)} + aR * ${glsl(D.size.max - D.size.min)}) * uPx * .55 / -mv.z;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        uniform float uDust;
        varying float vTw;
        void main() {
          float a = texture2D(uTex, gl_PointCoord).a * uDust * (.25 + .5 * vTw);
          if (a < .01) discard;
          gl_FragColor = vec4(vec3(1., .84, .9) * a, a);
        }
      `,
    });

    const snowPos = new Float32Array(snow * 3);
    const snowSeed = new Float32Array(snow);
    for (let i = 0; i < snow; i++) {
      const a = R() * Math.PI * 2;
      const r = Math.sqrt(R()) * S.radius;
      snowPos.set([Math.cos(a) * r, R() * S.height, Math.sin(a) * r], i * 3);
      snowSeed[i] = R();
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
    snowGeo.setAttribute("aR", new THREE.BufferAttribute(snowSeed, 1));
    const snowMat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uPx: U.uPx, uSnowFall: U.uSnowFall, uTex: { value: dot } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float aR;
        uniform float uTime;
        uniform float uPx;
        uniform float uSnowFall;
        varying float vA;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * (${glsl(S.fallSpeed.min)} + aR * ${glsl(S.fallSpeed.max - S.fallSpeed.min)}), ${glsl(S.height)}) + .05;
          p.x += sin(uTime * .6 + aR * 30.) * .35;
          p.z += cos(uTime * .5 + aR * 20.) * .35;
          vA = step(aR, uSnowFall) * smoothstep(.05, .6, p.y);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (${glsl(S.size.min)} + aR * ${glsl(S.size.max - S.size.min)}) * uPx * .55 / -mv.z * step(.01, vA);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying float vA;
        void main() {
          float a = texture2D(uTex, gl_PointCoord).a * vA * .85;
          if (a < .01) discard;
          gl_FragColor = vec4(vec3(.92, .95, 1.), a);
        }
      `,
    });

    return { dot, skyGeo, skyMat, dustGeo, dustMat, snowGeo, snowMat };
  }, [dust, snow, U]);

  useEffect(
    () => () => {
      res.dot.dispose();
      res.skyGeo.dispose();
      res.skyMat.dispose();
      res.dustGeo.dispose();
      res.dustMat.dispose();
      res.snowGeo.dispose();
      res.snowMat.dispose();
    },
    [res],
  );

  return (
    <group>
      <mesh geometry={res.skyGeo} material={res.skyMat} renderOrder={-10} frustumCulled={false} />
      <points geometry={res.dustGeo} material={res.dustMat} renderOrder={8} frustumCulled={false} />
      <points geometry={res.snowGeo} material={res.snowMat} renderOrder={8} frustumCulled={false} />
    </group>
  );
}
