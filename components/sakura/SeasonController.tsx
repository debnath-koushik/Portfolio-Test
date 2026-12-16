"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { sakuraConfig, SEASON_ORDER, type SeasonLook } from "@/src/config/sakura.config";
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

function toPalette(look: SeasonLook): Palette {
  const { canopy, falling, ground, weather, sky, lighting: l } = look;
  return {
    blossomAmt: canopy.blossomAmount,
    blossomTint: c(canopy.blossomTint),
    leafAmt: canopy.leafAmount,
    leafA: c(canopy.leafColors[0]),
    leafB: c(canopy.leafColors[1]),
    leafC: c(canopy.leafColors[2]),
    fallAmt: falling.amount,
    fallShape: falling.shape === "leaf" ? 1 : 0,
    fallA: c(falling.colors[0]),
    fallB: c(falling.colors[1]),
    fallC: c(falling.colors[2]),
    groundCover: ground.petalCover,
    snow: ground.snow,
    snowFall: weather.snowfall,
    grassTint: c(ground.grassTint),
    wind: weather.wind * sakuraConfig.wind.intensity,
    skyTop: c(sky.top),
    skyGlow: c(sky.glow),
    hemiSky: c(l.hemiSky),
    hemiGround: c(l.hemiGround),
    hemi: l.hemi,
    key: c(l.key),
    keyIntensity: l.keyIntensity,
    rim: c(l.rim),
    rimIntensity: l.rimIntensity,
    canopy: c(l.canopy),
    canopyIntensity: l.canopyIntensity,
    warm: c(l.warm),
    fog: c(sky.fog),
    bloomMul: l.bloomMultiplier,
  };
}

const PALETTES: Palette[] = SEASON_ORDER.map((name) => toPalette(sakuraConfig.seasons.looks[name]));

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
