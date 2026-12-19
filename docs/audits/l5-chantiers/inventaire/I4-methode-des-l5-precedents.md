# I4 — Comment les L5 précédents ont été menés (calepinage, visites, questionnaire), pour refaire pareil sur Chantiers

Lane d'inventaire, lecture seule, 19/12/2026. Règle d'ancrage appliquée : chaque affirmation cite le fichier lu dans
cette session ; ce qui n'a pas été lu ou n'est pas établi est dit « non établi ».

Avertissement de datation : l'historique git du dépôt ne contient qu'un commit d'import (29b75c2c, 18/12/2026) pour tous
ces fichiers. Les dates ci-dessous viennent donc du CONTENU des documents (en-têtes, « Point du … », décisions), jamais
de `git log`.

---

## 1. La suite exacte des étapes du L5 du calepinage

Sources : `docs/audits/2026-11-20-calepinage-l5.md`, `docs/audits/2026-11-21-calepinage-l5-vague2.md`,
`docs/audits/l5-calepinage/etat.md` (§ Déroulé, points du 23/11 au 26/11), `RAPPORT-FINAL-2026-11-23.md`,
`PROMPT-SESSION-SUIVANTE.md`, `lot11/contrat-de-sortie-mesure-2026-12-04.md`,
`docs/claude-memory/calepinage-decisions-fondateur.md`.

