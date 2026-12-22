// What stays the same in every room: the light, the fog, the dark hall the
// rooms stand in, the dust in the air, the shared materials and the cursor.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Kit } from '../platform/kit/types';
import type { Materials } from './room';
import { brassTexture, brickTexture, columnTexture, flagstoneTexture, glowTexture, shaftTexture } from './textures';

export interface Stage {
  materials: Materials;
  cursor: THREE.Group;
  key: THREE.DirectionalLight;
  /** Where the braziers' fires burn, for embers. */
  fires: THREE.Vector3[];
  /** Fit the key light's shadow, and the hall's columns and braziers, to a room of this size. */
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

  // The broken columns of an old hall: fluted stone stumps on square feet,
  // set round the room on three sides (none on the camera's side, so none
  // hides the board), kept low so none leans across the view. Placed again for
  // each room's size in fitShadow.
  const COLUMNS = 10;
  const COL_H = 1;
  const STUMPS: readonly number[] = [1.3, 0.7, 1.15, 0.55, 0.9, 1.25, 0.6, 1.1, 0.8, 1.35];
  const stone = new THREE.MeshStandardMaterial({ map: columnTexture(kit), roughness: 0.88, color: 0xb8aa9a });
  const shaftGeo = new THREE.CylinderGeometry(0.3, 0.34, COL_H, 32, 8);
  {
    const pa = shaftGeo.getAttribute('position');
    for (let i = 0; i < pa.count; i += 1) {
      const x = pa.getX(i);
      const z = pa.getZ(i);
      const r = Math.hypot(x, z);
      if (r < 0.01) continue;
      const a = Math.atan2(z, x);
      const k = 1 + 0.06 * Math.cos(a * 16);
      pa.setX(i, x * k);
      pa.setZ(i, z * k);
    }
    shaftGeo.computeVertexNormals();
  }
  const footGeo = new THREE.BoxGeometry(0.9, 0.3, 0.9);
  const capitalGeo = new THREE.CylinderGeometry(0.56, 0.34, 0.36, 4, 1).rotateY(Math.PI / 4);
  const colShafts = new THREE.InstancedMesh(shaftGeo, stone, COLUMNS);
  const colFeet = new THREE.InstancedMesh(footGeo, stone, COLUMNS);
  const colCaps = new THREE.InstancedMesh(capitalGeo, stone, COLUMNS);
  for (const mesh of [colShafts, colFeet, colCaps]) {
    mesh.castShadow = kit.quality !== 'low';
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // Fallen stones scattered over the hall floor.
  const RUBBLE = kit.quality === 'low' ? 24 : 48;
  const rubble = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.16, 0), stone, RUBBLE);
  rubble.castShadow = kit.quality !== 'low';
  rubble.receiveShadow = true;
  scene.add(rubble);

  // Two braziers on the near side: iron bowls on three legs, with a live fire.
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2626, metalness: 0.75, roughness: 0.55, map: brass });
  const coalTex = flagstoneTexture(kit);
  const coals = new THREE.MeshStandardMaterial({ color: 0x1a0d06, map: coalTex, emissiveMap: coalTex, emissive: 0xc2360a, emissiveIntensity: 0.6, roughness: 1 });
  const bowlPoints: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i += 1) {
    const a = (i / 8) * (Math.PI / 2);
    bowlPoints.push(new THREE.Vector2(0.06 + Math.sin(a) * 0.34, -Math.cos(a) * 0.2));
  }
  const bowlGeo = new THREE.LatheGeometry(bowlPoints, 20);
  const legGeo = new THREE.CylinderGeometry(0.025, 0.03, 0.8, 6);
  const coalGeo = new THREE.SphereGeometry(0.3, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1);
  const flameMats: THREE.SpriteMaterial[] = [];
  const flames: THREE.Sprite[] = [];
  const fireLights: THREE.PointLight[] = [];
  const braziers: THREE.Group[] = [];
  const fires: THREE.Vector3[] = [];
  for (let b = 0; b < 2; b += 1) {
    const g = new THREE.Group();
    const bowl = new THREE.Mesh(bowlGeo, iron);
    bowl.position.y = 0.82;
    bowl.castShadow = kit.quality !== 'low';
    g.add(bowl);
    for (let i = 0; i < 3; i += 1) {
      const leg = new THREE.Mesh(legGeo, iron);
      const a = (i / 3) * Math.PI * 2;
      leg.position.set(Math.cos(a) * 0.2, 0.4, Math.sin(a) * 0.2);
      leg.rotation.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
      g.add(leg);
    }
    const coal = new THREE.Mesh(coalGeo, coals);
    coal.position.y = 0.8;
    g.add(coal);
    const fm = new THREE.SpriteMaterial({ map: glow, color: 0xff8a30, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 });
    const flame = new THREE.Sprite(fm);
    flame.position.y = 1.02;
    flame.scale.set(0.45, 0.6, 1);
    g.add(flame);
    flameMats.push(fm);
    flames.push(flame);
    if (kit.quality !== 'low') {
      const fl = new THREE.PointLight(0xff7a30, 3, 7, 1.7);
      fl.position.y = 1.2;
      g.add(fl);
      fireLights.push(fl);
    }
    scene.add(g);
    braziers.push(g);
    fires.push(new THREE.Vector3());
  }

  // Shafts of moonlight falling from the high window, the way the key light comes.
  const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTexture(kit), color: 0x9fb8ff, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const shaftPlane = new THREE.PlaneGeometry(1.1, 12).translate(0, 6, 0);
  const fromLight = new THREE.Vector3(-5, 12, -4).normalize();
  const shafts: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i += 1) {
    const m = new THREE.Mesh(shaftPlane, shaftMat);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fromLight);
    m.renderOrder = 3;
    scene.add(m);
    shafts.push(m);
  }

  const placeHall = (w: number, d: number) => {
    const m4 = new THREE.Matrix4();
    const hw = w / 2 + 1.2;
    const hd = d / 2 + 1.2;
    const spots: Array<[number, number]> = [];
    for (let i = 0; i < 4; i += 1) spots.push([-hw + (i / 3) * hw * 2, -hd]);
    for (const side of [-1, 1]) for (let i = 0; i < 3; i += 1) spots.push([side * hw, -hd + ((i + 1) / 3) * hd * 1.6]);
    const tilt = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const at = new THREE.Vector3();
    spots.forEach(([x, z], i) => {
      const hgt = STUMPS[i];
      // Broken shafts: each a different height, leaning a little.
      tilt.setFromEuler(new THREE.Euler(((i * 37) % 7 - 3) * 0.012, i * 0.7, ((i * 53) % 5 - 2) * 0.015));
      at.set(x, (COL_H * hgt) / 2 + 0.3, z);
      m4.compose(at, tilt, new THREE.Vector3(1, hgt, 1));
      colShafts.setMatrixAt(i, m4);
      m4.makeTranslation(x, 0.15, z);
      colFeet.setMatrixAt(i, m4);
      // Only the tallest still carry their capital; the rest lie at their feet.
      if (hgt > 1.2) m4.makeTranslation(x, COL_H * hgt + 0.46, z);
      else m4.compose(at.set(x + 0.7, 0.2, z + 0.25), tilt.setFromEuler(new THREE.Euler(1.2, i, 0.3)), one);
      colCaps.setMatrixAt(i, m4);
    });
    for (const mesh of [colShafts, colFeet, colCaps]) { mesh.instanceMatrix.needsUpdate = true; mesh.computeBoundingSphere(); }
    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const sc = new THREE.Vector3();
    const pos = new THREE.Vector3();
    for (let i = 0; i < RUBBLE; i += 1) {
      let x = 0;
      let z = 0;
      do {
        x = (rnd() - 0.5) * (w + 7);
        z = (rnd() - 0.5) * (d + 6);
      } while (Math.abs(x) < w / 2 + 0.3 && Math.abs(z) < d / 2 + 0.3);
      const s = 0.4 + rnd() * 1.1;
      pos.set(x, 0.04 * s, z);
      e.set(rnd() * 3, rnd() * 3, rnd() * 3);
      q.setFromEuler(e);
      sc.set(s, s * 0.6, s);
      m4.compose(pos, q, sc);
      rubble.setMatrixAt(i, m4);
    }
    rubble.instanceMatrix.needsUpdate = true;
    rubble.computeBoundingSphere();
    braziers.forEach((g, i) => {
      const side = i === 0 ? -1 : 1;
      g.position.set(side * (w / 2 + 0.75), 0, d / 2 + 0.2);
      fires[i].set(g.position.x, 1.0, g.position.z);
    });
    shafts.forEach((s, i) => {
      s.position.set(-w * 0.3 + i * w * 0.3, 0, -d * 0.25 + (i % 2) * d * 0.35);
    });
  };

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
    fires,
    fitShadow(w, d) {
      placeHall(w, d);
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
      const still = kit.reducedMotion;
      flames.forEach((f, i) => {
        const n = still ? 1 : 0.85 + Math.sin(time * 13 + i * 2) * 0.08 + Math.sin(time * 7.1 + i) * 0.07;
        f.scale.set(0.4 + n * 0.08, 0.5 * n + 0.12, 1);
        flameMats[i].opacity = 0.75 + n * 0.2;
        if (fireLights[i]) fireLights[i].intensity = 2.6 * n;
      });
      coals.emissiveIntensity = still ? 0.6 : 0.5 + Math.sin(time * 2.3) * 0.15;
      shaftMat.opacity = still ? 0.035 : 0.03 + Math.sin(time * 0.4) * 0.012;
      const pulse = still ? 1 : 1 + Math.sin(time * 4) * 0.06;
      cursor.scale.set(pulse, 1, pulse);
    },
  };
}
