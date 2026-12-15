# Lot 23 — lane atelier-react : tâche non faite

## ACAL866 (a) — « Voir le devis » ouvre la fiche du devis : IMPOSSIBLE dans le périmètre

Aucune route de fiche de devis n'existe dans le routeur du front :

- `frontend/src/features/ventes/module.config.jsx` ne déclare que `/ventes/devis` (liste), `/ventes/devis/action-requise`,
  `/ventes/devis/nouveau` ; `frontend/src/router/index.jsx` ajoute `/ventes/devis/:id/3d` et `/ventes/devis/:id/design`
  (l'atelier en mode devis, sans prix ni PDF) ; tout autre chemin tombe sur la page « introuvable » (`path: '*'`).
- L'écran qui affiche CE devis (lignes, total, PDF) est la liste `/ventes/devis?devis=<id>` (`DevisList.jsx` : ligne
  surlignée, amenée dans la vue, relue par identifiant si hors page). C'est le lien déjà porté par `CarteDevisCree.jsx`
  (inchangé).
- Hors périmètre aussi : `atelier/coque/AtelierCoque.jsx` ligne 29 pointe vers `/ventes/devis/${devisId}`, chemin qui n'a pas
  de route (page « introuvable ») ; à corriger avec la fiche.

Plus petit changement qui débloque : créer l'écran fiche de devis et sa route `/ventes/devis/:id` dans
`frontend/src/features/ventes/module.config.jsx` (hors de `features/calepinage/**`), puis changer le `to` de « Voir le
devis » dans `CarteDevisCree.jsx` (une ligne) et celui de `AtelierCoque.jsx`.

## ACAL1504 (reprise) — à faire côté script de pose (lane de l'outil de toit, `apps/web/**`)

État non couvert côté écran : lead SANS facture, aucune carte choisie, 0 module tient. Dans cet état
`apps/web/src/scripts/roofPro11/optimizer.ts::syncNeedControl` (lignes 650-659, branche `!active`) n'écrit que « Indiquez votre
facture pour dimensionner… » alors que `data-tiennent` vaut 0 : la cause n'est mesurée (`motifPanActif`, ligne 622) que si
`ctx.neededPanels > 0`, et la mémoire des motifs (`noterMotifPanVide`) est alimentée au même endroit. Aucune autre donnée servie à
l'écran ne la porte dans cet état (lu : la note, `data-tiennent`, `data-le-plus` ; la mémoire des motifs n'est notée que besoin > 0).

Côté écran, dans cet état, la carte « Le plus de panneaux » ne dit plus « … avec les réglages actuels » : elle dit « Aucun panneau
ne tient sur ce toit. La cause s’affiche dès que vous choisissez cette carte. ».

Correction à faire dans le script : mesurer et écrire la cause (`Aucun module : <cause>`) dans la note du besoin dès que
0 module tient, avec ou sans facture (donc aussi dans la branche `!active`), pour que l'écran la lise sans choix préalable.

Mot technique vu à l'écran : « anneau » (« aucun anneau posable — … ») vient de `motifPanVide.ts` lignes 90 et 98 (message de la
cause, repris tel quel par la carte, par la pastille de `statutPanVide.ts` et par la note du besoin). À remplacer côté script par
un mot de l'écran (« aucune surface posable »). Non corrigé ici : le texte est servi par `apps/web/**`, et un remplacement côté
React doublerait la définition de la phrase.
