/**
 * Central configuration for the procedural Sakura scene.
 *
 * Every size, count, speed, colour and timing used by the scene lives here. Values are read
 * once when the scene mounts, so changes apply on the next page load (or hot reload in dev).
 * Distances are in scene units (the trunk is ~1.5 units tall); times are in seconds.
 */

export type Hex = `#${string}`;
export type Vec3 = readonly [number, number, number];

export interface Range {
  min: number;
  max: number;
}

/** A value that differs between desktop ("high") and mobile / low-power ("low") devices. */
export interface PerTier<T> {
  high: T;
  low: T;
}

export type SeasonName = "spring" | "summer" | "autumn" | "winter";
export const SEASON_ORDER: readonly SeasonName[] = ["spring", "summer", "autumn", "winter"];

export type ParticleShape = "petal" | "leaf" | "snow";

// ---------------------------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------------------------

export interface TreeConfig {
  /** Changing the seed grows a completely different (but still deterministic) tree. */
  seed: number;
  /** Uniform scale of the tree (branches, blossoms, leaves). Ground and rocks are not scaled. */
  scale: number;
  /** Offset of the tree from the centre of the ground patch. */
  position: Vec3;
  /** Recursion depth; more depth means more twigs and more blossoms. */
  maxDepth: PerTier<number>;
  /** Branch levels up to this depth are 3D tubes; finer twigs are drawn as lines. */
  tubeMaxDepth: PerTier<number>;
  trunk: {
    height: number;
    thickness: number;
    /** Extra width where the trunk meets the soil (0 = none). */
    baseFlare: number;
    /** Initial growth direction; x/z give the trunk its lean. */
    direction: Vec3;
    /** Trunk starts below the soil so no roots are exposed. */
    startDepth: number;
  };
  branches: {
    /** Rendered thickness multipliers per branch level (1 = generated thickness). */
    thickness: { trunk: number; primary: number; secondary: number; tertiary: number; fine: number };
    /** Outward pull on mid-level limbs; higher gives a wider canopy. */
    spread: number;
    /** Probability of extra side twigs along mid-level branches. */
    twigChance: number;
    /** Radius ratio between a branch's start and end. */
    taper: number;
  };
  bark: {
    color: Hex;
    roughness: number;
    bumpScale: number;
    /** Colour of the finest twig lines (linear RGB). */
    twigColor: Vec3;
  };
}

export interface SpriteConfig {
  /** World size of a sprite plus a random extra of up to `sizeVariance`. */
  size: number;
  sizeVariance: number;
  /** Upper clamp for very close sprites, in pixels at a 596px-tall viewport. */
  maxPixelSize: number;
  /** Multiplies how many sprites are generated per twig tip. */
  density: PerTier<number>;
  /** Gentle per-sprite sway in the wind. */
  sway: number;
}

export interface FallingParticlesConfig {
  /** Petal quad size in world units (leaves use `leafScale` on top). */
  width: number;
  height: number;
  leafScale: number;
  count: PerTier<number>;
  fallSpeed: Range;
  /** Side-to-side flutter amplitude while falling. */
  sway: Range;
  /** Seconds a landed petal lies on the ground before fading. */
  settleSeconds: number;
  /** Extra random wait before a petal respawns. */
  respawnJitter: number;
  /** Petals that land outside this radius fade out (no ground there). */
  groundFadeRadius: Range;
  settled: {
    count: PerTier<number>;
    size: number;
  };
}

export interface BackgroundParticlesConfig {
  count: PerTier<number>;
  /** Camera-space depth band the particles occupy; gives parallax. */
  depth: { near: number; far: number };
  /** Base world speed range; each season multiplies it. */
  speed: Range;
  /** Random size multiplier range applied to each season's base size. */
  sizeVariance: Range;
  brightness: number;
  /** Seconds to fade the old season's particles out, then the new one in. */
  fadeOutSeconds: number;
  fadeInSeconds: number;
}

