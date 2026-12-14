import { createContext, useContext } from "react";
import * as THREE from "three";

export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;
export type SeasonIndex = 0 | 1 | 2 | 3;

export const GROWTH_STAGES = ["Skeleton", "Wood", "Blossoms", "Petals"] as const;

/** Growth timeline, in seconds. Growth ends at GROWTH_END, the scene goes live at GROWTH_TOTAL. */
export const GROWTH_END = 16;
export const GROWTH_TOTAL = 18;
export const SEASON_DURATION = 24;
export const SEASON_TRANSITION = 6;
export const ROTATION_PERIOD = 36;

export type QualityTier = "high" | "low";

export interface QualitySettings {
  tier: QualityTier;
  maxDepth: number;
  tubeMaxDepth: number;
  blossomDensity: number;
  leafDensity: number;
  petals: number;
  groundPetals: number;
  grass: number;
  dust: number;
  snow: number;
  wind: number;
  shadows: boolean;
  maxDpr: number;
}

export const QUALITY: Record<QualityTier, QualitySettings> = {
  high: {
    tier: "high",
    maxDepth: 9,
    tubeMaxDepth: 6,
    blossomDensity: 1,
    leafDensity: 0.8,
    petals: 1400,
    groundPetals: 2600,
    grass: 4200,
    dust: 600,
    snow: 1800,
    wind: 650,
    shadows: true,
    maxDpr: 1.75,
  },
  low: {
    tier: "low",
    maxDepth: 8,
    tubeMaxDepth: 5,
    blossomDensity: 0.85,
    leafDensity: 0.55,
    petals: 520,
    groundPetals: 1200,
    grass: 1600,
    dust: 260,
    snow: 700,
    wind: 280,
    shadows: false,
    maxDpr: 1.25,
  },
};

export interface SakuraStatus {
  ready: boolean;
  stage: number;
  complete: boolean;
  season: SeasonIndex;
  paused: boolean;
  rotating: boolean;
}

export interface SakuraApi {
  restart(): void;
  setSeason(index: SeasonIndex): void;
  togglePause(): void;
  toggleRotation(): void;
}

const color = (hex: string) => new THREE.Color(hex);

export function createSakuraStore(quality: QualitySettings, reducedMotion: boolean) {
  const uniforms = {
    uTime: { value: 0 },
    uPx: { value: 800 },
    // growth timeline
    uGrow: { value: 0 },
    uWood: { value: 0 },
    uBloom: { value: 0 },
    uPetals: { value: 0 },
    uEnv: { value: 0 },
    uDust: { value: 0 },
    // seasons
    uBlossomAmt: { value: 1 },
    uBlossomTint: { value: color("#ffffff") },
    uLeafAmt: { value: 0.35 },
    uLeafA: { value: color("#7fb24a") },
    uLeafB: { value: color("#a9cc5c") },
    uLeafC: { value: color("#5e9a3c") },
    uFallAmt: { value: 1 },
    uFallShape: { value: 0 },
    uFallA: { value: color("#ff8fb5") },
    uFallB: { value: color("#ffc4d8") },
    uFallC: { value: color("#ff6f9f") },
    uGroundCover: { value: 0.9 },
    uSnow: { value: 0 },
    uSnowFall: { value: 0 },
    uGrassTint: { value: color("#ffffff") },
    uGrassGrow: { value: 0 },
    uWind: { value: 1 },
    uSkyTop: { value: color("#05040b") },
    uSkyGlow: { value: color("#2a1035") },
  };

  return {
    quality,
    reducedMotion,
    uniforms,
    clock: {
      /** Pausable animation time shared by every shader. */
      time: 0,
      growthT: reducedMotion ? GROWTH_TOTAL : 0,
      paused: false,
      rotating: !reducedMotion,
      live: reducedMotion,
      rotation: 0,
    },
    camera: { manual: false, reset: true },
    season: { to: 0 as SeasonIndex, blend: 1, timer: 0, request: null as SeasonIndex | null },
    light: {
      hemiSky: color("#ffe6f0"),
      hemiGround: color("#1a1210"),
      hemi: 1,
      key: color("#fff0e6"),
      keyIntensity: 2.2,
      rim: color("#ff9cc6"),
      rimIntensity: 1.6,
      canopy: color("#ff7fb0"),
      canopyIntensity: 6,
      warm: color("#ffb27a"),
      bloom: 0.55,
      fog: color("#06050c"),
      envFactor: 0,
    },
    status: {
      ready: false,
      stage: 0,
      complete: reducedMotion,
      season: 0,
      paused: false,
      rotating: !reducedMotion,
    } as SakuraStatus,
    onStatus: null as ((s: SakuraStatus) => void) | null,
    setStatusListener(fn: ((s: SakuraStatus) => void) | null) {
      this.onStatus = fn;
      fn?.(this.status);
    },
    setViewportPixels(px: number) {
      this.uniforms.uPx.value = px;
    },
    /** Advances the pausable clock; returns the clamped frame delta actually applied. */
    advanceClock(delta: number, growthTotal: number) {
      const c = this.clock;
      const dt = c.paused ? 0 : Math.min(delta, 0.05);
      c.time += dt;
      if (!c.live) {
        c.growthT = Math.min(growthTotal, c.growthT + dt);
        if (c.growthT >= growthTotal) c.live = true;
      }
      this.uniforms.uTime.value = c.time;
      return dt;
    },
    advanceRotation(radians: number) {
      this.clock.rotation += radians;
      return this.clock.rotation;
    },
    /** Returns true while the automatic camera framing should drive the camera. */
    cameraAutomatic() {
      if (this.camera.reset) {
        this.camera.reset = false;
        this.camera.manual = false;
      }
      return !this.camera.manual;
    },
    takeManualCamera() {
      this.camera.manual = true;
    },
    restart() {
      const { clock, season, camera } = this;
      clock.growthT = 0;
      clock.live = false;
      clock.rotation = 0;
      clock.paused = false;
      season.request = 0;
      camera.reset = true;
      this.emit({ paused: false, complete: false, stage: 0 });
    },
    requestSeason(index: SeasonIndex) {
      this.season.request = index;
    },
    togglePause() {
      this.clock.paused = !this.clock.paused;
      this.emit({ paused: this.clock.paused });
    },
    toggleRotation() {
      this.clock.rotating = !this.clock.rotating;
      this.emit({ rotating: this.clock.rotating });
    },
    emit(patch: Partial<SakuraStatus>) {
      let changed = false;
      for (const k of Object.keys(patch) as (keyof SakuraStatus)[]) {
        if (this.status[k] !== patch[k]) changed = true;
      }
      if (!changed) return;
      this.status = { ...this.status, ...patch };
      this.onStatus?.(this.status);
    },
  };
}

export type SakuraStore = ReturnType<typeof createSakuraStore>;

export const SakuraContext = createContext<SakuraStore | null>(null);

export function useSakura() {
  const s = useContext(SakuraContext);
  if (!s) throw new Error("useSakura must be used inside <SakuraScene>");
  return s;
}
