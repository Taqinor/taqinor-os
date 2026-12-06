# Lot 22 — verdicts opus sur la trace R72 (06/12/2026)

Trace jugée : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R72.md` (rejeu en direct, code servi `main` `702c2e3f5`).
Pièces relues : `C:/dev/taqinor-pile-revue/tmp/preuves/R72/` (captures PNG ouvertes une à une pour les clauses qu'elles portent, JSON réseau / DOM relus).
Code lu à `702c2e3f5` (`git show 702c2e3f5:<fichier>`) ; écart `702c2e3f5..HEAD` sur les fichiers touchés : seuls `roof-tool-pro11.ts` (ACAL1422, R41-1, R56) et `obstaclesUi.ts` (0fc25a6ac, focus Tab) bougent, aucun ne touche une clause ni un défaut ci-dessous.
Aucun test n'a été lancé : les tests cités sont TROUVÉS et leur assertion LUE, pas vus verts.

## Verdicts

| tâche | verdict | preuve (trace, capture, test) | reste (geste ou défaut) |
|---|---|---|---|
| ACAL441 | **sans réserve** (sur le texte amendé par D-ACAL-193, amendement présent dans HEAD par 77dd9d3f7, absent d'origin/main) | j1_1 / j1_2 / j1_3 regardées ; DOM : dégradé CSS rgb(31,59,115) → rgb(94,196,182) → rgb(245,158,11) = `shadingEngine.ts::couleurAccesActive` (0 / 0.5 / 1, `RAMPE_ATELIER`) ; extrémités nommées ; période « année » puis « décembre » suit le sélecteur ; légende absente (null) à l'extinction = `legendeAcces.ts::poserLegendeAcces` | Le titre en gras du plan (l.802) dit encore « rouge → jaune → vert … `solarAccessColorRGB` » : amendement A1 ci-dessous à reporter au titre. Les couleurs sont un dégradé CSS du DOM, pas du WebGL : l'absence de GPU de la pile ne les invalide pas. |
| ACAL501 | **sans réserve** | Accès 100 % → 96,7 % après la haie ; GET layout : un objet `kind:'ligne'` à 2 points (longueur ~19,9 m recalculée), heightM 3, epaisseurM 0,5, centre calculé ; rechargement : 96,7 % et la ligne restent ; « aucune simulation demandée » écrit dans la trace, aucun appel de simulation dans le journal réseau. | Défauts D9, D10 (dessin et libellés), hors clauses. |
| ACAL496 | **non cochable** | Vu : refus sans date ; hauteur ~11,1 m avec soleil 47,8° (recalcul : 10,03 m × tan 47,88° = 11,05 m) ; heure 25 refusée. Test trouvé, non lancé : `apps/web/tests/shadingWJ19.test.ts` l.54 « ACAL496 — sans date ni heure … » (cas ['2025-03-21', null] inclus). | Clause « sans heure » (date + source présentes, heure vide) jamais jouée alors qu'elle est rejouable (donc D-ACAL-183 ne s'applique pas). Geste : 609 Expert › Toit, date 2026-03-15 + source, vider l'heure, armer « Mesurer une hauteur par son ombre », deux clics → attendu : le motif du plan (`shadingEngine.ts::declarationSoleilPriseDeVue`, `heure === ''` → MOTIF_SOLEIL_PRISE_DE_VUE_ABSENT) et aucune ombre ajoutée. |
| ACAL506 | **non cochable avant amendement** | Vu : chaque format collé donne une seule ligne « Coordonnées collées » ; hors bornes refusé ; texte non numérique part au géocodeur ; centrage zoom 19. | Le texte dit « sans requête réseau » : 2 GET de géocodage inverse partent (contrôle de pays ACAL507, `lieuDansLePays`). Le texte dit « Persistance : n/a » : `mapDraw.ts::selectSuggestion` → `provenanceEpingle.ts::localiserSite` écrit `siteLocalise` (contrat T4-U4-013), le document devient modifié. Amendement A2. Verdict antérieur concordant : tri-corriger-dabord-a (« FAUX, texte à réaligner »). |
| ACAL1447 | **sans réserve** | j6_b : « supposée » avant mesure ; j6_d : « hauteur du bâtiment : 6 m (mesurée au télémètre) » pour le toit et pour le Poteau ; zones du document sans buildingId ; « aucune simulation demandée » écrit. Lève la réserve de lot22-c (trace plus ancienne). | — |
| ACAL1444 | **sans réserve** | 290 × 220 px, libellés 12 px, graduations 0/30/60/90, « 90° » entier ; mode sombre réellement différent (j6_f clair/sombre, j7_a regardées). Lève la réserve de lot22-d (sombre non vu). SVG du DOM, pas WebGL. | Défauts D2, D7, D8 hors clauses. |
| ACAL1410 | **non cochable** | Vu : champ adresse Guidé 721 × 44 et « Localiser » 99 × 44 ; 0 × 0 une fois le toit posé ; Expert 713 × 44. | « Agadir » non centré (pas de clé de géocodeur sur la pile) ; la saisie envoyée était « CasablancaAgadir » (champ non vidé) ; capture côte à côte avec la maquette absente. Geste : pile avec une vraie clé MapTiler, Guidé, calepinage neuf, vider le champ, « Agadir » + Localiser, la carte centre, capture à côté de `docs/audits/l5-calepinage/maquettes-v2/Main.dc.html`. Même réserve que lot22-d. |
| ACAL719 | **non cochable** | Vu : « 12 h solaire (13 h 45 heure légale) … 11 février 2026 (année en cours) » ; 12 h 36 le 15/07/2027 ; 9 h → 10 h 45 ; 15 h → 16 h 45 ; infobulle ; un appel `soleil-legal` par date (3 dates, 3 appels : écarts 28,2 / 104,6 / 36,4 min) ; repère de course « 12 h solaire = 12 h 28 légale » le 2028-12-20 conforme à l'écart serveur 28,2. Test trouvé, non lancé : `frontend/src/features/calepinage/HeureLegale.test.jsx` l.66 « 409 (fuseau non saisi) … » (assertion lue : motif « heure légale non calculée : fuseau du site non renseigné », pas de « 13 h », lien `/calepinage/reglages#site`). | Clause « fuseau absent » (409) non jouée. Elle est rejouable sur la pile (lire le fuseau de la société, l'effacer, rejouer, le restaurer ; confiée à R83), donc le test nommé ne suffit pas (D-ACAL-183 = clauses non rejouables). Amendement A3 sur « année courante ». |