export interface AtmosphereConfig {
  dust: { count: PerTier<number>; size: Range; riseSpeed: Range; area: Vec3 };
  snow: { count: PerTier<number>; size: Range; fallSpeed: Range; radius: number; height: number };
}

export interface GrassConfig {
  count: PerTier<number>;
  height: Range;
  width: Range;
  /** Number of free-standing patches (rocks also get a patch each). */
  patches: number;
  patchSpread: Range;
  sway: number;
  colors: readonly Hex[];
}

export interface RocksConfig {
  count: number;
  /** The first `largeCount` rocks use `largeSize`, the rest `smallSize`. */
  largeCount: number;
  largeSize: Range;
  smallSize: Range;
  /** Distance range from the trunk. */
  distance: Range;
  pebbles: PerTier<number>;
  pebbleSize: Range;
  tones: readonly Hex[];
}

export interface GroundConfig {
  /** Average radius of the soil patch; the edge is irregular by `edgeVariance`. */
  radius: number;
  edgeVariance: number;
  /** Soft fade zone beyond the radius (multiplier) and where the fade starts (0–1). */
  outerScale: number;
  fadeStart: number;
  moundHeight: number;
  undulation: number;
  colors: { soil: Hex; dark: Hex; light: Hex; moss: Hex };
}

export interface WindConfig {
  /** Screen angle of the background wind, degrees below horizontal (45 = upper-left → lower-right). */
  angleDeg: number;
  /** Global multiplier on every season's wind strength. */
  intensity: number;
  /** World-space drift of falling petals per second of fall (x, z). */
  petalDrift: readonly [number, number];
}

export interface GrowthConfig {
  /** Each tween: start time and duration on the growth timeline. */
  skeleton: { start: number; duration: number };
  wood: { start: number; duration: number };
  environment: { start: number; duration: number };
  grass: { start: number; duration: number };
  blossoms: { start: number; duration: number };
  dust: { start: number; duration: number };
  petals: { start: number; duration: number };
  /** Growth finishes here; the scene goes live (rotation + seasons) at `total`. */
  end: number;
  total: number;
}

export interface LightingConfig {
  exposure: number;
  /** Hemisphere light strength before the wood stage, as a fraction of full. */
  hemiStartFactor: number;
  keyPosition: Vec3;
  rimPosition: Vec3;
  warm: { intensity: number; position: Vec3; distance: number; decay: number };
  canopy: { heightOffset: number; distance: number; decay: number };
  shadowMapSize: number;
  fog: { near: number; far: number };
  bloom: {
    radius: number;
    threshold: number;
    /** Strength while the green skeleton grows, after the wood forms, and once blossoms open. */
    skeletonStrength: number;
    woodStrength: number;
    blossomStrength: number;
  };
}

export interface CameraConfig {
  fov: number;
  /** 1 = default framing; >1 moves closer, <1 farther. */
  zoom: number;
  /** Fraction of viewport height / width the tree should fill. */
  heightFill: number;
  widthFill: number;
  /** Look-at point as a fraction of tree height. */
  targetHeight: number;
  elevation: number;
  /** Intro move during growth: starts this much farther, rotated, and lower. */
  intro: { distanceFactor: number; azimuth: number; elevation: number; targetHeight: number; seconds: number };
  minDistance: number;
  maxDistance: number;
}

export interface RotationConfig {
  /** Seconds per full 360° turn once growth has finished. */
  periodSeconds: number;
  /** How quickly rotation eases in/out when toggled. */
  easeRate: number;
}

export interface QualityConfig {
  maxDpr: PerTier<number>;
  shadows: PerTier<boolean>;
  /** Devices with a coarse pointer, fewer cores, or a smaller viewport use the "low" tier. */
  lowTierMaxCores: number;
  lowTierMinViewport: number;
  /** Particle count multiplier when the visitor prefers reduced motion. */
  reducedMotionScale: number;
}

