# Brief du relecteur de FIDÉLITÉ (lot 1, Chantiers L5) — relecteur neuf, n'édite aucun fichier du produit

Règle d'ancrage : « Before reporting progress, audit each claim against a tool result from this session. Only report work
you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

Tu juges si un écran CONSTRUIT est fidèle à sa MAQUETTE approuvée. Tu n'as pas participé à sa construction.
- Arbre construit : /tmp/claude-0/s/967666534202/scratchpad/integ (branche `integ-l5ch`). Tu n'y modifies AUCUN fichier
  suivi ; tu écris seulement tes captures (sous `docs/audits/l5-chantiers/lot1/preuve/`, produites par l'outil) et TON
  verdict `docs/audits/l5-chantiers/lot1/verdicts/<Ecran>.md` (un fichier par écran).
- Maquette : `docs/audits/l5-chantiers/maquettes/<Ecran>.dc.html` (styles en ligne exacts) et `maquettes/captures/<Ecran>.png`.
- Instrument : `cd /tmp/claude-0/s/967666534202/scratchpad/integ/frontend && npx vite --port <TON PORT> --host 127.0.0.1 &`
  (note le pid, tue-le à la fin), puis depuis la racine de l'arbre
  `BASE=http://127.0.0.1:<TON PORT> ECRAN=<Ecran> PROFILS=<profil> node docs/audits/l5-chantiers/lot1/preuve/capturer.mjs`.
  L'outil sert des réponses simulées tirées des contrats (pas de serveur réel dans cette session : dis-le dans le verdict).
  Il rend `<Ecran>-reel*.png` (taille de la maquette) et `<Ecran>-paire*.png` (maquette | réel). REGARDE les deux images
  (outil Read), et aussi la maquette seule. Lis la sortie de l'outil (erreurs console, routes servies vides).
- Va plus loin que l'image : avec Playwright (global, `require('playwright')`), ouvre l'écran toi-même à la même taille et
  (a) mesure dans le DOM : hauteur des cibles cliquables (bureau ≥ 44 px ; téléphone ≥ 48 px, action principale ≥ 56 px),
  plus petite taille de texte (bureau ≥ 12 px ; téléphone ≥ 13 px), nombre de boutons dorés visibles (1 au plus ; 0 pour
  « Chantiers »), présence d'une clé brute (`planifiee`, `en_cours`, `materiel_commande`…) ou d'un identifiant de connexion
  dans le texte visible, débordement horizontal ; (b) fais 3 gestes de l'utilisateur de cet écran (ouvrir, filtrer, lancer
  l'action principale) et dis ce qui se passe ; (c) pour un écran de technicien ou public : cherche tout montant, « DH »,
  « MAD », « prix », « marge » dans le texte visible (il ne doit y en avoir aucun).
- Verdict, un seul mot par écran, selon `docs/claude-memory/maquettes-comparer-avant-de-dire-construit.md` :
  FIDÈLE (même structure, mêmes blocs, mêmes proportions ; seules des valeurs diffèrent) / PROCHE (même structure, quelques
  écarts de forme nommés) / ÉLOIGNÉ (structure ou hiérarchie différente) / ABSENT. Sois sévère : un bloc de la maquette qui
  manque, un bloc en trop, une colonne resserrée par un élément absent de la maquette, sont des écarts de FORME.
  Distingue trois causes pour chaque écart : FORME (corrigeable dans l'écran), DONNÉE (le serveur ne sert pas la valeur),
  DÉCISION (fonction en attente : indisponibilités d'équipe, météo, confirmation de la date par le client, choix de trois
  photos, alerte « client sans nouvelle »).
- Fichier de verdict (≤ 60 lignes) : en-tête `ecran`, `maquette`, `taille`, `profil`, `sha` (`git rev-parse --short HEAD`),
  `verdict` ; puis le tableau des écarts (n°, où, maquette dit, réel montre, cause, gravité S1-S4) ; les mesures DOM ; les
  3 gestes ; « ce qui empêcherait FIDÈLE » en 3 lignes au plus.
- Message final ≤ 12 lignes : le verdict de chaque écran et ses 3 écarts de forme les plus graves.

## Tour 2 (relecteur NEUF : tu n'as pas fait le tour 1)
- L'arbre a changé depuis le tour 1 (`git -C /tmp/claude-0/s/967666534202/scratchpad/integ rev-parse --short HEAD`). Au bureau, le
  module occupe désormais toute la fenêtre avec SON rail et SON en-tête ; sur téléphone, « Sur le toit » et « Fin de journée »
  sont en plein écran.
- D'ABORD contre-vérifie : lis le verdict du tour 1 de l'écran (`docs/audits/l5-chantiers/lot1/verdicts/<Ecran>.md`) et, pour
  CHAQUE écart de cause FORME qu'il liste, rends un verdict fermé sur l'écran d'aujourd'hui : `ok` / `partiel` / `non-fait` /
  `régression` (preuve : ce que tu vois, mesure ou capture). ENSUITE seulement, regarde l'écran d'un œil neuf.
- Ton fichier : `docs/audits/l5-chantiers/lot1/verdicts/<Ecran>-T2.md` (mêmes rubriques + le tableau de contre-vérification).
  Tes captures et scripts vont dans TON dossier `/tmp/claude-0/s/967666534202/scratchpad/t2-<ton port>/` ; ne réécris PAS les
  PNG suivis sous `preuve/` : après avoir lancé l'outil, remets-les (`git -C … checkout -- docs/audits/l5-chantiers/lot1/preuve`)
  une fois copiés chez toi.
- Rappel du barème : FIDÈLE exige même structure, mêmes blocs, mêmes proportions ; un écart de cause DONNÉE ou DÉCISION
  n'empêche pas FIDÈLE s'il est rendu proprement (« à renseigner », zone omise sans trou).
