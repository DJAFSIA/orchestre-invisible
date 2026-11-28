# Orchestre invisible — Journal technique

Projet : instruments de musique jouables sans contact, avec une simple webcam (piano, batterie, guitare).
Stack : JavaScript, MediaPipe Hands, Canvas 2D, Web Audio API.

---

## Version 1 — Piano

| Concept appris | Où dans le code | Comment l'expliquer à un encadrant |
|---|---|---|
| **Vision par ordinateur / suivi de points** | `Hands` (MediaPipe) | « Un réseau de neurones pré-entraîné renvoie 21 points 3D par main à chaque image. Je n'entraîne pas le modèle, je l'exploite. » |
| **Boucle temps réel** | `loop()` + `onResults()` | « Le traitement s'exécute à chaque image (~30 fois/s). Tout le budget de latence (~33 ms) doit rester dans cette boucle. » |
| **Normalisation par la taille de la main** | `scale = dist(poignet, MCP du majeur)` | « Une vitesse en pixels dépend de la distance à la caméra. Je la divise par la taille de la main pour avoir une grandeur indépendante de la distance. » |
| **Lissage du signal** | `st.v = st.v*0.5 + raw*0.5` | « Filtre exponentiel (moyenne mobile pondérée) pour réduire le bruit du suivi avant de comparer à un seuil. » |
| **Machine à états + hystérésis** | `st.armed`, ré-armement quand `v < 0.4·seuil` | « Un doigt armé déclenche une note, puis doit ralentir avant de pouvoir rejouer. Cela évite les doubles déclenchements. » |
| **Géométrie 2D / hit-test** | `keyAt()` | « Je convertis la position du doigt (repère image, inversé comme un miroir) en indice de touche. » |
| **Calibration** | bouton « Calibrer la table », médiane | « Je prends la médiane de la hauteur des doigts posés sur la table : la médiane résiste aux valeurs aberrantes. » |
| **Synthèse additive** | `playNote()` | « Chaque note = somme de 5 harmoniques avec enveloppe exponentielle, puis filtre passe-bas. La vitesse de frappe règle l'amplitude. » |

## Version 2 — Batterie et guitare (sélecteur d'instrument)

| Concept appris | Où dans le code | Comment l'expliquer à un encadrant |
|---|---|---|
| **Architecture modulaire** | `hit()`, `trigger()`, `drawInstrument()` | « Le détecteur de gestes est commun ; chaque instrument fournit sa géométrie, son dessin et son son. J'ajoute un instrument sans toucher à la détection. » |
| **Hit-test circulaire** | `padAt()` (distance euclidienne) | « Les pads de batterie sont des disques ; le test est `distance < rayon`, en pixels pour tenir compte du rapport 4:3. » |
| **Synthèse soustractive** | `noiseHit()` | « Bruit blanc filtré (passe-haut, passe-bande) : caisse claire, hi-hat, cymbales. » |
| **Sinus à fréquence glissante** | `sweepHit()` | « Grosse caisse et toms : un sinus dont la fréquence chute vite, avec une enveloppe exponentielle. » |
| **Détection de franchissement de ligne** | boucle `for s<6` dans `onResults` | « La guitare ne se joue pas par frappe mais par pincement : il y a pincement quand `(y_précédent − y_corde) × (y − y_corde) < 0`, c'est-à-dire changement de signe. » |
| **Modèle physique : Karplus-Strong** | `ksBuffer()` | « Une corde est simulée par une ligne à retard de N = fs/f échantillons, initialisée avec du bruit, et un filtre moyenneur : `y[n] = 0,5·g·(y[n−N] + y[n−N−1])`. Le filtre amortit les aigus plus vite, comme une vraie corde. » |

---

## Version 3 — Piano : appui calibré par doigt

**Problème constaté en test réel** : la calibration (une seule ligne horizontale = le doigt le plus bas) ne valait que pour un doigt, et la détection par vitesse réagissait mal sur la table (course courte, donc vitesse faible) par rapport à l'air.

**Idée clé** : passer d'une détection par **vitesse absolue** à une détection par **position relative, calibrée pour chaque doigt**.

