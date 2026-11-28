// Interface : souris, démarrage caméra, calibration, panneau pédagogique

// ---------- Souris (test du son) ----------
cv.addEventListener('pointerdown', e => {
  initAudio();
  const r = cv.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  const inst = $('inst').value;
  const k = inst === 'guitar' ? guitarAt(x, y) : hit(x, y, 'mouse');
  if (k) trigger(k, 0.8);
  if (!running) draw();
});
['kx','kw','ky','kh','black','oct','inst'].forEach(id => $(id).addEventListener('input', () => { if (!running) draw(); }));

// ---------- Démarrage ----------
$('start').addEventListener('click', async () => {
  initAudio();
  if (running) return;
  $('start').disabled = true;
  setStatus('Ouverture de la caméra…');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video: {width: 640, height: 480, frameRate: 30}, audio: false});
    vid.srcObject = stream; await vid.play();
  } catch (err) {
    setStatus('Caméra refusée ou introuvable : ' + err.message);
    $('start').disabled = false; return;
  }
  if (typeof Hands === 'undefined') { setStatus('MediaPipe non chargé (Internet ?). Recharge la page.'); $('start').disabled = false; return; }
  setStatus('Chargement du modèle de mains…');
  hands = new Hands({locateFile: f => 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/' + f});
  hands.setOptions({maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: 0.6, minTrackingConfidence: 0.5});
  hands.onResults(onResults);
  running = true; $('calib').disabled = false; $('start').textContent = 'Caméra active';
  const loop = async () => {
    if (vid.readyState >= 2) { try { await hands.send({image: vid}); } catch (e) { console.error(e); } }
    requestAnimationFrame(loop);
  };
  loop();
});

$('calib').addEventListener('click', () => {
  if (!running) return;
  $('inst').value = 'piano'; $('mode').value = 'calib'; updateUI();
  for (const k in cal) delete cal[k];
  for (const k in fing) { if (fing[k].down) release(fing[k]); }
  calib = {step: 0, phase: 'prep', t0: performance.now(), data: [{}, {}], sp: [], ty: [], mn: [], mx: [], cx: {}};
});

const LEARN = {
  piano: ["Caractéristique invariante : hauteur du bout du doigt par rapport à son articulation, en largeurs de paume (ne dépend ni du bras ni de la distance).", "Calibration 2 points par doigt (posé / levé) = normalisation min-max : 0 = levé, 1 = posé.", "Seuil + hystérésis, filtre One Euro (lissage adaptatif), ligne de base qui suit la posture.", "Note-on / note-off comme en MIDI : la note tient tant que le doigt appuie ; synthèse additive."],
  drums: ["Zones circulaires : distance euclidienne en pixels.", "Même détecteur de frappe, un son différent par pad.", "Synthèse soustractive : bruit blanc filtré (caisse claire, cymbales) + sinus glissant (grosse caisse, toms)."],
  guitar: ["Franchissement de ligne : changement de signe de (y − y_corde) = pincement.", "Position x → case = demi-ton (12 cases par corde).", "Karplus-Strong : bruit + ligne à retard + filtre moyenneur = corde qui vibre (modèle physique)."]
};
const showLearn = () => {
  $('learnTxt').innerHTML = '<ul style="margin:0 0 0 18px;padding:0">' + LEARN[$('inst').value].map(t => '<li>' + t + '</li>').join('') +
    '</ul><p class="tip">Commun : MediaPipe (réseau de neurones, 21 points par main) puis boucle temps réel à 30 images/s.</p>';
};
function updateUI(){
  const piano = $('inst').value === 'piano';
  ['mode', 'map', 'calib'].forEach(id => $(id).style.display = piano ? '' : 'none');
  showLearn();
}
$('inst').addEventListener('change', updateUI);
updateUI();
draw();