| # | Date | Étape | Ce qu'elle a produit (fichiers) |
|---|---|---|---|
| 0 | 20/11 | **Tour 0, « seulement ajouter des tâches »** (demande : « much more functionalities as the big players… extremely simple… the most pretty »). Régime MIXTE lu sur `origin/main`. Quota à 83 % → k = 0 tour de relecteurs ; 6 lanes de lecture seule (≈ 1,3 M de jetons Sonnet = 1 point). | `docs/audits/2026-11-20-calepinage-l5.md` (dossier + état + contrat K1-K15 + constats `C-ACAL-L5-nnn`) ; tâches ACAL382-490 au plan `docs/plans/PLAN_AUDIT_CALEPINAGE.md`. |
| 1 | 21/11 | **Vague 2 de tâches** (« do a real work… multiple rounds of L5 »), vérifiée contre le code : 481 tâches v3, 11 plans propriétaires touchés. Décisions D-ACAL-36 à 46. | `docs/audits/2026-11-21-calepinage-l5-vague2.md` ; tâches ACAL382-ACAL1277 (894 au total au départ de la session suivante, dont 388 « code livré, preuve en direct due »). |
| 2 | avant le 22/11 | **Maquettes v1** : 13 écrans `.dc.html` approuvés par Reda. Leur date et la façon dont elles ont été produites ne sont PAS établies dans les fichiers lus (le dossier `maquettes/` contient 13 `.dc.html` + `canvas.json`). Le vague2 les cite comme référence de tâches (« maquette `Electrique.dc.html` », ligne C-ACAL-L5-865). | `docs/audits/l5-calepinage/maquettes/*.dc.html`. |
| 3 | 22/11 matin-après-midi | **Recette en direct sur pile locale** (7 parcours). D-ACAL-48 à 66 prises par l'orchestrateur ou ouvertes. | section « 22/11 » de `calepinage-decisions-fondateur.md`. |
| 4 | 22/11 | **Découpe des 13 maquettes v1 en ~130 tâches** (ACAL1278-1353, « mets ce bloc dans la carte »), construites par ~30 lanes en trois tours, cochées au test unitaire. | groupe « Fidélité aux maquettes » du plan calepinage. |
| 5 | 22/11 | **Comparaisons écran réel / maquette** par relecteur neuf (maquette rendue en `file://`, même taille, même état) : M1 0 FIDÈLE / 2 PROCHE / 9 ÉLOIGNÉ / 2 ABSENT ; M2 0 / 9 / 3 / 1 non comparé ; M3 1 / 10 / 1 / 1. Reda : « recheck that the new screens look EXACTLY like the mockups ». | `docs/audits/l5-calepinage/maquettes/` (écarts, paires) ; leçon `docs/claude-memory/maquettes-comparer-avant-de-dire-construit.md`. |
| 6 | 22/11 soir | **Nouvelle session L5** (« more than 12 hours », « new mockups much prettier ») : contrat de sortie K1-K17 écrit AVANT tout relecteur, régime MIXTE, instrument de revue (pile privée `l5cal`). | `l5-calepinage/contrat-de-sortie.md`, `etat.md`, `T2/instrument.md`. |
| 7 | 22-23/11 | **Recherche en deux lanes** : R1 beauté/simplicité (constats par écran + langage visuel proposé), R2 fonctions (tableau d'écarts contre PVsyst, OpenSolar, Aurora, Scanifly…, 15 fonctions absentes classées). | `T2/R1-beaute-simplicite.md` (30 773 octets), `T2/R2-fonctions.md` (28 501 octets). |
| 8 | 23/11 (00 h 20 UTC) | **Maquettes v2 : langage écrit d'abord, puis `Main` (Toit) et `Resultats` écrites par l'orchestrateur lui-même** ; les 12 autres écrans confiés à une lane de design (« lot A », six écrans, puis le reste) ; planche publiée comme artefact claude.ai. | `maquettes-v2/LANGAGE.md`, 14 `*.dc.html`, `canvas.json` ; `etat.md` § Déroulé point 3. |
| 9 | 23/11 | **Tour 2 de relecteurs** : 11 relecteurs rejouent les 388 corrections livrées sans preuve (listes `T2/cv/`, listes longues coupées « a » opus / « b » sonnet). Résultat : 381 verdicts, ok 239, partiel 130, non-fait 11, régression 1. | `T2/F2-*.md`, `T2/S2-PARCOURS*.md`, `registre/constats/T2-*.jsonl` (46 fichiers), `registre/evenements/T2-*-cv.jsonl`. |
| 10 | 23/11 | **Relecture adverse des « ok »** (un `ok` ne coche rien) : 239 ok → 132 confirmés, 95 insuffisants, 12 contredits. | `T2/audit-ok*.md`. |
| 11 | 23/11 | **Consolidation par lots A à E (+ O)** : constats → classes → tâches ; 371 tâches écrites (groupe du 23/11, ACAL1400-1949). Lot E = les écrans et la coque v2 (ACAL1800-1841). | `T2/consolidation/lot-*.md`, `T2/brief-consolidation.md`. |
| 12 | 23/11 | **Construction, vague 1 puis 2** : lanes disjointes par fichier source, base = branche d'intégration, test rouge d'abord, 3-4 agents à la fois. **Ordre : coque d'abord, une seule lane** (`coque-prealables` puis `coque-v2` : ACAL1800 → 1805), PUIS les écrans du lot E en parallèle. | `T2/brief-lanes.md`, `T2/consolidation/lot-E.md` § 7. |
| 13 | 23/11 | **Critique finale Fable de chaque vague avant fusion** (1er appel Fable de la campagne) + essai du site public sur l'aperçu Cloudflare (le moteur est partagé). PR #1527 (109 tâches), PR #1529 (~51 : coque + 5 écrans v2), PR #1530 (vagues C et D, fusionnée 23 h 33 UTC). | `T2/critique-vague-A.md`, `T3/critique-finale-vagues-C-D.md`, `T2/apercu-public.md`. |
| 14 | 23/11 | **Tour 3 : verdict indépendant sur les écrans réels** contre la v2 : 0 FIDÈLE / 6 PROCHE / 6 ÉLOIGNÉ / 2 non comparables. Cause nommée : « la coque est au pixel, le dessin sur la carte (teinte des panneaux, contour doré, chaînes) manque ». | `T3/B3.md`, `T3/preuves/B3-*.png`, rapport § 7.4. |
| 15 | 24-25/11 | **Partie « un seul moteur » + test utilisateur complet** sur copie anonymisée de la prod (scénarios a-r, tableau écran × scénario × fenêtre, 4 tours `T4/tour1..4`). PR #1552, 1554, 1555, 1556. | `T4/plan-test-utilisateur.md`, `T4/couverture.md`, `controles/C4-*.md`. |
| 16 | 26/11 → 18/12 | **Lots numérotés** (lot 5 → lot 42, PR #1679 `dev-lot42`) : chaque lot = une session neuve sur un fichier de passation, critique finale, déploiement par la session elle-même après la fusion (exception du 06/12). Lots 12-20 + niveau 15 en prod le 05/12 23:24 UTC. Mesure complète du contrat le 04/12 (K1-K17). | dossiers `lot11/` … `lot40/` (briefs, `ci-rouges-*.md`, `critique-*.md`, `verdicts.md`) ; `lot11/contrat-de-sortie-mesure-2026-12-04.md`. |
| 17 | 18/12 | Dernières réponses (D-ACAL-278 à 283), dont « la maquette v2 fait foi et la ligne du plan est RÉÉCRITE ». | `calepinage-decisions-fondateur.md` ligne 169-171. |

Rythme observable : tour 0 sans code (20-21/11) → 17 h de campagne le 22-23/11 → trois semaines de lots. Le rapport du
23/11 dit « en 17 heures : 14 maquettes v2, 388 corrections rejouées, 371 tâches écrites, ~180 construites, 2 lots
fusionnés » (`RAPPORT-FINAL-2026-11-23.md` § 1).

---

## 2. Ce qui a MAL marché, et la règle qui en est sortie

1. **13 maquettes, ~130 tâches, 0 écran fidèle** (22/11). Découper une maquette en « mets ce bloc dans la carte » et
   cocher au test unitaire donne des blocs justes dans une page qui n'a pas la structure de la maquette (colonne
   empilée au lieu de plein écran, boutons d'étape au lieu d'un rail). Règle :
   `docs/claude-memory/maquettes-comparer-avant-de-dire-construit.md` — (1) **la COQUE d'abord**, une tâche jugeable
   (cadre, rail, bandeau, panneau) ; (2) la maquette est la spécification, rendue en `file://` à sa taille native et
   mesurée des deux côtés (boîtes, tailles de texte, rayons, couleurs, nombre de commandes) ; (3) **verdict par un
   relecteur NEUF**, un par écran : FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT / NON COMPARÉ, « FIDÈLE se gagne par les
   mesures, jamais arrondi vers le haut » ; (4) rien n'est « construit » sans ce verdict : sinon la tâche est « code
   livré, preuve en direct due », pas cochée ; (5) un bloc dont la donnée n'existe pas est ABSENT ou dit « à
   renseigner », jamais fabriqué ; (6) une grandeur qui se répète se vérifie partout (22/11 : 55 contre 60 panneaux).
2. **388 corrections « livrées » sans preuve : un tiers seulement tenait** (132 confirmés sur 388). Règle : un `ok` de
   relecteur ne coche rien ; relecture adverse de tous les `ok` ; coche = preuve principale vue à l'écran + test
   automatique nommé pour la clause non rejouable (D-ACAL-183/230, 05-06/12).
3. **Même une coque « au pixel » ne fait pas un écran fidèle** (tour 3 : 0 FIDÈLE) : le dessin DANS la carte manquait.
   Leçon : la comparaison porte sur le contenu de la scène (teinte, contour, chaînes), pas seulement sur le cadre ;
   un défaut dont la cause est le matériel (panneaux noirs, il fallait une carte graphique) est écrit en tâche, pas
   deviné (`RAPPORT-FINAL` § 7.4).
4. **Un correctif au test vert peut ne pas tenir à l'écran** (pose de 16 rouverte à 5, ACAL1900). Règle : pour le moteur
   de dessin, preuve dans un vrai navigateur AVANT de plier ; le run de PR d'une branche `claude/*` ne joue pas le
   backend (seul le groupe de fusion le fait) ; la file de fusion a retiré la PR deux fois sur un test que seul le
   groupe joue.
5. **Contrat de sortie trop optimiste** : mesure du 04/12 = 3 PASSE, 9 ECHOUE, 5 NON MESUREE sur K1-K17
   (`lot11/contrat-de-sortie-mesure-2026-12-04.md`). Cas typique : K13 « 100 % des promesses » tenu à 0/17 parce que la
   garde acceptait `A_VENIR_MAX = 17` ; K8 jamais jugé par deux relecteurs aveugles.
6. **Textes de tâches en contradiction avec la maquette** : D-ACAL-233 (06/12) « la maquette v2 fait foi PARTOUT, sauf
   décision contraire déjà prise » ; D-ACAL-281 (18/12) « la ligne du plan est RÉÉCRITE » — on ne repose pas la question.
7. **Coût et hygiène** : 619 agents, ×3 le coût d'une lane Sonnet quand on passe en Fable ; agents généralistes 6,44 $
   contre 1,95 $ en agents légers (`.claude/agents/lane-legere.md`, `relecteur-leger.md`, `verificateur-leger.md`) ;
   départ à 16 000 jetons au lieu de 101 000 ; l'orchestrateur reste le poste lourd → « un lot = une session neuve sur
   un fichier de passation » (CLAUDE.md « Lean agents » ; `docs/claude-memory/agents-legers-economie-tokens.md`).
   Coût mesuré du L5 calepinage ≈ 4 600 $ au tarif API (`l5-visites/ETAT.md`), quota hebdo 3 % → 60 % en 17 h.
   Reda (23/11) : « i dont care about 85 % i only care about good work » — la qualité plafonne, pas le quota.
8. **Poste** : disque C: plein deux fois (calepinage 23/11, visites 05/12 à 2,7 Go libres) ; 80-110 worktrees anciens ;
   règle de départ : mesurer le poste au tour 0 (cœurs, RAM, disque) et fixer le nombre d'agents à navigateur (2 au
   plus) et de fond (3-4 au plus).
