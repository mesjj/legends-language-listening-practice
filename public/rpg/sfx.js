// Little synthesized sounds (WebAudio, no files): hits, the chime of a right answer that climbs
// with your streak, loot by rarity. Muted with M; the choice is remembered.
let ctx = null, master = null;
// while a sound is being scheduled, its notes can go through its own bus (a louder gain and a limiter) instead of master
let bus = null;
let muted = localStorage.getItem("rpgMuted") === "1";
// The Spanish audio always wins: no effect starts while it's playing (busy), a manual play cuts the
// effects off (hush), and the next line waits for them to finish, plus a short gap (quiet).
let busy = () => false, endsAt = 0;
export function setBusy(fn) { busy = fn; }
export function hush() {
  if (!ctx || !master) return;
  master.disconnect();
  master = ctx.createGain();
  master.gain.value = 0.32;
  master.connect(ctx.destination);
  endsAt = 0;
}
export function quiet(gap = 250) {
  const left = ctx ? Math.max(0, endsAt - ctx.currentTime) * 1000 : 0;
  return new Promise((r) => setTimeout(r, left ? left + gap : 0));
}
export const isMuted = () => muted;
export function setMuted(v) { muted = v; localStorage.setItem("rpgMuted", v ? "1" : "0"); }

function ac() {
  if (muted || busy()) return null;
  return openCtx();
}
function openCtx() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}
// one note: type, frequency (or [from, to] glide), start offset, length, volume
function tone(type, f, at = 0, len = 0.15, vol = 0.5, { attack = 0.005 } = {}) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  const [f0, f1] = Array.isArray(f) ? f : [f, f];
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(bus || master);
  o.start(t);
  o.stop(t + len + 0.02);
  endsAt = Math.max(endsAt, t + len);
}
function noise(at = 0, len = 0.12, vol = 0.4, freq = 1200, q = 0.8) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + at;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf;
  f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
  g.gain.value = vol;
  s.connect(f).connect(g).connect(bus || master);
  s.start(t);
  endsAt = Math.max(endsAt, t + len);
}
// a held, shaped voice: oscillator (glide from f0 to f1 over len), vibrato, through a band-pass (a vowel)
function voice(type, f0, f1, at, len, vol, { vib = 0, vibHz = 5.5, band = 0, q = 3, dest = null, attack = 0.04 } = {}) {
  const c = dest ? ctx : ac();
  if (!c) return;
  const t = c.currentTime + at;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + len);
  if (vib) {
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = vibHz; lg.gain.value = vib;
    l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + len + 0.05);
  }
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.setValueAtTime(vol, t + Math.max(attack, len - 0.15));
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  let node = o;
  if (band) { const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = band; f.Q.value = q; o.connect(f); node = f; }
  node.connect(g).connect(dest || bus || master);
  o.start(t); o.stop(t + len + 0.05);
  if (!dest) endsAt = Math.max(endsAt, t + len);
}
function rumble(at, len, vol, f0 = 120, f1 = 40) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + at;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = buf; f.type = "lowpass"; f.Q.value = 4;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(bus || master); s.start(t);
  endsAt = Math.max(endsAt, t + len);
}
// the Silbón's scale: do re mi fa sol la si
const SCALE = [1046.5, 1174.7, 1318.5, 1396.9, 1568, 1760, 1975.5];
// what each boss sounds like when it appears, and when it lets go
const BOSS_SOUND = {
  // the whistle climbing the scale, each note fainter: the nearer he is, the further away it sounds
  silbon: () => SCALE.forEach((f, i) => { voice("sine", f * 0.99, f, i * 0.3, 0.32, 0.3 * (1 - i / 8.5), { vib: 9, vibHz: 6 }); noise(i * 0.3, 0.3, 0.04 * (1 - i / 8), 5000, 1); }),
  // a heavy splash, a growl from under the water
  mohan: () => { noise(0, 0.7, 0.6, 700, 0.6); rumble(0.1, 1.4, 0.7, 260, 50); voice("sawtooth", 72, 58, 0.35, 1.2, 0.16, { vib: 6, vibHz: 9, band: 300, q: 2 }); },
  // leaves thrashing, a branch creaking
  madremonte: () => { for (let i = 0; i < 9; i++) noise(i * 0.09 + Math.random() * 0.05, 0.12, 0.25, 3200 + Math.random() * 1500, 1.5); voice("sawtooth", 140, 92, 0.5, 1.1, 0.12, { vib: 14, vibHz: 13, band: 600, q: 6 }); },
  // a roar of fire rushing past
  bolafuego: () => { rumble(0, 1.5, 0.9, 300, 1800); noise(0.05, 1.3, 0.35, 900, 0.5); for (let i = 0; i < 10; i++) noise(0.2 + Math.random() * 1.1, 0.03, 0.3, 4000, 1); },
  // «¡ay!»: a long falling wail
  llorona: () => { voice("triangle", 760, 470, 0, 1.5, 0.3, { vib: 22, vibHz: 5, band: 900, q: 2.5 }); voice("sine", 1140, 700, 0.04, 1.45, 0.08, { vib: 30, vibHz: 5 }); },
  // a low laugh: ja, ja, ja
  mandingas: () => { [0, 0.2, 0.4, 0.62].forEach((t, i) => voice("sawtooth", 118 - i * 6, 96 - i * 6, t, 0.17, 0.34, { band: 650, q: 3, attack: 0.02 })); rumble(0.8, 1, 0.5, 90, 40); },
  // a man's shout from the hills, and its echo, fainter
  griton: () => [0, 0.55, 1.05].forEach((t, i) => voice("sawtooth", 330, 250, t, 0.7, 0.3 * (1 - i * 0.3), { vib: 8, vibHz: 6, band: 700, q: 2.5 })),
  // teeth: a grinding, then a snap
  muelona: () => { noise(0, 0.5, 0.25, 1800, 2); tone("square", [140, 60], 0.55, 0.08, 0.4); noise(0.55, 0.08, 0.6, 3000, 1); },
  // something heavy surfacing, a hiss, the jaws closing
  hombrecaiman: () => { noise(0, 0.6, 0.5, 600, 0.6); noise(0.5, 0.5, 0.2, 4200, 1.5); tone("square", [110, 50], 1.05, 0.08, 0.45); rumble(1.05, 0.5, 0.5, 120, 50); },
  // water lapping a canoe, a candle catching
  riviel: () => { for (let i = 0; i < 4; i++) noise(i * 0.28, 0.22, 0.2, 500, 1); noise(1.1, 0.5, 0.25, 2600, 0.7); voice("sine", 520, 780, 1.1, 0.6, 0.1); },
  // one foot, jumping closer: tum, tum, TUM
  patasola: () => [0, 0.42, 0.78, 1.06].forEach((t, i) => { rumble(t, 0.22, 0.4 + i * 0.18, 140, 45); noise(t, 0.06, 0.15 + i * 0.08, 500, 1); }),
  // a sweet voice calling, gone wrong at the end
  tunda: () => { voice("sine", 520, 620, 0, 0.45, 0.22, { vib: 6, vibHz: 5 }); voice("sine", 620, 520, 0.45, 0.5, 0.22, { vib: 6, vibHz: 5 }); voice("sawtooth", 300, 140, 1.0, 0.6, 0.16, { vib: 30, vibHz: 9, band: 500, q: 3 }); },
  // a bellow out of the dark, from nowhere
  bracamonte: () => { voice("sawtooth", 95, 70, 0, 1.6, 0.36, { vib: 5, vibHz: 7, band: 380, q: 2 }); rumble(0.2, 1.4, 0.6, 70, 35); },
  // a woman's sigh, cold wind
  sayona: () => { noise(0, 1.4, 0.18, 1400, 0.4); voice("triangle", 640, 420, 0.3, 1.1, 0.2, { vib: 10, vibHz: 4, band: 900, q: 2 }); },
  // a cracked church bell, twice
  curasincabeza: () => [0, 0.9].forEach((t) => { tone("sine", [392, 388], t, 1.2, 0.3); tone("sine", [1046, 1040], t, 0.8, 0.12); tone("triangle", [588, 580], t, 1, 0.1); }),
  // fingers drumming on stone, then a grab
  manopeluda: () => { for (let i = 0; i < 8; i++) noise(i * 0.09, 0.04, 0.3, 2200, 2); noise(0.85, 0.2, 0.5, 900, 0.8); tone("square", [160, 80], 0.85, 0.1, 0.3); },
  // three flames lighting, one after another
  candileja: () => { [0, 0.3, 0.6].forEach((t, i) => { noise(t, 0.5, 0.35, 1200 + i * 400, 0.6); tone("sine", [300 + i * 120, 600 + i * 160], t, 0.3, 0.12); }); rumble(0.6, 1, 0.6, 260, 1400); },
  // chains dragging, a lament
  anima: () => { for (let i = 0; i < 10; i++) noise(i * 0.07 + Math.random() * 0.03, 0.05, 0.3, 5000, 3); voice("triangle", 560, 380, 0.7, 1.3, 0.22, { vib: 16, vibHz: 4, band: 800, q: 2 }); },
  // the 2026-11-27 bosses
  // a stag's bark in the fog, twice
  venadonegro: () => [0, 0.6].forEach((t) => { voice("sawtooth", 260, 150, t, 0.35, 0.3, { band: 800, q: 3, attack: 0.01 }); noise(t, 0.2, 0.1, 1200, 1); }),
  // wings beating slowly, an icy wind
  condorhielo: () => { [0, 0.5, 1].forEach((t) => noise(t, 0.35, 0.45, 500, 0.6)); noise(0.1, 1.5, 0.15, 5000, 1.5); },
  // mule bells and a whistle on the road
  arrierofantasma: () => { [0, 0.25, 0.5].forEach((t) => voice("triangle", 1320, 1310, t, 0.4, 0.12)); voice("sine", 1500, 1800, 0.9, 0.5, 0.18, { vib: 10, vibHz: 6 }); },
  // water, and a woman humming
  mohana: () => { noise(0, 0.5, 0.25, 600, 0.8); [0, 0.5, 1].forEach((t, i) => voice("sine", [392, 440, 349][i], [392, 440, 349][i], 0.3 + t, 0.45, 0.16, { vib: 5, vibHz: 5 })); },
  // a river dolphin's whistle and a splash
  bufeoencantado: () => { voice("sine", 1800, 2600, 0, 0.3, 0.15); voice("sine", 2400, 1600, 0.35, 0.3, 0.15); noise(0.8, 0.5, 0.5, 800, 0.6); },
  // a cracked old scream
  tarumama: () => { voice("sawtooth", 900, 520, 0, 1.1, 0.28, { vib: 40, vibHz: 11, band: 1200, q: 2 }); noise(0, 1, 0.12, 2400, 1); },
  // a crow like a lost man calling
  pollomaligno: () => { voice("sawtooth", 500, 900, 0, 0.25, 0.3, { band: 1200, q: 3 }); voice("sawtooth", 900, 380, 0.25, 0.7, 0.3, { vib: 20, vibHz: 12, band: 1200, q: 3 }); },
  // heavy steps, a grunt
  boraro: () => { [0, 0.4, 0.8].forEach((t) => rumble(t, 0.25, 0.6, 110, 40)); voice("sawtooth", 110, 80, 1.1, 0.5, 0.3, { band: 400, q: 2 }); },
  // dry leaves rising
  hojarasquin: () => { for (let i = 0; i < 14; i++) noise(i * 0.08 + Math.random() * 0.05, 0.1, 0.22, 3800 + Math.random() * 2000, 1.5); },
  // a gallop in three beats
  mulatrespatas: () => [0, 0.15, 0.3, 0.6, 0.75, 0.9].forEach((t) => { rumble(t, 0.1, 0.5, 200, 60); noise(t, 0.04, 0.2, 3000, 1); }),
  // a machete on a stone, and coins
  juanmachete: () => { [0, 0.3].forEach((t) => noise(t, 0.22, 0.35, 6000, 3)); [0.8, 0.9, 1.0, 1.08].forEach((t) => voice("triangle", 2600, 2500, t, 0.15, 0.1)); },
  // a jaguar's roar
  tigremariposo: () => { voice("sawtooth", 150, 90, 0, 1.2, 0.38, { vib: 18, vibHz: 14, band: 600, q: 2 }); rumble(0, 1.2, 0.5, 90, 50); },
  // a spell muttered, a chime
  poira: () => { [0, 0.15, 0.3, 0.45].forEach((t, i) => voice("triangle", 220 + i * 30, 200, t, 0.14, 0.15, { band: 700, q: 4 })); voice("sine", 1600, 2400, 0.7, 0.6, 0.15, { vib: 20, vibHz: 8 }); },
  // stones on a roof, a giggle
  duendemayor: () => { [0, 0.18, 0.3, 0.5].forEach((t) => noise(t, 0.06, 0.4, 1500, 2)); [0.8, 0.92, 1.04].forEach((t) => voice("square", 900, 800, t, 0.09, 0.1, { band: 1500, q: 3 })); },
  // stone grinding awake
  centinela: () => { noise(0, 1.3, 0.5, 300, 1); rumble(0.2, 1.2, 0.6, 60, 40); },
  // the earth shaking, water rushing
  chibchacum: () => { rumble(0, 1.6, 0.9, 50, 30); noise(0.2, 1.4, 0.35, 900, 0.6); },
  // a goat's bleat in fire
  buziraco: () => { voice("sawtooth", 420, 380, 0, 0.8, 0.3, { vib: 30, vibHz: 16, band: 1100, q: 3 }); rumble(0, 1.2, 0.6, 400, 1600); },
  // many voices crying at once
  madreespantos: () => [520, 610, 700].forEach((f, i) => voice("triangle", f, f * 0.6, i * 0.12, 1.5, 0.14, { vib: 24, vibHz: 5 + i, band: 900, q: 2.5 })),
};
// the 2026-11-27 zones' bosses borrow the sound of the old boss most like them (scripts/zones_bosses.py)
for (const [k, v] of Object.entries({ cacicaguatavita: "llorona", hombredorado: "juanmachete", serpientelaguna: "hombrecaiman", senornevado: "arrierofantasma", avalancha: "centinela", loboventisca: "venadonegro", guardianpalmas: "madremonte", viudaniebla: "llorona", osoviejo: "venadonegro", viejovolcan: "juanmachete", nubeamarilla: "anima", gigantelava: "centinela", madredeagua: "llorona", bambero: "juanmachete", pulpogigante: "bufeoencantado", champanfantasma: "duendemayor", bagreviejo: "bufeoencantado", damario: "llorona", guando: "duendemayor", anacondamadre: "hombrecaiman", senorlluvia: "anima", macarenia: "madremonte", arcoirisagua: "hombrecaiman", guardiansierra: "centinela", yacumama: "hombrecaiman", chullachaqui: "juanmachete", madreceiba: "madremonte", jaguarpintura: "tigremariposo", duenoanimales: "juanmachete", cascadaviva: "anima", reyguacharos: "condorhielo", bocacueva: "duendemayor", aranamadre: "patasola", hombresincamino: "anima", tigredarien: "tigremariposo", cienagatraga: "bufeoencantado", gliptodonte: "venadonegro", espantotatacoa: "anima", estrellacaida: "anima", vientohabla: "anima", piratacabo: "juanmachete", toroarena: "venadonegro", hormigareina: "patasola", diablocanon: "buziraco", condorviejo: "condorhielo", senorvolcan: "centinela", serpientefuego: "hombrecaiman", pajarolava: "condorhielo", duenotumba: "juanmachete", granurna: "duendemayor", serpientepintada: "hombrecaiman", corsario: "juanmachete", castillovivo: "centinela", galeonhundido: "duendemayor", noviamompox: "llorona", orfebreplata: "juanmachete", relojplaza: "duendemayor", gigantesal: "centinela", vetaviva: "hombrecaiman", capataz: "juanmachete", guardianlinea: "buziraco", ira: "buziraco", montanasaplastan: "centinela", carcelerofrio: "arrierofantasma", granloto: "anima", ventiscaeterna: "llorona", shalmali: "madremonte", barquerorio: "juanmachete", cuervomayor: "condorhielo", puertaviva: "duendemayor", fogoneterno: "duendemayor", piedrarecuerda: "centinela" })) BOSS_SOUND[k] ||= BOSS_SOUND[v];
// pentatonic steps, so a long streak keeps climbing without sounding wrong
const STEP = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (base, k) => base * Math.pow(2, STEP[Math.min(k, STEP.length - 1)] / 12);

