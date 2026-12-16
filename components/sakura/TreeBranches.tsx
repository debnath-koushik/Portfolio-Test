"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { buildBranchTubes, buildSkeletonGeometry, type TreeData } from "./TreeGenerator";
import { createBarkTextures } from "./proceduralTextures";
import { sakuraConfig } from "@/src/config/sakura.config";
import { glsl } from "./procedural";

const BARK = sakuraConfig.tree.bark;
import { useSakura } from "./sakuraStore";

const GLOW = "vec3(.42, 1., .5)";

const lineVertex = /* glsl */ `
  attribute float aS;
  attribute float aD;
  varying float vS;
  varying float vD;
  void main() {
    vS = aS;
    vD = aD;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

interface Props {
  tree: TreeData;
  tubeMaxDepth: number;
  shadows: boolean;
}

export default function TreeBranches({ tree, tubeMaxDepth, shadows }: Props) {
  const { uniforms: U, quality } = useSakura();

  const res = useMemo(() => {
    const skeleton = buildSkeletonGeometry(tree);
    const tubes = buildBranchTubes(tree, 0, tubeMaxDepth, quality.tier === "high" ? 1 : 0.75);
    const limbs = buildBranchTubes(tree, 0, 2, 0.6);
    const bark = createBarkTextures();

    // Growth front: lines appear up to uGrow and glow brightest at the advancing tips.
    const glowLines = new THREE.ShaderMaterial({
      uniforms: { uGrow: U.uGrow, uWood: U.uWood },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: lineVertex,
      fragmentShader: /* glsl */ `
        uniform float uGrow;
        uniform float uWood;
        varying float vS;
        varying float vD;
        void main() {
          if (vS > uGrow || vS < uWood - .015) discard;
          float front = smoothstep(.06, 0., uGrow - vS);
          vec3 col = ${GLOW} * (.45 + 1.2 * front);
          float a = mix(.4, 1., front) * (vD > 6. ? .6 : .9);
          gl_FragColor = vec4(col, a);
        }
      `,
    });

    // Finest twigs stay as lines once the wood has passed them.
    const twigLines = new THREE.ShaderMaterial({
      uniforms: { uWood: U.uWood, uEnv: U.uEnv, uSnow: U.uSnow, uMinDepth: { value: tubeMaxDepth + 0.5 } },
      transparent: true,
      depthWrite: false,
      vertexShader: lineVertex,
      fragmentShader: /* glsl */ `
        uniform float uWood;
        uniform float uEnv;
        uniform float uSnow;
        uniform float uMinDepth;
        varying float vS;
        varying float vD;
        void main() {
          if (vD < uMinDepth || vS > uWood) discard;
          vec3 bark = vec3(${BARK.twigColor.map(glsl).join(", ")}) * (.55 + .45 * uEnv);
          bark = mix(bark, vec3(.4, .43, .48), uSnow * .35);
          gl_FragColor = vec4(bark, .8);
        }
      `,
    });

    const barkMat = new THREE.MeshStandardMaterial({
      map: bark.map,
      bumpMap: bark.bumpMap,
      bumpScale: BARK.bumpScale,
      color: new THREE.Color(BARK.color),
      roughness: BARK.roughness,
      metalness: 0,
    });
    barkMat.onBeforeCompile = (sh) => {
      sh.uniforms.uWood = U.uWood;
      sh.uniforms.uSnow = U.uSnow;
      sh.vertexShader =
        `attribute float aS;\nattribute float aD;\nattribute float aR;\nvarying float vS;\nvarying float vD;\nvarying float vR;\nvarying float vUp;\n` +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvS = aS; vD = aD; vR = aR; vUp = normal.y;",
        );
      sh.fragmentShader =
        `uniform float uWood;\nuniform float uSnow;\nvarying float vS;\nvarying float vD;\nvarying float vR;\nvarying float vUp;\n` +
        sh.fragmentShader
          .replace("void main() {", "void main() {\n  if (vS > uWood) discard;")
          .replace(
            "#include <color_fragment>",
            /* glsl */ `#include <color_fragment>
            float young = smoothstep(1.5, 6., vD);
            diffuseColor.rgb *= mix(vec3(1.), vec3(1.06, .98, .92), young) * (.82 + vR * .36);
            float snowMask = uSnow * smoothstep(.2, .75, vUp) * (1. - .5 * smoothstep(4., 6.5, vD));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .94, 1.), snowMask * .9);`,
          )
          .replace(
            "#include <emissivemap_fragment>",
            /* glsl */ `#include <emissivemap_fragment>
            float woodFront = smoothstep(.045, 0., uWood - vS) * step(vS, 1.0);
            totalEmissiveRadiance += ${GLOW} * woodFront * 1.3 + diffuseColor.rgb * .06;`,
          );
    };
    barkMat.customProgramCacheKey = () => "sakura-bark";

    // Shadows must respect the wood front too, or unrevealed branches would cast shadows.
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depthMat.onBeforeCompile = (sh) => {
      sh.uniforms.uWood = U.uWood;
      sh.vertexShader =
        "attribute float aS;\nvarying float vS;\n" +
        sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvS = aS;");
      sh.fragmentShader =
        "uniform float uWood;\nvarying float vS;\n" +
        sh.fragmentShader.replace("void main() {", "void main() {\n  if (vS > uWood) discard;");
    };
    depthMat.customProgramCacheKey = () => "sakura-bark-depth";

    const wire = new THREE.ShaderMaterial({
      uniforms: { uGrow: U.uGrow, uWood: U.uWood },
      wireframe: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aS;
        varying float vS;
        void main() { vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uGrow;
        uniform float uWood;
        varying float vS;
        void main() {
          if (vS > uGrow || vS < uWood) discard;
          float f = smoothstep(.05, 0., uGrow - vS);
          gl_FragColor = vec4(${GLOW} * (.45 + .8 * f), .13);
        }
      `,
    });

    return { skeleton, tubes, limbs, bark, glowLines, twigLines, barkMat, depthMat, wire };
  }, [tree, tubeMaxDepth, quality.tier, U]);

  useEffect(
    () => () => {
      res.skeleton.dispose();
      res.tubes.dispose();
      res.limbs.dispose();
      res.bark.map.dispose();
      res.bark.bumpMap.dispose();
      res.glowLines.dispose();
      res.twigLines.dispose();
      res.barkMat.dispose();
      res.depthMat.dispose();
      res.wire.dispose();
    },
    [res],
  );

  return (
    <group>
      <mesh
        geometry={res.tubes}
        material={res.barkMat}
        customDepthMaterial={res.depthMat}
        castShadow={shadows}
        receiveShadow={shadows}
      />
      <mesh geometry={res.limbs} material={res.wire} renderOrder={3} />
      <lineSegments geometry={res.skeleton} material={res.twigLines} renderOrder={1} />
      <lineSegments geometry={res.skeleton} material={res.glowLines} renderOrder={4} />
    </group>
  );
}
