"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DEFAULT_TREE, generateBlossoms, generateLeaves, generateTree, type SpriteCloud, type TreeData } from "./TreeGenerator";
import TreeBranches from "./TreeBranches";
import BlossomParticles from "./BlossomParticles";
import SeasonalFoliage from "./SeasonalFoliage";
import NaturalGround from "./NaturalGround";
import Rocks, { layoutRocks } from "./Rocks";
import Grass from "./Grass";
import { ROTATION_PERIOD, useSakura, type QualitySettings } from "./sakuraStore";

export interface SakuraModel {
  tree: TreeData;
  blossoms: SpriteCloud;
  leaves: SpriteCloud;
  crownY: number;
}

/** Deterministic procedural model for a quality tier (same seed → same tree every render). */
export function useSakuraModel(quality: QualitySettings): SakuraModel {
  return useMemo(() => {
    const tree = generateTree({ ...DEFAULT_TREE, maxDepth: quality.maxDepth });
    const blossoms = generateBlossoms(tree, quality.blossomDensity);
    const leaves = generateLeaves(tree, quality.leafDensity);
    let sum = 0;
    for (const t of tree.tips) sum += t.position.y;
    return { tree, blossoms, leaves, crownY: sum / Math.max(1, tree.tips.length) };
  }, [quality]);
}

interface Props {
  model: SakuraModel;
}

export default function SakuraTree({ model }: Props) {
  const store = useSakura();
  const { quality } = store;
  const group = useRef<THREE.Group>(null);
  const speed = useRef(0);
  const rocks = useMemo(() => layoutRocks(), []);

  useFrame((_, delta) => {
    const { clock } = store;
    const dt = Math.min(delta, 0.05);
    const target = clock.live && clock.rotating && !clock.paused ? 1 : 0;
    const s = speed.current + (target - speed.current) * Math.min(1, dt * 1.2);
    speed.current = s;
    const rotation = store.advanceRotation(s * dt * ((Math.PI * 2) / ROTATION_PERIOD));
    if (group.current) group.current.rotation.y = rotation;
  });

  return (
    <group ref={group}>
      <TreeBranches tree={model.tree} tubeMaxDepth={quality.tubeMaxDepth} shadows={quality.shadows} />
      <SeasonalFoliage cloud={model.leaves} crownY={model.crownY} />
      <BlossomParticles cloud={model.blossoms} crownY={model.crownY} />
      <NaturalGround canopyRadius={model.tree.radius} groundPetals={quality.groundPetals} shadows={quality.shadows} />
      <Rocks rocks={rocks} pebbles={quality.tier === "high" ? 110 : 50} shadows={quality.shadows} />
      <Grass count={quality.grass} rocks={rocks} />
    </group>
  );
}
