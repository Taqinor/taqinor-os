# L5 visites — tour 17 : photo ouverte et boutons désactivés (07/12/2026)

Pile locale privée (`l5vis-*`, écran 127.0.0.1:4061, API 8061), base refaite à neuf, servant `dev-visites-l5-t17@835fe2b1c`. Captures
Playwright 390×844, compte technicien de revue `rv_t1b`, visite de toiture de référence. Aucune tâche cochée par ce tour : ce sont les
deux points relevés par les relecteurs du jugement fait après le tour 16 (5/6 et 6/6).

| Point | Mesuré à l'écran | Verdict |
|---|---|---|
| Photo ouverte : trop de boutons empilés | 6 rangées de boutons au lieu de 9 ; 4 outils sur une ligne (73×58 px, icône au-dessus du nom) ; 5 couleurs sur une ligne (pastilles seules, 57×48 px, nom gardé pour le lecteur d'écran) ; feuille de 638 px, plus de défilement à 844 px | PASS |
| Photo ouverte : « Supprimer » collé à « Fermer » | « Supprimer » en haut à droite du titre, à 520 px au-dessus de « Fermer » ; à l'ouverture le focus est sur la feuille, pas sur « Supprimer » | PASS |
| Boutons désactivés trop proches d'un bouton actif | « Terminer sans qualification », « Annuler le dernier », « Enregistrer l’annotation » : fond gris clair hachuré, aucun bord, texte gris foncé `color(srgb 0.40 0.42 0.50)` sur `rgb(238, 241, 248)` (contraste ≈ 4,8), opacité 1 | PASS |

- Tests : `frontend/src/pages/visites/PhotoAnnotation.test.jsx` (« Supprimer » avant la photo, « Fermer » après, focus d'ouverture ailleurs) — 285 tests du dossier visites verts.
- Non rejoué sur cette version : les parcours hors ligne, un vrai téléphone au soleil, le parcours `frontend/e2e/acceptation/visites-l5.spec.js`.