## Amendements proposés (texte exact)

- **A1 — ACAL441** (titre, l.802), remplacer le titre en gras par : « Une légende graphique de la carte d'accès solaire (rampe bleu → turquoise → or de la palette de l'atelier, D-ACAL-193, extrémités nommées) s'affiche sous la bascule quand la carte est allumée ; fini quand la rampe est construite par `couleurAccesActive` (palette active : atelier bleu → or ; site = `solarAccessColorRGB`) et disparaît à l'extinction ». Dans le Given : « dont les couleurs sont `couleurAccesActive(0)`, `(0.5)`, `(1)` ».
- **A2 — ACAL506**, remplacer le « fini quand » par : « fini quand « 33.5731, -7.5898 » propose une ligne « Coordonnées collées » qui centre la carte à ce point sans AUCUNE recherche d'adresse au géocodeur (seuls les deux géocodages inverses du contrôle de pays d'ACAL507 partent) ; le choix marque le site localisé par « adresse » (`siteLocalise`, T4-U4-013), l'épingle ne change pas ». Remplacer « Persistance : n/a » par « Persistance : `siteLocalise` du document ».
- **A3 — ACAL719**, remplacer « le jour de l'année devient une date avec l'année courante » par « l'année dite est celle du champ date de la barre (ACAL1640) » (code : `HeureLegale.jsx` l.54-59 lit l'année du champ ; « (année en cours) » seulement si c'est l'année en cours, l.152).

## Points du relecteur

