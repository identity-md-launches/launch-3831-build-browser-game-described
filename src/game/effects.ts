// Short-lived light for events: sparks, soft puffs of dust or glow, and flat
// rings that spread over the floor. Everything is pooled, so an event costs no
// new objects, and the counts follow the player's quality setting.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';

export interface BurstOptions {
  /** How many particles, before the quality setting scales it. */
  count: number;
  /** Outward speed in units a second. */
  speed: number;
  /** Extra upward speed. */
  up?: number;
  /** Pull downward in units a second squared (negative floats up). */
  gravity?: number;
  /** Seconds each particle lives, on average. */
  life?: number;
  /** Large soft puffs instead of small sparks. */
  soft?: boolean;
  /** Start spread around the point, in units. */
  spread?: number;
}

export interface Effects {
  burst(at: THREE.Vector3, color: number, options: BurstOptions): void;
  /** A single slow mote (beam dust, embers). */
  mote(at: THREE.Vector3, color: number, vx: number, vy: number, vz: number, life: number, soft?: boolean): void;
  /** A flat ring that spreads out over the floor to the radius given, and fades. */
  ring(at: THREE.Vector3, color: number, radius: number, life?: number): void;
  update(dt: number): void;
  /** 0.5 on low quality, 1 on high: scale optional emission by it. */
  readonly rate: number;
}

interface Pool {
  points: THREE.Points;
  pos: Float32Array;
  col: Float32Array;
  vel: Float32Array;
  base: Float32Array;
  life: Float32Array;
  max: Float32Array;
  grav: Float32Array;
  next: number;
  size: number;
  posAttr: THREE.BufferAttribute;
  colAttr: THREE.BufferAttribute;
}

function makePool(size: number, glow: THREE.Texture, pointSize: number, scene: THREE.Scene): Pool {
  const pos = new Float32Array(size * 3);
  const col = new Float32Array(size * 3);
  for (let i = 0; i < size; i += 1) pos[i * 3 + 1] = -50;
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  const colAttr = new THREE.BufferAttribute(col, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('color', colAttr);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  const mat = new THREE.PointsMaterial({ size: pointSize, map: glow, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 5;
  scene.add(points);
  return {
    points, pos, col, posAttr, colAttr, size, next: 0,
    vel: new Float32Array(size * 3),
    base: new Float32Array(size * 3),
    life: new Float32Array(size),
    max: new Float32Array(size),
    grav: new Float32Array(size),
  };
}

export function createEffects(kit: Kit, scene: THREE.Scene, glow: THREE.Texture): Effects {
  const rate = kit.quality === 'low' ? 0.5 : kit.quality === 'medium' ? 0.8 : 1;
  const calm = kit.reducedMotion ? 0.6 : 1;
  const sparks = makePool(kit.quality === 'low' ? 400 : 900, glow, 0.09, scene);
  const puffs = makePool(kit.quality === 'low' ? 120 : 260, glow, 0.42, scene);
  const tint = new THREE.Color();

  const spawn = (p: Pool, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, grav: number, color: number) => {
    const i = p.next;
    p.next = (p.next + 1) % p.size;
    p.pos[i * 3] = x; p.pos[i * 3 + 1] = y; p.pos[i * 3 + 2] = z;
    p.vel[i * 3] = vx * calm; p.vel[i * 3 + 1] = vy * calm; p.vel[i * 3 + 2] = vz * calm;
    tint.setHex(color);
    p.base[i * 3] = tint.r; p.base[i * 3 + 1] = tint.g; p.base[i * 3 + 2] = tint.b;
    p.life[i] = life;
    p.max[i] = life;
    p.grav[i] = grav;
  };

  // Rings: flat, additive, each with its own material so each can fade alone.
  const ringGeo = new THREE.RingGeometry(0.82, 1, 40).rotateX(-Math.PI / 2);
  interface Ring { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; max: number; radius: number }
  const rings: Ring[] = [];
  for (let i = 0; i < 12; i += 1) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.visible = false;
    mesh.renderOrder = 4;
    scene.add(mesh);
    rings.push({ mesh, mat, life: 0, max: 1, radius: 1 });
  }
  let nextRing = 0;

  const step = (p: Pool, dt: number) => {
    const drag = Math.exp(-dt * 1.6);
    for (let i = 0; i < p.size; i += 1) {
      if (p.life[i] <= 0) continue;
      p.life[i] -= dt;
      const j = i * 3;
      if (p.life[i] <= 0) {
        p.pos[j + 1] = -50;
        p.col[j] = 0; p.col[j + 1] = 0; p.col[j + 2] = 0;
        continue;
      }
      p.vel[j] *= drag;
      p.vel[j + 2] *= drag;
      p.vel[j + 1] = p.vel[j + 1] * drag - p.grav[i] * dt;
      p.pos[j] += p.vel[j] * dt;
      p.pos[j + 1] = Math.max(0.02, p.pos[j + 1] + p.vel[j + 1] * dt);
      p.pos[j + 2] += p.vel[j + 2] * dt;
      const t = p.life[i] / p.max[i];
      // Quick rise, slow fade: additive light dims by colour.
      const f = Math.min(1, (1 - t) * 8) * t;
      p.col[j] = p.base[j] * f; p.col[j + 1] = p.base[j + 1] * f; p.col[j + 2] = p.base[j + 2] * f;
    }
    p.posAttr.needsUpdate = true;
    p.colAttr.needsUpdate = true;
  };

  return {
    rate,
    burst(at, color, o) {
      const pool = o.soft ? puffs : sparks;
      const n = Math.max(1, Math.round(o.count * rate));
      const life = o.life ?? 0.8;
      const spread = o.spread ?? 0.05;
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const s = o.speed * (0.4 + Math.random() * 0.6);
        const lift = (o.up ?? 0) * (0.5 + Math.random() * 0.7);
        spawn(pool,
          at.x + (Math.random() - 0.5) * spread, at.y + (Math.random() - 0.5) * spread * 0.5, at.z + (Math.random() - 0.5) * spread,
          Math.cos(a) * s, lift + (Math.random() - 0.3) * s * 0.6, Math.sin(a) * s,
          life * (0.6 + Math.random() * 0.6), o.gravity ?? 1.2, color);
      }
    },
    mote(at, color, vx, vy, vz, life, soft) {
      spawn(soft ? puffs : sparks, at.x, at.y, at.z, vx, vy, vz, life, 0, color);
    },
    ring(at, color, radius, life = 0.7) {
      const r = rings[nextRing];
      nextRing = (nextRing + 1) % rings.length;
      r.mesh.position.set(at.x, at.y + 0.02, at.z);
      r.mat.color.setHex(color);
      r.life = life;
      r.max = life;
      r.radius = radius;
      r.mesh.visible = true;
    },
    update(dt) {
      step(sparks, dt);
      step(puffs, dt);
      for (const r of rings) {
        if (!r.mesh.visible) continue;
        r.life -= dt;
        if (r.life <= 0) { r.mesh.visible = false; continue; }
        const t = 1 - r.life / r.max;
        const s = 0.15 + (1 - Math.pow(1 - t, 3)) * r.radius;
        r.mesh.scale.set(s, 1, s);
        r.mat.opacity = 0.75 * (1 - t);
      }
    },
  };
}
