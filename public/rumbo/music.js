// Rumbo's music: chiptune synthesized live with WebAudio (no files). Pulse waves for the lead and the
// arpeggio, a triangle bass, noise drums, and an echo for space. Four tracks, each an 8-bar loop.
// It never plays over a clip: the game allows it only on screens without one (allow), and hushes it
// while any clip plays (hush). On/off and the track are saved (store "rumboMusic").
import { store } from "../listen-core.js";

// ---------------------------------------------------------------- notation
// A note: "A4", "F#5", "Bb3". A chord: notes separated by spaces. A lead bar: 16 steps (16ths), each a
// note, "-" (hold the one before) or "." (rest).
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n) => { const m = n.match(/^([A-G])([#b]?)(-?\d)$/); return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0); };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const chord = (s) => s.split(" ").map(midi);

export const TRACKS = [
  {
    name: "Órbita baja", bpm: 100,
    chords: ["A3 C4 E4", "F3 A3 C4", "C4 E4 G4", "G3 B3 D4", "A3 C4 E4", "F3 A3 C4", "E3 G3 B3", "G3 B3 D4"],
    arp: [0, 1, 2, 3, 2, 1, 0, 1, 0, 1, 2, 3, 4, 3, 2, 1], arpOct: 1, arpDuty: 0.125, arpVol: 0.32,
    bass: "r.....r.r.....f.", lead: [
      "A4 - - - C5 - E5 - D5 - C5 - A4 - - -", "F4 - - - A4 - C5 - - - A4 - G4 - - -",
      "E4 - G4 - C5 - - - D5 - E5 - G5 - - -", "D5 - - - B4 - G4 - - - - - . . . .",
      "E5 - - - D5 - C5 - D5 - E5 - A5 - - -", "G5 - F5 - E5 - C5 - - - A4 - C5 - - -",
      "B4 - - - G4 - E4 - G4 - B4 - E5 - - -", "D5 - - - - - - - . . . . . . . ."],
    leadDuty: 0.25, leadVol: 0.3,
    drums: { k: "x.......x.......", s: "", h: "..x...x...x...x." },
  },
  {
    name: "Muelle de Bachué", bpm: 124,
    chords: ["C4 E4 G4", "D4 F#4 A4", "E4 G4 B4", "C4 E4 G4", "A3 C4 E4", "D4 F#4 A4", "G3 B3 D4", "G3 B3 D4"],
    arp: [0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2, 3, 2, 1, 2], arpOct: 0, arpDuty: 0.25, arpVol: 0.22,
    bass: "r.r.o.r.r.r.o.f.", lead: [
      "E5 . G5 . A5 - G5 . E5 - D5 . C5 - - -", "F#5 . A5 . B5 - A5 . F#5 - E5 . D5 - - -",
      "G5 - - - B5 - A5 - G5 - E5 - - - . .", "E5 - G5 - C6 - - - B5 - G5 - E5 - - -",
      "A5 . C6 . A5 . E5 . C5 - E5 - A5 - - -", "F#5 - A5 - D6 - - - C6 - A5 - F#5 - - -",
      "G5 - - - D5 - G5 - B5 - - - A5 - G5 -", "- - - - . . . . D5 . G5 . B5 . D6 ."],
    leadDuty: 0.5, leadVol: 0.24,
    drums: { k: "x.......x.......", s: "....x.......x...", h: "x.x.x.x.x.x.x.x." },
  },
  {
    name: "Polvo de mina", bpm: 88,
    chords: ["D3 F3 A3", "D3 F3 A3", "Bb2 D3 F3", "A2 C#3 E3", "D3 F3 A3", "G2 Bb2 D3", "Bb2 D3 F3", "A2 C#3 E3"],
    arp: [0, -1, 2, -1, 1, -1, 3, -1, 0, -1, 2, -1, 4, -1, 3, -1], arpOct: 1, arpDuty: 0.125, arpVol: 0.3,
    bass: "r.r.r.r.r.r.f.r.", lead: [
      "D5 - - - - - - - F5 - E5 - D5 - - -", "A4 - - - - - - - . . . . . . . .",
      "F5 - - - D5 - - - Bb4 - - - D5 - F5 -", "E5 - - - - - - - C#5 - - - - - - -",
      "D5 - - - F5 - A5 - - - G5 - F5 - - -", "G5 - - - Bb5 - - - A5 - G5 - F5 - - -",
      "D5 - - - - - - - F5 - - - E5 - - -", "C#5 - - - - - - - - - - - . . . ."],
    leadDuty: 0.5, leadVol: 0.26,
    drums: { k: "x.......x..x....", s: "....x.......x...", h: "..x...x...x...x." },
  },
  {
    name: "Deriva", bpm: 70,
    chords: ["F3 A3 C4 E4", "E3 G3 B3 D4", "D3 F3 A3 C4", "C3 E3 G3 B3", "F3 A3 C4 E4", "E3 G3 B3 D4", "D3 F3 A3 C4", "G3 B3 D4 F4"],
    arp: [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 5, 4, 3], arpOct: 1, arpDuty: 0.125, arpVol: 0.26,
    bass: "r.......r.......", lead: [
      "C6 - - - - - - - B5 - - - - - - -", "G5 - - - - - - - - - - - . . . .",
      "A5 - - - - - - - F5 - - - E5 - - -", "G5 - - - - - - - - - - - - - - -",
      "C6 - - - - - - - E6 - - - D6 - - -", "B5 - - - - - - - G5 - - - - - - -",
      "A5 - - - C6 - - - F5 - - - A5 - - -", "G5 - - - - - - - - - - - . . . ."],
    leadDuty: 0.25, leadVol: 0.22,
    drums: { k: "x...............", s: "", h: "....x.......x..." },
  },
];
// the lead as events: step → { m, len } (holds run across bars)
for (const T of TRACKS) {
  const toks = T.lead.join(" ").split(/\s+/);
  T.leadEv = {};
  let last = null;
  toks.forEach((t, i) => {
    if (t === "-") { if (last) last.len++; return; }
    if (t === ".") { last = null; return; }
    last = T.leadEv[i] = { m: midi(t), len: 1 };
  });
  T.chordM = T.chords.map(chord);
}

// ---------------------------------------------------------------- the synth
let ctx = null, out = null, echo = null, noise = null;
const waves = {};
function setup() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  out = ctx.createGain(); out.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 7000;
  out.connect(lp).connect(ctx.destination);
  // the echo: a dotted eighth, fed back through a darker filter
  echo = ctx.createDelay(1); const fb = ctx.createGain(), tone = ctx.createBiquadFilter(), wet = ctx.createGain();
  fb.gain.value = 0.38; tone.type = "lowpass"; tone.frequency.value = 2200; wet.gain.value = 0.45;
  echo.connect(tone).connect(fb).connect(echo); tone.connect(wet).connect(out);
  const n = ctx.sampleRate, b = ctx.createBuffer(1, n, n), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  noise = b;
}
// a pulse wave of a given duty (12.5%, 25%, 50%: the classic consoles' three)
function pulse(duty) {
  if (waves[duty]) return waves[duty];
  const N = 40, re = new Float32Array(N), im = new Float32Array(N);
  for (let k = 1; k < N; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
  return (waves[duty] = ctx.createPeriodicWave(re, im));
}
function tone({ m, t, dur, wave, vol, send = 0, vib = 0 }) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  if (wave === "triangle") o.type = "triangle"; else o.setPeriodicWave(pulse(wave));
  o.frequency.value = hz(m);
  if (vib) { // a little vibrato on long notes, after a moment
    const l = ctx.createOscillator(), lg = ctx.createGain();
    l.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + Math.min(0.25, dur));
    l.connect(lg).connect(o.detune); l.start(t); l.stop(t + dur + 0.05);
  }
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.006);
  g.gain.setTargetAtTime(vol * 0.6, t + 0.02, 0.08);
  g.gain.setTargetAtTime(0, t + dur * 0.92, 0.03);
  o.connect(g).connect(out);
  if (send) { const s = ctx.createGain(); s.gain.value = send; g.connect(s).connect(echo); }
  o.start(t); o.stop(t + dur + 0.2);
}
function drum(kind, t) {
  if (kind === "k") {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(out); o.start(t); o.stop(t + 0.2);
    return;
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise;
  const hat = kind === "h", len = hat ? 0.035 : 0.13;
  f.type = hat ? "highpass" : "bandpass"; f.frequency.value = hat ? 7000 : 1800;
  g.gain.setValueAtTime(hat ? 0.09 : 0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + len + 0.02);
}

// ---------------------------------------------------------------- the sequencer
const STEPS = 16 * 8;
let timer = null, step = 0, next = 0, loop = 0, playing = false;
function scheduleStep(T, i, t) {
  const sd = 60 / T.bpm / 4, bar = Math.floor(i / 16), s = i % 16, C = T.chordM[bar];
  const a = T.arp[s];
  if (a >= 0) tone({ m: C[a % C.length] + 12 * (Math.floor(a / C.length) + T.arpOct), t, dur: sd * 0.9, wave: T.arpDuty, vol: T.arpVol * 0.5, send: 0.5 });
  const b = T.bass[s];
  if (b && b !== ".") tone({ m: C[0] - 12 + (b === "f" ? 7 : b === "o" ? 12 : 0), t, dur: sd * 1.8, wave: "triangle", vol: 0.5 });
  // the lead rests the first time through and every third loop: the arpeggio alone, then the tune
  const L = T.leadEv[i];
  if (L && loop % 3 !== 0) tone({ m: L.m, t, dur: sd * L.len, wave: T.leadDuty, vol: T.leadVol * 0.5, send: 0.35, vib: L.len >= 4 ? 14 : 0 });
  for (const k of ["k", "s", "h"]) if (T.drums[k]?.[s] === "x") drum(k, t);
}
function tick() {
  const T = TRACKS[state.track];
  echo.delayTime.value = (60 / T.bpm) * 0.75;
  while (next < ctx.currentTime + 0.15) {
    scheduleStep(T, step, next);
    next += 60 / T.bpm / 4;
    step = (step + 1) % STEPS;
    if (!step) loop++;
  }
}
function startPlaying() {
  if (playing) return;
  playing = true;
  out.gain.cancelScheduledValues(ctx.currentTime);
  out.gain.setTargetAtTime(0.16, ctx.currentTime, 0.15);
  next = ctx.currentTime + 0.08;
  timer = setInterval(tick, 25);
  tick();
}
function stopPlaying(fast = false) {
  if (!playing) return;
  playing = false;
  clearInterval(timer);
  out.gain.cancelScheduledValues(ctx.currentTime);
  out.gain.setTargetAtTime(0, ctx.currentTime, fast ? 0.02 : 0.12);
}

// ---------------------------------------------------------------- what the game calls
const state = { on: true, track: 0, ...store.get("rumboMusic", {}) };
state.track = Math.min(Math.max(0, state.track | 0), TRACKS.length - 1);
let allowed = false, hushed = false;
function update() {
  const want = state.on && allowed && !hushed;
  if (!want) { if (ctx) stopPlaying(hushed); return; }
  if (!ctx) setup();
  if (ctx.state === "suspended") { ctx.resume().catch(() => {}); if (ctx.state === "suspended") return; } // waits for a click
  startPlaying();
}
// the browser lets sound start only after a click or a key: try again on the first one
const kick = () => { if (state.on && allowed && !hushed) { if (!ctx) setup(); ctx.resume().then(update); } };
addEventListener("pointerdown", kick);
addEventListener("keydown", kick);

export const music = {
  get on() { return state.on; },
  get playing() { return playing; },
  get track() { return TRACKS[state.track]; },
  allow(v) { if (allowed !== v) { allowed = v; update(); } },
  hush(v) { if (hushed !== v) { hushed = v; update(); } },
  toggle() { state.on = !state.on; store.set("rumboMusic", state); update(); },
  nextTrack() {
    state.track = (state.track + 1) % TRACKS.length;
    store.set("rumboMusic", state);
    step = 0; loop = 0;
    if (playing) { stopPlaying(true); setTimeout(update, 60); } else update();
  },
};
