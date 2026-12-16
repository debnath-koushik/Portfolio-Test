"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import gsap from "gsap";
import { sakuraConfig } from "@/src/config/sakura.config";
import { GROWTH_END, GROWTH_TOTAL, useSakura, type SakuraStore } from "./sakuraStore";

const G = sakuraConfig.growth;
const BLOOM = sakuraConfig.lighting.bloom;

/** Stage start times on the growth timeline, in seconds. */
const STAGE_AT = { skeleton: 0, wood: G.wood.start, blossoms: G.blossoms.start, petals: G.petals.start };

interface GrowthState {
  grow: number;
  wood: number;
  env: number;
  grass: number;
  bloom: number;
  petals: number;
  dust: number;
  bloomFx: number;
}

/**
 * Four-stage growth sequence: skeleton → wood → blossoms → petals.
 * A paused GSAP timeline is seeked from the store's pausable clock every frame, so
 * pause / restart are exact and nothing in the loop touches React state.
 */
export default function TreeGrowthAnimation() {
  const store = useSakura();

  const { timeline, state } = useMemo(() => {
    const state: GrowthState = {
      grow: 0, wood: 0, env: 0, grass: 0, bloom: 0, petals: 0, dust: 0, bloomFx: BLOOM.skeletonStrength,
    };
    const tl = gsap.timeline({ paused: true });
    tl.addLabel("skeleton", STAGE_AT.skeleton)
      .to(state, { grow: 1.1, duration: G.skeleton.duration, ease: "sine.inOut" }, G.skeleton.start)
      .addLabel("wood", STAGE_AT.wood)
      .to(state, { wood: 1.1, duration: G.wood.duration, ease: "power1.inOut" }, G.wood.start)
      .to(state, { env: 1, duration: G.environment.duration, ease: "sine.inOut" }, G.environment.start)
      .to(state, { grass: 1, duration: G.grass.duration, ease: "power2.out" }, G.grass.start)
      .to(state, { bloomFx: BLOOM.woodStrength, duration: 4, ease: "sine.inOut" }, G.wood.start)
      .addLabel("blossoms", STAGE_AT.blossoms)
      .to(state, { bloom: 1.15, duration: G.blossoms.duration, ease: "sine.inOut" }, G.blossoms.start)
      .to(state, { bloomFx: BLOOM.blossomStrength, duration: 3, ease: "sine.inOut" }, G.blossoms.start + 1)
      .to(state, { dust: 1, duration: G.dust.duration, ease: "sine.inOut" }, G.dust.start)
      .addLabel("petals", STAGE_AT.petals)
      .to(state, { petals: 1, duration: G.petals.duration, ease: "sine.inOut" }, G.petals.start)
      .set({}, {}, GROWTH_TOTAL);
    return { timeline: tl, state };
  }, []);

  useEffect(() => () => void timeline.kill(), [timeline]);

  useFrame((_, delta) => {
    store.advanceClock(delta, GROWTH_TOTAL);
    timeline.seek(store.clock.growthT, false);
    applyGrowth(store, state);
  }, -3);

  return null;
}

function applyGrowth(store: SakuraStore, state: GrowthState) {
  const u = store.uniforms;
  u.uGrow.value = state.grow;
  u.uWood.value = state.wood;
  u.uBloom.value = state.bloom;
  u.uPetals.value = state.petals;
  u.uEnv.value = state.env;
  u.uDust.value = state.dust;
  u.uGrassGrow.value = state.grass;
  store.light.envFactor = state.env;
  store.light.bloom = state.bloomFx;

  const t = store.clock.growthT;
  const stage = t < STAGE_AT.wood ? 0 : t < STAGE_AT.blossoms ? 1 : t < STAGE_AT.petals ? 2 : t < GROWTH_END ? 3 : 4;
  store.emit({ stage, complete: store.clock.live });
}
