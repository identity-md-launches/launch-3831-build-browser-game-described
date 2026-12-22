// All sound is made here from oscillators and noise, into the kit's output:
// a low room drone that changes chord from room to room, a breath of wind, a
// slow music box of bells that grows busier as the beam nears the lock, a soft
// beam hum, and an effect for every move.
import type { Kit } from '../platform/kit/types';

export type SoundName = 'select' | 'turn' | 'turnBack' | 'undo' | 'restart' | 'nothing' | 'unlock' | 'win' | 'enter' | 'door' | 'doorShut' | 'lockLit' | 'refused' | 'sink';

export interface Sound {
  play(name: SoundName): void;
  /** Called every frame. reach: 0 to 1, how far the beam gets toward the lock. lit: the lock is open. */
  update(dt: number, reach: number, lit: boolean): void;
  /** A new room: the drone and the bells move to its chord. */
  setRoom(index: number): void;
  /** A small far-off crackle of light (the end screen's bursts). */
  spark(): void;
}

/** The chord root of each room, in semitones from ROOT: a slow walk that returns home. */
const ROOM_ROOTS: readonly number[] = [0, -4, 3, -2, 5, 1, -3, 0];
/** Minor pentatonic, two octaves: the bells only ever play these. */
const SCALE: readonly number[] = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];

const ROOT = 110;
const note = (n: number): number => ROOT * Math.pow(2, n / 12);

