# Vérification des preuves P16 (lot 12, u) — relecture en lecture seule

- Trace relue : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P16.md` (non suivie, 23 lignes).
- Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P16/` (pile servie à 2a28c75b2).
- Tête vérifiée : `dev-lot13` = 732c02a7c ; 2a28c75b2 en est un ancêtre (`git merge-base --is-ancestor` : ANCESTOR).
  `git diff --stat 2a28c75b2 dev-lot13` sur les fichiers en cause (PanneauSeries.jsx, export_csv.py, deposerImage.js,
  scene3d.ts, legendeAcces.ts, CourseSoleil.jsx, rapport_ombrage.py, ombrage_chaines.py) : un seul changé,
  `roof-tool-pro11.ts` (4+/5-, rien sur la capture de la carte). Ce qui suit vaut donc aussi à la tête.
- Lignes des tâches : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` l. 1597 (1621), 1671 (1447), 1694 (1534), 1726 (1637),
  1749 (1660), 1811 (1821), 1847 (1929), lues en entier.

## PROUVEE

### ACAL1821 — RÉSERVE (pas de geste à rejouer, une décision à prendre)
Preuve : `e3.mjs` (copie 255 d'un B2, Expert › Panneaux, carte allumée, « Année entière » puis « Décembre »),
`e3.json` (texte de la note et HTML de la légende), `e3_annee.png`, `e3_decembre.png` (relues).

| clause | tient ? | preuve |
|---|---|---|
| fini quand la note ne dit plus « vert / rouge » | oui | `e3.json` M.annee.note et M.decembre.note : « teinte de chaque panneau selon la légende ci-dessous, de l'ombre (0 %) au plein soleil (100 %) … », aucun nom de couleur |
| « à l'ombre (0 %) » et « plein soleil (100 %) » séparés aux deux bouts | oui | HTML : `display:flex;justify-content:space-between` avec deux `<span>` ; les deux captures montrent les bornes à gauche et à droite sous la barre |
| Given B2, année puis décembre | oui | copie 255 (client « Preuve-P16 B2 » dans `o255.txt`) ; « Période évaluée : année entière » puis « décembre » |
| Then « la note NOMME les couleurs de la palette active (lue de `couleurAccesActive`) » | non à la lettre | la note n'en nomme aucune et renvoie à la légende. C'est voulu : `apps/web/src/scripts/roofPro11/legendeAcces.ts::phraseCouleursAcces` ne garde « vert / rouge » que sur la palette du site, rien sur la palette de l'atelier (bleu nuit → or) |
| capture « s12-heat-annee-light » rejouée | oui | thème clair, vue année |

Réserve : la preuve tient pour « fini quand », pas pour la phrase du Then. Il faut soit accepter « selon la légende ci-dessous »
comme la façon de dire les couleurs (et corriger le Then), soit faire nommer les couleurs à la note. Rien à rejouer.

### ACAL1660 — RÉSERVE (constat nouveau dans le même PDF)
Preuve : `a1.mjs` (GET `rapport-ombrage.pdf` des copies 255 et 256), `ombrage_255.pdf` / `o255.txt`, `ombrage_256.pdf` / `o256.txt`.

| clause | tient ? | preuve |
|---|---|---|
| « Accès solaire moyen … % » arrondi | oui | o255 « Accès solaire moyen (%) 97,8 » ; o256 « 97,3 » |
| « minimum … % » | oui | o255 « 95,1 » ; o256 « 84 » |
| « chaîne 1 — accès solaire 79,7 % » (une décimale, plus de 16) | oui | o255 « Chaîne la plus faible du toit : chaîne 1 -- accès solaire 95,1 % », avant le pied « page 2 / 3 » (PA2.5 page 2) |
| Then : « les accès s'impriment en % à une décimale au plus » | non pour tout le PDF | même PDF, section « Moyennes mensuelles d'accès solaire » : en-tête « Moyenne d'ombrage (%) », valeurs « 0,969 », « 0,981 », … « 1,0 ». C'est une fraction présentée comme un %, avec trois décimales : exactement le défaut que corrige la tâche, dans un bloc voisin |
| moyen de téléchargement | à noter | PDF pris par l'API, pas par le bouton : suffit pour un rendu serveur |

Constat (correction, chiffre lu par le client) : `backend/django_core/apps/calepinage/services/rapport_ombrage.py::_table_moyennes_mensuelles`
imprime `nombre_tel_que_servi(m['moyenne_pct'])` (une fraction) sous `Moyenne d'ombrage (%)`. Ce bloc voisin a échappé
à la liste des jumeaux de la tâche (« la légende … déjà en % »). Aucune tâche du plan n'en parle (grep « Moyennes mensuelles » :
0 ligne). Plus petite correction : `valeur_imprimable(_en_pourcent(...))` comme `_bloc_pan`, et l'en-tête « Accès solaire moyen (%) ».
Autre point : la raison de la chaîne imprime « 95.1 % contre 99.3 % » avec un point
(`services/ombrage_chaines.py`, l. 318-319, `round(... * 100, 1)` dans une f-string).
Verdict : les clauses de « fini quand » sont prouvées ; on ne coche pas sans ouvrir une tâche pour les moyennes mensuelles.

