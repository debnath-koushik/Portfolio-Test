"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sakuraConfig, type Vec3 } from "@/src/config/sakura.config";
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
  /** Tree transform from the config. */
  scale: number;
  position: Vec3;
  /** World-space metrics (after scale and position) for framing, lights and ground shading. */
  height: number;
  radius: number;
  crownY: number;
}

/** Deterministic procedural model for a quality tier (same seed → same tree every render). */
export function useSakuraModel(quality: QualitySettings): SakuraModel {
  return useMemo(() => {
    const { scale, position } = sakuraConfig.tree;
    const tree = generateTree({ ...DEFAULT_TREE, maxDepth: quality.maxDepth });
    const blossoms = generateBlossoms(tree, quality.blossomDensity);
    const leaves = generateLeaves(tree, quality.leafDensity);
    let sum = 0;
    for (const t of tree.tips) sum += t.position.y;
    const crownY = sum / Math.max(1, tree.tips.length);
    return {
      tree,
      blossoms,
      leaves,
      scale,
      position,
      height: tree.height * scale + position[1],
      radius: tree.radius * scale + Math.hypot(position[0], position[2]),
      crownY: crownY * scale + position[1],
    };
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
    const s = speed.current + (target - speed.current) * Math.min(1, dt * sakuraConfig.rotation.easeRate);
    speed.current = s;
    const rotation = store.advanceRotation(s * dt * ((Math.PI * 2) / ROTATION_PERIOD));
    if (group.current) group.current.rotation.y = rotation;
  });

  return (
    <group ref={group}>
      <group scale={model.scale} position={model.position}>
        <TreeBranches tree={model.tree} tubeMaxDepth={quality.tubeMaxDepth} shadows={quality.shadows} />
        <SeasonalFoliage cloud={model.leaves} crownY={model.crownY} sizeScale={model.scale} />
        <BlossomParticles cloud={model.blossoms} crownY={model.crownY} sizeScale={model.scale} />
      </group>
      <NaturalGround canopyRadius={model.radius} groundPetals={quality.groundPetals} shadows={quality.shadows} />
      <Rocks rocks={rocks} pebbles={sakuraConfig.rocks.pebbles[quality.tier]} shadows={quality.shadows} />
      <Grass count={quality.grass} rocks={rocks} />
    </group>
  );
}
