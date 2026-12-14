"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { smoothstep } from "./procedural";
import { SEASON_DURATION, SEASON_TRANSITION, useSakura, type SakuraStore, type SeasonIndex } from "./sakuraStore";

interface Palette {
  blossomAmt: number;
  blossomTint: THREE.Color;
  leafAmt: number;
  leafA: THREE.Color;
  leafB: THREE.Color;
  leafC: THREE.Color;
  fallAmt: number;
  fallShape: number;
  fallA: THREE.Color;
  fallB: THREE.Color;
  fallC: THREE.Color;
  groundCover: number;
  snow: number;
  snowFall: number;
  grassTint: THREE.Color;
  wind: number;
  skyTop: THREE.Color;
  skyGlow: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemi: number;
  key: THREE.Color;
  keyIntensity: number;
  rim: THREE.Color;
  rimIntensity: number;
  canopy: THREE.Color;
  canopyIntensity: number;
  warm: THREE.Color;
  fog: THREE.Color;
  bloomMul: number;
}

const c = (hex: string) => new THREE.Color(hex);

const PALETTES: Palette[] = [
  {
    // Spring
    blossomAmt: 1, blossomTint: c("#ffffff"),
    leafAmt: 0.32, leafA: c("#8cc152"), leafB: c("#b5d66a"), leafC: c("#6aa84f"),
    fallAmt: 1, fallShape: 0, fallA: c("#ff8fb5"), fallB: c("#ffc4d8"), fallC: c("#ff6f9f"),
    groundCover: 0.9, snow: 0, snowFall: 0, grassTint: c("#ffffff"), wind: 1,
    skyTop: c("#05040b"), skyGlow: c("#2e1238"),
    hemiSky: c("#f4e9ee"), hemiGround: c("#1a1210"), hemi: 0.9,
    key: c("#fff1e4"), keyIntensity: 2.6, rim: c("#ff9cc6"), rimIntensity: 1.2,
    canopy: c("#ff8fbc"), canopyIntensity: 1.6, warm: c("#ffb784"), fog: c("#07050d"), bloomMul: 1,
  },
  {
    // Summer
    blossomAmt: 0.05, blossomTint: c("#fff6f8"),
    leafAmt: 1, leafA: c("#3f7f2c"), leafB: c("#5c9e3a"), leafC: c("#2f6a24"),
    fallAmt: 0.18, fallShape: 1, fallA: c("#4f8f34"), fallB: c("#78ad48"), fallC: c("#3a7428"),
    groundCover: 0.25, snow: 0, snowFall: 0, grassTint: c("#d9ffc9"), wind: 0.8,
    skyTop: c("#04060a"), skyGlow: c("#222033"),
    hemiSky: c("#fff4d6"), hemiGround: c("#16140c"), hemi: 1.05,
    key: c("#ffe2b0"), keyIntensity: 2.8, rim: c("#ffd28a"), rimIntensity: 1.3,
    canopy: c("#d6ff9a"), canopyIntensity: 1.2, warm: c("#ffc27a"), fog: c("#05060a"), bloomMul: 0.8,
  },
  {
    // Autumn
    blossomAmt: 0, blossomTint: c("#ffffff"),
    leafAmt: 0.85, leafA: c("#e0661c"), leafB: c("#f2b22e"), leafC: c("#b8321e"),
    fallAmt: 0.85, fallShape: 1, fallA: c("#e0661c"), fallB: c("#f2b22e"), fallC: c("#a63a1c"),
    groundCover: 1, snow: 0, snowFall: 0, grassTint: c("#e8c98a"), wind: 1.3,
    skyTop: c("#06040a"), skyGlow: c("#33160f"),
    hemiSky: c("#ffd9b0"), hemiGround: c("#1c120a"), hemi: 0.95,
    key: c("#ffb070"), keyIntensity: 2.6, rim: c("#ff7a3a"), rimIntensity: 1.5,
    canopy: c("#ff8a3a"), canopyIntensity: 1.5, warm: c("#ff9a50"), fog: c("#08050a"), bloomMul: 0.9,
  },
  {
    // Winter
    blossomAmt: 0, blossomTint: c("#ffffff"),
    leafAmt: 0.04, leafA: c("#6b4a2e"), leafB: c("#8a6a48"), leafC: c("#4a3424"),
    fallAmt: 0, fallShape: 1, fallA: c("#8a6a48"), fallB: c("#6b4a2e"), fallC: c("#4a3424"),
    groundCover: 0.08, snow: 1, snowFall: 1, grassTint: c("#c9d4dc"), wind: 0.6,
    skyTop: c("#04060d"), skyGlow: c("#142038"),
    hemiSky: c("#dfeaff"), hemiGround: c("#1a1f2a"), hemi: 1,
    key: c("#dfe9ff"), keyIntensity: 2.3, rim: c("#9cc4ff"), rimIntensity: 1.6,
    canopy: c("#a8c8ff"), canopyIntensity: 1, warm: c("#c0d0ff"), fog: c("#05070d"), bloomMul: 0.8,
  },
];

