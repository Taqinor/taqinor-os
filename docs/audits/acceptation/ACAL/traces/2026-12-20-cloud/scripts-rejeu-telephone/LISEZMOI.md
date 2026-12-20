# Scripts de rejeu du relecteur B (lot 62)

Scripts Node (Playwright) qui ont joué les groupes G4 et G5 de `../documents.md` sous Chromium (profil iPhone 13).
Ils servent à rejouer les clauses WebKit iPhone 13 sur un poste où WebKit est installé (ACAL1313, 1314, 1839, 1807, 1809,
1810, 1906, 521) : lancer depuis `frontend/` avec `node <chemin>/releve.mjs` etc., après avoir remplacé `chromium` par `webkit`
(voir `lib.mjs`). La pile visée est l'adresse lue dans `lib.mjs` ; comptes de démonstration de `seed_demo`. Données inventées
seulement : jamais la production ni une copie anonymisée.
