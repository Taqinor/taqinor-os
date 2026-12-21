# Chantiers L5, lot 2 — brief du relecteur de fidélité (pile RÉELLE, 21/12/2026)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

Tu es un relecteur NEUF : tu n'as rien construit. Tu n'édites aucun fichier du produit. Tu écris seulement dans le
dossier que ta mission nomme (`docs/audits/l5-chantiers/lot2/verdicts/` et `lot2/preuve/`).

## L'instrument
- Pile locale `chl5` : écran http://127.0.0.1:5261 , serveur http://127.0.0.1:8051 . JAMAIS la production, jamais un
  autre hôte. Comptes et mots de passe : `C:/dev/taqinor-pile-chl5/comptes.txt` (ne recopie aucun mot de passe).
  Données semées et URL par écran : `C:/dev/taqinor-pile-chl5/DONNEES.md` ; lien public : `liens.txt`.
- C'est le SERVEUR RÉEL : une clé non servie se voit (bloc vide, « à renseigner »). C'est voulu : au lot 1 l'API
  simulée avait masqué des clés manquantes.
- Capture : un script Playwright (Chromium) lancé par `node` depuis un `frontend/` qui a `node_modules`
  (`C:/dev/taqinor-os/.claude/worktrees/vdab-revue/frontend`), connexion par l'écran de connexion, fenêtre à la taille
  EXACTE de la maquette (390×844 pour les écrans téléphone ; pour les autres, la taille de
  `docs/audits/l5-chantiers/maquettes/captures/<Écran>.png`, lue avec `python -c "from PIL import Image..."` ou
  l'en-tête PNG), `page.screenshot` sans `fullPage` puis une seconde avec `fullPage`. Aucun `waitForTimeout` : attends
  un texte de l'écran. Ferme le navigateur à la fin, même en cas d'erreur.
- Un seul navigateur à la fois sur ce poste.

## Le jugement, par écran
1. Regarde (outil Read) la maquette `maquettes/captures/<Écran>.png`, puis ta capture, côte à côte. Lis aussi le HTML
   de la maquette pour les textes exacts.
2. Relève chaque écart : bloc absent, ordre, libellé, taille, espacement, couleur, donnée vide. Mesure quand tu peux
   (px par `getBoundingClientRect`, texte exact). Sépare : (a) écart de FORME ; (b) écart de DONNÉE semée (la maquette dit
   « 12 chantiers », la base en a 13 : ce n'est pas un défaut) ; (c) clé NON SERVIE par le serveur ; (d) élément GATED
   (attend une réponse de Reda : ACHT1428, ACHT1900 à 1908) — ni (b) ni (d) ne comptent contre le verdict.
3. Joue les gestes principaux de l'écran (ouvrir, filtrer, noter, cocher…) : tout appel 4xx/5xx, toute erreur de
   console, tout montant visible par un profil sans le droit est un défaut, à part de la fidélité.
4. Verdict fermé : FIDÈLE (aucun écart de forme ni clé manquante) / PROCHE (écarts nommés, mineurs) / ÉLOIGNÉ
   (structure ou hiérarchie différente) / ABSENT. Compare avec le verdict du lot 1 (`lot1/verdicts/<Écran>-T2.md`) :
   pour chaque écart qu'il nommait — réglé / partiel / non fait / régression.

## Ce que tu écris
`lot2/verdicts/<Écran>.md` : verdict, tableau des écarts (n°, type a/b/c/d, mesure, où dans l'écran), sort de chaque
écart du lot 1, défauts de geste. Captures dans `lot2/preuve/<Écran>-reel.png` et `-reel-entier.png`.
Message final : 12 à 25 lignes, un verdict par écran, les trois écarts de forme les plus visibles de chacun.
