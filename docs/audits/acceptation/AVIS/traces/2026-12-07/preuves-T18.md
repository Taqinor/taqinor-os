# L5 visites — tour 18 : relevés restants du jugement du tour 17 (07/12/2026)

Pile locale privée (`l5vis-*`, écran 127.0.0.1:4061, API 8061), base refaite à neuf, servant `dev-visites-l5-t18@9d5e2d774`. Captures
Playwright 390×844, compte technicien de revue `rv_t1b`, visite de toiture de référence. Aucune tâche cochée par ce tour.

| Relevé | Mesuré à l'écran | Verdict |
|---|---|---|
| Ma journée : la visite de 09:00 rangée sous « Ensuite » après celle de 11:00 en cours | Titres de l'écran : « En cours », « Reste à faire aujourd’hui » (plus « Ensuite » quand une visite prévue plus tôt attend) | PASS |
| Ma journée : pas de « En route » en un toucher | Déjà présent : 2 boutons « En route » sur les 2 visites encore prévues (capture `paire1b`) ; il n'apparaît pas sur la visite déjà commencée. Aucun changement de code | PASS |
| Liste de photos : vignettes d'un même emplacement sans repère | Pastilles « 1 » et « 2 » (28 px) sur les deux vignettes de « Vue générale du toit » ; aucune sur un emplacement à une seule photo | PASS |
| Mesures : le bouton du bas contredit l'enregistrement automatique | « Enregistrer les mesures » en bouton secondaire (fond blanc, bord gris) ; phrase « Le bouton du bas est facultatif : il enregistre tout de suite. » | PASS |
| Mesures : « Bon / Moyen / Mauvais » plus étroits | Trois boutons de 106 px, comme les autres choix | PASS |

- Non traité, décision du fondateur : « je ne sais pas » sur une mesure obligatoire d'une visite résidentielle. Le serveur réserve « non relevé + motif » aux sites professionnels (CIQ601, `apps/visites/services.py`) ; l'ouvrir au résidentiel change ce que le bureau d'études reçoit.
- Tests : `MaJourneePage.test.jsx`, `VisiteWizardPage.test.jsx`, `VisiteMesuresForm.test.jsx` — 287 tests du dossier visites verts.
- Non rejoué sur cette version : un jugement par relecteurs neufs, les parcours hors ligne, un vrai téléphone au soleil, le parcours e2e des visites.
