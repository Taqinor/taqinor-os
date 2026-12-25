# Chantiers L5, lot 3 — brief du relecteur de fidélité (pile RÉELLE, 24/12/2026)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

Tu es un relecteur NEUF : tu n'as rien construit. Tu n'édites aucun fichier du produit. Tu écris seulement dans le
dossier que ta mission nomme (`docs/audits/l5-chantiers/lot3/verdicts-<tour>/` et `lot3/preuve-<tour>/`).

## L'instrument
- Pile locale `chl5` : écran http://127.0.0.1:5261 , serveur http://127.0.0.1:8051 . JAMAIS la production, jamais un
  autre hôte. Comptes et mots de passe : `C:/dev/taqinor-pile-chl5/comptes.txt` (ne recopie aucun mot de passe).
  Données semées et URL par écran : `C:/dev/taqinor-pile-chl5/DONNEES.md` ; lien public : `liens.txt`.
- C'est le SERVEUR RÉEL : une clé non servie se voit (bloc vide, « à renseigner »). C'est voulu : au lot 1 l'API
  simulée avait masqué des clés manquantes.
- Capture : un script Playwright (Chromium) lancé par `node` depuis un `frontend/` qui a `node_modules`
  (`C:/dev/taqinor-os/.claude/worktrees/relaxed-napier-78393e/frontend`), connexion par l'écran de connexion, fenêtre à la taille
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
   « 12 chantiers », la base en a 13 : ce n'est pas un défaut) ; (c) clé NON SERVIE par le serveur ; (d) élément GARDÉ par décision de Reda du 23/12
   (`lot3/DECISIONS-2312.md` : « Nouveau chantier » non affiché, phrase « Nous vous écrivons à chaque étape » omise,
   lien expiré neutre) — ni (b) ni (d) ne comptent contre le verdict. ATTENTION : ce qui était GATED au lot 2 et que
   Reda a tranché « à construire » (indisponibilités, météo, confirmation de date, trois photos, client sans nouvelle)
   compte désormais : absent = écart (a) ou (c).
3. Joue les gestes principaux de l'écran (ouvrir, filtrer, noter, cocher…) : tout appel 4xx/5xx, toute erreur de
   console, tout montant visible par un profil sans le droit est un défaut, à part de la fidélité.
4. Verdict fermé : FIDÈLE (aucun écart de forme ni clé manquante) / PROCHE (écarts nommés, mineurs) / ÉLOIGNÉ
   (structure ou hiérarchie différente) / ABSENT. Compare avec le verdict du lot 2 (`lot2/verdicts-2/<Écran>.md`) :
   pour chaque écart qu'il nommait — réglé / partiel / non fait / régression.

## Ce que tu écris
`lot3/verdicts-<tour>/<Écran>.md` : verdict, tableau des écarts (n°, type a/b/c/d, mesure, où dans l'écran), sort de chaque
écart du lot 2, défauts de geste. Captures dans `lot3/preuve-<tour>/<Écran>-reel.png` et `-reel-entier.png`.
Message final : 12 à 25 lignes, un verdict par écran, les trois écarts de forme les plus visibles de chacun.

## Ajouts du lot 3
- Le jour de semis de la pile est écrit en tête de `C:/dev/taqinor-pile-chl5/DONNEES.md` ou dans ta mission : fige
  l'horloge du navigateur sur ce jour, 10:30, Africa/Casablanca.
- Pour qu'un écran soit FIDÈLE il faut aussi que l'état de la maquette soit JOINT : si l'état semé diffère (étape
  repliée, journée déjà terminée), dis exactement quelle écriture permise t'y amènerait, fais-la si elle est dans la
  liste des écritures permises du brief de rejeu, et juge cet état.
- Regarde CHAQUE capture (outil Read) avant de conclure ; une mesure sans regard ne suffit pas.
- Au plus 60 appels d'outil ; rapport de 12 à 25 lignes.
