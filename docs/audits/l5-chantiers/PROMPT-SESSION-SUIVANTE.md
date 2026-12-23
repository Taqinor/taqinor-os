# Chantiers L5 — prompt de la session suivante (lot 3), écrit le 22/12/2026

go L5 — module Chantiers, lot 3. Les lots 1 et 2 sont sur `main` (lot 2 : PR #1719). Ne refais ni la recherche, ni
l'inventaire, ni les données : ferme les écarts de fidélité.

Lis dans cet ordre : `docs/audits/l5-chantiers/ETAT.md` (sections « Lot 2 », « Ce qui reste après le lot 2 »,
« Leçons du lot 2 »), puis `docs/audits/l5-chantiers/lot2/verdicts-2/` (un fichier par écran, écarts mesurés),
`lot2/BRIEF-LOT2.md` (règles des lanes), `lot2/BRIEF-REJEU-LOT2.md` et `lot2/BRIEF-RELECTEUR-LOT2.md`.

Avant tout code : `git fetch`, dernier commit de `main`, PR ouvertes et claims sur les Chantiers, le lot 2 est-il
déployé (le déploiement est le geste de Reda). Pile de revue : `bash C:/dev/taqinor-pile-chl5/batir.sh origin/main`,
puis re-semer la base à neuf (ACHT1434).

Ordre du travail :
1. Rejouer P4 (technicien, 390×844) en entier par un relecteur neuf ; fermer R5-3.
2. Fidélité, un écran par lane, « Ma journée » d'abord, puis Réception, Planning, Matériel, Chantiers, et les autres ;
   après chaque pli, rebâtir la pile et faire rejuger l'écran par un relecteur neuf. Cocher ACHT1341, 1342, 1400 à 1408
   seulement à FIDÈLE.
3. Les restes listés au point 5 de « Ce qui reste après le lot 2 », écrits en tâches v3 avant d'être construits.
4. Avant la fusion : rejeu P1 à P7 par un relecteur neuf, enregistrement d'acceptation écrit par l'orchestrateur.

Ne pas défaire : D-CHL5-18, 19, 20 (Reda, 19/12) ; le gel K10 et `test_regime.py` ne se modifient pas ; GATED
(ACHT1428, ACHT1900 à 1908) et D-CHL5-6 à 14, 21 à 25 attendent Reda. Une seule fusion à la fin, par la file. Aucun
déploiement. Rapport en langage simple.