### ACAL1447 — NON COCHABLE (la preuve ne joue pas le cas de la tâche)
Le sujet de la tâche est « un pan **sans** `buildingId` » lu par la convention `bat-sans-id`.
`c3.mjs` écrit `rl.buildings=[{id:'bat-1',hauteurM:6,source:'mesurée au télémètre'}]` **et**
`for (const z of rl.zones||[]) z.buildingId='bat-1'`. Le pan nomme donc son bâtiment, et l'ancien code
(recherche par `zone.buildingId` seul) affichait déjà « hauteur du bâtiment ». Si `buildingId` avait sauté,
`idBatimentDuPan('')` = `'bat-sans-id'` ≠ `'bat-1'` (`apps/web/src/scripts/roofPro11/batiment.ts::idBatimentDuPan`, l. 77-79,
et `frontend/src/features/calepinage/CourseSoleil.jsx::CourseSoleil`, l. 130-131), et « après » serait resté « supposée ».
Le texte « après » de `c1_apres.txt` / `c1_apres.png` prouve donc que `buildingId='bat-1'` a été gardé : on a vu le chemin d'avant.
La clause « supposée seulement quand rien n'est saisi » est vue (`c1_avant.txt`).
Geste à rejouer : sur une copie, GET `layout/`, `roof_layout.buildings = [{id:'bat-sans-id', hauteurM:6, source:'mesurée au télémètre'}]`,
**supprimer** `buildingId` de chaque zone, POST `layout/` avec `If-Match: <empreinte_document>`, puis vérifier par un GET
qu'aucune zone ne porte `buildingId`. Recharger, Toit › Avancé › Course du soleil : lire « hauteur du bâtiment : 6 m
(mesurée au télémètre) » pour le toit et pour « Cheminée — ».

## DEFAUT

### ACAL1637 — confirmé, toujours là à la tête
Clause fausse : « fini quand l'export refusé dit … **sans la clé `acces_modules` en tête** ».
`s2_apres.png`, 4e carte « Ombrage module par module (CSV) », copie 261, texte lu sur la capture :
« acces_modules : Aucun accès solaire par module n'est enregistré : saisissez un obstacle avec sa hauteur dans l'atelier puis enregistrez. »
La consigne est juste ; la clé brute est en tête.
- Code fautif : `frontend/src/features/calepinage/atelier/PanneauSeries.jsx::PanneauSeries`, l. 252
  `{sortie.champ ? \`${sortie.champ} : \` : ''}{sortie.motif}`. Le serveur
  (`backend/django_core/apps/calepinage/services/export_csv.py::_export_ombrage_modules`, l. 432-435, `champ='acces_modules'`)
  renvoie `{acces_modules: [motif]}`, et `lireRefus` en tire la clé.
- Cause : l'écran met devant le motif le nom technique du champ renvoyé par le serveur. Le test rouge de la tâche
  (`test_acal_export_csv_fraicheur.py`, l. 138-139) ne lit que le texte du serveur, d'où le défaut passé.
- Plus petite correction : l. 252, n'afficher que `{sortie.motif}` et garder la clé en attribut (`data-champ={sortie.champ}`).
  Côté serveur, impossible sans casser le 409 : `acces_modules` fait partie de `CHAMPS_D_ETAT` (`views/export_csv.py`, l. 72-73).
  Conflit : `PanneauSeries.test.jsx` « affiche le motif du serveur sous le bouton et NOMME le champ » (CALX6, l. 203-210,
  `toHaveTextContent('points')`). Il faut le réaligner (lire `data-champ`) : c'est une décision CALX6 contre ACAL1637.

