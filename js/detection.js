// Détection : état des doigts, filtre One Euro, appui calibré, calibration, boucle par image

// ---------- État ----------
const lit = {};                 // id de touche -> fin de l'allumage (ms)
let running = false, hands = null, calib = null, bigUntil = 0, msgUntil = 0;
const fing = {};                // état par doigt, clé = côté + n° (ex. « R1 » = index droit)
const cal = {};                 // calibration par doigt : {up, down}
const calWrist = {};            // position x de chaque main pendant la calibration
const FN = ['pouce', 'index', 'majeur', 'annulaire', 'auriculaire'];
const FCOL = ['#f87171', '#fbbf24', '#a3e635', '#38bdf8', '#c084fc'];
const MCP = [2, 5, 9, 13, 17];  // articulation de base de chaque doigt (pouce → auriculaire)
const FIXED = {L: [7, 5, 4, 2, 0], R: [12, 14, 16, 17, 19]}; // « doigts fixes » : demi-tons au-dessus du Do de base
const setStatus = s => $('status').textContent = s;
const notify = s => { setStatus(s); msgUntil = performance.now() + 4000; };
const setGuide = s => { $('guide').textContent = s; $('guide').style.display = s ? 'flex' : 'none'; };
const flash = name => { $('big').textContent = name; bigUntil = performance.now() + 350; };
const med = a => { const s = [...a].sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
const fname = id => FN[+id[1]] + (id[0] === 'L' ? ' G' : ' D');

function guitarAt(x, y){
  const g = geom();
  if (x < g.kx || x > g.kx + g.kw || y < g.ky || y > g.ky + g.kh) return null;
  const s = Math.min(5, Math.floor((y - g.ky) / g.kh * 6));
  const fret = Math.min(11, Math.floor((x - g.kx) / g.kw * 12));
  const m = GUITAR[s] + fret;
  return {id: 'g' + s, midi: m, str: true, label: NAMES[m % 12]};
}
function hit(x, y, mode){
  const inst = $('inst').value;
  if (inst === 'drums') return padAt(x, y);
  if (inst === 'guitar') return null;      // la guitare utilise le franchissement de corde
  return keyAt(x, y, mode);
}
function trigger(k, vel){
  let g = null;
  if (k.drum) playDrum(k.drum, vel);
  else if (k.str) playString(k.midi, vel);
  else g = playNote(k.midi, vel);
  lit[k.id] = performance.now() + 250;
  flash(k.label || NAMES[k.midi % 12]);
  return g;
}

// ---------- Filtre One Euro (Casiez, Roussel & Vogel, CHI 2012) ----------
// Passe-bas dont la fréquence de coupure monte avec la vitesse :
// fort lissage à l'arrêt (anti-tremblement), peu de retard en mouvement.
class OneEuro {
  constructor(minCut, beta, dCut = 1){ this.minCut = minCut; this.beta = beta; this.dCut = dCut; this.x = null; this.dx = 0; this.t = 0; }
  static alpha(cut, dt){ const r = 2 * Math.PI * cut * dt; return r / (r + 1); }
  filter(v, t){
    if (this.x === null) { this.x = v; this.dx = 0; this.t = t; return v; }
    const dt = Math.max(1e-3, (t - this.t) / 1000); this.t = t;
    this.dx += OneEuro.alpha(this.dCut, dt) * ((v - this.x) / dt - this.dx);
    this.x += OneEuro.alpha(this.minCut + this.beta * Math.abs(this.dx), dt) * (v - this.x);
    return this.x;
  }
}

// ---------- Caractéristiques de la main ----------
const px = (a, b) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);
// échelle = largeur de la paume (index → auriculaire), stable même si les doigts pointent vers la caméra
const handScale = lm => Math.max(px(lm[5], lm[17]), 0.6 * px(lm[0], lm[9]), 1);
// hauteur du bout du doigt par rapport à sa propre articulation, en largeurs de paume :
// ne dépend ni de la position du bras ni de la distance à la caméra
const fingerDepth = (lm, f, S) => (lm[TIPS[f]].y - lm[MCP[f]].y) * H / S;
function sides(lms, hd){
  const wx = lms.map(lm => 1 - lm[9].x);
  if (lms.length === 2) return wx[0] < wx[1] ? ['L', 'R'] : ['R', 'L'];
  if (lms.length === 1 && calWrist.L != null && calWrist.R != null)
    return [Math.abs(wx[0] - calWrist.L) < Math.abs(wx[0] - calWrist.R) ? 'L' : 'R'];
  // MediaPipe suppose une image miroir ; la nôtre ne l'est pas → étiquette inversée
  return lms.map((_, i) => (hd[i] && hd[i].label === 'Left') ? 'R' : 'L');
}