function clonePalette(p: Palette): Palette {
  const out = { ...p } as Record<string, unknown>;
  for (const [k, v] of Object.entries(p)) if (v instanceof THREE.Color) out[k] = v.clone();
  return out as unknown as Palette;
}

function lerpPalette(out: Palette, a: Palette, b: Palette, t: number) {
  const o = out as unknown as Record<string, number | THREE.Color>;
  const pa = a as unknown as Record<string, number | THREE.Color>;
  const pb = b as unknown as Record<string, number | THREE.Color>;
  for (const k of Object.keys(o)) {
    const va = pa[k];
    const vb = pb[k];
    if (va instanceof THREE.Color) (o[k] as THREE.Color).lerpColors(va, vb as THREE.Color, t);
    else o[k] = (va as number) + ((vb as number) - (va as number)) * t;
  }
}

/**
 * Drives the four seasons. The tree geometry never changes; only shader uniforms and
 * light colours are blended, starting from a snapshot of whatever is on screen.
 */
export default function SeasonController() {
  const store = useSakura();
  const { current, from } = useMemo(
    () => ({ current: clonePalette(PALETTES[0]), from: clonePalette(PALETTES[0]) }),
    [],
  );

  useFrame((_, delta) => stepSeasons(store, from, current, delta), -2);

  return null;
}

function stepSeasons(store: SakuraStore, from: Palette, current: Palette, delta: number) {
  const { season, clock, uniforms: u, light } = store;
  const dt = clock.paused ? 0 : Math.min(delta, 0.05);

  let next: SeasonIndex | null = season.request;
  season.request = null;
  if (next === null && clock.live) {
    season.timer += dt;
    if (season.timer >= SEASON_DURATION) next = ((season.to + 1) % 4) as SeasonIndex;
  }
  if (next !== null) {
    lerpPalette(from, current, current, 0);
    season.to = next;
    season.blend = 0;
    season.timer = 0;
    store.emit({ season: next });
  }

  if (season.blend < 1) {
    season.blend = Math.min(1, season.blend + dt / SEASON_TRANSITION);
    lerpPalette(current, from, PALETTES[season.to], smoothstep(0, 1, season.blend));
  }

  const p = current;
  u.uBlossomAmt.value = p.blossomAmt;
  u.uBlossomTint.value.copy(p.blossomTint);
  u.uLeafAmt.value = p.leafAmt;
  u.uLeafA.value.copy(p.leafA);
  u.uLeafB.value.copy(p.leafB);
  u.uLeafC.value.copy(p.leafC);
  u.uFallAmt.value = p.fallAmt;
  u.uFallShape.value = p.fallShape;
  u.uFallA.value.copy(p.fallA);
  u.uFallB.value.copy(p.fallB);
  u.uFallC.value.copy(p.fallC);
  u.uGroundCover.value = p.groundCover;
  u.uSnow.value = p.snow;
  u.uSnowFall.value = p.snowFall;
  u.uGrassTint.value.copy(p.grassTint);
  u.uWind.value = p.wind;
  u.uSkyTop.value.copy(p.skyTop);
  u.uSkyGlow.value.copy(p.skyGlow);

  light.hemiSky.copy(p.hemiSky);
  light.hemiGround.copy(p.hemiGround);
  light.hemi = p.hemi;
  light.key.copy(p.key);
  light.keyIntensity = p.keyIntensity;
  light.rim.copy(p.rim);
  light.rimIntensity = p.rimIntensity;
  light.canopy.copy(p.canopy);
  light.canopyIntensity = p.canopyIntensity;
  light.warm.copy(p.warm);
  light.fog.copy(p.fog);
  light.bloom *= p.bloomMul;
}
