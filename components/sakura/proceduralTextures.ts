import * as THREE from "three";
import { createRng } from "./procedural";

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return { c, ctx };
}

/** Bark colour map plus a matching grayscale bump map with vertical fissures. */
export function createBarkTextures() {
  const size = 512;
  const color = canvas(size, size);
  const bump = canvas(size, size);
  const r = createRng(3);
  const x = color.ctx;
  const b = bump.ctx;

  x.fillStyle = "#6a4a38";
  x.fillRect(0, 0, size, size);
  b.fillStyle = "#808080";
  b.fillRect(0, 0, size, size);

  // Broad tonal patches.
  for (let i = 0; i < 90; i++) {
    const px = r() * size;
    const py = r() * size;
    const rad = 20 + r() * 70;
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    const tone = r() < 0.5 ? "60,40,30" : "128,96,74";
    g.addColorStop(0, `rgba(${tone},${0.18 + r() * 0.2})`);
    g.addColorStop(1, `rgba(${tone},0)`);
    x.fillStyle = g;
    x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }

  // Fissures, drawn tileable by wrapping strokes on both sides.
  for (let i = 0; i < 900; i++) {
    const dark = r() < 0.55;
    const alpha = 0.25 + r() * 0.45;
    const lw = 1 + r() * 3;
    const xx = r() * size;
    const y0 = r() * size;
    const len = 20 + r() * 120;
    const drift = (r() - 0.5) * 10;
    for (const off of [-size, 0, size]) {
      x.strokeStyle = dark ? `rgba(28,17,12,${alpha})` : `rgba(150,118,92,${alpha * 0.7})`;
      x.lineWidth = lw;
      x.beginPath();
      x.moveTo(xx, y0 + off);
      x.quadraticCurveTo(xx + drift, y0 + off + len * 0.5, xx + drift * 0.4, y0 + off + len);
      x.stroke();
      const v = dark ? 40 : 190;
      b.strokeStyle = `rgba(${v},${v},${v},${alpha})`;
      b.lineWidth = lw * 1.2;
      b.beginPath();
      b.moveTo(xx, y0 + off);
      b.quadraticCurveTo(xx + drift, y0 + off + len * 0.5, xx + drift * 0.4, y0 + off + len);
      b.stroke();
    }
  }

  // Lenticels: short horizontal marks typical of cherry bark.
  for (let i = 0; i < 260; i++) {
    const px = r() * size;
    const py = r() * size;
    const w = 4 + r() * 10;
    x.fillStyle = `rgba(170,140,115,${0.25 + r() * 0.3})`;
    x.fillRect(px, py, w, 1.5);
    b.fillStyle = "rgba(210,210,210,0.6)";
    b.fillRect(px, py, w, 1.5);
  }

  const map = new THREE.CanvasTexture(color.c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(bump.c);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/** Five-petal blossom, white so the shader can tint it per sprite. */
export function createFlowerTexture() {
  const { c, ctx: x } = canvas(64, 64);
  x.translate(32, 32);
  for (let i = 0; i < 5; i++) {
    x.save();
    x.rotate((i * Math.PI * 2) / 5);
    const g = x.createLinearGradient(0, 0, 0, -28);
    g.addColorStop(0, "#c8c8c8");
    g.addColorStop(0.45, "#f2f2f2");
    g.addColorStop(1, "#ffffff");
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(0, -2);
    x.bezierCurveTo(-13, -10, -11, -27, -3, -29);
    x.lineTo(0, -25);
    x.lineTo(3, -29);
    x.bezierCurveTo(11, -27, 13, -10, 0, -2);
    x.fill();
    x.restore();
  }
  x.fillStyle = "#8a8a8a";
  x.beginPath();
  x.arc(0, 0, 4, 0, 7);
  x.fill();
  x.fillStyle = "#ffe08a";
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    x.beginPath();
    x.arc(Math.cos(a) * 7, Math.sin(a) * 7, 1.2, 0, 7);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Single notched petal. */
export function createPetalTexture() {
  const { c, ctx: x } = canvas(32, 48);
  const g = x.createLinearGradient(0, 48, 0, 0);
  g.addColorStop(0, "#d8d8d8");
  g.addColorStop(1, "#ffffff");
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(16, 46);
  x.bezierCurveTo(-4, 30, 2, 4, 12, 2);
  x.lineTo(16, 7);
  x.lineTo(20, 2);
  x.bezierCurveTo(30, 4, 36, 30, 16, 46);
  x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Pointed leaf with a midrib, white-ish so it can be tinted. */
export function createLeafTexture() {
  const { c, ctx: x } = canvas(48, 64);
  const g = x.createLinearGradient(0, 64, 0, 0);
  g.addColorStop(0, "#bdbdbd");
  g.addColorStop(1, "#ffffff");
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(24, 62);
  x.bezierCurveTo(2, 46, 4, 16, 24, 2);
  x.bezierCurveTo(44, 16, 46, 46, 24, 62);
  x.fill();
  x.strokeStyle = "rgba(120,120,120,0.8)";
  x.lineWidth = 1.5;
  x.beginPath();
  x.moveTo(24, 60);
  x.lineTo(24, 6);
  x.stroke();
  x.lineWidth = 0.8;
  for (let i = 0; i < 5; i++) {
    const y = 50 - i * 9;
    x.beginPath();
    x.moveTo(24, y);
    x.lineTo(12, y - 8);
    x.moveTo(24, y);
    x.lineTo(36, y - 8);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Six-armed ice crystal for the occasional sparkling winter particle. */
export function createSnowflakeTexture() {
  const { c, ctx: x } = canvas(64, 64);
  x.translate(32, 32);
  x.strokeStyle = "rgba(255,255,255,0.95)";
  x.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    x.save();
    x.rotate((i * Math.PI) / 3);
    x.lineWidth = 2.4;
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(0, -27);
    x.stroke();
    x.lineWidth = 1.6;
    for (const d of [10, 18]) {
      x.beginPath();
      x.moveTo(0, -d);
      x.lineTo(-6, -d - 6);
      x.moveTo(0, -d);
      x.lineTo(6, -d - 6);
      x.stroke();
    }
    x.restore();
  }
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 10);
  g.addColorStop(0, "rgba(255,255,255,0.9)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(-10, -10, 20, 20);
  return new THREE.CanvasTexture(c);
}

/** Soft radial dot for dust, snow and the canopy contact shadow. */
export function createSoftDotTexture() {
  const { c, ctx: x } = canvas(64, 64);
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
