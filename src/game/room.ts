// One room in 3D: floor, walls, pillars, the lantern, the lock, the turning
// pieces and the beam. Built again for each room, from a Board.
import * as THREE from 'three';
import type { Kit } from '../platform/kit/types';
import type { Board, Trace } from './beam';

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
}

export interface RoomView {
  group: THREE.Group;
  pieces: PieceView[];
  /** World position of a cell's centre. */
  at(col: number, row: number, y?: number): THREE.Vector3;
  /** Width and depth of the room including its walls, in world units. */
  size: { w: number; d: number };
  setBeam(trace: Trace): void;
  /** Animate turning pieces, the flame and the lock. open: 0 shut to 1 open. */
  update(dt: number, time: number, open: number): void;
  dispose(): void;
}

const BEAM_Y = 0.42;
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
  const putWall = (col: number, row: number) => {
    const p = at(col, row, WALL_H / 2);
    mtx.makeTranslation(p.x, p.y, p.z);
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

  // ---- the lock -----------------------------------------------------------
  const lock = new THREE.Group();
  lock.position.copy(at(board.lock.col, board.lock.row));
  const plinth = new THREE.Mesh(keep(new THREE.BoxGeometry(0.62, 0.14, 0.62)), m.brick);
  plinth.position.y = 0.07;
  plinth.castShadow = shadows;
  plinth.receiveShadow = true;
  lock.add(plinth);
  const lockMat = own(new THREE.MeshStandardMaterial({ color: 0xc89b45, map: m.brass.map, metalness: 0.85, roughness: 0.35, emissive: 0x6fe3c4, emissiveIntensity: 0 }));
  const body = new THREE.Mesh(keep(new THREE.BoxGeometry(0.46, 0.4, 0.26)), lockMat);
  body.position.y = 0.36;
  body.castShadow = shadows;
  lock.add(body);
  const shackle = new THREE.Mesh(keep(new THREE.TorusGeometry(0.15, 0.04, 10, 24, Math.PI)), lockMat);
  shackle.position.y = 0.56;
  shackle.castShadow = shadows;
  lock.add(shackle);
  const holeMat = own(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0x6fe3c4, emissiveIntensity: 0 }));
  const hole = new THREE.Mesh(keep(new THREE.CircleGeometry(0.06, 16)), holeMat);
  const holeFaces = new THREE.Group();
  for (let i = 0; i < 4; i += 1) {
    const h = hole.clone();
    const a = (i * Math.PI) / 2;
    h.position.set(Math.sin(a) * (i % 2 === 0 ? 0.131 : 0.231), 0.36, Math.cos(a) * (i % 2 === 0 ? 0.131 : 0.231));
    h.rotation.y = a;
    holeFaces.add(h);
  }
  lock.add(holeFaces);
  // A faint beacon over the lock so the goal is always easy to find.
  const beaconMat = own(new THREE.SpriteMaterial({ map: m.glow, color: 0x6fe3c4, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 }));
  const beacon = new THREE.Sprite(beaconMat);
  beacon.scale.setScalar(1.1);
  beacon.position.y = 0.4;
  lock.add(beacon);
  const lockLight = new THREE.PointLight(0x6fe3c4, 0, 5, 1.6);
  lockLight.position.y = 0.8;
  lock.add(lockLight);
  group.add(lock);

  // ---- the turning pieces -------------------------------------------------
  const baseGeo = keep(new THREE.CylinderGeometry(0.4, 0.44, 0.1, 28));
  const mirrorGeo = keep(new THREE.BoxGeometry(0.74, 0.5, 0.05));
  const frameGeo = keep(new THREE.BoxGeometry(0.8, 0.06, 0.08));
  const prismGeo = keep(new THREE.CylinderGeometry(0.34, 0.34, 0.5, 3));
  const faceGeo = keep(new THREE.PlaneGeometry(0.5, 0.42));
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
      const gem = new THREE.Mesh(keep(new THREE.SphereGeometry(0.05, 10, 8)), accent);
      gem.position.y = 0.33;
      pivot.add(gem);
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
    return { pivot, base, target: angle, angle, accent };
  });

  // ---- the beam: a bright core in a soft sleeve ---------------------------
  const coreMat = own(new THREE.MeshBasicMaterial({ color: 0xfff1cf }));
  const sleeveMat = own(new THREE.MeshBasicMaterial({ color: 0xffa645, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
  const coreGeo = keep(new THREE.CylinderGeometry(0.035, 0.035, 1, 8, 1, true).rotateZ(Math.PI / 2));
  const sleeveGeo = keep(new THREE.CylinderGeometry(0.11, 0.11, 1, 12, 1, true).rotateZ(Math.PI / 2));
  const segments: Array<{ core: THREE.Mesh; sleeve: THREE.Mesh }> = [];
  const spark = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: m.glow, color: 0xffd28a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })));
  spark.scale.setScalar(0.7);
  group.add(spark);
  const hits: THREE.Sprite[] = [];
  const hitMat = own(new THREE.SpriteMaterial({ map: m.glow, color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }));
  let touched: number[] = [];
  let beamLength = 0;

  const setBeam = (trace: Trace) => {
    const pts = trace.points;
    while (segments.length < pts.length - 1) {
      const core = new THREE.Mesh(coreGeo, coreMat);
      const sleeve = new THREE.Mesh(sleeveGeo, sleeveMat);
      group.add(core, sleeve);
      segments.push({ core, sleeve });
    }
    beamLength = 0;
    segments.forEach((s, i) => {
      const on = i < pts.length - 1;
      s.core.visible = on;
      s.sleeve.visible = on;
      if (!on) return;
      const a = at(pts[i].x, pts[i].z, BEAM_Y);
      const b = at(pts[i + 1].x, pts[i + 1].z, BEAM_Y);
      const len = a.distanceTo(b);
      beamLength += len;
      for (const mesh of [s.core, s.sleeve]) {
        mesh.position.copy(a).add(b).multiplyScalar(0.5);
        mesh.scale.set(Math.max(0.001, len), 1, 1);
        mesh.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      }
    });
    const end = pts[pts.length - 1];
    spark.position.copy(at(end.x, end.z, BEAM_Y));
    spark.visible = !trace.lit;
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
  };

  const update = (dt: number, time: number, open: number) => {
    const k = 1 - Math.exp(-dt * 14);
    pieces.forEach((p, i) => {
      p.angle += (p.target - p.angle) * k;
      p.pivot.rotation.y = p.angle;
      const on = touched.indexOf(i) >= 0;
      const want = on ? 2.4 : 0.35;
      p.accent.emissiveIntensity += (want - p.accent.emissiveIntensity) * k;
    });
    const flicker = kit.reducedMotion ? 1 : 0.9 + Math.sin(time * 11) * 0.05 + Math.sin(time * 17.3) * 0.05;
    lanternLight.intensity = 4 * flicker;
    flameMat.emissiveIntensity = 3 * flicker;
    halo.scale.setScalar(1.2 + flicker * 0.15);
    spark.scale.setScalar(0.55 + Math.sin(time * 9) * 0.08);
    sleeveMat.opacity = 0.28 + Math.sin(time * 6) * 0.04 + open * 0.15;
    shackle.position.y = 0.56 + open * 0.16;
    shackle.rotation.y = open * 1.2;
    lockMat.emissiveIntensity = open * 0.9;
    holeMat.emissiveIntensity = 0.8 + open * 2.5 + (kit.reducedMotion ? 0 : Math.sin(time * 2.5) * 0.3);
    beaconMat.opacity = 0.25 + open * 0.5 + (kit.reducedMotion ? 0 : Math.sin(time * 2.5) * 0.08);
    beacon.scale.setScalar(1.1 + open * 1.2);
    lockLight.intensity = open * 6;
    lock.rotation.y = open * Math.sin(time * 2) * 0.05;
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
      void beamLength;
    },
  };
}