9. **Instrument de revue** : jamais le vrai `.env` (incident du 19/11 : clés réelles passées à la pile de revue) ;
   `PUBLIC_MAPTILER_KEY=factice` ; pile privée à soi (base clonée, MinIO, Celery à soi).

---

## 3. La forme d'une maquette `.dc.html`

Sources : `docs/audits/l5-calepinage/maquettes-v2/Main.dc.html`, `Telephone.dc.html`, `Liste.dc.html`,
`canvas.json`, `LANGAGE.md`.

**Squelette** (identique sur les 14 fichiers) :
```
<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Atelier v2 — étape Toit</title>
<script src="./support.js"></script></head>
<body><x-dc>
  <helmet> <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@500;600;700&family=Hanken+Grotesk:wght@400;500;600;700&display=swap"> <style>body{margin:0} a{color:#1f4fd8}…</style> </helmet>
  <div style="position:relative; width:1440px; height:900px; overflow:hidden; background:…; font-family:'Hanken Grotesk'…; font-variant-numeric:tabular-nums"> … </div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":1440,"height":900}}'>
class Component extends DCLogic { renderVals() { return {}; } }
</script></body></html>
```
- C'est du **HTML/CSS statique** : zéro `class=`, tout en `style=""` en ligne (127-185 attributs `style` par écran de
  bureau, 41-74 par écran téléphone), 6 à 41 `<svg>` en ligne par écran, **aucune donnée liée** : `renderVals()` renvoie
  `{}` dans toutes. Les 14 fichiers pèsent 15 à 47 Ko.
- Le conteneur fixe la taille ; `$preview` la répète. `support.js` (runtime du composant `<x-dc>`) est référencé mais
  ABSENT du dépôt : la spec de rendu dit qu'il n'est pas nécessaire (`calepinage-maquettes.spec.js` l. 11-12).
- **Polices** : Archivo (500/600/700 : titres, chiffres) et Hanken Grotesk (400-700 : interface), chargées depuis Google
  Fonts par la même ligne `<link>` dans les 14 fichiers.
- **Tailles de fenêtre** (`canvas.json`, 14 `boards`, positionnés sur un canevas à pas de 1520 px, ligne de 1020 px) :
  bureau **1440 × 900** (11 écrans), tablette **1180 × 820**, téléphone **390 × 844** (2 écrans). Le thème sombre est
  UN fichier à part (`ToitSombre.dc.html`), pas une bascule.
