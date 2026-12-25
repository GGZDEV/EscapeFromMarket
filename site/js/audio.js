// Tout le son est synthétisé : aucun fichier audio.
let ac, master, music, sfx, noiseBuf, roll, rollF, squeal, squealG, wind, windF;
let muted = false, tempo = 104, nextT = 0, step = 0, playing = false;

export function initAudio() {
  if (ac) { ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  const comp = ac.createDynamicsCompressor();
  comp.connect(ac.destination);
  master = ac.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(comp);
  music = ac.createGain(); music.gain.value = 0.3; music.connect(master);
  sfx = ac.createGain(); sfx.gain.value = 0.8; sfx.connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  // roulement continu
  const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
  rollF = ac.createBiquadFilter(); rollF.type = 'bandpass'; rollF.frequency.value = 300; rollF.Q.value = 0.8;
  roll = ac.createGain(); roll.gain.value = 0;
  n.connect(rollF).connect(roll).connect(sfx); n.start();
  windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 700; windF.Q.value = 0.5; wind = ac.createGain(); wind.gain.value = 0; const n2 = ac.createBufferSource(); n2.buffer = noiseBuf; n2.loop = true; n2.playbackRate.value = 0.7; n2.connect(windF).connect(wind).connect(sfx); n2.start();
  // crissement de drift
  const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 900;
  const lfo = ac.createOscillator(); lfo.frequency.value = 27;
  const lg = ac.createGain(); lg.gain.value = 120; lfo.connect(lg).connect(o.frequency); lfo.start();
  const bf = ac.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 1500; bf.Q.value = 5;
  squealG = ac.createGain(); squealG.gain.value = 0; squeal = o;
  o.connect(bf).connect(squealG).connect(sfx); o.start();
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.03); }

export function engine(speed, drift, boost) {
  if (!ac) return;
  const t = ac.currentTime, s = Math.min(1, speed / 24);
  roll.gain.setTargetAtTime(s * 0.32, t, 0.06);
  rollF.frequency.setTargetAtTime(220 + s * 1300, t, 0.08);
  const w = Math.max(0, speed - 10) / 26; wind.gain.setTargetAtTime(Math.min(1, w) * 0.34 + (boost ? 0.16 : 0), t, 0.12); windF.frequency.setTargetAtTime(450 + w * 1500 + (boost ? 500 : 0), t, 0.15);
  squealG.gain.setTargetAtTime(drift ? 0.045 : 0, t, 0.05);
  squeal.frequency.setTargetAtTime(700 + s * 500, t, 0.1);
}
function tone(f, dur, { type = 'sine', vol = 0.3, to, at = 0, out = sfx, attack = 0.004 } = {}) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, { f = 1000, to, q = 1, vol = 0.4, at = 0, type = 'bandpass', out = sfx } = {}) {
  const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; b.type = type; b.frequency.setValueAtTime(f, t); b.Q.value = q;
  if (to) b.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur + 0.02);
}
export const play = {
  crash(p = 1, vol = 1) {
    if (!ac) return;
    tone(130, 0.22, { to: 38, vol: 0.7 * p * vol });
    noise(0.16, { f: 2600, to: 500, q: 0.6, vol: 0.55 * p * vol });
    for (const f of [523, 811, 1297, 1873, 2741]) tone(f * (0.92 + Math.random() * 0.16), 0.25 + Math.random() * 0.45, { type: 'triangle', vol: 0.1 * p * vol });
    for (let i = 0; i < 4; i++) noise(0.04, { f: 3000 + Math.random() * 3000, q: 4, vol: 0.2 * p * vol, at: 0.08 + Math.random() * 0.3 });
  },
  bump(vol = 1) { if (ac) { tone(170, 0.12, { to: 70, vol: 0.35 * vol }); noise(0.08, { f: 1400, vol: 0.2 * vol }); } },
  cans(vol = 1) { if (ac) for (let i = 0; i < 10; i++) tone(900 + Math.random() * 1900, 0.12, { type: 'triangle', vol: 0.09 * vol, at: Math.random() * 0.5 }); },
  pick(n = 0, wanted) {
    if (!ac) return;
    const b = 440 * Math.pow(2, n / 12);
    tone(b, 0.1, { type: 'triangle', vol: 0.3 }); tone(b * 1.5, 0.16, { type: 'triangle', vol: 0.3, at: 0.06 });
    if (wanted) tone(b * 2, 0.35, { type: 'triangle', vol: 0.3, at: 0.13 });
  },
  lose() { if (ac) { tone(420, 0.25, { type: 'square', to: 130, vol: 0.12 }); } },
  boost(l = 1) { if (ac) { noise(0.55, { f: 350, to: 3400, q: 1.4, vol: 0.45 }); tone(150 * l, 0.4, { type: 'sawtooth', to: 620 * l, vol: 0.1 }); } },
  charge(l) { if (ac) tone(l === 2 ? 1175 : 784, 0.14, { type: 'square', vol: 0.08 }); },
  whistle() { if (ac) for (const at of [0, 0.22]) { tone(2350, 0.17, { type: 'square', vol: 0.07, at, to: 2500 }); noise(0.17, { f: 2500, q: 9, vol: 0.3, at }); } },
  lux() { if (ac) [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.5, { type: 'triangle', vol: 0.2, at: i * 0.06 })); },
  alarm(v = 1) { if (ac) for (let i = 0; i < 6; i++) tone(i % 2 ? 1320 : 1760, 0.11, { type: 'square', vol: 0.09 * v, at: i * 0.12 }); },
  mob() { if (ac) for (let i = 0; i < 14; i++) { const f = 170 + Math.random() * 260; tone(f, 0.25 + Math.random() * 0.4, { type: 'sawtooth', to: f * (0.8 + Math.random() * 0.6), vol: 0.035, at: Math.random() * 1.3, attack: 0.06 }); } },
  whoosh() { if (ac) noise(0.28, { f: 500, to: 2600, q: 1.6, vol: 0.35 }); },
  scan() { if (ac) tone(1480, 0.09, { type: 'square', vol: 0.14 }); },
  cash() { if (ac) [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.4, { type: 'triangle', vol: 0.25, at: i * 0.08 })); },
  pa() { if (ac) [659, 523, 587, 392].forEach((f, i) => tone(f, 0.7, { vol: 0.2, at: i * 0.22 })); },
  clac() { if (ac) { noise(0.05, { f: 900, q: 2, vol: 0.5 }); tone(95, 0.3, { to: 45, vol: 0.35 }); } },
  tick() { if (ac) tone(1000, 0.06, { type: 'square', vol: 0.1 }); },
  count(go) { if (ac) tone(go ? 880 : 440, go ? 0.5 : 0.18, { type: 'square', vol: 0.15 }); },
  fail() { if (ac) [392, 370, 349, 262].forEach((f, i) => tone(f, i === 3 ? 0.9 : 0.25, { type: 'sawtooth', vol: 0.12, at: i * 0.26 })); }
};