// ---------- Détection d'appui calibrée (piano) ----------
function keyIdOf(m){
  const r = m - baseMidi(), o = Math.floor(r / 12), s = ((r % 12) + 12) % 12, wi = WHITE.indexOf(s);
  if (wi >= 0) return 'w' + (o * 7 + wi);
  for (const k in BLACK_AFTER) if (BLACK_AFTER[k] === s) return 'b' + (o * 7 + +k);
}
function noteFor(side, f, x){
  if ($('map').value === 'fixed') { const m = baseMidi() + FIXED[side][f]; return {id: keyIdOf(m), midi: m}; }
  return keyAt(x, 0, 'calib');
}
// doigt entraîné par son voisin (tendons couplés) : le voisin vient d'appuyer nettement plus fort
function sympathetic(side, f, p, now){
  if (f === 0) return false;
  for (const n of [f - 1, f + 1]) {
    const o = fing[side + n];
    if (n >= 1 && n <= 4 && o && o.down && o.p > p + 0.25 && now - o.trigT < 150) return true;
  }
  return false;
}
function release(st){
  st.down = false;
  if (st.g && !$('pedal').checked) releaseNote(st.g);
  st.g = null; st.key = null;
}
function pressDetect(st, id, side, f, x, d, dt, now, hi, lo){
  const c = cal[id];
  if (!c) return false;
  const p = (d - c.up) / (c.down - c.up);   // normalisation min-max : 0 = levé, 1 = posé
  const pv = (p - st.p) / dt;                // vitesse d'appui → volume
  st.p = p;
  if (st.down && st.key) lit[st.key] = now + 80;
  if (!st.down) {
    // ligne de base adaptative : la position « levé » suit lentement la posture (~3 s)
    if (p < 0.45 && Math.abs(pv) < 1.5) {
      const nu = c.up + (d - c.up) * Math.min(1, dt / 3);
      if (Math.abs(c.down - nu) >= 0.08) c.up = nu;
    }
    if (p > hi && now - st.trigT > 70) {
      st.down = true; st.trigT = now;
      if ($('anti').checked && sympathetic(side, f, p, now)) return false;
      const k = noteFor(side, f, x);
      if (k) { st.g = trigger(k, Math.min(1, 0.35 + Math.max(0, pv) / 25)); st.key = k.id; return true; }
    }
  } else if (p < lo) release(st);    // hystérésis : relâche sous un seuil plus bas
  return false;
}

// ---------- Calibration en 2 étapes (doigts posés, puis levés) ----------
const STEPS = [
  "Étape 1/2 : pose les 5 doigts de chaque main\n(sur la table, ou baissés si tu joues en l'air)",
  'Étape 2/2 : lève tous les doigts, paume immobile'
];
function collectFrame(lms, sd){
  const xs = [];
  lms.forEach((lm, h) => {
    const t = [8, 12, 16, 20].map(i => 1 - lm[i].x);
    calib.sp.push((Math.abs(t[1] - t[0]) + Math.abs(t[2] - t[1]) + Math.abs(t[3] - t[2])) / 3);
    TIPS.forEach(i => { xs.push(1 - lm[i].x); calib.ty.push(lm[i].y); });
    (calib.cx[sd[h]] ||= []).push(1 - lm[9].x);
  });
  calib.mn.push(Math.min(...xs)); calib.mx.push(Math.max(...xs));
}
function calibTick(now, n){
  const t = (now - calib.t0) / 1000;
  if (calib.phase === 'prep') {
    setGuide(STEPS[calib.step] + '\nPrépare-toi… ' + Math.ceil(1.5 - t));
    if (t >= 1.5) { calib.phase = 'rec'; calib.t0 = now; }
  } else {
    setGuide(STEPS[calib.step] + '\nNe bouge plus… ' + Math.ceil(2 - t));
    if (t >= 2) { calib.step++; calib.phase = 'prep'; calib.t0 = now; if (calib.step === STEPS.length) return finishCalib(); }
  }
  setStatus(n ? n + ' main(s) vue(s)' : '⚠ Mains non visibles');
}
function finishCalib(){
  const [D, U] = calib.data, bad = [];
  for (const id in D) {
    if (!U[id] || D[id].length < 8 || U[id].length < 8) { bad.push(id); continue; }
    const down = med(D[id]), up = med(U[id]);
    if (Math.abs(down - up) < 0.06) { bad.push(id); continue; }   // amplitude trop faible : doigt mal vu
    cal[id] = {down, up};
  }
  for (const s in calib.cx) calWrist[s] = med(calib.cx[s]);
  // clavier auto-placé : une touche ≈ l'écart entre deux bouts de doigts
  if (calib.sp.length > 8) {
    const sp = med(calib.sp), mn = med(calib.mn), mx = med(calib.mx), ty = med(calib.ty);
    const kw = Math.min(1, Math.max(0.3, NW * sp * 1.1, mx - mn + 2 * sp));
    const kx = Math.min(1 - kw, Math.max(0, (mn + mx) / 2 - kw / 2));
    const kh = $('kh').value / 100;
    $('kw').value = Math.round(kw * 100); $('kx').value = Math.round(kx * 100);
    $('ky').value = Math.round(Math.min(0.9, Math.max(0, ty - kh / 2)) * 100);
  }
  const ok = Object.keys(cal).length;
  calib = null; setGuide('');
  for (const id in fing) { fing[id].down = false; fing[id].p = 0; }
  notify(ok ? 'Calibré : ' + ok + ' doigt(s)' + (bad.length ? ' — mal vus : ' + bad.map(fname).join(', ') : ' ✔')
            : 'Calibration ratée : mains bien visibles, recommence');
}