export interface SeasonLook {
  canopy: {
    blossomAmount: number;
    blossomTint: Hex;
    leafAmount: number;
    leafColors: readonly [Hex, Hex, Hex];
  };
  falling: {
    amount: number;
    shape: Exclude<ParticleShape, "snow">;
    colors: readonly [Hex, Hex, Hex];
  };
  ground: { petalCover: number; snow: number; grassTint: Hex };
  weather: { snowfall: number; wind: number };
  sky: { top: Hex; glow: Hex; fog: Hex };
  lighting: {
    hemiSky: Hex;
    hemiGround: Hex;
    hemi: number;
    key: Hex;
    keyIntensity: number;
    rim: Hex;
    rimIntensity: number;
    canopy: Hex;
    canopyIntensity: number;
    warm: Hex;
    bloomMultiplier: number;
  };
  background: {
    shape: ParticleShape;
    speed: number;
    size: number;
    tumble: number;
    colors: readonly [Hex, Hex, Hex, Hex];
  };
}

export interface SeasonsConfig {
  durationSeconds: number;
  transitionSeconds: number;
  looks: Record<SeasonName, SeasonLook>;
}

export interface SakuraConfig {
  tree: TreeConfig;
  blossoms: SpriteConfig;
  leaves: SpriteConfig;
  fallingParticles: FallingParticlesConfig;
  backgroundParticles: BackgroundParticlesConfig;
  atmosphere: AtmosphereConfig;
  grass: GrassConfig;
  rocks: RocksConfig;
  ground: GroundConfig;
  wind: WindConfig;
  growth: GrowthConfig;
  seasons: SeasonsConfig;
  lighting: LightingConfig;
  camera: CameraConfig;
  rotation: RotationConfig;
  quality: QualityConfig;
}

// ---------------------------------------------------------------------------------------------
// Defaults
// ---------------------------------------------------------------------------------------------

