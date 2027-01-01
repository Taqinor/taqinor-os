# Brief commun — inventaire (tour 0) de la campagne L5 « accueil + approbations »

Tu fais un état des lieux EN LECTURE SEULE du code, sur la branche courante (= `origin/main@6376250dd`). Tu n'édites
aucun fichier produit, tu ne lances aucune suite de tests, aucune commande git qui écrit. Tu écris UN fichier, celui
nommé dans ta mission, en français, puis tu rends un message de 15 lignes au plus.

Périmètre de la campagne : `frontend/src/pages/home` (l'accueil, `HomeMenu.jsx`) et `frontend/src/pages/approbations`
(`ApprobationsPage.jsx`), plus les routes serveur et sélecteurs que ces deux écrans appellent.
Carte du dépôt : `docs/CODEMAP.md` §3-§4 (lis la section utile, pas tout). Lectures ciblées (Grep, Read avec plage).

Règles de forme :
- Chaque fait cite `fichier::symbole` (jamais `fichier:ligne`) ; ce qui n'a pas été lu est écrit « non lu ».
- Propriétaire de chaque fichier cité : `python scripts/check_ownership.py --owner-of <fichiers>` (une commande groupée).
- Tableaux plutôt que prose. Pas de recommandation de dessin : des faits, et une liste « défauts vus en lisant »
  (chacun avec fichier::symbole, ce qui est faux, et si un test existant le couvre).
- Coût d'interaction d'un métier = compte séparé des clics/touchers, caractères tapés, chargements de page ou d'appel
  réseau attendus, décisions à prendre à l'œil (chercher dans une liste), pour le chemin le plus court que le code permet.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.
