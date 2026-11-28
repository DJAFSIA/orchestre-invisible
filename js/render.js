// Dessin sur le canvas : vidéo, instruments, doigts, jauges

// ---------- Dessin ----------
function draw(res){
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.translate(W, 0); ctx.scale(-1, 1);
  if (vid.readyState >= 2) ctx.drawImage(vid, 0, 0, W, H);
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, W, H);
  drawInstrument();
  for (const id in last) {
    const t = last[id];
    ctx.beginPath(); ctx.arc(t.x * W, t.y * H, t.fired ? 14 : t.pressed ? 10 : 6, 0, 7);
    ctx.fillStyle = t.pressed ? '#fff' : FCOL[t.f]; ctx.fill();
    ctx.strokeStyle = t.pressed ? FCOL[t.f] : '#fff'; ctx.lineWidth = 2; ctx.stroke();
  }
  if ($('inst').value === 'piano' && $('mode').value === 'calib') drawGauges();
  if (performance.now() > bigUntil) $('big').textContent = '';
}
// jauges : appui p de chaque doigt (0 = levé, 1 = posé), trait blanc = seuil, gris = relâche
function drawGauges(){
  const ids = ['L4', 'L3', 'L2', 'L1', 'L0', 'R0', 'R1', 'R2', 'R3', 'R4'];
  const bw = 12, gap = 5, h = 64, top = 1.2, x0 = W - 22 - ids.length * (bw + gap), y0 = 14;
  const hi = $('pthr').value / 100, lo = Math.max(0.1, hi - 0.3);
  const Y = v => y0 + h * (1 - Math.max(0, Math.min(top, v)) / top);
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x0 - 8, y0 - 8, ids.length * (bw + gap) + 16, h + 28);
  ctx.font = '10px sans-serif';
  ids.forEach((id, i) => {
    const x = x0 + i * (bw + gap) + (i > 4 ? 4 : 0), st = fing[id];
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, y0, bw, h);
    if (cal[id] && st) { ctx.fillStyle = st.down ? '#f5b942' : FCOL[+id[1]]; ctx.fillRect(x, Y(st.p), bw, y0 + h - Y(st.p)); }
    else { ctx.fillStyle = '#888'; ctx.fillText('?', x + 3, y0 + h / 2); }
  });
  ctx.lineWidth = 1;
  [[hi, '#fff'], [lo, '#999']].forEach(([v, c]) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(x0 - 4, Y(v)); ctx.lineTo(x0 + ids.length * (bw + gap) + 4, Y(v)); ctx.stroke(); });
  ctx.fillStyle = '#ccc';
  ctx.fillText('main G', x0, y0 + h + 13); ctx.fillText('main D', x0 + 5 * (bw + gap) + 4, y0 + h + 13);
}
function drawDrums(){
  const now = performance.now();
  PADS.forEach((p, i) => {
    const on = (lit['d' + i] || 0) > now;
    ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r * W, 0, 7);
    ctx.fillStyle = on ? p.c : 'rgba(255,255,255,.18)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = p.c; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(p.n, p.x * W, p.y * H + 4); ctx.textAlign = 'start';
  });
}
function drawGuitar(){
  const g = geom(), now = performance.now();
  const X = g.kx * W, Y = g.ky * H, GW = g.kw * W, GH = g.kh * H;
  ctx.fillStyle = 'rgba(120,70,30,.45)'; ctx.fillRect(X, Y, GW, GH);
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
  for (let f = 0; f <= 12; f++) { ctx.beginPath(); ctx.moveTo(X + GW * f / 12, Y); ctx.lineTo(X + GW * f / 12, Y + GH); ctx.stroke(); }
  for (let s = 0; s < 6; s++) {
    const sy = Y + GH * (s + 0.5) / 6, on = (lit['g' + s] || 0) > now;
    ctx.strokeStyle = on ? '#f5b942' : '#e5e7eb'; ctx.lineWidth = 1 + s * 0.6 + (on ? 2 : 0);
    ctx.beginPath(); ctx.moveTo(X, sy + (on ? Math.sin(now / 15) * 3 : 0)); ctx.lineTo(X + GW, sy); ctx.stroke();
  }
}
function drawInstrument(){
  const i = $('inst').value;
  if (i === 'drums') drawDrums(); else if (i === 'guitar') drawGuitar(); else drawKeys();
}
function drawKeys(){
  const {kx, kw, ky, kh} = geom();
  const now = performance.now();
  const X = kx * W, Y = ky * H, KW = kw * W, KH = kh * H, wk = KW / NW;
  for (let i = 0; i < NW; i++) {
    const on = (lit['w' + i] || 0) > now;
    ctx.fillStyle = on ? 'rgba(245,185,66,.75)' : 'rgba(255,255,255,.28)';
    ctx.fillRect(X + i * wk + 1, Y, wk - 2, KH);
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1;
    ctx.strokeRect(X + i * wk + 1, Y, wk - 2, KH);
    if (i % 7 === 0) { ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.fillText('Do' + (Math.floor(baseMidi() / 12) - 1 + i / 7), X + i * wk + 4, Y + KH - 5); }
  }
  if ($('black').checked) for (let i = 0; i < NW - 1; i++) {
    if (BLACK_AFTER[i % 7] === undefined) continue;
    const on = (lit['b' + i] || 0) > now;
    ctx.fillStyle = on ? 'rgba(245,185,66,.95)' : 'rgba(0,0,0,.8)';
    ctx.fillRect(X + (i + 1) * wk - wk * 0.22, Y, wk * 0.44, KH * 0.6);
  }
}
