// All sound is made here from oscillators and noise, into the kit's output:
// a low room drone with a soft beam hum, and an effect for every move.
import type { Kit } from '../platform/kit/types';

export type SoundName = 'select' | 'turn' | 'turnBack' | 'undo' | 'restart' | 'nothing' | 'unlock' | 'win' | 'enter' | 'door' | 'doorShut' | 'lockLit' | 'refused';

export interface Sound {
  play(name: SoundName): void;
  /** Called every frame. reach: 0 to 1, how far the beam gets toward the lock. lit: the lock is open. */
  update(dt: number, reach: number, lit: boolean): void;
}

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
        case 'enter':
          bell(0, t, 0.08);
          bell(7, t + 0.2, 0.06);
          break;
      }
    },
    update(dt, reach, lit) {
      const t = ctx.currentTime;
      bedOn = Math.min(1, bedOn + dt * 0.5);
      bed.gain.setTargetAtTime(0.5 * bedOn, t, 0.3);
      beamLevel += ((lit ? 1 : 0.25 + reach * 0.5) - beamLevel) * Math.min(1, dt * 3);
      humGain.gain.setTargetAtTime(0.02 + beamLevel * 0.05, t, 0.1);
      hum.frequency.setTargetAtTime(note(lit ? 12 : 7 + Math.round(reach * 4)), t, 0.2);
      droneFilter.Q.value = 1 + beamLevel * 3;
    },
  };
}
