// One room in 3D: floor, walls, pillars, the lantern, the lock, the turning
// pieces and the beam. Built again for each room, from a Board.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import type { Board, Hue, Trace } from './beam';

export interface Materials {
  floor: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  mirror: THREE.MeshStandardMaterial;
  mirrorBack: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  glow: THREE.Texture;
}

export interface PieceView {
  pivot: THREE.Group;
  base: THREE.Mesh;
  /** The angle the piece is turning toward, and where it is now. */
  target: number;
  angle: number;
  /** Lit by the beam this frame: brightens the piece's own accent. */
  accent: THREE.MeshStandardMaterial;
  /** 1 just after the piece was turned, falling to 0: a hop and a flash. */
  kick: number;
}

export interface RoomView {
  group: THREE.Group;
  pieces: PieceView[];
  /** World position of a cell's centre. */
  at(col: number, row: number, y?: number): THREE.Vector3;
  /** Width and depth of the room including its walls, in world units. */
  size: { w: number; d: number };
  setBeam(trace: Trace): void;
  /** Animate turning pieces, the flame, the locks, doors and eyes. open: 0 shut to 1 open (the room is solved). */
  update(dt: number, time: number, open: number): void;
  dispose(): void;
}

export const BEAM_Y = 0.42;

/** Each hue as a beam core, its glow, and the colour of glass and locks that want it. */
export const HUE_CORE: readonly number[] = [0xfff1cf, 0xffd0c4, 0xd6ffd8, 0xd4e2ff];
export const HUE_GLOW: readonly number[] = [0xffa645, 0xff3b2a, 0x34e86a, 0x3d7bff];
export const LOCK_GLOW = 0x6fe3c4;
const WALL_H = 0.7;

/** Angle of a mirror's face (a turn about y) for a setting. */
export const mirrorAngle = (setting: number): number => Math.PI / 4 - setting * (Math.PI / 2);
/** Angle of a prism so its bright face looks in a direction (0 east ... 3 north). */
export const prismAngle = (setting: number): number => -(setting + 1) * (Math.PI / 2);