// ---------- Traitement d'une frame ----------
let last = {};
function onResults(res){
  const now = performance.now();
  last = {};
  const inst = $('inst').value, thr = parseFloat($('sens').value);
  const calibrated = inst === 'piano' && $('mode').value === 'calib';
  const hi = $('pthr').value / 100, lo = Math.max(0.1, hi - 0.3);
  const lms = res.multiHandLandmarks || [], hd = res.multiHandedness || [];
  const sd = sides(lms, hd), seen = {};
  if (calib && calib.phase === 'rec' && calib.step === 0 && lms.length) collectFrame(lms, sd);
  lms.forEach((lm, h) => {
    const side = sd[h], S = handScale(lm);
    TIPS.forEach((ti, f) => {
      const id = side + f, tip = lm[ti];
      seen[id] = true;
      const st = fing[id] || (fing[id] = {ed: new OneEuro(1.2, 6), ex: new OneEuro(1, 10), y: tip.y, t: now, v: 0, p: 0, armed: true, trigT: 0, down: false, g: null, key: null});
      if (st.lost) { st.y = tip.y; st.v = 0; st.lost = false; }
      const dt = Math.max(0.008, (now - st.t) / 1000);
      const x = st.ex.filter(1 - tip.x, now), y = tip.y;       // x en vue miroir, lissé
      const d = st.ed.filter(fingerDepth(lm, f, S), now);       // profondeur relative, lissée
      const raw = ((y - st.y) * H / S) / dt;                     // vitesse verticale (batterie, mode vitesse)
      st.v = st.v * 0.5 + raw * 0.5;
      const prevY = st.y; st.y = y; st.t = now;
      let fired = false;

      if (calib) { if (calib.phase === 'rec') (calib.data[calib.step][id] ||= []).push(d); }
      else if (calibrated) fired = pressDetect(st, id, side, f, x, d, dt, now, hi, lo);
      else if (inst === 'guitar') {
        // pincement = le doigt franchit la ligne d'une corde (changement de signe de y - y_corde)
        const g = geom();
        if (x >= g.kx && x <= g.kx + g.kw && now - (st.pluckT || 0) > 80) {
          for (let s = 0; s < 6; s++) {
            const sy = g.ky + g.kh * (s + 0.5) / 6;
            if ((prevY - sy) * (y - sy) < 0 && Math.abs(st.v) > thr * 0.35) {
              const fret = Math.min(11, Math.floor((x - g.kx) / g.kw * 12));
              const m = GUITAR[s] + fret;
              trigger({id: 'g' + s, midi: m, str: true, label: NAMES[m % 12]}, Math.min(1, 0.4 + Math.abs(st.v) / (thr * 3)));
              st.pluckT = now; fired = true; break;
            }
          }
        }
      } else {
        if (st.armed && st.v > thr) {
          const k = hit(x, y, 'tap');
          if (k) { trigger(k, Math.min(1, 0.35 + st.v / (thr * 3))); fired = true; }
          st.armed = false; st.trigT = now;
        } else if (!st.armed && st.v < thr * 0.4 && now - st.trigT > 110) st.armed = true;
      }
      last[id] = {x, y, f, fired, pressed: calibrated && st.down};
    });
  });
  // doigts disparus : on relâche la note et on réinitialise les filtres
  for (const id in fing) if (!seen[id] && !fing[id].lost) {
    const st = fing[id]; if (st.down) release(st);
    st.ed.x = st.ex.x = null; st.armed = true; st.lost = true;
  }
  if (calib) calibTick(now, lms.length);
  else if (now < msgUntil) {}
  else if (calibrated && !Object.keys(cal).length) setStatus('Clique « Calibrer » pour régler chaque doigt');
  else setStatus(lms.length ? lms.length + ' main(s) détectée(s)' : 'Aucune main détectée');
  draw();
}