// Bossa d'ascenseur qui s'emballe à la fermeture
const chords = [[57, 60, 64, 67], [50, 60, 65, 69], [55, 59, 65, 69], [48, 59, 64, 67], [53, 57, 64, 67], [47, 57, 62, 65], [52, 56, 62, 71], [57, 60, 64, 71]];
const tune = [76, 0, 0, 74, 0, 72, 0, 0, 69, 0, 72, 0, 74, 0, 0, 0, 74, 0, 0, 72, 0, 71, 0, 0, 67, 0, 71, 0, 72, 0, 0, 0,
  72, 0, 0, 71, 0, 69, 0, 0, 65, 0, 69, 0, 71, 0, 0, 0, 71, 0, 68, 0, 71, 0, 74, 0, 76, 0, 0, 0, 0, 0, 79, 78];
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
export function musicStart() { if (!ac) return; playing = true; step = 0; tempo = 104; nextT = ac.currentTime + 0.1; }
export function musicStop() { playing = false; }
export function musicTempo(b) { tempo = b; }
export function musicTick() {
  if (!ac || !playing) return;
  if (nextT < ac.currentTime - 0.3) nextT = ac.currentTime + 0.05;
  while (nextT < ac.currentTime + 0.15) {
    const at = nextT - ac.currentTime, s = step % 128, c = chords[(s >> 4) % 8], k = s % 16;
    const o = { at, out: music };
    if ([0, 3, 6, 10, 12].includes(k)) for (const n of c.slice(1)) tone(hz(n), 0.32, { ...o, type: 'triangle', vol: 0.12 });
    if (k === 0 || k === 6 || k === 8 || k === 14) tone(hz(k === 6 || k === 8 ? c[0] - 5 : c[0] - 12), 0.3, { ...o, vol: 0.5 });
    noise(0.04, { at, out: music, f: 7000, q: 0.7, vol: k % 4 === 2 ? 0.16 : 0.07 });
    if ([0, 3, 6, 10, 13].includes(k)) tone(1750, 0.03, { ...o, type: 'square', vol: 0.05 });
    if (tempo > 120 && k % 4 === 0) tone(120, 0.14, { ...o, to: 42, vol: 0.8 });
    const m = tune[s % 64]; if (m) tone(hz(m), 0.38, { ...o, vol: 0.24, attack: 0.02 });
    nextT += 60 / tempo / 4; step++;
  }
}
