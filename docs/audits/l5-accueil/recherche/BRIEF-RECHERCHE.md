# Brief commun — lanes de recherche (tours 1 et suivants), campagne L5 « accueil + approbations »

## Contexte (neutre)
Un logiciel de gestion (ERP) pour une petite entreprise d'installation solaire au Maroc : moins de dix personnes
(un directeur, des commerciaux, des techniciens, le bureau), dessus toute la journée, en français, sur ordinateur et
sur téléphone. Deux écrans sont étudiés : (1) l'écran sur lequel on arrive en ouvrant l'outil ; (2) l'écran unique où
un responsable accepte ou refuse ce qui attend sa décision (demandes d'achat, documents, étapes de circuit, demandes
libres). Ta mission tient en UNE sous-question, donnée dans ton appel. Tu ne proposes pas de dessin : tu rapportes ce
que les sources disent.

## Outils et budget
- `WebSearch` : le nombre maximum de recherches est écrit dans ta mission ; il est DUR (le plafond est partagé entre
  toutes les lanes). Préfère `WebFetch` sur une adresse directe (documentation officielle, fil de forum) : non plafonné.
- Les pages se lisent avec `WebFetch` SEULEMENT. Jamais `curl`, jamais un navigateur, jamais Bash pour le réseau,
  jamais un miroir, un cache ou une archive pour contourner un refus. Un site qui refuse la lecture automatique est
  NOMMÉ dans la section « Sources qui ont refusé » (adresse, message reçu), puis on passe à une autre source.
- Au plus 70 appels d'outils au total. Aucune commande git. Tu ne lis rien du dépôt hors ce brief.

## Ce qu'est un point
Un tableau, une ligne par point : `id` (R<n>-<nn>, n = numéro de ta lane) · `type` (E = éditeur, documentation
officielle ; U = voix d'utilisateur ; T = tiers : étude, article de recherche, cabinet ; P = site d'avis à classement
payant ou avis incités, à pondérer bas) · l'affirmation en une phrase · citation mot pour mot (25 mots au plus, langue
d'origine) · adresse · date de la page (ou « non datée ») · « page lue » ou « extrait seul » · pour une voix U :
pseudonyme de l'auteur, langue, fil.
- « page lue » = tu as ouvert la page avec WebFetch et la citation en vient. Un résultat de recherche non ouvert est
  « extrait seul » et ne fonde rien : ouvre la page, ou laisse-le marqué.
- Date de lecture : 01/01/2027. Un chiffre n'est rendu que s'il figure dans la page lue, avec ce qu'il mesure, sur qui.
- Rien d'inventé : pas de citation reconstituée, pas d'adresse devinée. Un doute = écrit comme doute.

## Voix d'utilisateurs
Une demande est une solution proposée : réécris-la en PROBLÈME derrière la demande. Regroupe par thème et compte les
AUTEURS DISTINCTS et les fils par thème, avec langues, types de sources, période. Moins de 3 auteurs = « anecdote ».
Cherche aussi les contournements, les raisons de départ, et ce dont personne ne se plaint.

## Fin de fichier (obligatoire)
1. « Ce que font les meilleurs » ou « Ce que disent les sources » : 8 à 15 constats, chacun avec ses ids de points.
2. Pour chaque produit étudié en profondeur : « à garder » et « à éviter », avec le problème que chaque fonction résout.
3. Contre-argument : ce qui contredit le constat dominant, ou « aucun trouvé » avec les requêtes essayées.
4. Zones minces : ce que tu n'as pas pu établir, et la requête ou la source qui l'établirait.
5. Sources qui ont refusé.
6. Compte : recherches faites / budget, pages lues, points par type E/U/T/P, langues.

## Message final
10 lignes au plus : le fichier écrit, les comptes, les trois constats les plus solides, les zones minces.

Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

---
# Tour 2 (01/01/2027) — ce qui change par rapport au tour 1
Constat du tour 1 : depuis cette session, `WebFetch` ne lit que `github.com` (et `www.microsoft.com`) ; tout autre
hôte répond `ENOTFOUND` (réseau de la session). Règles du tour 2, qui remplacent « Outils et budget » :
- Lis des pages hébergées sur `github.com` SEULEMENT : sources de documentation officielle (dépôts de docs des
  éditeurs), dépôts de systèmes de design, textes de normes, et fils d'issues / discussions (voix d'utilisateurs).
  Forme d'adresse qui marche : `https://github.com/<org>/<dépôt>/blob/<branche>/<chemin>` (fichier) ou
  `/tree/<branche>/<dossier>` (liste), `/issues?q=<mots>` (recherche d'issues), `/issues/<n>`, `/discussions/<n>`.
  `raw.githubusercontent.com` a répondu 404 : ne l'utilise pas. N'essaie AUCUN autre hôte.
- `WebSearch` : 8 recherches au plus, seulement pour trouver le bon dépôt ou le bon chemin.
- Au plus 80 appels d'outils. Chaque point doit être « page lue » ; un point non lu n'est pas écrit.
- Une doc lue dans son dépôt source est de type E ; note le dépôt, la branche et le chemin (c'est l'adresse).
- Pour une issue ou une discussion (type U) : pseudonyme, date, langue, nombre de réactions si affiché.
Tout le reste du brief (ce qu'est un point, fin de fichier, message final, bloc de vérification) reste valable.
