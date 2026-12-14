export type Rng = () => number;

/** Linear congruential generator: same seed, same tree, every render. */
export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function hash2(x: number, y: number) {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

export function valueNoise2D(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

export function fbm2D(x: number, y: number, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

/** Outer radius of the ground patch for a polar angle; irregular, never a clean disc. */
export function groundRadiusAt(angle: number) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const n = fbm2D(c * 1.3 + 4.1, s * 1.3 - 2.7, 3);
  return 3.4 + (n - 0.5) * 2.2 + Math.sin(angle * 3 + 0.6) * 0.25;
}

/** Ground height in tree-local space: a gentle mound at the trunk plus soft undulation. */
export function groundHeightAt(x: number, z: number) {
  const r2 = x * x + z * z;
  const mound = 0.16 * Math.exp(-r2 * 0.9);
  const undulation = (fbm2D(x * 0.55 + 10, z * 0.55 - 3, 3) - 0.5) * 0.22;
  return mound + undulation * smoothstep(0.2, 1.4, Math.sqrt(r2));
}