### ACAL1621 — confirmé, toujours là à la tête (sur 255 seulement)
`d2_255.json` : `images` passe de `[]` à `[{genre:'ombrage', attachment:11, …}]`. `img_255.png` (l'image déposée, prise par
`img.mjs`) : modules teintés or, sans barre 0-100 % ni libellé. La clause « avec la légende 0-100 % » est fausse.
Les autres clauses tiennent : modules teintés selon leur accès (or, quand la vue normale les montre bleus) ; vue d'origine
rendue (`d2_255_apres.png`, panneaux bleus) ; sans accès, un message et aucun dépôt (261 : `d2_261.json` ap = `[]`,
`d2_261_apres.png` « Rien à teinter : … »).
Erreur de la trace : elle dit que l'image de 261 n'a pas de légende, mais **rien n'a été déposé** sur 261.
- Code fautif : `apps/web/src/scripts/roof-tool-pro11.ts`, `renderCarteAccesHd` (l. 4269)
  = `shadingUi.avecCarteDAcces(() => scene3d.renderOffscreen(scale))`. `scene3d.ts::renderOffscreen` (l. 2735-2772)
  ne rend que la scène WebGL : la légende est du DOM (`#rp9-heatmap-legend`, `legendeAcces.ts::poserLegendeAcces`),
  pas dans le canevas.
- Cause : la capture prend le canevas 3D seul, et la légende HTML n'est jamais dessinée dans l'image.
- Plus petite correction : dans `renderCarteAccesHd`, recomposer le PNG sur un canevas 2D avec un bandeau en bas : dégradé
  `couleurAccesActive(0 / 0,5 / 1)`, « à l'ombre (0 %) » à gauche, « plein soleil (100 %) » à droite, période. Une
  fonction dans `legendeAcces.ts`, à côté de `htmlLegendeAcces`, pour une seule source des couleurs (≈ 25 l.). Test :
  `deposerImage` / `PanneauDocuments.test.jsx`, cas « l'image déposée porte la légende ».

## NON-JOUEE

### ACAL1929 — montage minimal
Seul blocage : il faut une simulation **qui aboutit sur le code corrigé**. L'export lit
`resultat.production.base.loss_passee_pct` (`services/export_csv.py::_lignes_de_provenance`, l. 211-229) ; les anciens
résultats ne le portent pas, d'où « non publiée » partout (`horaire_hits.txt`, calepinages 80, 97, 102, 105).
Montage : une copie à un seul pan ; dans les réglages de simulation **du calepinage** (pas de la société), « Fenêtre d'années
météo » réduite (1 an, `parametres.simulation.fenetre_annees`) pour passer sous la limite douce
(`tasks.py::LIMITE_DOUCE_SIMULATION_S` = 170 s) ; POST `simuler/` avec `{forcer:true}`, suivre `moteur/resultat/<job_id>/`
jusqu'à la fin, puis GET `export-csv/?quoi=horaire`. On attend : ligne « Pertes passées à PVGIS (%) » = la valeur
`base.loss_passee_pct` du résultat (et non « non publiée »), et « Détail des pertes » = les postes ou leur motif.
Le 4,200 du calepinage 2040 ne vaut que pour 2040 : comparer au résultat de la copie.
Remarque : sur la pile (2a28c75b2) le motif disait « 2 minutes » ; à la tête il dit « 170 secondes ».

### ACAL1534 — montage minimal
`services/plan_lestage.py::_preparer` exige trois choses : (1) un système de fixation résolu en `mode_pose` lesté
(`_systeme`, l. 52-66) ; (2) la section société `lestage` (Réglages › Lestage : `largeur_bande_rive_m`, `largeur_coin_m`,
`lest_rive_kg_par_module`, `lest_coin_kg_par_module` et leur source, `lestage_zones.py::PARAMETRES_ZONES_DE_POSE`) ;
(3) des modules posés. Les points (1) et (2) sont des réglages société. Le relecteur a eu raison de ne pas y toucher sur la
société partagée.
Montage : une société de recette dédiée (ou une pile remise à zéro après), avec un système lesté au catalogue et les quatre
paramètres de lestage saisis avec leur source. Copier un toit plat avec modules, Expert › Documents, carte « Plan de lestage
/ PDF » : vérifier que « Aperçu » ouvre le même PDF dans un onglet, puis capture 1440 × 900 de la mention de source
(« Valeurs saisies par …, référence … — non calculées. »), qui doit se lire en une phrase.

## OPTIONNEL (hors verdicts)
- `d2_255_apres.png` : « Carte de chaleur jointe (2026-12-05T02:02:05.725222Z) ». La date brute ISO s'affiche dans Documents.
- `legendeAcces.ts::phraseCouleursAcces` écrit encore « vert » et « rouge » à la main pour la palette du site (juste pour
  cette palette, mais contraire à « aucun nom de couleur écrit à la main »).
- Non vérifié ici : que `o255.txt` / `o256.txt` sont bien l'extraction des PDF (lus comme texte, PDF non rouverts).
