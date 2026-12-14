"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import gsap from "gsap";
import { GROWTH_END, GROWTH_TOTAL, useSakura, type SakuraStore } from "./sakuraStore";

/** Stage start times on the growth timeline, in seconds. */
const STAGE_AT = { skeleton: 0, wood: 5, blossoms: 9.2, petals: 13.2 };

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
    const state: GrowthState = { grow: 0, wood: 0, env: 0, grass: 0, bloom: 0, petals: 0, dust: 0, bloomFx: 0.95 };
    const tl = gsap.timeline({ paused: true });
    tl.addLabel("skeleton", STAGE_AT.skeleton)
      .to(state, { grow: 1.1, duration: 5.8, ease: "sine.inOut" }, 0.3)
      .addLabel("wood", STAGE_AT.wood)
      .to(state, { wood: 1.1, duration: 4.6, ease: "power1.inOut" }, STAGE_AT.wood)
      .to(state, { env: 1, duration: 3.6, ease: "sine.inOut" }, 4.4)
      .to(state, { grass: 1, duration: 3.5, ease: "power2.out" }, 6.6)
      .to(state, { bloomFx: 0.5, duration: 4, ease: "sine.inOut" }, STAGE_AT.wood)
      .addLabel("blossoms", STAGE_AT.blossoms)
      .to(state, { bloom: 1.15, duration: 4.8, ease: "sine.inOut" }, STAGE_AT.blossoms)
      .to(state, { bloomFx: 0.62, duration: 3, ease: "sine.inOut" }, STAGE_AT.blossoms + 1)
      .to(state, { dust: 1, duration: 2.5, ease: "sine.inOut" }, 11.5)
      .addLabel("petals", STAGE_AT.petals)
      .to(state, { petals: 1, duration: 1.8, ease: "sine.inOut" }, STAGE_AT.petals)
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
