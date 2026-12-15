# L5 visites — tour 16 : mesures et boutons désactivés (06/12/2026)

Pile locale privée (`l5vis-*`, écran 127.0.0.1:4061, API 8061), base refaite à neuf, servant `dev-visites-l5-t16@f4e8d9d26`. Captures
Playwright 390×844, compte technicien de revue `rv_t1b`, visite de toiture de référence. Aucune tâche cochée par ce tour : ce sont les
deux points relevés par les deux relecteurs du jugement fait après le tour 15 (5/6 et 5/6, mesures « moins bien » chez les deux).

| Point | Mesuré à l'écran | Verdict |
|---|---|---|
| Mesures : listes à dérouler | 0 liste dans les mesures de toiture ; « Orientation du pan » = 8 boutons de 106×48 px, « Type de couverture » = 6 boutons de 106×48 px ; aucun débordement horizontal | PASS |
| Mesures : unité loin du champ | « m » et « ° » dans le même cadre que le champ, à droite | PASS |
| Mesures : bouton d'enregistrement pris pour obligatoire | Phrase « Chaque réponse s’enregistre quand vous quittez le champ. » sous le titre du bloc | PASS |
| Boutons désactivés peu lisibles | « Terminer sans qualification » et « Annuler le dernier » : opacité 1, fond gris `color(srgb 0.80 0.81 0.86)`, texte `rgb(12, 19, 53)`, bord plein | PASS |

- Tests : `frontend/src/pages/visites/VisiteMesuresForm.test.jsx` (boutons à la place des listes, codes serveur du type de couverture envoyés, phrase d'enregistrement) — 284 tests du dossier visites verts. Parcours `frontend/e2e/acceptation/visites-l5.spec.js` aligné sur les boutons, non rejoué.
- Non fait : un exemple de valeur dans les champs vides (aucune borne n'est servie pour ces mesures ; un exemple inventé se lirait comme une valeur saisie).
- Non rejoué sur cette version : les parcours hors ligne, un vrai téléphone au soleil.
