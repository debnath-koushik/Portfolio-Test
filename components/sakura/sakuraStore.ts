import { createContext, useContext } from "react";
import * as THREE from "three";
import { sakuraConfig as cfg } from "@/src/config/sakura.config";

export const SEASONS = ["Spring", "Summer", "Autumn", "Winter"] as const;
export type SeasonIndex = 0 | 1 | 2 | 3;

export const GROWTH_STAGES = ["Skeleton", "Wood", "Blossoms", "Petals"] as const;

/** Growth timeline, in seconds. Growth ends at GROWTH_END, the scene goes live at GROWTH_TOTAL. */
export const GROWTH_END = cfg.growth.end;
export const GROWTH_TOTAL = cfg.growth.total;
export const SEASON_DURATION = cfg.seasons.durationSeconds;
export const SEASON_TRANSITION = cfg.seasons.transitionSeconds;
export const ROTATION_PERIOD = cfg.rotation.periodSeconds;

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

function qualityFor(tier: QualityTier): QualitySettings {
  return {
    tier,
    maxDepth: cfg.tree.maxDepth[tier],
    tubeMaxDepth: cfg.tree.tubeMaxDepth[tier],
    blossomDensity: cfg.blossoms.density[tier],
    leafDensity: cfg.leaves.density[tier],
    petals: cfg.fallingParticles.count[tier],
    groundPetals: cfg.fallingParticles.settled.count[tier],
    grass: cfg.grass.count[tier],
    dust: cfg.atmosphere.dust.count[tier],
    snow: cfg.atmosphere.snow.count[tier],
    wind: cfg.backgroundParticles.count[tier],
    shadows: cfg.quality.shadows[tier],
    maxDpr: cfg.quality.maxDpr[tier],
  };
}

export const QUALITY: Record<QualityTier, QualitySettings> = { high: qualityFor("high"), low: qualityFor("low") };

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
  // Starting look; SeasonController takes over from the first frame.
  const spring = cfg.seasons.looks.spring;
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
    uBlossomAmt: { value: spring.canopy.blossomAmount },
    uBlossomTint: { value: color(spring.canopy.blossomTint) },
    uLeafAmt: { value: spring.canopy.leafAmount },
    uLeafA: { value: color(spring.canopy.leafColors[0]) },
    uLeafB: { value: color(spring.canopy.leafColors[1]) },
    uLeafC: { value: color(spring.canopy.leafColors[2]) },
    uFallAmt: { value: spring.falling.amount },
    uFallShape: { value: spring.falling.shape === "leaf" ? 1 : 0 },
    uFallA: { value: color(spring.falling.colors[0]) },
    uFallB: { value: color(spring.falling.colors[1]) },
    uFallC: { value: color(spring.falling.colors[2]) },
    uGroundCover: { value: spring.ground.petalCover },
    uSnow: { value: spring.ground.snow },
    uSnowFall: { value: spring.weather.snowfall },
    uGrassTint: { value: color(spring.ground.grassTint) },
    uGrassGrow: { value: 0 },
    uWind: { value: spring.weather.wind * cfg.wind.intensity },
    uSkyTop: { value: color(spring.sky.top) },
    uSkyGlow: { value: color(spring.sky.glow) },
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
      hemiSky: color(spring.lighting.hemiSky),
      hemiGround: color(spring.lighting.hemiGround),
      hemi: spring.lighting.hemi,
      key: color(spring.lighting.key),
      keyIntensity: spring.lighting.keyIntensity,
      rim: color(spring.lighting.rim),
      rimIntensity: spring.lighting.rimIntensity,
      canopy: color(spring.lighting.canopy),
      canopyIntensity: spring.lighting.canopyIntensity,
      warm: color(spring.lighting.warm),
      bloom: cfg.lighting.bloom.skeletonStrength,
      fog: color(spring.sky.fog),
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
