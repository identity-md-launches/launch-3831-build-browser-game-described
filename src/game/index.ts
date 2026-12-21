// LOCKS FRFR: turn mirrors and prisms to carry a lantern's beam to the lock in
// each sealed room. Nothing is timed, nothing can be lost, and every turn can
// be taken back.
//
// This file is the rules of a run. The rules of light are in beam.ts, the rooms
// in levels.ts, the 3D room in room.ts, the hall around it in stage.ts, sound in
// audio.ts and textures in textures.ts.
//
// Like every game at launch it has no items: src/game/items.json is an empty
// list, nothing here asks kit.owns, and there is no resume() and no preview.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { Game, GameDefinition, HudLayout, InputState, Kit } from '../platform/kit/types';
import { createSound } from './audio';
import { HUE_NAMES, trace, type Board, type Trace } from './beam';
import { LEVELS, parseLevel } from './levels';
import { buildRoom, type RoomView } from './room';
import { buildStage } from './stage';
import { createPicker } from './picker';

const PITCH = THREE.MathUtils.degToRad(58);
const SOLVED_PAUSE = 2.6;

function setup(kit: Kit): Game {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 80);
  kit.renderer.toneMappingExposure = kit.quality === 'low' ? 1.5 : 1.1;
  const stage = buildStage(kit, scene);
  const sound = createSound(kit);
  const picker = createPicker();

  // ---- the run ------------------------------------------------------------
  let levelIndex = 0;
  let board: Board = parseLevel(LEVELS[0]);
  let settings: number[] = board.start.slice();
  let history: number[][] = [];
  let room: RoomView = buildRoom(kit, board, stage.materials);
  scene.add(room.group);
  let beam: Trace = trace(board, settings);
  room.setBeam(beam);
  let selected = 0;
  let solved = false;
  let solvedFor = 0;
  let open = 0;
  let over = false;
  let time = 0;
  let turns = 0;
  let undos = 0;
  let restarts = 0;
  let totalTurns = 0;
  let totalUndos = 0;
  let totalRestarts = 0;
  let solvedCount = 0;
  let score = 0;
  let underPar = 0;
  let hintPending = false;
  const cursorAt = new THREE.Vector3();

  const countersFor = () => {
    kit.hud.counter('room', 'Room', `${levelIndex + 1} of ${LEVELS.length}`);
    kit.hud.counter('turns', 'Turns', `${turns}`);
    kit.hud.counter('par', 'Fewest', `${LEVELS[levelIndex].par}`);
    kit.hud.counter('score', 'Score', `${score}`);
  };

  /** The goal of the room in a few words, naming the colour each lock wants. */
  const goalFor = (b: Board): string => {
    const named = b.locks.map((l) => (l.hue === 0 ? 'lock' : `${HUE_NAMES[l.hue]} lock`));
    const what = b.locks.length === 1 ? `the ${named[0]}` : named.every((n) => n === 'lock') ? 'both locks' : `the ${named.join(' and the ')}`;
    return `Room ${levelIndex + 1}: light ${what}`;
  };

  const metersFor = () => {
    const lit = beam.locksLit.filter((x) => x).length;
    kit.hud.meter('locks', board.locks.length > 1 ? 'Locks lit' : 'Lock lit', board.locks.length ? lit / board.locks.length : 0);
    kit.hud.meter('door', 'Door open', board.eyes.length > 0 ? (beam.doorsOpen ? 1 : 0) : null);
  };

  const loadLevel = (index: number) => {
    room.dispose();
    // Meter labels are fixed once made: drop them so each room makes its own.
    kit.hud.meter('locks', '', null);
    kit.hud.meter('door', '', null);
    levelIndex = index;
    board = parseLevel(LEVELS[index]);
    settings = board.start.slice();
    history = [];
    room = buildRoom(kit, board, stage.materials);
    scene.add(room.group);
    stage.fitShadow(room.size.w, room.size.d);
    beam = trace(board, settings);
    room.setBeam(beam);
    selected = picker.first(board);
    cursorAt.copy(room.at(board.pieces[selected].col, board.pieces[selected].row, 0.11));
    solved = false;
    solvedFor = 0;
    open = 0;
    turns = 0;
    undos = 0;
    restarts = 0;
    kit.hud.objective(goalFor(board));
    countersFor();
    metersFor();
    kit.hud.say(board.note, 7);
  };

  /** Traces the light again and answers what changed: doors, locks, wrong colours. */
  const retrace = (speak: boolean) => {
    const before = beam;
    beam = trace(board, settings);
    room.setBeam(beam);
    metersFor();
    if (!speak || beam.lit) return;
    if (beam.doorsOpen && !before.doorsOpen) {
      sound.play('door');
      kit.hud.say('The eye is lit and the door opens.', 2.5);
    } else if (!beam.doorsOpen && before.doorsOpen) {
      sound.play('doorShut');
      kit.hud.say('The eye went dark, so the door shut.', 2.5);
    } else if (beam.locksLit.some((x, i) => x && !before.locksLit[i])) {
      sound.play('lockLit');
      kit.hud.say('One lock is lit. Light the other at the same time.', 2.5);
    } else if (beam.refused.some((i) => before.refused.indexOf(i) < 0)) {
      sound.play('refused');
      const want = board.locks[beam.refused[0]].hue;
      kit.hud.say(`Wrong colour: that lock opens only to ${HUE_NAMES[want]} light.`, 2.5);
    } else if (board.doors.length > 0 && beam.eyesLit.every((x) => x) && !beam.doorsOpen && !before.eyesLit.every((x) => x)) {
      kit.hud.say('The eye is lit, but the door needs the light to stay on it once open.', 3);
    }
  };

  /** Starts a piece turning toward a new setting, the short way round (a mirror turns a quarter). */
  const animateTo = (index: number, from: number, to: number) => {
    const states = board.pieces[index].states;
    let by = (((to - from) % states) + states) % states;
    if (states === 4 && by === 3) by = -1;
    if (states === 2 && by === 1) by = from === 0 ? 1 : -1;
    room.pieces[index].target -= by * (Math.PI / 2);
  };

  const solve = () => {
    solved = true;
    solvedFor = 0;
    solvedCount += 1;
    const par = LEVELS[levelIndex].par;
    const extra = Math.max(0, turns - par);
    if (turns <= par) underPar += 1;
    // Every room is worth more than the last; fewer turns keep more of it.
    const worth = 500 + levelIndex * 100;
    score += worth + Math.max(0, 500 - extra * 50);
    countersFor();
    sound.play('unlock');
    kit.hud.say(turns <= par ? `Unlocked in ${turns} turns. As few as it can be done.` : `Unlocked in ${turns} turns. It can be done in ${par}.`, 4);
  };

  const turn = (by: number) => {
    const piece = board.pieces[selected];
    history.push(settings.slice());
    const from = settings[selected];
    settings[selected] = (((from + by) % piece.states) + piece.states) % piece.states;
    room.pieces[selected].target -= by * (Math.PI / 2);
    room.pieces[selected].kick = 1;
    turns += 1;
    totalTurns += 1;
    sound.play(by > 0 ? 'turn' : 'turnBack');
    retrace(true);
    countersFor();
    if (beam.lit) solve();
  };

  const undo = () => {
    const prev = history.pop();
    if (!prev) {
      sound.play('nothing');
      kit.hud.say('Nothing to undo: the room is as it began.', 2.5);
      return;
    }
    let last = -1;
    prev.forEach((s, i) => {
      if (s !== settings[i]) { animateTo(i, settings[i], s); last = i; }
    });
    settings = prev;
    if (last >= 0) selected = last;
    undos += 1;
    totalUndos += 1;
    if (last >= 0) room.pieces[last].kick = 0.6;
    sound.play('undo');
    retrace(true);
    kit.hud.say(history.length === 0 ? 'Undone. The room is back as it began.' : `Undone. ${history.length} more to undo.`, 1.8);
  };

  const restart = () => {
    const same = settings.every((s, i) => s === board.start[i]);
    if (same) {
      sound.play('nothing');
      kit.hud.say('The room is already as it began.', 2.5);
      return;
    }
    history.push(settings.slice());
    settings.forEach((s, i) => { if (s !== board.start[i]) animateTo(i, s, board.start[i]); });
    settings = board.start.slice();
    restarts += 1;
    totalRestarts += 1;
    sound.play('restart');
    kit.hud.say('Room reset. Undo brings your turns back.', 3);
    retrace(false);
  };

  const finish = () => {
    over = true;
    sound.play('win');
    kit.end({
      won: true,
      title: 'Every lock is open',
      reason: `You carried the lantern light through all ${LEVELS.length} rooms.`,
      results: [
        { label: 'Rooms opened', value: `${solvedCount} of ${LEVELS.length}` },
        { label: 'Turns', value: `${totalTurns}` },
        { label: 'Rooms at fewest turns', value: `${underPar}` },
        { label: 'Undos', value: `${totalUndos}` },
        { label: 'Restarts', value: `${totalRestarts}` },
      ],
    });
  };

  // ---- the camera: fixed, looking down on the room, fitted to the free view ----
  const fitCamera = (layout: HudLayout, sway: number) => {
    const w = Math.max(1, layout.width);
    const h = Math.max(1, layout.height);
    const free = layout.free;
    const fw = Math.max(0.3, (free.right - free.left) / w);
    const fh = Math.max(0.3, (free.bottom - free.top) / h);
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const tanH = tanV * (w / h);
    const hw = room.size.w / 2 + 0.2;
    const hd = room.size.d / 2 + 0.2;
    const byWidth = hw / (tanH * fw);
    const byDepth = (hd * Math.sin(PITCH) + 0.5) / (tanV * fh);
    const dist = Math.max(byWidth, byDepth) * 1.06 + hd * Math.cos(PITCH) * 0.6;
    camera.position.set(Math.sin(sway) * dist * 0.08, Math.sin(PITCH) * dist, Math.cos(PITCH) * dist);
    camera.lookAt(0, 0, 0);
    const offsetX = w / 2 - (free.left + free.right) / 2;
    const offsetY = h / 2 - (free.top + free.bottom) / 2;
    camera.setViewOffset(w, h, offsetX, offsetY, w, h);
  };

  const animate = (dt: number) => {
    time += dt;
    stage.update(dt, time);
    room.update(dt, time, open);
    const p = board.pieces[selected];
    const target = room.at(p.col, p.row, 0.11);
    cursorAt.lerp(target, 1 - Math.exp(-dt * 18));
    stage.cursor.position.copy(cursorAt);
    stage.cursor.visible = !solved;
    const reach = beam.lit ? 1 : Math.min(1, beam.segments.length / 8);
    sound.update(dt, reach, beam.lit);
  };

  // ---- drawing, with a soft bloom on everything bright ---------------------
  let composer: EffectComposer | null = null;
  const sized = new THREE.Vector2();
  let composedAt = '';
  const render = (renderer: THREE.WebGLRenderer) => {
    if (kit.quality === 'low') { renderer.render(scene, camera); return; }
    renderer.getDrawingBufferSize(sized);
    if (!composer) {
      const targetRt = new THREE.WebGLRenderTarget(sized.x, sized.y, { type: THREE.HalfFloatType, samples: kit.quality === 'high' ? 4 : 0 });
      composer = new EffectComposer(renderer, targetRt);
      composer.addPass(new RenderPass(scene, camera));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(sized.x / 2, sized.y / 2), 0.55, 0.6, 0.85));
      composer.addPass(new OutputPass());
    }
    const key = `${sized.x}x${sized.y}`;
    if (key !== composedAt) { composedAt = key; composer.setSize(sized.x, sized.y); }
    composer.render();
  };

  stage.fitShadow(room.size.w, room.size.d);
  fitCamera(kit.hud.layout(), 0);

  return {
    scene,
    camera,
    render,
    start() {
      over = false;
      time = 0;
      totalTurns = 0;
      totalUndos = 0;
      totalRestarts = 0;
      solvedCount = 0;
      score = 0;
      underPar = 0;
      picker.reset();
      hintPending = true;
      kit.hud.crosshair(false);
      loadLevel(0);
      sound.play('enter');
    },
    update(dt: number, input: InputState) {
      fitCamera(kit.hud.layout(), 0);
      if (over) { animate(dt); return; }
      if (solved) {
        solvedFor += dt;
        open = Math.min(1, open + dt * 1.6);
        if (solvedFor >= SOLVED_PAUSE) {
          if (levelIndex + 1 < LEVELS.length) {
            loadLevel(levelIndex + 1);
            sound.play('enter');
          } else {
            finish();
          }
        }
        animate(dt);
        return;
      }
      if (hintPending && levelIndex === 0) {
        hintPending = false;
        const how = input.device === 'touch'
          ? 'Drag or use the stick to choose a piece, then tap Turn.'
          : input.device === 'gamepad'
            ? 'The sticks choose a piece. RT turns it, LT undoes, X restarts the room.'
            : 'Arrows or WASD choose a piece. F or click turns it, G undoes, E restarts the room.';
        kit.hud.say(`${how} ${board.note}`, 9);
      }
      const moved = picker.step(dt, input, board, selected);
      if (moved !== selected) {
        selected = moved;
        sound.play('select');
      }
      if (input.pressed('primary')) turn(1);
      else if (input.pressed('jump')) turn(-1);
      else if (input.pressed('secondary')) undo();
      else if (input.pressed('use')) restart();
      animate(dt);
    },
    idle(dt: number) {
      fitCamera(kit.hud.layout(), kit.reducedMotion ? 0 : time * 0.25);
      animate(dt);
    },
    snapshot() {
      return {
        score,
        progress: solvedCount / LEVELS.length,
        health: 1,
        stats: {
          level: levelIndex + 1,
          levels: LEVELS.length,
          solved: solvedCount,
          moves: turns,
          par: LEVELS[levelIndex].par,
          undos,
          restarts,
          totalMoves: totalTurns,
          totalUndos,
        },
      };
    },
  };
}

export const gameDefinition: GameDefinition = {
  title: 'LOCKS FRFR',
  tagline: 'Bend the lantern light into every lock.',
  briefing: 'Eight sealed rooms, each with a lantern and a lock. Turn mirrors, prisms and splitters, tint the beam with coloured glass, and keep the eye lit to hold doors open. Nothing is timed, and any turn can be undone.',
  theme: { accent: '#ffc46b', ink: '#f6ecdc', surface: '#15121a' },
  actions: { primary: 'Turn', jump: 'Turn back', secondary: 'Undo', use: 'Restart room' },
  setup,
};
