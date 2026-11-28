// Géométrie du clavier : position du doigt → touche

// ---------- Géométrie du clavier (coordonnées normalisées 0..1, vue miroir) ----------
const geom = () => ({
  kx: $('kx').value / 100, kw: $('kw').value / 100,
  ky: $('ky').value / 100, kh: $('kh').value / 100
});
const baseMidi = () => parseInt($('oct').value, 10);
const whiteMidi = i => baseMidi() + Math.floor(i / 7) * 12 + WHITE[i % 7];
const blackMidi = i => baseMidi() + Math.floor(i / 7) * 12 + BLACK_AFTER[i % 7];

// Retourne {id, midi} ou null. x,y en vue affichée (miroir), normalisés.
function keyAt(x, y, mode){
  const {kx, kw, ky, kh} = geom();
  if (x < kx || x > kx + kw) return null;
  if (mode === 'tap' && (y < ky - kh * 0.3 || y > ky + kh * 1.3)) return null;
  const wk = kw / NW;
  const pos = (x - kx) / wk;
  const wi = Math.min(NW - 1, Math.floor(pos));
  if ($('black').checked) {
    const upper = mode === 'calib' || y < ky + kh * 0.6;
    if (upper) {
      // frontière entre blanche wi et wi+1 ; la noire existe si BLACK_AFTER[wi%7]
      const near = Math.round(pos);                 // frontière la plus proche
      const left = near - 1;
      if (left >= 0 && left < NW - 1 && BLACK_AFTER[left % 7] !== undefined && Math.abs(pos - near) < 0.22)
        return {id: 'b' + left, midi: blackMidi(left)};
    }
  }
  return {id: 'w' + wi, midi: whiteMidi(wi)};
}
