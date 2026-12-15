# ACAL584 - trace joueur (pile 1)

Clause jouée (ÉCRAN) : rendu de l'alignement des rangées (Centre / Droite / Justifié / Gauche) sous Personnaliser la disposition, étape Panneaux, mode expert.
Montage : toit 12,857 x 8 m, 9 modules contigus de 1,303 m (largeur réelle du module du dossier : un premier essai à 1,134 m a donné la note « 9 modules (11,73 m) ne tiennent pas dans la place libre de 10,30 m » : le module du dossier fait 1,303 m, pas 1,13 m) dans un tronçon libre de 11,857 m (retrait latéral 0,5 m) : jeu restant 0,13 m. Calepinage créé via l'API (pose libre).

Gestes : Panneaux > Déplacer les panneaux > liste « Alignement des rangées » : Centre, Droite, Justifié, Gauche ; après chacun « Enregistrer le calepinage » puis relecture des cx par l'API (mesure).

Vu (mesures ACAL584-mesures.json) :
- Liste : Gauche (pavage d'origine) / Centre / Droite / Justifié (jeux égaux), sous « Priorité de pose » (capture ACAL584-centre.png).
- Départ cx -5,277 .. 5,147 (pas 1,303). Centre : -5,2120 .. 5,2120 : décalage +0,065 de chaque côté (0,065 / 0,065). Droite : -5,1470 .. 5,2770 (+0,130, collé au bout). Justifié : -5,2770 .. 5,2770, pas 1,3192 (jeux égaux, bords collés). Gauche : retour exact à -5,277 .. 5,147. Compte 9 à chaque fois ; note « Rangées alignées (Centre) — 9 modules, compte inchangé. Ctrl+Z restaure. » ; Gauche : « Pavage d'origine reposé ... ».
- Captures ACAL584-centre.png et ACAL584-justifie.png : rangée de 9 modules centrée / étirée jusqu'aux deux bouts, vue à l'écran cohérente avec les cx.
- Cas hors tronçon (premier essai) : note claire « rien n'a bougé ... ne tiennent pas dans la place libre ».
À vérifier : en-tête « 153 panneaux · 110,07 kWc » alors que 9 modules posés (même écart qu'en ACAL891/579 : probable artefact de ma pose libre écrite par API). Ctrl+Z non rejoué ici.

Avis : TENU (rendu et positions conformes à 1 cm).
Spec : scripts/zze1-ACAL584.spec.js
