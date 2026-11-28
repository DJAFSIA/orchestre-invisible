# 🎹🥁🎸 Orchestre invisible

Jouer du piano, de la batterie ou de la guitare **dans le vide ou sur une table**, avec une simple webcam.
La caméra suit tes doigts en temps réel ; chaque appui déclenche une note.

## Comment ça marche

```
Webcam ──► MediaPipe Hands ──► caractéristiques ──► détection ──► note ──► Web Audio
 (30 i/s)   21 points / main    flexion du doigt     appui calibré   touche     synthèse
                                (invariante)         + hystérésis    / pad
```

- **Vision** : MediaPipe Hands (réseau de neurones pré-entraîné) donne 21 points par main.
- **Caractéristique invariante** : hauteur du bout du doigt par rapport à son articulation, en largeurs de paume. Elle ne dépend ni du bras ni de la distance à la caméra.
- **Calibration par doigt** (posé / levé) et **filtre One Euro** : même comportement sur la table et en l'air.
- **Son** : synthèse additive (piano), soustractive (batterie), Karplus-Strong (guitare).

Les détails de chaque concept et la façon de les expliquer sont dans le [journal technique](JOURNAL-TECHNIQUE.md).

## Lancer

La caméra exige `https` ou `localhost` :

```bash
python -m http.server 8000
# puis ouvrir http://localhost:8000 dans Chrome
```

Clique « Démarrer la caméra », puis « Calibrer » et suis les consignes à l'écran.

## Structure

| Fichier | Rôle |
|---|---|
| `index.html`, `css/style.css` | Interface |
| `js/core.js` | Constantes partagées |
| `js/sound.js` | Synthèse sonore des 3 instruments |
| `js/keyboard.js` | Géométrie du clavier (position → touche) |
| `js/detection.js` | Filtre One Euro, appui calibré, calibration, boucle par image |
| `js/render.js` | Dessin (vidéo, instruments, doigts, jauges) |
| `js/app.js` | Démarrage, boutons, panneau pédagogique |
| `tests/simulation.py` | Test de bout en bout avec des mains synthétiques (sans caméra) |

## Tester sans caméra

```bash
pip install playwright && playwright install chromium
python tests/simulation.py
```

## Feuille de route

- [x] Piano, batterie, guitare dans une seule interface
- [x] Appui calibré par doigt, filtre One Euro
- [ ] Mesurer la latence et la précision sur 100 essais
- [ ] Profondeur : webcam + téléphone en stéréo
- [ ] Classifieur « appui / pas appui » entraîné sur des gestes enregistrés (Python, scikit-learn)
- [ ] Sons échantillonnés, sortie MIDI

## Licence

MIT