export const sakuraConfig: SakuraConfig = {
  tree: {
    seed: 1717,
    scale: 1,
    position: [0, 0, 0],
    maxDepth: { high: 9, low: 8 },
    tubeMaxDepth: { high: 6, low: 5 },
    trunk: {
      height: 1.5,
      thickness: 0.22,
      baseFlare: 0.45,
      direction: [0.1, 1, 0.04],
      startDepth: -0.2,
    },
    branches: {
      thickness: { trunk: 1, primary: 1, secondary: 1, tertiary: 1, fine: 1 },
      spread: 0.07,
      twigChance: 0.7,
      taper: 0.68,
    },
    bark: {
      color: "#c4ad9c",
      roughness: 0.88,
      bumpScale: 2.2,
      twigColor: [0.11, 0.072, 0.052],
    },
  },

  blossoms: {
    size: 0.12,
    sizeVariance: 0.07,
    maxPixelSize: 26,
    density: { high: 1, low: 0.85 },
    sway: 0.025,
  },

  leaves: {
    size: 0.085,
    sizeVariance: 0.05,
    maxPixelSize: 22,
    density: { high: 0.8, low: 0.55 },
    sway: 0.02,
  },

  fallingParticles: {
    // ~45% of the original 0.09 × 0.13, so falling petals read smaller than the blossoms.
    width: 0.04,
    height: 0.058,
    leafScale: 1.35,
    count: { high: 1400, low: 520 },
    fallSpeed: { min: 0.4, max: 0.75 },
    sway: { min: 0.2, max: 0.55 },
    settleSeconds: 3.5,
    respawnJitter: 4,
    groundFadeRadius: { min: 2.8, max: 3.4 },
    settled: { count: { high: 2600, low: 1200 }, size: 0.045 },
  },

  backgroundParticles: {
    count: { high: 650, low: 280 },
    depth: { near: 3.5, far: 30 },
    speed: { min: 0.5, max: 1.1 },
    sizeVariance: { min: 0.6, max: 1.4 },
    brightness: 0.82,
    fadeOutSeconds: 1.4,
    fadeInSeconds: 2.2,
  },

  atmosphere: {
    dust: { count: { high: 600, low: 260 }, size: { min: 0.035, max: 0.075 }, riseSpeed: { min: 0.04, max: 0.1 }, area: [18, 9, 18] },
    snow: { count: { high: 1800, low: 700 }, size: { min: 0.05, max: 0.1 }, fallSpeed: { min: 0.35, max: 0.7 }, radius: 7, height: 10 },
  },

  grass: {
    count: { high: 4200, low: 1600 },
    height: { min: 0.06, max: 0.23 },
    width: { min: 0.018, max: 0.036 },
    patches: 26,
    patchSpread: { min: 0.2, max: 0.65 },
    sway: 0.35,
    colors: ["#3f5530", "#4a5f33", "#34482a", "#56633a", "#445a35", "#5d6a3e"],
  },

  rocks: {
    count: 11,
    largeCount: 3,
    largeSize: { min: 0.3, max: 0.44 },
    smallSize: { min: 0.1, max: 0.28 },
    distance: { min: 0.75, max: 2.75 },
    pebbles: { high: 110, low: 50 },
    pebbleSize: { min: 0.018, max: 0.078 },
    tones: ["#5b5a61", "#4b4039", "#585062", "#403d46", "#62584f"],
  },

  ground: {
    radius: 3.4,
    edgeVariance: 2.2,
    outerScale: 1.35,
    fadeStart: 0.55,
    moundHeight: 0.16,
    undulation: 0.22,
    colors: { soil: "#2b1e16", dark: "#150e0a", light: "#463224", moss: "#28351c" },
  },

  wind: {
    angleDeg: 45,
    intensity: 1,
    petalDrift: [0.14, 0.05],
  },

  growth: {
    skeleton: { start: 0.3, duration: 5.8 },
    wood: { start: 5, duration: 4.6 },
    environment: { start: 4.4, duration: 3.6 },
    grass: { start: 6.6, duration: 3.5 },
    blossoms: { start: 9.2, duration: 4.8 },
    dust: { start: 11.5, duration: 2.5 },
    petals: { start: 13.2, duration: 1.8 },
    end: 16,
    total: 18,
  },

  seasons: {
    durationSeconds: 24,
    transitionSeconds: 6,
    looks: {
      spring: {
        canopy: { blossomAmount: 1, blossomTint: "#ffffff", leafAmount: 0.32, leafColors: ["#8cc152", "#b5d66a", "#6aa84f"] },
        falling: { amount: 1, shape: "petal", colors: ["#ff8fb5", "#ffc4d8", "#ff6f9f"] },
        ground: { petalCover: 0.9, snow: 0, grassTint: "#ffffff" },
        weather: { snowfall: 0, wind: 1 },
        sky: { top: "#05040b", glow: "#2e1238", fog: "#07050d" },
        lighting: {
          hemiSky: "#f4e9ee", hemiGround: "#1a1210", hemi: 0.9,
          key: "#fff1e4", keyIntensity: 2.6, rim: "#ff9cc6", rimIntensity: 1.2,
          canopy: "#ff8fbc", canopyIntensity: 1.6, warm: "#ffb784", bloomMultiplier: 1,
        },
        background: { shape: "petal", speed: 0.9, size: 0.038, tumble: 1, colors: ["#ff9cc0", "#fff0f5", "#ffb8d0", "#f77fa8"] },
      },
      summer: {
        canopy: { blossomAmount: 0.05, blossomTint: "#fff6f8", leafAmount: 1, leafColors: ["#3f7f2c", "#5c9e3a", "#2f6a24"] },
        falling: { amount: 0.18, shape: "leaf", colors: ["#4f8f34", "#78ad48", "#3a7428"] },
        ground: { petalCover: 0.25, snow: 0, grassTint: "#d9ffc9" },
        weather: { snowfall: 0, wind: 0.8 },
        sky: { top: "#04060a", glow: "#222033", fog: "#05060a" },
        lighting: {
          hemiSky: "#fff4d6", hemiGround: "#16140c", hemi: 1.05,
          key: "#ffe2b0", keyIntensity: 2.8, rim: "#ffd28a", rimIntensity: 1.3,
          canopy: "#d6ff9a", canopyIntensity: 1.2, warm: "#ffc27a", bloomMultiplier: 0.8,
        },
        background: { shape: "leaf", speed: 0.85, size: 0.05, tumble: 1, colors: ["#6fb84f", "#2f6a24", "#8cc152", "#3f7f2c"] },
      },
      autumn: {
        canopy: { blossomAmount: 0, blossomTint: "#ffffff", leafAmount: 0.85, leafColors: ["#e0661c", "#f2b22e", "#b8321e"] },
        falling: { amount: 0.85, shape: "leaf", colors: ["#e0661c", "#f2b22e", "#a63a1c"] },
        ground: { petalCover: 1, snow: 0, grassTint: "#e8c98a" },
        weather: { snowfall: 0, wind: 1.3 },
        sky: { top: "#06040a", glow: "#33160f", fog: "#08050a" },
        lighting: {
          hemiSky: "#ffd9b0", hemiGround: "#1c120a", hemi: 0.95,
          key: "#ffb070", keyIntensity: 2.6, rim: "#ff7a3a", rimIntensity: 1.5,
          canopy: "#ff8a3a", canopyIntensity: 1.5, warm: "#ff9a50", bloomMultiplier: 0.9,
        },
        background: { shape: "leaf", speed: 1.15, size: 0.054, tumble: 1.25, colors: ["#e8741e", "#f2c12e", "#c0321e", "#7a4a28"] },
      },
      winter: {
        canopy: { blossomAmount: 0, blossomTint: "#ffffff", leafAmount: 0.04, leafColors: ["#6b4a2e", "#8a6a48", "#4a3424"] },
        falling: { amount: 0, shape: "leaf", colors: ["#8a6a48", "#6b4a2e", "#4a3424"] },
        ground: { petalCover: 0.08, snow: 1, grassTint: "#c9d4dc" },
        weather: { snowfall: 1, wind: 0.6 },
        sky: { top: "#04060d", glow: "#142038", fog: "#05070d" },
        lighting: {
          hemiSky: "#dfeaff", hemiGround: "#1a1f2a", hemi: 1,
          key: "#dfe9ff", keyIntensity: 2.3, rim: "#9cc4ff", rimIntensity: 1.6,
          canopy: "#a8c8ff", canopyIntensity: 1, warm: "#c0d0ff", bloomMultiplier: 0.8,
        },
        background: { shape: "snow", speed: 0.55, size: 0.04, tumble: 0, colors: ["#f4f8ff", "#ffffff", "#bfe0ff", "#d8ecff"] },
      },
    },
  },

  lighting: {
    exposure: 1,
    hemiStartFactor: 0.12,
    keyPosition: [5, 9, 6],
    rimPosition: [-6, 5, -8],
    warm: { intensity: 3, position: [1.6, 0.9, 2.4], distance: 6, decay: 1.8 },
    canopy: { heightOffset: 0.8, distance: 7, decay: 1.6 },
    shadowMapSize: 2048,
    fog: { near: 16, far: 42 },
    bloom: { radius: 0.45, threshold: 0.62, skeletonStrength: 0.95, woodStrength: 0.5, blossomStrength: 0.62 },
  },

  camera: {
    fov: 38,
    zoom: 1,
    heightFill: 0.6,
    widthFill: 0.9,
    targetHeight: 0.47,
    elevation: 0.11,
    intro: { distanceFactor: 1.16, azimuth: -0.32, elevation: 0.05, targetHeight: 0.36, seconds: 13 },
    minDistance: 4,
    maxDistance: 28,
  },

  rotation: {
    periodSeconds: 36,
    easeRate: 1.2,
  },

  quality: {
    maxDpr: { high: 1.75, low: 1.25 },
    shadows: { high: true, low: false },
    lowTierMaxCores: 4,
    lowTierMinViewport: 480,
    reducedMotionScale: 0.4,
  },
};

export default sakuraConfig;