- **Jetons** : tableau complet dans `LANGAGE.md` (clair/sombre). Essentiels : fond de page `#f5f4f0` / `#0a0f2a` ;
  surface `#ffffff` / `#121a3f` ; texte `#0c1335` ; bleu nuit = état actif ; or `#e2b54a` = la seule action suivante de
  l'écran (bouton 52 px, ombre `0 8px 20px rgba(201,154,43,0.38)`) ; échelle 12/13/14/16/18/24/38/58/64-72 ; rayons
  8-22 ; ombres teintées bleu nuit ; mouvement 120/220/320 ms ; mesures de coque (marge 16, bandeau 56, rail 76, panneau
  384, outils 56, cibles ≥ 44).
- **Données d'exemple** : posées EN DUR dans le HTML, un seul projet fil rouge « **Villa Bennani — Casablanca** » (présent
  dans 13 fichiers sur 14). Règle de `LANGAGE.md` : « les chiffres d'une maquette sont des exemples » ; « rien d'inventé :
  un bloc dont la donnée n'existe pas dit qu'il manque » ; mêmes textes et mêmes données d'une v1 à la v2.
- **La carte aérienne est dessinée en SVG** (sol, piscine, voisins, arbres, ombres floutées par `feGaussianBlur`, motif
  de tuiles par `<pattern>`, bruit `feTurbulence`) — pas une image. Le téléphone réutilise la même scène via
  `transform="translate(…) scale(0.52)"` avec des identifiants préfixés (`tpFlou`, `tpArbre`) pour éviter les collisions.
- **Pièces communes** à recopier de `Main.dc.html` : bandeau projet, rail d'étapes, panneau d'étape (5 traits de
  progression, « Étape n sur 5 », pied avec bouton doré), bulle de consigne, pilule de chiffres, zoom/boussole, barre
  d'outils, bouton « Soleil », cote, carte « à confirmer ». Deux fichiers font référence de langage : `Main` (Toit) et
  `Resultats`.
- **`canvas.json`** (v3) : `{ v, createdOnFiles, title, launch:{view:"canvas"}, pages:[], boards:{<fichier>:{x,y,w,h,title}},
  order:[…], notes:{titre:{x,y,text,kind:"title1",maxW}}, designSystems:[] }`. C'est la mise en page du canevas de
  maquettes (l'outil de design d'où viennent les `.dc.html`) ; la spec de rendu l'utilise comme table
  `nom → taille native`.

**Comment une maquette est rendue et capturée** — il n'existe PAS de script autonome, seulement la spec e2e :
`frontend/e2e/calepinage-maquettes.spec.js` (405 lignes). Commande exacte (en-tête de la spec, l. 4-7) :
```
cd frontend && E2E_BASE_URL=http://127.0.0.1:<port> CAL_MAQUETTES_SORTIE=<dossier> \
  node node_modules/@playwright/test/cli.js test e2e/calepinage-maquettes.spec.js --project=chromium
```
`--no-deps` si `e2e/.auth/admin.json` existe ; `-g <Nom>` pour un écran ; sans `CAL_MAQUETTES_SORTIE` les planches ne
se jouent pas (garde-fou du nocturne). Rendu : `rendreMaquette()` ouvre `file://…/<Nom>.dc.html`, fixe le viewport à la
taille de `canvas.json`, **coupe toute requête http(s)** (`route(/^https?:/, abort)` : polices distantes retirées, rendu
déterministe), attend du texte, capture. Sorties par écran : `<Nom>-v2.png`, `-v1.png`, `-reel.png` (+ `.txt` du texte
visible), `-planche.png` (v2 | réel + légende), `-trio.png` (v1 | v2 | réel), `<Nom>.rapport.json`, `rapport.json`,
`paires.json`. Compagnons : `calepinage-maquettes.banc.js` (pose le banc par API : lead + point de site, calepinage,
matériel, météo synthétique, simulation), `calepinage-maquettes.libelles.json` (par écran : `attendus` = libellés fixes
de la v2 qui DOIVENT exister à l'écran, `acceptes_absents` avec raison, `etat_ancre`). Pas de comparaison de pixels :
le verdict reste celui d'un relecteur neuf. Un état inatteignable est écrit « NON ATTEINT » avec sa raison. Mesures
de la maquette : `calepinage-mesures-ecran.spec.js` compte contrôles et tailles de texte de `Main.dc.html`
(`PLAFOND_MAQUETTE = {controles: 35, tailles_texte: 7}`) contre `calepinage-mesures-ecran.baseline.json` (cliquet qui ne
peut que descendre).

Autres formes de maquette vues : le **questionnaire** utilise un seul `maquette.html` classique (19 Ko, deux directions
A « Salle blanche » / B « Cinéma » sur trois écrans à 390 × 844, mêmes polices Archivo + Hanken Grotesk) —
`docs/audits/l5-questionnaire/maquette.html` ; les **visites** n'ont PAS de maquette (aucune occurrence du mot dans
`l5-visites/`) : la référence y était des produits nommés.

---

## 4. Le contrat de sortie : critères et mesures

