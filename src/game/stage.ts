// What stays the same in every room: the light, the fog, the dark hall the
// rooms stand in, the dust in the air, the shared materials and the cursor.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Kit } from '../platform/kit/types';
import type { Materials } from './room';
import { brassTexture, brickTexture, flagstoneTexture, glowTexture } from './textures';

export interface Stage {
  materials: Materials;
  cursor: THREE.Group;
  key: THREE.DirectionalLight;
  /** Fit the key light's shadow to a room of this size. */
  fitShadow(w: number, d: number): void;
  update(dt: number, time: number): void;
}

export function buildStage(kit: Kit, scene: THREE.Scene): Stage {
  scene.background = new THREE.Color(0x0b0a0d);
  scene.fog = new THREE.Fog(0x0b0a0d, 16, 36);
  // A soft generated room for metal and glass to reflect.
  const pmrem = new THREE.PMREMGenerator(kit.renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.28;
  pmrem.dispose();

  const glow = glowTexture(kit);
  const brick = brickTexture(kit);
  const brass = brassTexture(kit);
  const materials: Materials = {
    floor: new THREE.MeshStandardMaterial({ map: flagstoneTexture(kit), roughness: 0.92, metalness: 0 }),
    brick: new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95, color: 0xd9cbbb }),
    brass: new THREE.MeshStandardMaterial({ map: brass, color: 0xffffff, metalness: 0.8, roughness: 0.38 }),
    mirror: new THREE.MeshStandardMaterial({ color: 0xe8f0ff, metalness: 1, roughness: 0.06, emissive: 0x2a3a50, emissiveIntensity: 0.5 }),
    mirrorBack: new THREE.MeshStandardMaterial({ color: 0x3a2b20, roughness: 0.7 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x9fd8ff, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.55, clearcoat: 1, emissive: 0x16324a, emissiveIntensity: 0.6 }),
    glow,
  };

  // Light: a cool high window, a warm fill from the lanterns' side, and sky bounce.
  scene.add(new THREE.HemisphereLight(0x9fb2d4, 0x3a2b20, 0.9));
  const key = new THREE.DirectionalLight(0xc8d8ff, 1.7);
  key.position.set(-5, 12, -4);
  key.castShadow = kit.quality !== 'low';
  const shadowSize = kit.quality === 'high' ? 2048 : 1024;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  scene.add(key.target);
  const fill = new THREE.DirectionalLight(0xffb27a, 0.35);
  fill.position.set(6, 5, 8);
  scene.add(fill);

  // The hall the room stands in: dark worn stone to the edge of the fog.
  const hallTex = flagstoneTexture(kit);
  hallTex.wrapS = THREE.RepeatWrapping;
  hallTex.wrapT = THREE.RepeatWrapping;
  hallTex.repeat.set(30, 30);
  const hall = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: hallTex, color: 0x6a6460, roughness: 1 }),
  );
  hall.position.y = -0.02;
  hall.receiveShadow = true;
  scene.add(hall);

  // Dust turning in the light.
  const count = kit.quality === 'low' ? 120 : kit.quality === 'medium' ? 260 : 420;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (Math.random() - 0.5) * 14;
    positions[i * 3 + 1] = Math.random() * 3;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 12;
    speeds[i] = 0.04 + Math.random() * 0.1;
  }
  const dustGeo = new THREE.BufferGeometry();
  const dustAttr = new THREE.BufferAttribute(positions, 3);
  dustGeo.setAttribute('position', dustAttr);
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: glow, color: 0xffd9a0, size: 0.07, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(dust);

  // The cursor: four glowing corner brackets around the chosen piece.
  const cursor = new THREE.Group();
  const cursorMat = new THREE.MeshBasicMaterial({ color: 0x7fe3ff });
  const armGeo = new THREE.BoxGeometry(0.26, 0.04, 0.06);
  for (let i = 0; i < 4; i += 1) {
    const corner = new THREE.Group();
    const a = new THREE.Mesh(armGeo, cursorMat);
    a.position.set(-0.1, 0, 0);
    const b = new THREE.Mesh(armGeo, cursorMat);
    b.rotation.y = Math.PI / 2;
    b.position.set(0, 0, -0.1);
    corner.add(a, b);
    corner.position.set(0.47, 0, 0.47);
    const holder = new THREE.Group();
    holder.add(corner);
    holder.rotation.y = (i * Math.PI) / 2;
    cursor.add(holder);
  }
  const cursorGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x5fcfff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.25 }));
  cursorGlow.scale.set(1.4, 1.4, 1);
  cursorGlow.position.y = 0.05;
  cursor.add(cursorGlow);
  scene.add(cursor);

  return {
    materials,
    cursor,
    key,
    fitShadow(w, d) {
      const cam = key.shadow.camera;
      const r = Math.max(w, d) * 0.75 + 1;
      cam.left = -r;
      cam.right = r;
      cam.top = r;
      cam.bottom = -r;
      cam.near = 1;
      cam.far = 30;
      cam.updateProjectionMatrix();
    },
    update(dt, time) {
      for (let i = 0; i < count; i += 1) {
        let y = positions[i * 3 + 1] + speeds[i] * dt;
        if (y > 3) y = 0;
        positions[i * 3 + 1] = y;
        positions[i * 3] += Math.sin(time * 0.3 + i) * dt * 0.05;
      }
      dustAttr.needsUpdate = true;
      const pulse = kit.reducedMotion ? 1 : 1 + Math.sin(time * 4) * 0.06;
      cursor.scale.set(pulse, 1, pulse);
    },
  };
}
