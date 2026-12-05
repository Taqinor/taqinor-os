# Vérification des preuves P11 (relecteur neuf, pile 2a28c75b2) — vérificateur indépendant, 2026-12-05

Sources relues : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P11.md` ; captures et JSON de
`C:/dev/taqinor-pile-revue/tmp/preuves/P11/` (ouvertes : p1_ph_pan, p1_tab_pan, c1_ph_0, c2_ph_chromium, e8_ip_1,
e8_ipad_1, d1_6000 ; JSON p1_ph, p1_tab, e8_ip, e8_ipad, c1, d1) ; lignes ENTIÈRES de `docs/plans/PLAN_AUDIT_CALEPINAGE.md`
(l. 1412, 1415, 1614, 1808, 1827, 1829, 1882) ; code de la tête `dev-lot13` (03bd0085d).
`git merge-base --is-ancestor 450b5df14 2a28c75b2` → « NOT in pile » : la pile rejouée N'A PAS le bandeau d'installation
muet (le script `lib2.mjs::pwa` ferme le dialogue à la main) ; elle n'a pas non plus 3ab4a6cb7 (ACAL1808, voir B).

## A. PROUVÉE

### ACAL1818 — COCHABLE
| clause | preuve |
|---|---|
| WebKit iPhone 13, étape Panneaux : zone tactile ≥ 44 px | `p1_ph.json` `heure:[71,454,178,44]` (WebKit, `devices['iPhone 13']`), mais à 390 × 664 et non 844 ; sans effet : `52-etape-panneaux.css::.cal-pan-heure` fixe `height: 44px; padding: 19px 0`, aucune règle par hauteur d'écran (seul `@media (orientation: landscape) and (max-height: 520px)` dans 58-telephone.css, hors cas) |
| `/client` à 390 × 844 : ≥ 44 px | `c1.json` ph : `["INPUT","cal-pan-heure",165,44,…]`, WebKit iPhone 13 390 × 844 |
| la piste garde sa finesse | piste 6 px (`background-clip: content-box`) ; vue fine sur p1_ph_pan.png et c1_ph_0.png |

### ACAL1979 — COCHABLE AVEC RÉSERVE
| clause | preuve |
|---|---|
| 1180 × 820 tactile | `p1.mjs` : WebKit, `hasTouch`, `isMobile`, 1180 × 820 |
| panneau flottant à droite | `p1_tab.json` `drawer:[820,160,344,644]` ; p1_tab_pan.png : feuille à droite, coins arrondis |
| « 344 × 712 environ » | 644 ≠ 712. La justification de la trace (« maquette fait foi », D-ACAL-179) est FAUSSE : `Tablette.dc.html` pose le panneau `top: 92px; bottom: 16px; width: 344px` = 344 × 712, la maquette et le texte disent la même chose. Les 68 px manquants = le bandeau « Site non localisé » (lead non localisé choisi par le relecteur) : 92 + `--cal-alertes-h` (≈ 52 + 16) = 160 (`BandeauxCoque.jsx::usePublierHauteurAlertes`, ACAL1907). Écart dû aux données, pas au code. |
| légende et soleil en bas de carte, sans couvrir le toit | `p1_tab.json` légende (117,713), curseur (413,754) ; capture : bas gauche et bas centre, les 4 panneaux au centre non couverts |
Réserve / geste : rejouer sur un calepinage LOCALISÉ (le 2030 de la tâche ou un équivalent sans bandeau d'alerte), 1180 × 820 tactile, étape Panneaux : lire 344 × 712 ; mettre la capture à côté de `Tablette.dc.html` (demandé par la tâche, absent de la trace).

### ACAL1837 — PAS COCHABLE
| clause | preuve |
|---|---|
| planche v1 \| v2 \| réel à la taille native | absente (seule c1_ph_0.png, le réel) |
| verdict FIDÈLE/PROCHE/… d'un relecteur neuf, OU chaque écart restant listé avec sa correction chiffrée | la trace dit « écarts de détail notés » sans en lister AUCUN |
| chaque écart mesuré des deux côtés (boîtes, textes, rayons, couleurs, nombre de commandes) | réel seulement : Retour 167 × 54, Envoyer 183 × 54 (`c1.json`) ; carte bleu nuit ≈ 357 × 83 et puce titre ≈ 312 × 54 lues sur la capture (maquette : 358 × 178 et 184 × 54) ; aucune mesure côté maquette, aucun rayon ni couleur |
| (1) attente présentable | NON prouvée : à 25 s sous WebKit, ciel vide, ni silhouette ni « La vue 3D se prépare… » ni plan dessus (c1_ph_0.png) ; Chromium rend la 3D (c2_ph_chromium.png) |
| donnée non servie absente ou « à renseigner », jamais fabriquée | PROUVÉE : production non servie dite « Production : calculée à la mise à jour de la conception. », pas de pilule Estimation ; 30 panneaux × 715 Wc = 21,45 kWc traçable |
Geste : `npx playwright test e2e/calepinage-maquettes.spec.js` (planche v2, ACAL1806) sur un calepinage à 4 panneaux, 390 × 844, puis lister chaque écart (attente, carte 358 × 178, puce 184 × 54, conseil, boutons) avec ses deux mesures ; sur appareil réel pour l'état d'attente.

## B. DÉFAUTS

### ACAL1272 — CONFIRMÉ (téléphone : corrigé dans le code APRÈS la pile ; tablette : NON corrigé)
- Téléphone 390 × 664 (e8_ip_1.png) : « Terminer le tracé » / « Annuler le dernier point » (y 464–508) ont le haut sous la barre d'outils (≈ 430–483) et le bas sous le tiroir réduit (dès 504). Correction de la trace : `e8_ip.json` donne `topEl: "SELF"` pour les deux (le centre tombe dans la fente libre) ; le recouvrement se voit sur la capture, pas par `elementFromPoint`.
  Cause : `51-etape-toit.css` `.rp9-map-wrap > div:has(> #rp9-finish) { bottom: 92px }` ignore le tiroir de 96 px. Corrigé à la tête par 3ab4a6cb7 (ACAL1808) : `56-coque-responsive.css` (bloc ≤ 639 px) l. 340 `bottom: calc(var(--cal-tiroir) + 28px + 56px + 12px)`. Absent de la pile : à rejouer sur une pile ≥ 3ab4a6cb7.
- Tablette 820 × 1180 (e8_ipad_1.png) : la carte « Soleil » couvre « Terminer » (`e8_ipad.json` `topEl: "DIV.cal-carte-flottante cal-toit-s…"`), la barre d'outils couvre le bas des deux boutons.
  Cause : `56-coque-responsive.css` bloc `(min-width: 640px) and (max-width: 1023px)` l. 480 `.cal-toit-soleil { bottom: calc(28px + 56px + 12px) }` (= 96 px) contre `51-etape-toit.css` l. 413 `#rp9-finish` à `bottom: 92px` : même bande. Aucun commit depuis la pile.
  Correctif attendu : dans ce bloc tablette, `.cal-coque .rp9-map-wrap:not([data-plein-ecran='1']) > div:has(> #rp9-finish) { bottom: calc(28px + 56px + 12px + 56px + 12px); }` ;
  et un test `themeAtelier.test.mjs` « tablette étroite : #rp9-finish au-dessus du repère Soleil ».
- Clause 3 (un tap au bas de la carte pose un coin) : vue (points (82,492) et (166,936) posés, `e8_*.json`).

### ACAL1807 — CONFIRMÉ, et plus grave que la trace
- Clause 1 fausse même en chiffres : `p1_ph.json` `map:[0,245,390,355]` mais `drawer:[0,504,390,96]` : la carte VISIBLE va de 245 à 504 = 259 px < 299 (la trace compte la part sous le tiroir). Le bandeau « Site non localisé » (124–245) vient du lead choisi, hors Given ; sans lui la zone ferait ≈ 384 px, mais les pièces restent.
- p1_ph_pan.png : aucun panneau visible ; la carte de chiffres (257–415), la pastille « Imagerie satellite indisponible » (posée dessus), la légende (≈ 330–416) et le lecteur du soleil (436–492) couvrent toute la zone.
- Bande de chiffres : 2 colonnes « Panneaux 4 | Puissance 2,86 kWc » + la phrase des deux tailles sur 2 lignes, coupée par la pastille.
  Cause : `56-coque-responsive.css` bloc ≤ 639 px l. 287–301 (`.cal-pan-puce` `white-space: normal`, hauteur auto) qui reçoit `EtapePanneaux.jsx` l. 568 `<p className="cal-pan-puce-phrase">` ; la pastille d'état est posée à `top: 88px` (l. 321–326) en supposant une puce d'une rangée ; légende à `bottom: 88px` (l. 163 du bloc). Aucun correctif depuis la pile (`git diff 2a28c75b2 HEAD` sur ces règles : seul 3ab4a6cb7, étape Toit).
  Correctif attendu : au téléphone, sortir `.cal-pan-puce-phrase` de la puce (dans le tiroir ou « Pourquoi ce chiffre ? ») pour une puce d'UNE rangée, et ranger légende + pastille d'état dans le lecteur du soleil ou derrière un bouton ;
  et étendre `e2e/calepinage-atelier-telephone.spec.js` (carte visible = haut du tiroir − bas du bandeau ≥ 299 px, centre du toit sans pièce).
- Clauses (2) tiroir réduit + poignée + « Étape 2 sur 5 » + bouton or : vues. « La poignée bascule réduit ↔ pleine hauteur » : NON jouée (la trace ne la cite pas).

## C. NON JOUÉES — geste et données
- ACAL1839 clause 2 : la trace la lit mal (« aucune légende sur /client »). La clause vise l'ATELIER : « l'atelier garde ses matériaux de travail ; la teinte d'ensoleillement reste quand la légende est allumée ». Geste : Chromium 1440 × 900 (WebKit headless ne rend pas la 3D), `/calepinage/<id>` étape Panneaux, « 3D », bouton « Ensoleillement de chaque panneau » allumé : panneaux teintés (ombrage → plein soleil) et matériaux de travail, à comparer à `/client` (jeu « presentation », `scene3d.ts::panelMatSet`). Jouable, données existantes (235, 30 panneaux).
- ACAL1807 menu déroulant 44 px : le menu n'est pas un `select` ; c'est le bouton `cal-pan-module` (304 × 64 en tablette, `p1_tab.json`), caché dans le tiroir réduit. Geste : 390 × 664, étape Panneaux, toucher « Agrandir ou réduire le panneau du bas » (147,513), mesurer `.cal-pan-module` ; retoucher : le tiroir revient réduit (même geste = la clause de la poignée).
- ACAL1275 clauses 2–3, et aussi la clause 1 : PAS prouvée par la trace. `d1.json` : aucun POST `generer-devis` dans le réseau (seuls layout 200, roof-image 201, brouillon DELETE 200) ; le texte « Données insuffisantes… » était DÉJÀ dans la page à 600 ms (région d'état du bandeau, pas un résultat) ; d1_6000.png montre « Ce point bloque le devis : à régler avant de le générer » ; et le layout a été ENREGISTRÉ (« Enregistré à 02:26 ») : la conception n'était pas inchangée.
  Prémisse « il faut un lead avec facture » : fausse. `services/devis.py::_garde_taille` pose la question pour un lead SANS facture (motif `facture_absente`, le Given de la tâche) ; avec facture, seulement si la pose dépasse 2 × la cible (`pose_sur_cible`). Le 409 annule le devis dans la transaction : rien n'est écrit tant qu'on ne touche pas « Confirmer et générer ».
  Pile (GET en lecture, 2026-12-05) : 98 calepinages avec lead, posés, sans devis ; les leads de 238/1508 n'ont pas de facture (absent de la liste des leads à facture) mais 238 porte un point bloquant (Résultats « 1 à régler »). Geste : sur un duplicata sans point bloquant (à vérifier à l'étape Documents ; `points_a_regler` vaut `None` pour la plupart, non lisible par l'API), ouvrir, attendre « Enregistré », ne rien toucher, 390 px, Documents, « Générer le devis » : pas de toast « Aucun changement », cadre `cal-devis-confirmation-taille` ; ne PAS confirmer ; puis « Enregistrer » : toast « Aucun changement ». Sinon régler d'abord le point bloquant de 238 (écriture sur duplicata). Candidat non vérifié : 235 ou 242 (30 panneaux, lead à facture) si la cible du lead est ≤ 15 panneaux.

## D. Le 403 en console
Rejoué (Chromium, script `C:/Users/kasri/AppData/Local/Temp/claude/s/764214623776/scratchpad/n403.mjs`, réponses ≥ 400) :
`/calepinage/246` → `[403,"GET","https://api.maptiler.com/maps/hybrid/style.json?key=***"]` ; `/calepinage/235/client` → le même, seul.
Ce n'est pas une route refusée au rôle : c'est le style satellite MapTiler refusé à la clé factice de la pile (`apps/web/src/lib/roofConfig.ts` l. 33 ; repli prévu `STATUT_IMAGERIE_INDISPONIBLE` / `styleSansImagerie`, ACAL377). PAS un défaut du produit (artefact de la pile, annoncé dans ACAL1807 « clé factice ») ; le second 403 vu dans les JSON WebKit de l'atelier n'est pas reproduit sous Chromium (non identifié).

## Non couvert
Rendu WebKit réel/appareil ; ACAL1839 clause 1 (hors demande) ; la vérification qu'aucun calepinage de la pile n'a de point bloquant ; aucun rejeu d'ACAL1272 sur une pile ≥ 3ab4a6cb7.
