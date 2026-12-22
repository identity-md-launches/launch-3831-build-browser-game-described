// Every texture is painted here on a canvas the kit hands over.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';

function paint(kit: Kit, size: number, draw: (g: CanvasRenderingContext2D, size: number) => void): THREE.CanvasTexture {
  const canvas = kit.canvas2d(size, size);
  const g = canvas.getContext('2d');
  if (g) draw(g, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A seeded random, so the room looks the same every time. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function speckle(g: CanvasRenderingContext2D, size: number, rand: () => number, count: number, alpha: number): void {
  for (let i = 0; i < count; i += 1) {
    const v = Math.floor(rand() * 255);
    g.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`;
    const r = 0.5 + rand() * 2.2;
    g.fillRect(rand() * size, rand() * size, r, r);
  }
}

/** One worn flagstone with a dark joint around it. Repeats once per cell. */
export function flagstoneTexture(kit: Kit): THREE.CanvasTexture {
  const texture = paint(kit, 256, (g, size) => {
    const rand = seeded(7);
    g.fillStyle = '#2a2622';
    g.fillRect(0, 0, size, size);
    const grad = g.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#5b534a');
    grad.addColorStop(1, '#433d37');
    g.fillStyle = grad;
    g.fillRect(6, 6, size - 12, size - 12);
    speckle(g, size, rand, 2600, 0.22);
    g.strokeStyle = 'rgba(20,16,12,0.45)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 5; i += 1) {
      g.beginPath();
      let x = 10 + rand() * (size - 20);
      let y = 10 + rand() * (size - 20);
      g.moveTo(x, y);
      for (let k = 0; k < 4; k += 1) {
        x += (rand() - 0.5) * 50;
        y += (rand() - 0.5) * 50;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    g.strokeStyle = 'rgba(255,240,220,0.08)';
    g.lineWidth = 3;
    g.strokeRect(8, 8, size - 16, size - 16);
  });
  return texture;
}

/** Courses of dark brick for the room's walls and pillars. */
export function brickTexture(kit: Kit): THREE.CanvasTexture {
  const texture = paint(kit, 256, (g, size) => {
    const rand = seeded(19);
    g.fillStyle = '#1b1714';
    g.fillRect(0, 0, size, size);
    const rowsOf = 8;
    const h = size / rowsOf;
    for (let r = 0; r < rowsOf; r += 1) {
      const offset = r % 2 === 0 ? 0 : h;
      for (let x = -h * 2 + offset; x < size; x += h * 2) {
        const tone = 52 + Math.floor(rand() * 26);
        g.fillStyle = `rgb(${tone + 14},${tone + 4},${tone - 6})`;
        g.fillRect(x + 2, r * h + 2, h * 2 - 4, h - 4);
      }
    }
    speckle(g, size, rand, 1800, 0.2);
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** A soft round glow for halos and dust. */
export function glowTexture(kit: Kit): THREE.CanvasTexture {
  return paint(kit, 128, (g, size) => {
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  });
}

/** Brushed brass for the turntables and the lock. */
export function brassTexture(kit: Kit): THREE.CanvasTexture {
  return paint(kit, 128, (g, size) => {
    const rand = seeded(31);
    g.fillStyle = '#b08a3e';
    g.fillRect(0, 0, size, size);
    for (let i = 0; i < 260; i += 1) {
      const v = rand();
      g.strokeStyle = v > 0.5 ? 'rgba(255,230,160,0.12)' : 'rgba(60,40,10,0.14)';
      g.beginPath();
      const y = rand() * size;
      g.moveTo(0, y);
      g.lineTo(size, y + (rand() - 0.5) * 4);
      g.stroke();
    }
  });
}

/** A shaft of moonlight: bright down the middle, soft at the sides, fading at both ends. */
export function shaftTexture(kit: Kit): THREE.CanvasTexture {
  return paint(kit, 128, (g, size) => {
    const across = g.createLinearGradient(0, 0, size, 0);
    across.addColorStop(0, 'rgba(255,255,255,0)');
    across.addColorStop(0.5, 'rgba(255,255,255,1)');
    across.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = across;
    g.fillRect(0, 0, size, size);
    g.globalCompositeOperation = 'destination-in';
    const along = g.createLinearGradient(0, 0, 0, size);
    along.addColorStop(0, 'rgba(0,0,0,0)');
    along.addColorStop(0.35, 'rgba(0,0,0,0.9)');
    along.addColorStop(0.85, 'rgba(0,0,0,0.6)');
    along.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = along;
    g.fillRect(0, 0, size, size);
  });
}

/** Pale, veined stone for the hall's columns. */
export function columnTexture(kit: Kit): THREE.CanvasTexture {
  const texture = paint(kit, 256, (g, size) => {
    const rand = seeded(53);
    g.fillStyle = '#6b6259';
    g.fillRect(0, 0, size, size);
    speckle(g, size, rand, 3000, 0.25);
    for (let i = 0; i < 9; i += 1) {
      g.strokeStyle = `rgba(30,24,20,${0.15 + rand() * 0.2})`;
      g.lineWidth = 1 + rand() * 1.5;
      g.beginPath();
      let x = rand() * size;
      let y = 0;
      g.moveTo(x, y);
      while (y < size) {
        y += 12 + rand() * 20;
        x += (rand() - 0.5) * 18;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // Damp darkening toward the foot.
    const foot = g.createLinearGradient(0, 0, 0, size);
    foot.addColorStop(0, 'rgba(0,0,0,0)');
    foot.addColorStop(1, 'rgba(10,8,6,0.45)');
    g.fillStyle = foot;
    g.fillRect(0, 0, size, size);
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