export function createSound(kit: Kit): Sound {
  const { ctx, out } = kit.audio;

  // A generated hall: decaying noise as the impulse.
  const seconds = 2.2;
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
  }
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.35;
  reverb.connect(wet).connect(out);
  const fx = ctx.createGain();
  fx.gain.value = 0.9;
  fx.connect(out);
  fx.connect(reverb);

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i += 1) nd[i] = Math.random() * 2 - 1;

  // ---- the bed: a low drone, a breath of air, and the beam's hum ----------
  const bed = ctx.createGain();
  bed.gain.value = 0.0;
  bed.connect(out);
  bed.connect(reverb);
  const droneFilter = ctx.createBiquadFilter();
  droneFilter.type = 'lowpass';
  droneFilter.frequency.value = 420;
  droneFilter.connect(bed);
  const drones: OscillatorNode[] = [];
  const DRONE_NOTES: readonly number[] = [-12, -5, 0];
  for (const [n, detune, level] of [[-12, -4, 0.12], [-5, 3, 0.07], [0, 0, 0.05]]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = note(n);
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(g).connect(droneFilter);
    o.start();
    drones.push(o);
  }
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 160;
  lfo.connect(lfoDepth).connect(droneFilter.frequency);
  lfo.start();

  const air = ctx.createBufferSource();
  air.buffer = noise;
  air.loop = true;
  const airFilter = ctx.createBiquadFilter();
  airFilter.type = 'bandpass';
  airFilter.frequency.value = 700;
  airFilter.Q.value = 0.6;
  const airGain = ctx.createGain();
  airGain.gain.value = 0.035;
  air.connect(airFilter).connect(airGain).connect(bed);
  air.start();

  const hum = ctx.createOscillator();
  hum.type = 'triangle';
  hum.frequency.value = note(7);
  const hum2 = ctx.createOscillator();
  hum2.type = 'sine';
  hum2.frequency.value = note(12) * 1.003;
  const humGain = ctx.createGain();
  humGain.gain.value = 0;
  hum.connect(humGain);
  hum2.connect(humGain);
  humGain.connect(bed);
  hum.start();
  hum2.start();

  // ---- effects ------------------------------------------------------------
  const tone = (freq: number, at: number, length: number, level: number, type: OscillatorType, slideTo = 0): void => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (slideTo > 0) o.frequency.exponentialRampToValueAtTime(slideTo, at + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(level, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g).connect(fx);
    o.start(at);
    o.stop(at + length + 0.05);
  };
  const thump = (at: number, freq: number, length: number, level: number): void => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 2.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    s.connect(f).connect(g).connect(fx);
    s.start(at, Math.random());
    s.stop(at + length + 0.05);
  };
  const bell = (n: number, at: number, level: number): void => {
    tone(note(n), at, 1.6, level, 'sine');
    tone(note(n) * 2.76, at, 0.5, level * 0.25, 'sine');
    tone(note(n) * 5.4, at, 0.18, level * 0.12, 'sine');
  };

  let beamLevel = 0;
  let bedOn = 0;
  let root = 0;
  let beat = 0;
  let lastDegree = 4;
  let gust = 0;
  let gustTarget = 0.035;
  // The music box: soft bells through a gentle low-pass, with an echo.
  const box = ctx.createGain();
  box.gain.value = 0.9;
  const boxTone = ctx.createBiquadFilter();
  boxTone.type = 'lowpass';
  boxTone.frequency.value = 2600;
  const echo = ctx.createDelay(1);
  echo.delayTime.value = 0.42;
  const echoBack = ctx.createGain();
  echoBack.gain.value = 0.32;
  box.connect(boxTone);
  boxTone.connect(out);
  boxTone.connect(reverb);
  boxTone.connect(echo);
  echo.connect(echoBack).connect(echo);
  echoBack.connect(out);
  const chime = (freq: number, at: number, level: number): void => {
    for (const [mult, lv, len] of [[1, 1, 2.4], [2.01, 0.3, 1.1], [3.98, 0.08, 0.5]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(level * lv, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(g).connect(box);
      o.start(at);
      o.stop(at + len + 0.05);
    }
  };
  return {
    play(name) {
      const t = ctx.currentTime + 0.005;
      switch (name) {
        case 'select': tone(note(24), t, 0.06, 0.05, 'triangle'); break;
        case 'turn':
          thump(t, 900, 0.09, 0.5);
          tone(note(-5), t, 0.16, 0.2, 'sine', note(-9));
          thump(t + 0.07, 2400, 0.05, 0.25);
          break;
        case 'turnBack':
          thump(t, 1100, 0.09, 0.5);
          tone(note(-9), t, 0.16, 0.2, 'sine', note(-5));
          thump(t + 0.07, 2000, 0.05, 0.25);
          break;
        case 'undo':
          tone(note(19), t, 0.22, 0.08, 'triangle', note(7));
          thump(t, 1500, 0.12, 0.2);
          break;
        case 'restart':
          for (let i = 0; i < 4; i += 1) tone(note(19 - i * 3), t + i * 0.05, 0.18, 0.06, 'triangle');
          thump(t, 500, 0.35, 0.3);
          break;
        case 'nothing': tone(note(-2), t, 0.08, 0.05, 'square'); break;
        case 'unlock':
          thump(t, 3000, 0.06, 0.4);
          thump(t + 0.09, 1800, 0.08, 0.45);
          [12, 16, 19, 24].forEach((n, i) => bell(n, t + 0.18 + i * 0.12, 0.12));
          break;
        case 'win':
          [0, 7, 12, 16, 19, 24, 28, 31].forEach((n, i) => bell(n + 7, t + i * 0.14, 0.11));
          break;
        case 'door':
          thump(t, 260, 0.4, 0.6);
          tone(note(-17), t, 0.5, 0.12, 'sawtooth', note(-12));
          bell(5, t + 0.25, 0.06);
          break;
        case 'doorShut':
          thump(t, 300, 0.25, 0.6);
          tone(note(-12), t, 0.3, 0.1, 'sawtooth', note(-19));
          break;
        case 'lockLit':
          bell(12, t, 0.08);
          bell(19, t + 0.1, 0.07);
          break;
        case 'refused':
          tone(note(-1), t, 0.12, 0.06, 'square');
          tone(note(-2), t + 0.12, 0.16, 0.05, 'square');
          break;
        case 'sink':
          thump(t, 140, 1.1, 0.7);
          thump(t + 0.1, 380, 0.8, 0.3);
          tone(note(-24), t, 1, 0.14, 'sawtooth', note(-29));
          break;
        case 'enter':
          bell(0, t, 0.08);
          bell(7, t + 0.2, 0.06);
          break;
      }
    },
    setRoom(index) {
      root = ROOM_ROOTS[index % ROOM_ROOTS.length];
      const t = ctx.currentTime;
      drones.forEach((o, i) => o.frequency.setTargetAtTime(note(DRONE_NOTES[i] + root), t, 1.2));
      beat = 0.6;
    },
    spark() {
      const t = ctx.currentTime + 0.01;
      thump(t, 3200 + Math.random() * 2000, 0.12, 0.25);
      thump(t + 0.05 + Math.random() * 0.1, 5000, 0.2, 0.1);
      chime(note(SCALE[Math.floor(Math.random() * SCALE.length)] + 12 + root), t + 0.08, 0.025);
    },
    update(dt, reach, lit) {
      const t = ctx.currentTime;
      // A bell every so often, a step or two from the last one, busier as the beam gets closer.
      beat -= dt;
      if (beat <= 0) {
        beat = lit ? 0.32 : 0.75;
        if (Math.random() < (lit ? 0.85 : 0.3 + reach * 0.35)) {
          lastDegree = Math.max(0, Math.min(SCALE.length - 1, lastDegree + Math.floor(Math.random() * 5) - 2));
          chime(note(SCALE[lastDegree] + root + 12), t + 0.02, 0.035 + Math.random() * 0.015);
          if (Math.random() < 0.2) chime(note(SCALE[Math.max(0, lastDegree - 2)] + root), t + 0.02, 0.025);
        }
      }
      // Wind: the breath of air swells and falls at random.
      gust -= dt;
      if (gust <= 0) {
        gust = 2 + Math.random() * 4;
        gustTarget = 0.02 + Math.random() * 0.05;
        airFilter.frequency.setTargetAtTime(450 + Math.random() * 600, t, 1.5);
      }
      airGain.gain.setTargetAtTime(gustTarget, t, 1.2);
      bedOn = Math.min(1, bedOn + dt * 0.5);
      bed.gain.setTargetAtTime(0.5 * bedOn, t, 0.3);
      beamLevel += ((lit ? 1 : 0.25 + reach * 0.5) - beamLevel) * Math.min(1, dt * 3);
      humGain.gain.setTargetAtTime(0.02 + beamLevel * 0.05, t, 0.1);
      hum.frequency.setTargetAtTime(note(lit ? 12 : 7 + Math.round(reach * 4)), t, 0.2);
      droneFilter.Q.value = 1 + beamLevel * 3;
    },
  };
}