- ACAL441 rouge→jaune→vert contre D-ACAL-193 bleu→or : le code servi suit D-ACAL-193 ; amendement A1.
- ACAL719 sans « fuseau absent » : non cochable, la clause est rejouable.
- Pas de GPU : la légende 441 est un dégradé CSS, le diagramme 1444 est un SVG ; aucune couleur WebGL (3D, carte de chaleur) n'est revendiquée par une tâche cochée ici.
- Sauvegarde qui déclenche une simulation serveur : la trace écrit « aucune simulation demandée » pour 501 et 1447 ; le journal réseau relu ne montre pas d'appel de simulation. Côté serveur, rien n'a été vérifié (pas d'accès aux journaux serveur).

## Tri des défauts (gravité : chiffre ou message faux > blocage > confort > esthétique)

| # | défaut | statut | cause (`fichier::symbole` à 702c2e3f5) | gravité |
|---|---|---|---|---|
| D5 | « Cliquez les coins pour fermer » affiché alors qu'un toit existe déjà | RÉEL | `apps/web/src/scripts/roofPro11/mapDraw.ts::flyToCenter` (l.1589-1594, `setStatus(t.clickCornersToClose)` sans condition) | message faux |
| D11 | « Hypothèse de prise de vue affichée ci-dessus — pas une mesure. » alors que la mesure est déclarée | RÉEL | `apps/web/src/scripts/roofPro11/shadingUi.ts` l.1444 | message faux (faible) |
| D1 | Date sans source : le refus parle de « date et heure » | RÉEL (conforme au texte du plan, mais trompeur) | `mapDraw.ts::ensureImageCaptureFields` (`valider` → `poserImageCapture(null)`) puis `shadingUi.ts::imagerySun` | message faux (faible) |
| D2 | Libellés qui se chevauchent dans la Course du soleil | RÉEL | `frontend/src/features/calepinage/SunDiagram.jsx::SunDiagram` (placement des `<text>` l.143-185) | confort |
| D3 | Champs Expert (date de prise de vue) visibles en Guidé quand l'adresse a le focus | DÉCISION (ACAL1904, 55dcc5b92) | `frontend/src/styles/calepinage/50-coque-atelier.css` l.310-312 | confort ; libellés collés aux champs : esthétique |
| D4 | Choisir des coordonnées collées rend le document modifié | DÉCISION (contrat T4-U4-013) | `mapDraw.ts::selectSuggestion` → `provenanceEpingle.ts::localiserSite` | confort |
| D6 | Date de scène en 2028 | RÉEL / DÉCISION (CALX119, ACAL1640) | `apps/web/src/scripts/roof-tool-pro11.ts::SCENE_DATE_REF_YEAR` (l.3749) | confort |
| D9 | Haie dessinée comme un point | RÉEL | `apps/web/src/scripts/roofPro11/obstaclesUi.ts::redrawEnvironment` (l.574-584, un `Point` au centre pour tous les types) | confort |
| D10 | Champs de l'environnement sans libellé (placeholder seul) | RÉEL | `obstaclesUi.ts::renderEnvList` | confort / esthétique |
| D7 | « 2.5 m » avec un point décimal | RÉEL | `frontend/src/features/calepinage/CourseSoleil.jsx::CourseSoleil` l.140 | esthétique |
| D8 | Graduations à 2,78:1 de contraste | RÉEL | `SunDiagram.jsx::SunDiagram` `fill="#8f9bb8"` l.143 et l.151 | esthétique |

Aucun de ces défauts n'est corrigé dans `origin/main..HEAD` (diff `702c2e3f5..HEAD` relu sur les fichiers en cause). Aucun « NON REPRODUIT ».

## Ce qui n'a pas été vérifié

- Aucun test lancé (shadingWJ19, environment.test l.55-73, shadingUi.test l.560, HeureLegale.test l.66) : trouvés, assertions lues, pas vus verts.
- Date de Ramadan (ACAL719) non jouée par la trace.
- Mode sombre avec 3 obstacles non vu.
- Absence de simulation côté serveur non vérifiée (journal réseau du navigateur seulement).

COCHABLES: ACAL441=preuves-R72.md ACAL501=preuves-R72.md ACAL1447=preuves-R72.md ACAL1444=preuves-R72.md