Gabarit : `.claude/skills/go-deep/gabarits/contrat-de-sortie.md` (K1-K12 + critères propres). Règles : écrit au tour 0
AVANT tout relecteur ; un critère sans mesure exécutable n'en est pas un ; on resserre un seuil, jamais on ne le relâche
pour sortir ; arrêt = premier de « tous les K atteints », « plafond de tours », « plafond de quota » ; « sec » = deux
relecteurs différents sans nouveau S1-S2. Plafonds : k = min(3, ⌊(90 − u − 10) / c⌋), c = 21 au départ, réserve finale
10 points, quota à 90 % = on pousse, on écrit l'état, on s'arrête, disjoncteur 3 tentatives par constat.

### 4.1 Calepinage (`l5-calepinage/contrat-de-sortie.md`, K1-K17)
- K1 constats S1-S2 ouverts : 0 (registre : `retenu` sans contre-vérification `ok`).
- K2 constats S3 ouverts par écran : ≤ 3 (registre).
- K3 corrections contre-vérifiées par un relecteur neuf : ≥ 85 % `ok`, 0 `regression` (registre).
- K4 rendement du tour par relecteur : ≤ 1/3 de celui du tour 1 (registre, même définition à chaque tour).
- K5 parcours critique lead → toit → panneaux → électrique → résultat → devis → documents : 3 passages sur 3 verts (spec e2e).
- K6 simplicité : ≤ 5 étapes jusqu'à un résultat complet, 0 saisie technique obligatoire, contrôles du 1er écran ≤ la base `calepinage-mesures-ecran.baseline.json`.
- K7 beauté (mesures d'écran) : 0 classe héritée du site public, aucun texte < 12 px, cibles ≥ 44 px, l'atelier suit le thème (spec de mesures + garde « un seul langage visuel »).
- K8 beauté (paires) : chaque écran de la liste fermée jugé contre sa maquette, 0 ÉLOIGNÉ, 0 ABSENT, ≥ 10 sur 13 FIDÈLE ; contre les références nommées, majorité de paires préférées ou à égalité ; 2 relecteurs aveugles.
- K9 accessibilité : 0 violation axe (version de la CI).
- K10 chiffres servis : goldens (ACAL382-383) inchangés sauf changement nommé par sa tâche.
- K11 critique adverse du diff serveur par vague + finale : 0 bloquant.
- K12 reste estimé (Chapman) : rapporté seulement, jamais un seuil.
- K13 promesses du complément servies : 100 % de `parcours/promesses_complement.json` (sa garde).
- K14 fluidité : ≤ 200 ms pendant un glissé de 500 modules (`calepinage-perf.spec.js`).
- K15 exactitude : écart moteur ↔ PVGIS et pvlib publié, seuil de régression tiré des écarts (banc de validation).
- K16 dette : 0 tâche « code livré, preuve en direct due » sans verdict (`scripts/check_acceptation.py`).
- K17 CI : 0 rouge du nocturne qui lit le module.
Resserrements journalisés : K8 « 0 ÉLOIGNÉ, ≥ 10 FIDÈLE », K16, K17 ajoutés le 22/11. Appareils : bureau 1440 × 900
clair et sombre, tablette 1180 × 820, téléphone 390 × 844 WebKit.

### 4.2 Visites (`l5-visites/contrat.md`, K1-K14, 05/12)
- K1 S1-S2 ouverts 0 · K2 S3 ≤ 2 par écran · K3 ≥ 85 % `ok`, 0 régression · K4 rendement ≤ 1/3 du tour 1.
- K5 parcours bout en bout (planifier depuis le lead → en route → visite → terminer → valider → retour lead / devis / chantier / fiche client) : 100 % verts, 3 essais (specs `e2e/acceptation/visites*.spec.js`).
- K6 gestes comptés : démarrer la visite du jour ≤ 2 ; reprendre ≤ 1 ; photo obligatoire ≤ 2 ; planifier depuis le lead ≤ 4 ; valider au bureau ≤ 2.
- K7 terrain : cibles ≥ 48 px (actions principales ≥ 56), contraste ≥ 7:1 sur les écrans terrain (4,5:1 ailleurs), ≤ 4 tailles de texte, aucun statut par la seule couleur.
- K8 paires contre 6 références nommées (CompanyCam, SafetyCulture, Jobber, ServiceTitan Field, Scanifly, GOV.UK) : ≥ 4 sur 6 préférées ou à égalité, 2 aveugles.
- K9 axe 0 · K10 goldens des gabarits/relevés servis (`apps/visites/tests/test_l5_gel.py` + 8 golden JSON) · K11 critique serveur 0 bloquant (isolation société, droits technicien, perte de données).
- K12 hors ligne : 0 perte après fermeture, mode avion, journée hors ligne (texte, mesures, photos, terminer), état de synchro par élément.
- K13 liens : une visite se voit et s'ouvre depuis lead, fiche client, chantier, calendrier, carte, devis (6/6) · K14 Chapman, rapporté seulement.

### 4.3 Questionnaire client (`l5-questionnaire/contrat.md`, K1-K14, 08/12)
- K1 S1-S2 0 · K2 S3 ≤ 1 par écran · K3 ≥ 85 % `ok`, 0 régression.
- K5 six parcours critiques (particulier, pro, agricole, reprise, aperçu interne, lien expiré) : 3 essais sur 3 verts, Chromium ET WebKit (`capture.mjs` puis une fois contre le vrai serveur local).
- K6 particulier : ≤ 20 touchers, ≤ 2 saisies obligatoires ; « je ne sais pas » sur toute question technique.
- K7 mesures DOM : 1 question par écran, ≤ 4 tailles de texte, cibles ≥ 44 px, pas de défilement sur les écrans à cartes (≤ 844), aucun en-tête/pied du site ni bannière ; pro/agricole ≤ 6 contrôles par écran.
- K8 paires : FIDÈLE ou PROCHE à la maquette sur tous les écrans, FIDÈLE sur les deux centraux ; avant/après préféré 100 %.
- K9 axe 0 + clavier seul + zoom 200 % · K10 corps envoyés au serveur = golden `posts.jsonl`, colonnes neuves nommées ; facture « 2 mois » arrive divisée par deux · K11 critique serveur.
- K13 contenu : chaque question est lue par le calculateur ou a une raison commerciale écrite ; chaque donnée rang 1-7 est demandée (100 %) · K14 langues : aucun texte français en AR/EN, AR en droite à gauche sans débordement.
(K4, K12 absents ; numérotation à trous conservée.)

---

## 5. Forme de la recherche, et goûts de Reda déjà tranchés

### 5.1 Forme
- **Calepinage R1** (`T2/R1-beaute-simplicite.md`) : en-tête « honnêteté sur la preuve » avec étiquettes **[P]** primaire
  lue, **[R]** résumé de recherche seulement, **[T]** tiers, **[E]** affirmation d'éditeur, **[PROP]** proposition,
  **[CALC]** calculé ; sections A « 10 constats » (chacun : source + date + « Consigne [PROP] »), B idées par écran
  (Liste, Démarrage, Toit, Panneaux, Électrique, Schéma, Résultats, Documents, Présentation client, Tablette, Téléphone,
  3 à 6 chacun), « Simplicité » (parcours le plus court vers un résultat), C langage visuel v2 (palette clair/sombre
  avec ratios WCAG calculés par script, typographie vérifiée sur le dépôt Google Fonts, rayons, ombres, mouvement,
  carte, échelle d'ensoleillement daltonien-sûre cividis, graphiques), D « ce qu'il ne faut PAS copier », E « non
  vérifié ». **33 URL distinctes** (compte `grep` sur le fichier). Sources typiques : Linear (refonte 12/03/2026,
  thème LCH 28/03/2024, Liquid Glass 21/10/2025), Vercel Geist, Figma UI3 (01/10/2024), NN/g durées d'animation,
  Mapbox Standard, Aurora, Reonic, WCAG 2.2, MDN `tabular-nums`.
- **Calepinage R2** (`T2/R2-fonctions.md`) : méthode/limites, A tableau des écarts par thème (A1 simulation, A2 site/
  toit, A3 électrique, A4 structure, A5 conso/stockage/tarifs, A6 pompage, A7 documents/vente, A8 suivi après pose ;
  colonnes : fonction | qui la livre (version, date, URL) | ce que l'utilisateur voit | chez nous (déjà là / livré /
  prévu / ABSENT) | valeur Maroc H/M/B | coût | payant), B « les 15 fonctions absentes les plus utiles » classées,
  C « ce que les leaders font et qu'il ne faut PAS copier pour un petit installateur », D non vérifié. 10 URL distinctes
  dans le fichier (les autres sont des pages éditeur lues, marquées « recherche seule »). Garde : D-CALX-PAYANT interdit tout
  logiciel payant.
- **Questionnaire** (`l5-questionnaire/recherche.md`, 59 lignes, ~30 recherches, ~30 pages ouvertes, **49 URL**) :
  légende [V] lu / [S] résumé / [NV] non vérifié ; A ce que demandent les leaders avant devis, B données techniques,
  C preuves UX formulaires (Baymard, GOV.UK, NN/g, Typeform, HubSpot), D références visuelles (« PEU VERIFIE »), E Maroc,
  puis jeu de questions recommandé. `references-vues.md` : 3 produits VUS en vrai navigateur à 390 × 844 (Enpal,
  Effy, Wealthfront), 7 emprunts chiffrés ; Lemonade/Tesla/Otovo/Typeform refusés (403) — dit tel quel.
- **Visites** (`l5-visites/recherche.md`, 98 lignes + `recherche-sources.md`, **39 URL**) : 3 lanes web sonnet (~85
  recherches, ~25 pages lues), puis « tour 2 » d'avis réels : **notes App Store lues par le flux RSS d'Apple**
  (Jobber 4,81 / 21 855 ; CompanyCam 4,79 ; ServiceTitan Field 3,50 ; etc.) et Trustpilot ; sections solaire, terrain,
  règles de conception, **fonctions classées par nombre de sources**, « 10 douleurs les plus répétées (≈ 50 avis lus) ».
  Reddit, G2, Capterra : inaccessibles aux outils (403/bloqué) — non couverts, dit.
- Constante : ce que la recherche web n'a pas pu ouvrir est listé, jamais comblé. Le brief Chantiers (`brief-recherche.md`)
  va plus loin (≥ 40 sources et ≥ 120 points par lane, 1 ligne par point avec URL) : c'est plus lourd que tout L5 précédent.

### 5.2 Goûts, directions et refus de Reda (ne pas reposer ces questions)
Calepinage (`calepinage-decisions-fondateur.md`) :
- Direction **« bleu nuit = actif, or = la seule action suivante »**, carte plein écran comme décor, chiffres dessinés
  (`LANGAGE.md`) ; rampe de légende **bleu → or** (D-ACAL-78/222 ; D-ACAL-209 point 12 : « la rampe bleu → or reste »),
  rouge → vert conservé seulement sur le site public et le PDF d'ombrage.
- **« La maquette v2 fait foi PARTOUT »** (D-ACAL-179, 233, 281) — un texte de tâche contraire est réécrit, jamais ré-arbitré.
- **Refus qui parlent** (D-ACAL-228, mot pour mot) : « il faut toujours sortir le bon message et pas des chiffres » ;
  jamais un numéro d'erreur à l'écran.
- Ce qui est supposé se voit (pastille dorée « supposé », bande « Ce que ce résultat suppose » — D-ACAL-201-204) ; « rien
  d'inventé » ; une valeur = un seul chiffre partout, « le plus réaliste » (23/11).
- Un écran Résultats : tuile non servie reste en place avec « — » et la raison ; « Écart avec PVGIS » disparaît si non
  calculé (D-ACAL-187/208). Graphique mensuel : barres pour la production, courbe pour la consommation.
- Rester à 5 gestes de base : « Lasso » va dans « Avancé » (D-ACAL-194). WhatsApp en un toucher (« Envoyer le lien »).
- Reda veut voir des **captures** avant de trancher un arbitrage d'écran (A2/A3/A5 non tranchés le 05/12).
- « i only care about good work, you can consume 100 % » (23/11) ; « choose for me » quand il dort : règle des
  « Tensions 3 » = le plus simple, sinon la maquette, sinon les références nommées, choix noté avec son coût si faux.
- Il juge sur ce qu'il voit : « recheck that the new screens look EXACTLY like the mockups » (22/11).

Questionnaire (`claude-memory/questionnaire-client-l5.md`) :
- **Direction « Cinéma »** (sombre, cartes de verre, accents or) choisie contre « Salle blanche » claire recommandée par
  Claude — c'est un goût net pour le sombre/or ; montant de la facture d'abord ; surface et âge du toit retirés ;
  question batterie ajoutée ; une question par écran ; « je ne sais pas » partout.
- « **plus c'est court, plus le client est content, tant qu'on recueille ce qu'il faut** » (08/12) → équipements sans
  précisions, « propriétaire/locataire » retiré, parcours 15 → 6 écrans. Claude doit recouper, pas seulement exécuter.
- 09/12 : « why you ask if company pays VAT? we are in morocco » ; prix butane fixe 50 DH : **ne pas demander ce que le
  Maroc ou le serveur sait déjà**.

Visites (`claude-memory/visites-decisions-l5.md`) : créneau heure + durée ; visite = seule source du rendez-vous ;
WhatsApp en un toucher (auto seulement avec la clé) ; signature facultative + compte rendu PDF **sans prix**.
Autres goûts transverses : « stop deploying yourself » (CLAUDE.md : la session s'arrête au merge, sauf l'exception
calepinage du 06/12), « le directeur peut tout » (`directeur-peut-tout.md`), textes sans jargon.

---

## 6. Pièces réutilisables telles quelles pour les Chantiers

| Pièce | Chemin | Usage Chantiers |
|---|---|---|
| Brief commun des lanes de construction | `docs/audits/l5-calepinage/T2/brief-lanes.md` (+ gabarit `.claude/skills/go-deep/gabarits/brief-lane.md`) | à recopier : worktree isolé, base = branche d'intégration, test rouge d'abord, tâches à 14 clauses, `audit_tache.py`. ATTENTION : cite des chemins Windows `C:\dev\taqinor-os\…` à adapter. |
| Brief commun des relecteurs | `l5-calepinage/T2/brief-relecteurs.md` ; `l5-questionnaire/brief-relecteurs.md` (44 l., plus court) ; gabarit `gabarits/brief-relecteur.md` | juger le PRODUIT à l'écran ; gravité S1-S4 ; verdict FIDÈLE/PROCHE/ÉLOIGNÉ/ABSENT ; aucun fichier produit édité. |
| Brief de consolidation | `T2/brief-consolidation.md` ; `gabarits/consolidation.md` | constats → classes → tâches par lots. |
| Registre machine | `gabarits/registre.md` ; forme vivante `l5-calepinage/registre/{constats,evenements}/*.jsonl`, `l5-questionnaire/registre.md` | constats `T<n>-<relecteur>-<nnn>` ; événements à listes fermées (consolidation, correction, contre-vérification `ok/partiel/non-fait/faux/regression/deja-present`, rejeu, disjoncteur) ; un écrivain par fichier. |
| État, contrat, régime, instrument | `gabarits/etat.md`, `contrat-de-sortie.md`, `regime.md`, `instrument-de-revue.md`, `fiche-invariant.md` | pour `etat.md` / `contrat-de-sortie.md` de `l5-chantiers/`. |
| Fiche d'instrument (pile privée) | `l5-calepinage/T2/instrument.md` | pile `l5cal` : base clonée, MinIO/Celery à soi, comptes de revue, `.env` forcé jamais le vrai. Scripts de lancement NON dans le dépôt (scratchpad). |
| Capture + mesures sans pile Docker | `l5-questionnaire/capture.mjs` (275 l.) | parcourt la page en répondant, une capture par écran, `measure()` DOM : cibles < 44 px, défilement, tailles de texte, texte FR en AR/EN ; env `TAG/TOKENS/LANGS/VIEWS_ONLY/WEBKIT/ONLY_WEBKIT`, sortie `captures/<TAG>/` ; vues mobile 390×844 tactile ×2 et bureau 1440×900. `require` pointe sur `C:/dev/taqinor-os/frontend/package.json` : à adapter. |
| Faux serveur d'API | `l5-questionnaire/mock-api.mjs` (103 l., port 8791) | http natif ; charge un `contract_samples/*.json` réel et sert des jetons (`res`, `pro`, `agri`, `interne`) ; enregistre `posts.jsonl` (golden K10). Pour Chantiers : à réécrire sur `apps/installations/contract_samples/` (non lu ici). Chemin du contrat codé en dur sur un worktree : à adapter. |
| Rendu maquette ↔ réel | `frontend/e2e/calepinage-maquettes.spec.js` + `.banc.js` + `.libelles.json` | le modèle exact pour une spec `chantiers-maquettes.spec.js` : lit `canvas.json`, rend `file://`, planches `v2 | réel`, libellés fixes qui font échouer. |
| Mesure d'écran + cliquet | `frontend/e2e/calepinage-mesures-ecran.spec.js` + `.baseline.json` | compte contrôles/tailles de texte, plafond figé sur la maquette. |
| Modèle de maquette | `l5-calepinage/maquettes-v2/{Main,Telephone,Liste,Tablette}.dc.html`, `canvas.json`, `LANGAGE.md` | copier la coque (bandeau, rail, panneau, bouton doré), les jetons, la carte SVG ; une maquette tablette et deux téléphone (relevé de visite, « montrer au client »). `maquette.html` du questionnaire = modèle pour une maquette à deux directions A/B à comparer avant de choisir. |
| Gel avant de toucher | `apps/visites/tests/test_l5_gel.py` + `tests/golden/*.json` ; goldens ACAL382-383 | figer chiffres et gestes avant lanes ; régénération seulement par variable d'environnement nommée au contrat (K10). |
| Mesure du contrat | `lot11/contrat-de-sortie-mesure-2026-12-04.md` | tableau K | valeur | verdict | commande, et « ce qu'il faut pour passer » : forme à reprendre à chaque tour. |
| Test utilisateur complet | `l5-calepinage/T4/plan-test-utilisateur.md`, `T4/couverture.md` (table élément × scénario × moteur/taille/thème/rôle, « NON COUVERT » listé avec sa raison), `T4/preremplissage.md` | pour le parcours chantier (devis accepté → chantier → facture → SAV). |
| Oracles du plancher | `.claude/skills/qa-explorer/SKILL.md` (étape 2 oracles 1-10, étape 3 règles 1-12) | tout oracle déclenché = un constat. |
| Agents légers | `.claude/agents/lane-legere.md`, `relecteur-leger.md`, `verificateur-leger.md` | modèle explicite à chaque appel, bloc d'ancrage verbatim, ≤ 5 tâches par lane, un agent à worktree par message. |
| Coût | `.claude/skills/go-deep/outils/cout_session.py` | mesure à chaque merge. |

### Ce qui N'EXISTE PAS et devra être écrit pour Chantiers
- Aucun script de capture/rendu de maquette hors de la spec Playwright calepinage ; aucun `support.js`.
- Les scripts de l'instrument (lancement, semis, comptes) sont dans le scratchpad des sessions précédentes, pas dans
  `scripts/` (`go-deep-l4-l5.md` « Pas encore fait »).
- Aucun brief de recherche web de la forme « avis d'utilisateurs, ≥ 40 sources, ≥ 120 points » n'a été retrouvé :
  `brief-recherche.md` de `l5-chantiers/` est le premier de cette forme.
- Pas de maquette pour les Visites ; aucune référence « parcours » qui touche les Chantiers n'a été lue ici (les
  parcours PA/PF de `docs/audits/METHODE.md` sont hors de cette lane).