export const sfx = {
  // a right answer: two notes that climb with the streak; perfect adds a sparkle
  correct(streak = 0, perfect = false) {
    const k = Math.min(streak, 10), b = 523.25;
    tone("triangle", note(b, k), 0, 0.16, 0.42);
    tone("triangle", note(b, k + 2), 0.07, 0.22, 0.38);
    if (perfect) { tone("sine", note(b * 2, k + 4), 0.14, 0.3, 0.22); tone("sine", note(b * 2, k + 6), 0.2, 0.35, 0.16); }
  },
  // getting a lost streak back: each of the 3 answers has its own sound, climbing like a lock giving way:
  // 1 a low bell, 2 a higher bell with an echo, 3 the streak comes back (a rising run and a shimmer)
  regain(k) {
    if (k <= 1) { tone("sine", 392, 0, 0.7, 0.3); tone("triangle", 784, 0.01, 0.35, 0.14); noise(0, 0.05, 0.12, 3000, 3); }
    else if (k === 2) { tone("sine", 587.3, 0, 0.7, 0.3); tone("sine", 880, 0.09, 0.8, 0.22); tone("triangle", 1174.7, 0.09, 0.3, 0.1); noise(0, 0.05, 0.14, 3800, 3); }
    else {
      [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone("triangle", 392 * Math.pow(2, s / 12), i * 0.055, 0.45, 0.26));
      [0, 7, 12].forEach((s) => tone("sine", 784 * Math.pow(2, s / 12), 0.4, 1.3, 0.12));
      noise(0.38, 0.8, 0.16, 6500, 2);
    }
  },
  partial() { tone("triangle", 392, 0, 0.14, 0.3); tone("triangle", 440, 0.07, 0.16, 0.22); },
  miss() { tone("sine", [220, 140], 0, 0.22, 0.35); },
  hit(crit = false) { noise(0, 0.09, crit ? 0.7 : 0.45, crit ? 2400 : 1600); tone("square", [crit ? 180 : 140, 60], 0, 0.1, crit ? 0.3 : 0.18); },
  hurt() { noise(0, 0.14, 0.35, 500); tone("sawtooth", [160, 90], 0, 0.16, 0.15); },
  kill() { tone("square", [300, 80], 0, 0.22, 0.14); noise(0.02, 0.2, 0.25, 900); },
  // loot, by how good it is
  drop(rarity) {
    const top = { ancestral: 1, legendario: 2, mitico: 3, relic: 3 }[rarity];
    if (top) {
      // a longer run, higher each tier, and a bell over it
      const run = [0, 4, 7, 12, 16, 19, 24].slice(0, 4 + top);
      run.forEach((s, i) => tone("triangle", 330 * Math.pow(2, (s + top * 2) / 12), i * 0.08, 0.6, 0.3));
      tone("sine", 1760 * (1 + top * 0.12), run.length * 0.08, 1 + top * 0.3, 0.16);
      if (top === 3) noise(run.length * 0.08, 0.6, 0.15, 5000, 2);
    } else if (rarity === "unique" || rarity === "set") { [0, 4, 7, 12, 16].forEach((s, i) => tone("triangle", 392 * Math.pow(2, s / 12), i * 0.07, 0.5, 0.3)); tone("sine", 1568, 0.36, 0.7, 0.14); }
    else if (rarity === "rare") { [0, 7, 12].forEach((s, i) => tone("triangle", 523 * Math.pow(2, s / 12), i * 0.06, 0.32, 0.28)); }
    else tone("triangle", 660, 0, 0.12, 0.2);
  },
  identify() { [0, 4, 7, 11, 14].forEach((s, i) => tone("sine", 587 * Math.pow(2, s / 12), i * 0.05, 0.4, 0.22)); },
  spell(score = 1) { tone("sawtooth", [200, 200 + 900 * score], 0, 0.45, 0.12); tone("sine", [400, 400 + 1200 * score], 0.05, 0.5, 0.2); noise(0.3, 0.3, 0.3 * score, 3000, 2); },
  // a zone fully mastered: a little brass fanfare, then a bright chord
  fanfare() {
    [[0, 0], [4, 0.12], [7, 0.24], [12, 0.36], [7, 0.52], [12, 0.62]].forEach(([n, t]) => tone("square", 392 * Math.pow(2, n / 12), t, t > 0.5 ? 0.6 : 0.16, 0.11));
    [0, 4, 7, 12, 16].forEach((n) => tone("triangle", 392 * Math.pow(2, n / 12), 0.62, 1.1, 0.12));
    noise(0.62, 0.5, 0.18, 6000, 2);
  },
  // a group beaten: a trumpet call and coins; a boss: twice as long, an octave up at the end, a drum roll
  groupWin(boss = false) {
    const call = [[0, 0], [0, 0.1], [0, 0.2], [4, 0.3], [7, 0.45], [12, 0.6]];
    call.forEach(([n, t]) => { tone("square", 392 * Math.pow(2, n / 12), t, t >= 0.6 ? 0.7 : 0.1, 0.11); tone("triangle", 392 * Math.pow(2, n / 12), t, t >= 0.6 ? 0.7 : 0.1, 0.14); });
    [0, 4, 7, 12].forEach((n) => voice("sawtooth", 392 * Math.pow(2, n / 12), 392 * Math.pow(2, n / 12), 0.6, 0.9, 0.05, { band: 1600, q: 1, vib: 3, attack: 0.02 }));
    noise(0.6, 0.45, 0.22, 6000, 0.6);
    for (let i = 0; i < 12; i++) { const t = 0.55 + i * 0.06 + Math.random() * 0.03; tone("square", 2400 + Math.random() * 1600, t, 0.04, 0.045); }
    if (!boss) return;
    for (let i = 0; i < 14; i++) noise(1.2 + i * 0.045, 0.05, 0.3, 300 + i * 20, 1.5);  // drum roll
    [[7, 1.85], [9, 2.0], [11, 2.15], [12, 2.3]].forEach(([n, t]) => tone("square", 392 * Math.pow(2, n / 12), t, t >= 2.3 ? 1.2 : 0.13, 0.12));
    [12, 16, 19, 24].forEach((n) => { voice("sawtooth", 392 * Math.pow(2, n / 12), 392 * Math.pow(2, n / 12), 2.3, 1.4, 0.05, { band: 2000, q: 1, vib: 5, attack: 0.02 }); tone("triangle", 392 * Math.pow(2, n / 12), 2.3, 1.4, 0.1); });
    noise(2.3, 0.8, 0.3, 5000, 0.5);
    for (let i = 0; i < 24; i++) { const t = 2.3 + i * 0.05 + Math.random() * 0.03; tone("square", 2400 + Math.random() * 1600, t, 0.04, 0.045); }
  },
  // a boss leaping at you: a rush of air and a heavy impact; its signature blow is heavier
  bossLunge(big = false) { noise(0, 0.28, 0.35, 700, 0.7); rumble(0.25, big ? 0.9 : 0.5, big ? 0.9 : 0.6, 160, 35); noise(0.27, 0.12, 0.6, 1800, 1); },
  // the final blow on a boss: two cuts, a ringing impact, a shatter
  finisher() {
    [0.62, 0.76].forEach((t) => { noise(t, 0.18, 0.55, 4200, 0.8); tone("sawtooth", [1600, 300], t, 0.18, 0.08); });
    rumble(0.9, 1.4, 1, 220, 30); tone("sine", 1318, 0.9, 1.2, 0.12); tone("sine", 1975, 0.9, 1, 0.08);
    for (let i = 0; i < 18; i++) { const t = 1.35 + i * 0.035 + Math.random() * 0.03; tone("square", 2800 + Math.random() * 2400, t, 0.05, 0.05); }
    noise(1.35, 0.6, 0.4, 3000, 0.4);
  },
  // a critical or huge hit: a sharp cut, a heavy impact and a ring
  bigHit() { noise(0.18, 0.16, 0.6, 4200, 0.8); tone("sawtooth", [1800, 300], 0.18, 0.16, 0.08); rumble(0.25, 0.7, 0.9, 200, 35); tone("sine", 1568, 0.25, 0.7, 0.1); },
  // a heavy blow on you: glass cracking over a deep thud
  bigHurt() { rumble(0, 0.8, 1, 140, 30); noise(0, 0.08, 0.7, 900, 1); for (let i = 0; i < 9; i++) noise(0.02 + i * 0.02, 0.05, 0.35, 5000 + Math.random() * 3000, 2); },
  levelup() { [0, 4, 7, 12].forEach((s, i) => tone("square", 392 * Math.pow(2, s / 12), i * 0.1, 0.3, 0.12)); },
  // bosses: their entrance, the note the Silbón has reached (fainter as it climbs), their big blow
  bossIntro(kind) { BOSS_SOUND[kind]?.(); },
  whistle(k) { const f = SCALE[Math.min(6, k)]; voice("sine", f * 0.99, f, 0, 0.5, 0.3 * (1 - k / 8.5), { vib: 9, vibHz: 6 }); noise(0, 0.4, 0.04, 5000, 1); },
  armed() { voice("sawtooth", 110, 220, 0, 0.6, 0.12, { band: 500, q: 4 }); noise(0.5, 0.2, 0.2, 400); },
  bossBlow(kind) { rumble(0, 0.6, 0.9, 400, 60); noise(0, 0.25, 0.7, 900, 0.7); tone("square", [90, 40], 0, 0.3, 0.3); BOSS_SOUND[kind] && kind !== "silbon" && kind !== "llorona" && kind !== "mohan" && noise(0.05, 0.4, 0.3, 2400); },
  scream() { voice("sawtooth", 1250, 880, 0, 1.2, 0.18, { vib: 40, vibHz: 7, band: 1400, q: 2 }); voice("triangle", 1900, 1300, 0.05, 1.1, 0.08, { vib: 50, vibHz: 7 }); noise(0, 1.1, 0.12, 3000, 0.8); },
  bossDeath() { rumble(0, 2.2, 0.8, 500, 35); tone("sawtooth", [220, 40], 0.1, 1.8, 0.12); noise(0.3, 1.4, 0.2, 1200, 0.5); },
  // dice clattering on wood; a win: a bright little run
  dice() { for (let i = 0; i < 7; i++) { const t = i * 0.07 + Math.random() * 0.04; noise(t, 0.025, 0.35 * (1 - i / 9), 2600 + Math.random() * 1800, 4); tone("square", 900 + Math.random() * 500, t, 0.02, 0.04); } },
  // the dice hitting the table
  diceLand() { noise(0, 0.06, 0.5, 900, 2); tone("sine", 180, 0, 0.12, 0.3); },
  // a win: the casino alarm bell ringing, a fanfare up to a held major chord, and coins pouring out
  diceWin() {
    // the bell: a fast ring, 10 strokes
    for (let i = 0; i < 10; i++) { const t = i * 0.075; tone("sine", 2093, t, 0.3, 0.2); tone("sine", 2093 * 2.76, t, 0.14, 0.07); tone("square", 1046, t, 0.05, 0.05); }
    // the fanfare: a run up two octaves
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => { tone("square", 523 * Math.pow(2, s / 12), 0.2 + i * 0.07, 0.16, 0.12); tone("triangle", 523 * Math.pow(2, s / 12), 0.2 + i * 0.07, 0.2, 0.18); });
    // and the chord held over it, brass-like
    [523, 659, 784, 1046].forEach((f) => { voice("sawtooth", f, f, 0.72, 1.1, 0.07, { band: 1800, q: 1, vib: 4, vibHz: 6, attack: 0.02 }); tone("triangle", f, 0.72, 1.1, 0.1, { attack: 0.02 }); });
    noise(0.72, 0.5, 0.25, 6000, 0.6);  // a cymbal
    for (let i = 0; i < 22; i++) { const t = 0.3 + i * 0.05 + Math.random() * 0.03; tone("square", 2400 + Math.random() * 1600, t, 0.04, 0.05); tone("sine", 3200 + Math.random() * 1500, t + 0.01, 0.06, 0.04); }
  },
  // a miss: a soft little bonk, nothing more
  diceLose() { tone("sine", [330, 220], 0, 0.16, 0.12); tone("triangle", [247, 165], 0.09, 0.2, 0.08); },
  // a dice prize, by rarity: each tier its own sound, and louder the rarer it is (through a limiter, so
  // the loudest don't clip). gold: coins; normal and magic: a little chime; rare: a bell run; set and
  // unique: a longer run and a bell; ancestral, legendary, mythic: a fanfare that grows each tier, with
  // brass, a low boom, and (mythic) a cymbal and a second run an octave up
  prize(rarity) {
    const tier = { gold: 0, low: 1, normal: 1, magic: 1, rare: 2, crafted: 2, set: 3, unique: 3, runeword: 3, tunjo: 3, ancestral: 4, legendario: 5, mitico: 6, relic: 6 }[rarity] ?? 1;
    const c = ac();
    if (!c) return;
    const g = c.createGain(), lim = c.createDynamicsCompressor();
    g.gain.value = [0.6, 0.55, 0.8, 1.05, 1.35, 1.65, 2][tier];
    lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
    g.connect(lim).connect(master);
    bus = g;
    try {
      const coins = (n, at = 0.1) => { for (let i = 0; i < n; i++) { const t = at + i * 0.045 + Math.random() * 0.03; tone("square", 2400 + Math.random() * 1600, t, 0.04, 0.05); tone("sine", 3200 + Math.random() * 1500, t + 0.01, 0.06, 0.04); } };
      const run = (steps, base, gap, len, vol, type = "triangle", at = 0) => steps.forEach((st, i) => tone(type, base * Math.pow(2, st / 12), at + i * gap, len, vol));
      if (tier === 0) { this.coin(); coins(14); return; }
      if (tier === 1) { run([0, 7], 660, 0.08, 0.2, 0.22); coins(6, 0.15); return; }
      if (tier === 2) { run([0, 4, 7, 12], 523, 0.065, 0.35, 0.28); tone("sine", 2093, 0.28, 0.6, 0.12); coins(12, 0.2); return; }
      if (tier === 3) { run([0, 4, 7, 12, 16], 392, 0.07, 0.5, 0.3); tone("sine", 1568, 0.36, 0.9, 0.16); tone("sine", 2349, 0.42, 0.7, 0.08); coins(18, 0.25); return; }
      // 4–6: the fanfare
      const k = tier - 3, base = 330 * Math.pow(2, (k * 2) / 12), steps = [0, 4, 7, 12, 16, 19, 24].slice(0, 4 + k);
      const end = steps.length * 0.075;
      run(steps, base, 0.075, 0.55, 0.3);
      run(steps, base, 0.075, 0.18, 0.1, "square");
      [0, 4, 7, 12].forEach((n) => { const f = base * 2 * Math.pow(2, n / 12); voice("sawtooth", f, f, end, 1 + k * 0.4, 0.05 + k * 0.012, { band: 1800 + k * 400, q: 1, vib: 4, vibHz: 6, attack: 0.02 }); tone("triangle", f, end, 1 + k * 0.4, 0.1, { attack: 0.02 }); });
      tone("sine", 1760 * (1 + k * 0.12), end, 1.2 + k * 0.4, 0.18);
      coins(16 + k * 10, 0.2);
      if (k >= 2) rumble(end, 1.2, 0.5 + k * 0.15, 160, 40);
      if (k >= 3) { noise(end, 0.9, 0.3, 6000, 0.6); run([12, 16, 19, 24, 28, 31, 36], base, 0.06, 0.4, 0.2, "triangle", end + 0.5); tone("sine", base * 8, end + 0.95, 1.6, 0.12); }
    } finally { bus = null; }
  },
  // the dice's second prize, a piece of an old set: unlike any other prize, something old dug up. A lid
  // creaking open, a deep gong with its out-of-tune partials, then a harp arpeggio in a minor mode, up and
  // back down, with a shimmer over it. Rarer tiers (ancestral, legendary, mythic) add an octave of harp,
  // and mythic a low swell under the gong
  secondPrize(rarity) {
    const k = { ancestral: 1, legendario: 2, mitico: 3 }[rarity] || 0;
    const c = ac();
    if (!c) return;
    const g = c.createGain(), lim = c.createDynamicsCompressor();
    g.gain.value = 0.9 + k * 0.25;
    lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.003; lim.release.value = 0.25;
    g.connect(lim).connect(master);
    bus = g;
    try {
      voice("sawtooth", 70, 120, 0, 0.35, 0.08, { band: 600, q: 6, vib: 12, vibHz: 18, attack: 0.03 }); // the creak
      noise(0.02, 0.3, 0.08, 400, 3);
      const gong = 146.8; // D3
      [[1, 0.32, 2.4], [2.39, 0.12, 1.6], [3.94, 0.07, 1.1], [5.4, 0.04, 0.8]].forEach(([m, v, len]) => tone("sine", gong * m, 0.3, len + k * 0.3, v, { attack: 0.01 }));
      noise(0.3, 0.08, 0.25, 700, 1.5);
      // D dorian: D F G A C D, up, then back down a step and resolving
      const up = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24].slice(0, 6 + k * 2);
      const steps = [...up, up[up.length - 2], up[up.length - 1] - 5, up[up.length - 1]];
      steps.forEach((st, i) => { const f = 293.7 * Math.pow(2, st / 12); tone("triangle", f, 0.45 + i * 0.07, 0.7, 0.2); tone("sine", f * 2, 0.45 + i * 0.07, 0.4, 0.05); });
      const end = 0.45 + steps.length * 0.07;
      noise(0.5, end, 0.07, 7000, 2); // the shimmer
      [0, 7, 12].forEach((n) => tone("sine", 587.3 * Math.pow(2, n / 12), end, 1.4 + k * 0.3, 0.1, { attack: 0.05 }));
      if (k >= 3) rumble(0.3, 1.8, 0.6, 90, 35);
    } finally { bus = null; }
  },
  coin() { tone("square", 1318, 0, 0.06, 0.12); tone("square", 1760, 0.05, 0.12, 0.12); },
};