| Concept appris | Où dans le code | Comment l'expliquer à un encadrant |
|---|---|---|
| **Caractéristique invariante (feature engineering)** | `fingerDepth()`, `handScale()` | « Je ne mesure plus la position du doigt dans l'image, mais sa hauteur par rapport à sa propre articulation, divisée par la largeur de la paume. Si le bras bouge ou si la main s'éloigne, la mesure ne change pas : seule la flexion du doigt compte. » |
| **Calibration 2 points = normalisation min-max** | `finishCalib()`, `pressDetect()` | « Pour chaque doigt, j'enregistre la médiane doigt posé et doigt levé, puis p = (d − levé) / (posé − levé) : 0 = levé, 1 = posé. Chaque doigt a sa propre échelle (le pouce et l'auriculaire bougent moins), et le signe s'adapte à l'angle de la caméra. » |
| **Position plutôt que vitesse** | `pressDetect()` | « Je déclenche quand p dépasse un seuil. Un appui court sur la table et un appui ample en l'air donnent le même p, donc le même comportement. La vitesse ne sert plus qu'au volume. » |
| **Hystérésis** | seuils `hi` / `lo` | « Appui au-dessus de 55 %, relâche sous 25 %. Entre les deux, l'état ne change pas : le bruit ne crée pas de rebonds. » |
| **Filtre One Euro** | `class OneEuro` | « Passe-bas dont la fréquence de coupure augmente avec la vitesse : fort lissage à l'arrêt (anti-tremblement), peu de retard en mouvement (Casiez, Roussel & Vogel, CHI 2012). » |
| **Ligne de base adaptative** | mise à jour de `c.up` | « Quand le doigt est levé et immobile, la référence "levé" suit lentement la posture (constante de temps ~3 s). On peut passer de la table à l'air sans recalibrer. » |
| **Rejet des doigts entraînés** | `sympathetic()` | « Quand on baisse l'annulaire, ses voisins suivent un peu (tendons couplés). Un doigt est ignoré si son voisin vient d'appuyer nettement plus fort. » |
| **Note-on / note-off (modèle MIDI)** | `playNote()` renvoie le gain, `releaseNote()` | « La note commence à l'appui et s'étouffe au relâchement, comme l'étouffoir d'un piano. La pédale désactive l'étouffement. » |
| **Clavier auto-placé** | fin de `finishCalib()` | « La largeur d'une touche est calculée à partir de l'écart moyen entre les bouts de doigts : un doigt ≈ une touche, comme sur un vrai piano. » |
| **Visualiser le signal pour régler** | `drawGauges()` | « Les jauges affichent p pour les 10 doigts avec le seuil : je diagnostique en voyant le signal, pas à l'aveugle. » |
| **Séparer détection et correspondance** | mode « Doigts fixes » | « Chaque doigt joue une note fixe (Do → Sol). Cela permet de tester la détection seule, sans les erreurs de position en x. » |

**Validation (simulation)** : mains synthétiques injectées à la place de MediaPipe. Après calibration, 10 doigts sur 10 sont calibrés ; un appui complet ou à 60 % de la course joue, un appui avec le bras levé de 15 % (jeu en l'air) joue aussi, et le bras qui descend sans plier les doigts ne joue rien.

---

## Version 3.1 — Organisation du projet

| Concept appris | Où | Comment l'expliquer à un encadrant |
|---|---|---|
| **Séparation des responsabilités** | `js/` : son, clavier, détection, dessin, interface | « Chaque fichier a un seul rôle. Je peux changer la synthèse sonore sans toucher à la détection, et inversement. » |
| **Test de bout en bout avec simulation (mock)** | `tests/simulation.py` | « Je remplace MediaPipe par des mains synthétiques dont je contrôle chaque doigt. Le test vérifie la calibration, l'appui sur table, l'appui en l'air et l'absence de fausse note quand le bras bouge. Il tourne sans caméra, donc après chaque modification. » |
| **Gestion de versions (Git)** | historique des commits | « Chaque étape du projet est un commit : on peut revenir en arrière et montrer l'évolution. » |

---

## Limites connues (à citer honnêtement)
- Une seule caméra : le « toucher » est estimé par la flexion du doigt vue en 2D. Avec une caméra pile au-dessus des mains, le signal devient faible.
- Seuil d'appui réglé à la main (55 % par défaut) ; la précision réelle n'est pas encore mesurée (à faire).
- Latence non mesurée.

## Prochaines étapes (feuille de route)
1. **Mesurer** : latence (image → son) et taux de bonnes notes sur 100 essais, par instrument.
2. ~~Fiabiliser : filtre One Euro~~ (fait en v3). Piste suivante : combiner avec la profondeur z de MediaPipe.
3. **Profondeur** : webcam + téléphone en stéréo (calibration de caméras, triangulation).
4. **Apprentissage automatique** : classifieur « frappe / pas frappe » entraîné sur des gestes enregistrés.
5. **Sons réalistes** : échantillons, pédale de sustain par geste, sortie MIDI.
6. **Guitare** : accords et main gauche pour choisir la case.

## Ligne pour le CV
**Orchestre invisible** — Instruments virtuels (piano, batterie, guitare) contrôlés par la vision par ordinateur. JavaScript, MediaPipe, Web Audio API. Suivi de 21 points par main en temps réel, calibration par doigt et filtre One Euro, détection de frappes et de pincements par analyse de vitesse (machine à états), synthèse sonore (additive, soustractive, Karplus-Strong).
*(Ajouter les chiffres de latence et de précision une fois mesurés.)*