export function buildRoom(kit: Kit, board: Board, m: Materials): RoomView {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const keep = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
  const own = <T extends THREE.Material>(x: T): T => { materials.push(x); return x; };
  const shadows = kit.quality !== 'low';

  const cx = (board.cols - 1) / 2;
  const cz = (board.rows - 1) / 2;
  const at = (col: number, row: number, y = 0): THREE.Vector3 => new THREE.Vector3(col - cx, y, row - cz);

  // ---- floor: one flagstone per cell -------------------------------------
  const floorTex = m.floor.map;
  const floorMat = own(m.floor.clone());
  if (floorTex) {
    const t = floorTex.clone();
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(board.cols, board.rows);
    t.needsUpdate = true;
    floorMat.map = t;
  }
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(board.cols, board.rows).rotateX(-Math.PI / 2)), floorMat);
  floor.receiveShadow = true;
  group.add(floor);

  // ---- walls around the room and the pillars inside ----------------------
  const wallGeo = keep(new THREE.BoxGeometry(1, WALL_H, 1));
  const wallCount = (board.cols + 2) * 2 + board.rows * 2;
  let pillarCount = 0;
  for (const w of board.walls) if (w) pillarCount += 1;
  const walls = new THREE.InstancedMesh(wallGeo, m.brick, wallCount);
  const pillarGeo = keep(new THREE.BoxGeometry(0.86, 1.05, 0.86));
  const pillars = new THREE.InstancedMesh(pillarGeo, m.brick, Math.max(1, pillarCount));
  pillars.count = pillarCount;
  const mtx = new THREE.Matrix4();
  let wi = 0;
  // The near wall (the camera's side) is a low kerb, so it never hides the
  // last row of the board.
  const NEAR = 0.32;
  const putWall = (col: number, row: number) => {
    const low = row === board.rows ? NEAR : 1;
    const p = at(col, row, (WALL_H * low) / 2);
    mtx.makeScale(1, low, 1).setPosition(p.x, p.y, p.z);
    walls.setMatrixAt(wi, mtx);
    wi += 1;
  };
  for (let c = -1; c <= board.cols; c += 1) { putWall(c, -1); putWall(c, board.rows); }
  for (let r = 0; r < board.rows; r += 1) { putWall(-1, r); putWall(board.cols, r); }
  let pi = 0;
  board.walls.forEach((w, i) => {
    if (!w) return;
    const p = at(i % board.cols, Math.floor(i / board.cols), 0.525);
    mtx.makeTranslation(p.x, p.y, p.z);
    pillars.setMatrixAt(pi, mtx);
    pi += 1;
  });
  for (const mesh of [walls, pillars]) {
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  // A cap stone on each pillar.
  const capGeo = keep(new THREE.BoxGeometry(0.96, 0.1, 0.96));
  const capMat = own(new THREE.MeshStandardMaterial({ color: 0x77695c, roughness: 0.85, map: m.floor.map }));
  board.walls.forEach((w, i) => {
    if (!w) return;
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.copy(at(i % board.cols, Math.floor(i / board.cols), 1.08));
    cap.castShadow = shadows;
    group.add(cap);
  });

  // ---- the lantern --------------------------------------------------------
  const lantern = new THREE.Group();
  lantern.position.copy(at(board.lantern.col, board.lantern.row));
  const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.12, 0.2, BEAM_Y - 0.1, 12)), m.brass);
  post.position.y = (BEAM_Y - 0.1) / 2;
  post.castShadow = shadows;
  lantern.add(post);
  const flameMat = own(new THREE.MeshStandardMaterial({ color: 0xffd38a, emissive: 0xffb347, emissiveIntensity: 3 }));
  const flame = new THREE.Mesh(keep(new THREE.SphereGeometry(0.13, 16, 12)), flameMat);
  flame.position.y = BEAM_Y;
  lantern.add(flame);
  const cageGeo = keep(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 6));
  for (let i = 0; i < 4; i += 1) {
    const bar = new THREE.Mesh(cageGeo, m.brass);
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    bar.position.set(Math.cos(a) * 0.19, BEAM_Y, Math.sin(a) * 0.19);
    lantern.add(bar);
  }
  const hood = new THREE.Mesh(keep(new THREE.ConeGeometry(0.26, 0.18, 4).rotateY(Math.PI / 4)), m.brass);
  hood.position.y = BEAM_Y + 0.26;
  hood.castShadow = shadows;
  lantern.add(hood);
  // The mouth: a brass collar on the side the beam leaves from.
  const mouth = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.09, 0.12, 0.16, 12).rotateZ(Math.PI / 2)), m.brass);
  mouth.position.set(0.22, BEAM_Y, 0);
  const aim = new THREE.Group();
  aim.add(mouth);
  aim.rotation.y = -board.lantern.dir * (Math.PI / 2);
  lantern.add(aim);
  const halo = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: m.glow, color: 0xffb060, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 })));
  halo.scale.setScalar(1.3);
  halo.position.y = BEAM_Y;
  lantern.add(halo);
  const lanternLight = new THREE.PointLight(0xffa64a, 4, 6, 1.6);
  lanternLight.position.y = BEAM_Y + 0.1;
  lantern.add(lanternLight);
  group.add(lantern);

  // ---- the locks: a plain lock takes any light, a coloured one only its own -
  interface LockView { lit: number; mat: THREE.MeshStandardMaterial; hole: THREE.MeshStandardMaterial; beacon: THREE.SpriteMaterial; sprite: THREE.Sprite; shackle: THREE.Mesh; light: THREE.PointLight; root: THREE.Group }
  const plinthGeo = keep(new THREE.BoxGeometry(0.62, 0.14, 0.62));
  const bodyGeo = keep(new THREE.BoxGeometry(0.46, 0.4, 0.26));
  const shackleGeo = keep(new THREE.TorusGeometry(0.15, 0.04, 10, 24, Math.PI));
  const holeGeo = keep(new THREE.CircleGeometry(0.06, 16));
  const bandGeo = keep(new THREE.BoxGeometry(0.48, 0.07, 0.28));
  const locks: LockView[] = board.locks.map((l) => {
    const glow = l.hue === 0 ? LOCK_GLOW : HUE_GLOW[l.hue];
    const root = new THREE.Group();
    root.position.copy(at(l.col, l.row));
    const plinth = new THREE.Mesh(plinthGeo, m.brick);
    plinth.position.y = 0.07;
    plinth.castShadow = shadows;
    plinth.receiveShadow = true;
    root.add(plinth);
    const mat = own(new THREE.MeshStandardMaterial({ color: 0xc89b45, map: m.brass.map, metalness: 0.85, roughness: 0.35, emissive: glow, emissiveIntensity: 0 }));
    const body = new THREE.Mesh(bodyGeo, mat);
    body.position.y = 0.36;
    body.castShadow = shadows;
    root.add(body);
    const shackle = new THREE.Mesh(shackleGeo, mat);
    shackle.position.y = 0.56;
    shackle.castShadow = shadows;
    root.add(shackle);
    if (l.hue !== 0) {
      // A band of the colour the lock wants, so it reads from across the room.
      const band = new THREE.Mesh(bandGeo, own(new THREE.MeshStandardMaterial({ color: HUE_GLOW[l.hue], emissive: HUE_GLOW[l.hue], emissiveIntensity: 0.9, roughness: 0.4 })));
      band.position.y = 0.2;
      root.add(band);
    }
    const hole = own(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: glow, emissiveIntensity: 0 }));
    for (let i = 0; i < 4; i += 1) {
      const h = new THREE.Mesh(holeGeo, hole);
      const a = (i * Math.PI) / 2;
      h.position.set(Math.sin(a) * (i % 2 === 0 ? 0.131 : 0.231), 0.36, Math.cos(a) * (i % 2 === 0 ? 0.131 : 0.231));
      h.rotation.y = a;
      root.add(h);
    }
    const beacon = own(new THREE.SpriteMaterial({ map: m.glow, color: glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 }));
    const sprite = new THREE.Sprite(beacon);
    sprite.scale.setScalar(1.1);
    sprite.position.y = 0.4;
    root.add(sprite);
    const light = new THREE.PointLight(glow, 0, 5, 1.6);
    light.position.y = 0.8;
    root.add(light);
    group.add(root);
    return { lit: 0, mat, hole, beacon, sprite, shackle, light, root };
  });

  // ---- coloured glass: a tinted block in a brass frame ---------------------
  const paneGeo = keep(new THREE.BoxGeometry(0.5, 0.5, 0.5));
  const rimGeo = keep(new THREE.BoxGeometry(0.58, 0.06, 0.58));
  const filterMats: THREE.MeshStandardMaterial[] = [];
  for (const f of board.filters) {
    const root = new THREE.Group();
    root.position.copy(at(f.col, f.row));
    const mat = own(new THREE.MeshStandardMaterial({ color: HUE_GLOW[f.hue], emissive: HUE_GLOW[f.hue], emissiveIntensity: 0.35, transparent: true, opacity: 0.55, roughness: 0.1, depthWrite: false }));
    filterMats.push(mat);
    const pane = new THREE.Mesh(paneGeo, mat);
    pane.position.y = BEAM_Y;
    root.add(pane);
    for (const y of [BEAM_Y - 0.28, BEAM_Y + 0.28]) {
      const rim = new THREE.Mesh(rimGeo, m.brass);
      rim.position.y = y;
      rim.castShadow = shadows;
      root.add(rim);
    }
    group.add(root);
  }

  // ---- doors: iron bars that sink into the floor while the eyes are lit ----
  const barGeo = keep(new THREE.BoxGeometry(0.08, 0.9, 0.08));
  const lintelGeo = keep(new THREE.BoxGeometry(0.96, 0.08, 0.96));
  const ironMat = own(new THREE.MeshStandardMaterial({ color: 0x3c3640, metalness: 0.7, roughness: 0.5, emissive: LOCK_GLOW, emissiveIntensity: 0 }));
  const doorGates: THREE.Group[] = [];
  for (const d of board.doors) {
    const root = new THREE.Group();
    root.position.copy(at(d.col, d.row));
    const gate = new THREE.Group();
    for (let i = 0; i < 4; i += 1) {
      for (let j = 0; j < 4; j += 1) {
        if (i !== 0 && i !== 3 && j !== 0 && j !== 3) continue;
        const bar = new THREE.Mesh(barGeo, ironMat);
        bar.position.set(-0.36 + i * 0.24, 0.45, -0.36 + j * 0.24);
        bar.castShadow = shadows;
        gate.add(bar);
      }
    }
    const lintel = new THREE.Mesh(lintelGeo, ironMat);
    lintel.position.y = 0.92;
    gate.add(lintel);
    root.add(gate);
    doorGates.push(gate);
    group.add(root);
  }

  // ---- eyes: a ring on the floor with a crystal that wakes when lit --------
  const ringGeo = keep(new THREE.TorusGeometry(0.3, 0.05, 8, 28).rotateX(Math.PI / 2));
  const crystalGeo = keep(new THREE.OctahedronGeometry(0.13));
  const eyeMats: THREE.MeshStandardMaterial[] = [];
  const eyeCrystals: THREE.Mesh[] = [];
  for (const e of board.eyes) {
    const root = new THREE.Group();
    root.position.copy(at(e.col, e.row));
    const ring = new THREE.Mesh(ringGeo, m.brass);
    ring.position.y = 0.05;
    root.add(ring);
    const mat = own(new THREE.MeshStandardMaterial({ color: 0x1b2a2a, emissive: LOCK_GLOW, emissiveIntensity: 0.2, roughness: 0.2 }));
    eyeMats.push(mat);
    const crystal = new THREE.Mesh(crystalGeo, mat);
    crystal.position.y = BEAM_Y + 0.22;
    root.add(crystal);
    eyeCrystals.push(crystal);
    group.add(root);
  }

  // ---- the turning pieces -------------------------------------------------
  const baseGeo = keep(new THREE.CylinderGeometry(0.4, 0.44, 0.1, 28));
  const mirrorGeo = keep(new THREE.BoxGeometry(0.74, 0.5, 0.05));
  const frameGeo = keep(new THREE.BoxGeometry(0.8, 0.06, 0.08));
  const prismGeo = keep(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 3));
  const faceGeo = keep(new THREE.PlaneGeometry(0.5, 0.42));
  const postGeo = keep(new THREE.BoxGeometry(0.06, 0.6, 0.08));
  const gemGeo = keep(new THREE.SphereGeometry(0.05, 10, 8));
  const halfMat = own(new THREE.MeshStandardMaterial({ color: 0xcfe9ff, metalness: 0.9, roughness: 0.05, transparent: true, opacity: 0.45, side: THREE.DoubleSide, envMapIntensity: 1.5 }));
  const pieces: PieceView[] = board.pieces.map((p, i) => {
    const root = new THREE.Group();
    root.position.copy(at(p.col, p.row));
    const base = new THREE.Mesh(baseGeo, m.brass);
    base.position.y = 0.05;
    base.castShadow = shadows;
    base.receiveShadow = true;
    root.add(base);
    const pivot = new THREE.Group();
    pivot.position.y = BEAM_Y;
    root.add(pivot);
    const setting = board.start[i];
    let angle = 0;
    let accent: THREE.MeshStandardMaterial;
    if (p.kind === 'mirror') {
      const front = new THREE.Mesh(mirrorGeo, [m.mirrorBack, m.mirrorBack, m.mirrorBack, m.mirrorBack, m.mirror, m.mirror]);
      front.castShadow = shadows;
      pivot.add(front);
      for (const y of [-0.27, 0.27]) {
        const f = new THREE.Mesh(frameGeo, m.brass);
        f.position.y = y;
        pivot.add(f);
      }
      accent = own(new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffc46b, emissiveIntensity: 0 }));
      const gem = new THREE.Mesh(gemGeo, accent);
      gem.position.y = 0.33;
      pivot.add(gem);
      angle = mirrorAngle(setting);
    } else if (p.kind === 'splitter') {
      // A half-silvered pane in an open frame of two posts: light shows through it.
      const pane = new THREE.Mesh(mirrorGeo, halfMat);
      pivot.add(pane);
      accent = own(new THREE.MeshStandardMaterial({ color: 0x1c2a33, emissive: 0x8fd8ff, emissiveIntensity: 0 }));
      for (const x of [-0.4, 0.4]) {
        const post = new THREE.Mesh(postGeo, m.brass);
        post.position.x = x;
        post.castShadow = shadows;
        pivot.add(post);
      }
      const f = new THREE.Mesh(frameGeo, accent);
      f.position.y = 0.3;
      pivot.add(f);
      angle = mirrorAngle(setting);
    } else {
      const prism = new THREE.Mesh(prismGeo, m.glass);
      prism.castShadow = shadows;
      pivot.add(prism);
      // The bright face, on the side the light leaves by (local -z).
      accent = own(new THREE.MeshStandardMaterial({ color: 0x3a2a10, emissive: 0xffc46b, emissiveIntensity: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
      const face = new THREE.Mesh(faceGeo, accent);
      face.position.z = -0.175;
      face.rotation.y = Math.PI;
      pivot.add(face);
      // An arrow on the turntable pointing out of the bright face.
      const arrowShape = new THREE.Shape();
      arrowShape.moveTo(0, -0.38);
      arrowShape.lineTo(0.1, -0.26);
      arrowShape.lineTo(-0.1, -0.26);
      arrowShape.closePath();
      const arrow = new THREE.Mesh(keep(new THREE.ShapeGeometry(arrowShape).rotateX(Math.PI / 2)), accent);
      arrow.position.y = 0.103 - BEAM_Y;
      pivot.add(arrow);
      angle = prismAngle(setting);
    }
    pivot.rotation.y = angle;
    group.add(root);
    return { pivot, base, target: angle, angle, accent, kick: 0 };
  });

  // ---- the beam: a bright core in a soft sleeve, one look per hue ---------
  const coreMats = HUE_CORE.map((c) => own(new THREE.MeshBasicMaterial({ color: c })));
  const sleeveMats = HUE_GLOW.map((c) => own(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false })));
  const sparkMats = HUE_GLOW.map((c) => own(new THREE.SpriteMaterial({ map: m.glow, color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  const coreGeo = keep(new THREE.CylinderGeometry(0.035, 0.035, 1, 8, 1, true).rotateZ(Math.PI / 2));
  const sleeveGeo = keep(new THREE.CylinderGeometry(0.11, 0.11, 1, 12, 1, true).rotateZ(Math.PI / 2));
  const segments: Array<{ core: THREE.Mesh; sleeve: THREE.Mesh }> = [];
  const sparks: THREE.Sprite[] = [];
  const hits: THREE.Sprite[] = [];
  const hitMat = own(new THREE.SpriteMaterial({ map: m.glow, color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }));
  let touched: number[] = [];
  let locksLit: boolean[] = board.locks.map(() => false);
  let eyesLit: boolean[] = board.eyes.map(() => false);
  let doorsOpen = false;
  let doorLift = 0;
  /** Grows from 0 to 1 each time the beam changes, so new light visibly runs out from the lantern. */
  let grow = 1;
  let segStart: number[] = [];
  let segLen: number[] = [];
  let reach = 1;

  const hueOf = (h: Hue): number => h;
  const setBeam = (trace: Trace) => {
    const segs = trace.segments;
    while (segments.length < segs.length) {
      const core = new THREE.Mesh(coreGeo, coreMats[0]);
      const sleeve = new THREE.Mesh(sleeveGeo, sleeveMats[0]);
      group.add(core, sleeve);
      segments.push({ core, sleeve });
    }
    // Distance from the lantern to the start of each segment, so the light can be drawn growing outward.
    segStart = [];
    segLen = [];
    const ends = new Map<string, number>();
    ends.set(`${board.lantern.col},${board.lantern.row}`, 0);
    reach = 0;
    segs.forEach((sg) => {
      const from = ends.get(`${sg.ax},${sg.az}`) ?? 0;
      const len = Math.abs(sg.bx - sg.ax) + Math.abs(sg.bz - sg.az);
      segStart.push(from);
      segLen.push(len);
      ends.set(`${sg.bx},${sg.bz}`, from + len);
      reach = Math.max(reach, from + len);
    });
    segments.forEach((s, i) => {
      const on = i < segs.length;
      s.core.visible = on;
      s.sleeve.visible = on;
      if (!on) return;
      const sg = segs[i];
      s.core.material = coreMats[hueOf(sg.hue)];
      s.sleeve.material = sleeveMats[hueOf(sg.hue)];
    });
    while (sparks.length < trace.ends.length) {
      const sp = new THREE.Sprite(sparkMats[0]);
      group.add(sp);
      sparks.push(sp);
    }
    sparks.forEach((sp, i) => {
      sp.visible = i < trace.ends.length;
      if (!sp.visible) return;
      const e = trace.ends[i];
      sp.material = sparkMats[hueOf(e.hue)];
      sp.position.copy(at(e.x, e.z, BEAM_Y));
    });
    while (hits.length < trace.touched.length) {
      const h = new THREE.Sprite(hitMat);
      h.scale.setScalar(0.9);
      group.add(h);
      hits.push(h);
    }
    hits.forEach((h, i) => {
      h.visible = i < trace.touched.length;
      if (h.visible) {
        const p = board.pieces[trace.touched[i]];
        h.position.copy(at(p.col, p.row, BEAM_Y));
      }
    });
    touched = trace.touched;
    locksLit = trace.locksLit;
    eyesLit = trace.eyesLit;
    doorsOpen = trace.doorsOpen;
    grow = kit.reducedMotion ? reach : 0;
    pending = segs;
    // Lay the beam out now: with reduced motion it is already at full reach,
    // so update() will not grow it and nothing else would place it.
    placeBeam();
  };
  let pending: Trace['segments'] = [];
  const placeBeam = () => {
    pending.forEach((sg, i) => {
      const s = segments[i];
      const shown = Math.max(0, Math.min(segLen[i], grow - segStart[i]));
      const on = shown > 0.001;
      s.core.visible = on;
      s.sleeve.visible = on;
      if (!on) return;
      const a = at(sg.ax, sg.az, BEAM_Y);
      const full = at(sg.bx, sg.bz, BEAM_Y);
      const b = a.clone().lerp(full, segLen[i] > 0 ? shown / segLen[i] : 1);
      const len = a.distanceTo(b);
      for (const mesh of [s.core, s.sleeve]) {
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.scale.set(Math.max(0.001, len), 1, 1);
        mesh.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      }
    });
    const done = grow >= reach;
    for (const sp of sparks) if (!done) sp.scale.setScalar(0.001);
  };

  const update = (dt: number, time: number, open: number) => {
    const k = 1 - Math.exp(-dt * 14);
    if (grow < reach) {
      grow = Math.min(reach, grow + dt * 34);
      placeBeam();
    }
    pieces.forEach((p, i) => {
      p.angle += (p.target - p.angle) * k;
      p.pivot.rotation.y = p.angle;
      p.kick = Math.max(0, p.kick - dt * 3.5);
      p.pivot.position.y = BEAM_Y + Math.sin(p.kick * Math.PI) * 0.08;
      const on = touched.indexOf(i) >= 0;
      const want = (on ? 2.4 : 0.35) + p.kick * 3;
      p.accent.emissiveIntensity += (want - p.accent.emissiveIntensity) * k;
    });
    const flicker = kit.reducedMotion ? 1 : 0.9 + Math.sin(time * 11) * 0.05 + Math.sin(time * 17.3) * 0.05;
    lanternLight.intensity = 4 * flicker;
    flameMat.emissiveIntensity = 3 * flicker;
    halo.scale.setScalar(1.2 + flicker * 0.15);
    if (grow >= reach) for (const sp of sparks) sp.scale.setScalar(0.55 + Math.sin(time * 9) * 0.08);
    const pulse = 0.28 + Math.sin(time * 6) * 0.04 + open * 0.15;
    for (const sm of sleeveMats) sm.opacity = pulse;
    const wave = kit.reducedMotion ? 0 : Math.sin(time * 2.5);
    locks.forEach((l, i) => {
      const lit = locksLit[i] && grow >= reach ? 1 : 0;
      l.lit += (lit - l.lit) * k;
      l.shackle.position.y = 0.56 + open * 0.16;
      l.shackle.rotation.y = open * 1.2;
      l.mat.emissiveIntensity = l.lit * 0.5 + open * 0.5;
      l.hole.emissiveIntensity = 0.8 + l.lit * 1.5 + open * 1.5 + wave * 0.3;
      l.beacon.opacity = 0.25 + l.lit * 0.25 + open * 0.4 + wave * 0.08;
      l.sprite.scale.setScalar(1.1 + l.lit * 0.4 + open * 1);
      l.light.intensity = l.lit * 2.5 + open * 4;
      l.root.rotation.y = open * Math.sin(time * 2) * 0.05;
    });
    eyeMats.forEach((mt, i) => {
      const want = eyesLit[i] && grow >= reach ? 3 : 0.2 + (wave + 1) * 0.1;
      mt.emissiveIntensity += (want - mt.emissiveIntensity) * k;
      eyeCrystals[i].rotation.y += dt * (eyesLit[i] ? 2.5 : 0.4);
    });
    const lift = doorsOpen && grow >= reach ? 1 : 0;
    doorLift += (lift - doorLift) * (1 - Math.exp(-dt * 7));
    for (const g of doorGates) g.position.y = -doorLift * 0.86;
    ironMat.emissiveIntensity = doorLift * 0.6;
    for (const fm of filterMats) fm.emissiveIntensity = 0.35 + (wave + 1) * 0.05;
  };

  return {
    group,
    pieces,
    at,
    size: { w: board.cols + 2, d: board.rows + 2 },
    setBeam,
    update,
    dispose() {
      group.removeFromParent();
      for (const g of geometries) g.dispose();
      for (const x of materials) x.dispose();
      if (floorMat.map) floorMat.map.dispose();
      walls.dispose();
      pillars.dispose();
    },
  };
}