// A boss's cry under the line it's about to hit you with: it plays alongside the Spanish (which silences
// every other effect), quieter than the voice, for as long as the line lasts. The Llorona's falling «ay»s
// (llanto), the Gritón's shouts (grito), the Bracamonte's bellows (bramido).
export function wailOver(seconds, kind = "llanto") {
  if (muted || !openCtx()) return;
  const out = ctx.createGain();
  out.gain.value = 0.16;
  out.connect(ctx.destination);
  const gap = kind === "llanto" ? 1.1 : kind === "grito" ? 0.9 : 1.4;
  for (let t = 0; t < seconds; t += gap) {
    if (kind === "grito") {
      const f = 300 + Math.random() * 60;
      voice("sawtooth", f, f * 0.8, t, 0.6, 0.45, { vib: 8, vibHz: 6, band: 700, q: 2.5, dest: out });
    } else if (kind === "bramido") {
      const f = 85 + Math.random() * 20;
      voice("sawtooth", f, f * 0.75, t, 1.3, 0.7, { vib: 5, vibHz: 7, band: 380, q: 2, dest: out });
    } else {
      const f = 620 + Math.random() * 120;
      voice("triangle", f, f * 0.68, t, 1.2, 0.5, { vib: 20, vibHz: 5, band: 900, q: 2, dest: out });
      voice("sine", f * 1.5, f, t + 0.05, 1.1, 0.15, { vib: 26, vibHz: 5, dest: out });
    }
  }
  setTimeout(() => out.disconnect(), (seconds + 1.5) * 1000);
}