---

## 7. Plan de reprise suggéré pour Chantiers (déduit des sections 1-2, à confirmer par la lane de synthèse)

1. Tour 0 : régime (EXISTANT/MIXTE), mesure du poste, quota, claims, contrat K1-Kn écrit avant tout relecteur.
2. Recherche (utilisateurs d'abord) → inventaire de l'existant → **langage visuel écrit AVANT les maquettes**.
3. Maquettes : coque + deux écrans de référence faits par l'orchestrateur ; le reste en lanes ; téléphone chef
   d'équipe et « client » inclus ; format `.dc.html` statique à tailles natives + `canvas.json`.
4. Le brief de comparaison (spec `*-maquettes.spec.js` + libellés) existe AVANT les tâches d'écran.
5. Tâches : une première tâche de coque jugeable ; une tâche = une partie jugeable face à la maquette.
6. Relecteurs neufs par tour, `ok` ré-attaqués, verdict par écran, lots, critique finale, fusion, le tout sans
   déployer sauf consigne contraire.
7. À poser à Reda en UN lot après le tour 0 (recommandation d'abord) ; ne reposer aucune question de la section 5.2.

Preuves de cette lane : fichiers lus dans cette session (liste en tête de chaque section) ; comptes d'URL, d'attributs
`style`, de `class=` et tailles obtenus par `grep`/`wc` sur les fichiers cités. Non lu en entier (par consigne) :
`etat.md` (2 654 lignes, lu par titres + lignes 1-200 + point final du 23/11), `RAPPORT-FINAL` (sections 1-3, 7.4, 8-10),
`T2/R1`/`R2` (sections clés), `registre/` (forme seulement), `lot11/` à `lot40/` (noms de fichiers seulement).
