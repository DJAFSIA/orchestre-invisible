// Synthèse sonore : piano (additive), batterie (soustractive), guitare (Karplus-Strong)

// ---------- Audio (synthé piano simple) ----------
let ac = null, master = null;
function initAudio(){
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  ac = new (window.AudioContext || window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor();
  master = ac.createGain();
  master.connect(comp); comp.connect(ac.destination);
}
function playNote(midi, vel = 0.7){
  if (!ac) return;
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const now = ac.currentTime, vol = parseFloat($('vol').value) * vel;
  master.gain.value = 1;
  const dur = Math.max(0.8, 3.2 - (midi - 36) * 0.03);
  const filt = ac.createBiquadFilter();
  filt.type = 'lowpass'; filt.frequency.value = Math.min(9000, f * 6 + 800);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol * 0.45), now + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  filt.connect(g); g.connect(master);
  [[1,1],[2,.45],[3,.22],[4,.12],[5,.06]].forEach(([m, a], i) => {
    const o = ac.createOscillator(), og = ac.createGain();
    o.type = 'sine'; o.frequency.value = f * m * (1 + (i ? 0.0004 * i : 0));
    og.gain.setValueAtTime(a, now);
    og.gain.exponentialRampToValueAtTime(0.0001, now + dur / (1 + i * 0.6));
    o.connect(og); og.connect(filt);
    o.start(now); o.stop(now + dur + 0.05);
  });
  return g;
}
// note-off : étouffe la note (comme un étouffoir de piano)
function releaseNote(g){
  if (!g || !ac) return;
  const t = ac.currentTime;
  if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(t); else g.gain.cancelScheduledValues(t);
  g.gain.setTargetAtTime(0.0001, t, 0.08);
}

// ---------- Batterie : bruit filtré + sinus glissants ----------
let noiseBuf = null;
function getNoise(){
  if (noiseBuf) return noiseBuf;
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}
function noiseHit(t, v, type, freq, dur, q){
  const s = ac.createBufferSource(); s.buffer = getNoise();
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.02);
}
function sweepHit(t, v, f0, f1, sweep, dur){
  const o = ac.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + sweep);
  const g = ac.createGain();
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function playDrum(name, vel = 0.8){
  if (!ac) return;
  const t = ac.currentTime, v = vel * parseFloat($('vol').value);
  master.gain.value = 1;
  switch (name) {
    case 'Grosse caisse': sweepHit(t, v * 1.2, 150, 45, 0.12, 0.45); break;
    case 'Caisse claire': noiseHit(t, v * 0.8, 'highpass', 1500, 0.2); sweepHit(t, v * 0.6, 220, 160, 0.05, 0.12); break;
    case 'Hi-hat': noiseHit(t, v * 0.5, 'highpass', 7000, 0.07); break;
    case 'Crash': noiseHit(t, v * 0.6, 'highpass', 4500, 1.4); break;
    case 'Ride': noiseHit(t, v * 0.4, 'bandpass', 9000, 0.8, 1.5); sweepHit(t, v * 0.15, 700, 690, 0.1, 0.6); break;
    case 'Tom 1': sweepHit(t, v, 260, 140, 0.15, 0.4); break;
    case 'Tom 2': sweepHit(t, v, 200, 110, 0.15, 0.45); break;
    case 'Tom basse': sweepHit(t, v, 140, 75, 0.18, 0.55); break;
  }
}
const PADS = [
  {n: 'Hi-hat', x: .16, y: .38, r: .10, c: '#38bdf8'},
  {n: 'Crash', x: .30, y: .16, r: .10, c: '#fbbf24'},
  {n: 'Tom 1', x: .44, y: .34, r: .09, c: '#a3e635'},
  {n: 'Tom 2', x: .64, y: .34, r: .09, c: '#34d399'},
  {n: 'Ride', x: .84, y: .20, r: .10, c: '#c084fc'},
  {n: 'Caisse claire', x: .27, y: .64, r: .11, c: '#f87171'},
  {n: 'Grosse caisse', x: .50, y: .80, r: .12, c: '#fb923c'},
  {n: 'Tom basse', x: .76, y: .62, r: .11, c: '#60a5fa'}
];
function padAt(x, y){
  for (let i = 0; i < PADS.length; i++) {
    const p = PADS[i];
    if (Math.hypot((x - p.x) * W, (y - p.y) * H) < p.r * W) return {id: 'd' + i, drum: p.n, label: p.n};
  }
  return null;
}

// ---------- Guitare : Karplus-Strong (modèle physique d'une corde) ----------
const GUITAR = [64, 59, 55, 50, 45, 40];   // Mi aigu en haut, Mi grave en bas
const ksCache = {};
function ksBuffer(f){
  const key = Math.round(f * 10);
  if (ksCache[key]) return ksCache[key];
  const sr = ac.sampleRate, len = Math.floor(sr * 2.2), N = Math.max(2, Math.round(sr / f));
  const b = ac.createBuffer(1, len, sr), d = b.getChannelData(0);
  for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1;          // impulsion de bruit = le pincement
  for (let i = N; i < len; i++) d[i] = 0.5 * 0.997 * (d[i - N] + (i - N - 1 >= 0 ? d[i - N - 1] : 0));
  return ksCache[key] = b;
}
function playString(midi, vel = 0.7){
  if (!ac) return;
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const s = ac.createBufferSource(); s.buffer = ksBuffer(f);
  const g = ac.createGain(); g.gain.value = Math.max(0.05, vel * parseFloat($('vol').value) * 0.7);
  master.gain.value = 1;
  s.connect(g); g.connect(master); s.start();
}
