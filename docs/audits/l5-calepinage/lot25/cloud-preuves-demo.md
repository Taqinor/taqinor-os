# Preuves du calepinage sur données de démonstration (session cloud)

État au 15/12/2026. Branche `cloud/preuves-demo`. Aucune tâche cochée, aucune PR, aucune fusion, aucun déploiement, jamais la production.
Les verdicts sont ceux de vérificateurs neufs (opus) qui ont rouvert les captures ; je propose, l'orchestrateur coche.

**En bref.** 62 tâches jugées : 15 prouvées « sans réserve », 2 « avec test nommé », 44 « non » (clause manquante ou défaut d'écran nommé pour chacune), 1 non jouable ici. Les six specs sont jouées sur la pile migrée ; trois sont corrigées (studio, tactile, visuelle), les huit images de référence sont produites et regardées une par une.

## 1. La pile montée ici

| pièce | état | remarque |
|---|---|---|
| Code joué | `origin/dev-lot24` (`d194537e6`) + les specs de `lot25/specs-bout-en-bout` | le lot 24 a été fusionné dans `main` (`19b2535bc`) depuis ; la pile n'a pas été rebasée |
| Postgres 16 + pgvector, Redis, Python 3.11, frontend construit (`VITE_E2E=1`) | en place | installés à la main, Docker n'a pas de démon ici |
| Base MIGRÉE (`erp_db`, 2 451 migrations, `seed_demo` + `seed_catalogue`) | en place depuis ~18:05 UTC (≈ 2 h 30 de migration) | les SPECS du § 2 sont jouées sur celle-ci |
| Base rapide (`erp_fast`, schéma créé depuis les modèles, mêmes semis) | en place | TOUTES les preuves de tâches du § 3 sont jouées sur celle-ci (les données posées par des migrations n'y sont pas). Aucune n'a été rejouée sur la base migrée |
| Worker Celery | en marche depuis 17:48 UTC | avant cette heure, tout « calcul en cours » restait sans fin (lots T1 à T4) |
| Stockage de fichiers | faux S3 (`moto`) | MinIO non téléchargeable |
| Navigateur | Chromium 158.0.8127.88 préinstallé, alias de la révision attendue par Playwright 1.65 | la révision de la CI n'est pas téléchargeable ; **WebKit absent** |
| PVGIS | FAUX PVGIS local (rejoue `apps/calepinage/tests/fixtures_pvgis/`, Casablanca 2020, fenêtre 2020-2020) | **tout chiffre de production lu ici est sans valeur** ; seuls textes, états et cohérence entre surfaces sont jugés. Décrit dans `traces/2026-12-15-cloud/T6-preparation.md` |
| Carte | fond de repli (clé factice, tuiles refusées) | aucune photo aérienne |

Hôtes fermés dans cet environnement : `cdn.playwright.dev`, `re.jrc.ec.europa.eu`, `api.maptiler.com`, `dl.min.io`. Leur ouverture n'a pas été demandée (consigne : aucune question à Reda).

## 2. Specs de bout en bout (pile migrée, Chromium)

Sortie brute : `docs/audits/acceptation/ACAL/traces/2026-12-15-cloud/specs/run-migree/` ; causes lues : `specs/causes-rouges.md`.

| spec | résultat | cause lue dans la trace |
|---|---|---|
| `calepinage-studio.spec.js` | 2 verts, 2 rouges | SPEC corrigée (`480d1751`, fond de repli monté). Les 2 rouges restants (1440 × 900 et 1180 × 820) sont un **défaut d'écran** : le bandeau « Site non localisé » (68 px) décale la coque (panneau à y = 156 au lieu de 88, rail à 160 au lieu de 92) |
| `calepinage_tactile.spec.js` | 3 verts, 2 rouges, 2 sautés | ACAL1272 téléphone + tablette verts après correction de la spec (`480d1751` : le 3e toucher tombait sur la puce « Annuler le dernier point »), ACAL1813 vert. Souris (l.350) et doigt (l.432) rouges : SPEC PÉRIMÉE (l'atelier recadre la caméra à la fermeture, ACAL1422 ; depuis la vue « Maroc » la surface tracée dépasse 10 ha). Non corrigée : il faut un crochet produit pour relire un sommet après le recadrage. CAL107 sauté (pas de clé de carte), WebKit sauté |
| `calepinage-mesures-ecran.spec.js` | 1 vert, 2 rouges, 9 non lancés (série) | **Défaut d'écran** : 38 contrôles visibles à l'étape Toit guidée (base 34, plafond maquette 33), 6 tailles de texte (base 4), 8 cibles sous 44 px (base 7). Adresse, « Localiser » et 9 outils de carte encore visibles. `CAL_MESURES_ECRIRE=1` **n'a pas été joué** : écrire 38 dans la base casserait le cas « plafond de la maquette » et entérinerait le défaut |
| `calepinage-parcours.spec.js` | 4 verts, 1 sauté | CALX130 sauté par la spec (pas de clé de carte) |
| `calepinage-perf.spec.js` | 1 vert, 1 rouge, 1 sauté | 264 ms de médiane (248 / 296 / 264) contre 200 ms, pile au repos mais machine sans carte graphique : sans valeur ici |
| `calepinage-visuel.spec.js` | 9 verts après correction (`3a91ff71`) | SPEC PÉRIMÉE sur trois points : rail `cal-rail-onglets` disparu ; masque `#rp9-map` qui peignait toute l'image de l'atelier en rose ; liste devenue une grille de cartes que `tbody` / `[role=row]` ne masquaient plus (noms aléatoires, heure, compteurs dans l'image) |

- **ACAL1426** : les 8 images existent et ont été regardées une par une. Liste (clair, sombre) : cartes, compteurs et pastille masqués. Atelier, Production, Documents (clair, sombre) : lisibles, titre masqué ; **les six portent le bandeau « Site non localisé »** (le calepinage de la spec n'a pas d'adresse). Prises avec Chromium 158 d'une autre révision que la CI : à confirmer par la CI avant de s'y fier.
- **ACAL1346** : aucun des 4 scénarios n'est vert ici (2 par spec périmée, 1 par clé de carte, 1 par WebKit).
- **ACAL1286** : non prouvée, les specs ne sont pas toutes vertes.
- **ACAL1347 / ACAL1758** (perf) : au poste.

## 3. Verdicts par tâche

Commit joué pour toutes : `d194537e6` (+ specs). Traces : `docs/audits/acceptation/ACAL/traces/2026-12-15-cloud/ACAL<n>.md` (ou `ACAL<n>-T6.md`), captures dans `captures/`, scripts dans `scripts/`. Verdicts détaillés : `verdicts/verdicts-<lot>.md` du même dossier (colonne « fichier »).

### Sans réserve (15)

| tâche | ce qui a été vu | fichier de verdict |
|---|---|---|
| ACAL1945 | aucun panneau à l'étape Toit, ils reviennent à l'étape Panneaux | T1 |
| ACAL1735 | « Confirmer » la pente, « Prêt à envoyer ? » ne la réclame plus | T1 |
| ACAL1645 | climatisation déclarée, postée, relue après rechargement | T3 |
| ACAL1667 | avertissement groupe sous le seuil de veille (20 % / 30 %) | T6 (reprise) |
| ACAL1643 | 12 barres entières à 1440 et 375 px | T6 (reprise) |
| ACAL1661 | « Enregistré à HH:MM » tenu sur quatre étapes | T4 |
| ACAL1925 | étiquettes au-dessus des champs, clair et sombre | T4 (reprise) |
| ACAL1907 | pile de zoom sous le bandeau, panneau opaque, « Localiser » 44 px | T4 (reprise) |
| ACAL1330 | pose enregistrée rechargée telle quelle, aucune écriture sans geste | T4 (reprise) |
| ACAL1932 | « le groupe ne démarre jamais… » | T7-T6ter |
| ACAL1646 | charge ignorée dite en français | T7-T6ter |
| ACAL1666 | plus de « Réserve de secours » en effacement de pointe (défaut voisin : décimales à point, § 4) | T7-T6ter |
| ACAL1634 | « Dans 25 ans » et fiche sans dégradation (le dernier vérificateur n'a pas rouvert deux captures du lot T6bis, ouvertes par le précédent) | T7-T6ter |
| ACAL1939 | « Voir les étapes » amène le détail en vue | T7-T6ter |
| ACAL2053 | passage « avec batterie » annoncé avant « Générer », devis conforme | T5 |

### Avec test nommé (2)

| tâche | réserve | fichier |
|---|---|---|
| ACAL1722 | variante A non vue à l'écran, couverte par le test cité dans le verdict | T4 |
| ACAL2056 | ligne informative sans geste vue sur un devis signé ; la lecture par le sélecteur des ventes n'est prouvée que par deux tests LUS, non exécutés ici | T5 |

### Non (clause manquante ou défaut)

| tâche | pourquoi « non » | fichier |
|---|---|---|
| ACAL1293 | 36 à 38 contrôles à l'étape Toit (attendu ≤ 33) ; adresse et outils encore là | T1 |
| ACAL2068 | toit 9 × 7 m ≈ 20 % de la largeur de carte (attendu ≥ 40 %) | T1 |
| ACAL1966 | « aucun anneau posable » jamais affiché (l'écran dit « aucune surface posable ») ; bulle de carte à 0,50 m quand 0,80 m est saisi | T1, T3 |
| ACAL1552 | deux boutons « Remplir » donnent 56 et 42 ; la carte moteur poste des retraits périmés ; reprise finale non jouée | T1, T3, T6 |
| ACAL1707 | compte gardé, mais « ≈ N % » jamais vu | T1, T4bis |
| ACAL1665 | « 198 posés » pour 13 dessinés ; « 70 panneaux » et « 7 posés » sur la même carte | T2, T4 |
| ACAL1980 | message hors du panneau d'étape en Électrique | T2 |
| ACAL1808 | consignes de souris au toucher, consigne de fermeture absente, glissement de 42,8 px | T2 |
| ACAL1719 | chaînes formées mais ni flèche ni « + / − » vus | T2, T4 |
| ACAL1641 | « chaîne N » illisible sous une cote ; « non raccordé » non vu | T2, T4 |
| ACAL1644 | « [12, 13] » (liste Python) dans un refus | T3 |
| ACAL1668 | choix du stock vu ; clause « avec devis lié, la ligne du devis reste le défaut » non jouée | T3, T4bis, T7 |
| ACAL1193 | 28 contrôles rendus (attendu ≤ 22) | T4 |
| ACAL2038 | clause de réouverture / brouillon non établie par les captures | T4, T4bis |
| ACAL1737 | phrase et lien vus ; le refus rouge de l'allée n'a pas de lien | T4, T4bis, T7 |
| ACAL1650 | la carte guidée ne cite ni mode météo ni fenêtre ; rail 5 puis 8 | T4 |
| ACAL1716 | rapport lisible, mais aucune « Donnée manquante » visible (simulation complète) | T4, T4bis |
| ACAL1957 | devis créé ; avertissement d'onduleur et cible non conformes à la clause | T4, T4bis |
| ACAL1940 | cas « module désigné, onduleur absent » non rendu | T4, T4bis |
| ACAL1657, 1631, 1652 | clauses vues seulement en partie ; reprise finale non jouée (budget) | T6 |
| ACAL1655 | « VUE » en capitales dans le motif Neige | T6 |
| ACAL1633 | **défaut** : par `?mode=expert` le tableau mensuel n'a que « Mois / P50 » ; captures blanches, vu dans le DOM seulement | T6, T7 |
| ACAL1630 | « Ce qui est supposé » absent d'Expert › Production | T6 |
| ACAL1914 | résultat incomplet jamais rendu | T6, T4bis |
| ACAL1608 | artefact : la consommation venait de l'état injecté | T6 |
| ACAL1674 | branche « avec bandes » et passage 22/9 → 21/9 non joués | T4bis, T7 |
| ACAL1934 | « 3 vides sur 4 » ne peut pas s'afficher dans l'état préparé | T7 |
| ACAL1959 | 1 étape sur 10 vue, par l'API seulement | T7 |
| ACAL1320 | 5 clauses jouées, mais la phrase du libellé n'est sur aucune capture | T5 |
| ACAL2052 | branche « même lead » non jouée (jouable : marquer modèle puis dupliquer) | T5 |
| ACAL1508 | **défaut** : le DXF du schéma n'a ni terre ni côté réseau | T5 |
| ACAL1709 | impasse à l'écran (voir § 4) ; cas vert non vu | T5 |
| ACAL2058 | titre absent des deux PDF de la trace | T5 |
| ACAL1933 | non jouable ici (PVcalc brut) : au poste | T6 |

### 3 bis. Lot T8 (9 tâches, toutes « non ») — fichier `verdicts/verdicts-T8.md`

| tâche | pourquoi « non » |
|---|---|
| ACAL1982 | **défaut d'écran** à 390 × 664 : la légende mord sur la rangée basse des panneaux (`56-coque-responsive.css:541-549` resserre sans déplacer) ; la note « Imagerie satellite indisponible » cache le « + » du zoom |
| ACAL2035 | **défaut d'écran** : « porte le même chiffre » et « Écart au devis non calculé » affichés ensemble (`devis_retenu.py:451-462` sans garde, `EtapeResultats.jsx:292-306` avec) ; le rapport PDF ne nomme ni la production du devis ni l'écart (`rapport/production.py:329-360` rend une chaîne vide). « Réviser le devis » est bon (version 2 créée, devis envoyé intact). /proposal non joué |
| ACAL1638 | comportement VOULU ici : un devis neuf imprime une production recalculée, la ligne « Le devis annonce » cède la place au motif (garde ACAL1274). À jouer au poste sur un devis aux règles anciennes |
| ACAL1815 | faute de script : la puce « Caler le fond » a un id `#rp9-fond-chip`, pas de `data-testid` ; clause non jugée. Chromium, pas WebKit |
| ACAL1620 | texte « moyenne du pan … » vu ; infobulle non vue par faute de geste (elle exige le mode Déplacer) |
| ACAL1532 | non vue : le rejeu a lu « sans seuil » avec un seuil de 95 déjà enregistré (artefact) ; l'état reste atteignable (pose tenue puis seuil) |
| ACAL2034 | trois états rejoués et relus, mais les pertes 6 % / 11 % ne sont pas sur les captures ouvertes ; « 4 modules sur 4 couverts » avec un obstacle éloigné reste à trancher |
| ACAL1629 | phrase d'avant-lancement vue (1 clause sur 3) ; refus météo non joué ; délai dépassé porté par un test lu, non exécuté |
| ACAL450 | non jouée |

## 4. Défauts d'écran (geste, attendu, vu)

| n° | geste | attendu | vu | où (code lu) |
|---|---|---|---|---|
| 1 | ouvrir un calepinage sans adresse | coque aux cotes de la maquette | bandeau « Site non localisé » de 68 px qui décale panneau et rail | spec studio |
| 2 | étape Toit, mode guidé | ≤ 33 contrôles, sans adresse ni outils | 38 contrôles, adresse + « Localiser » + 9 outils | ACAL1293 |
| 3 | saisir un retrait de 0,80 m sur un pan étroit | bulle de carte au même retrait | bulle à 0,50 m | `roof-tool-pro11.ts:2358` (`setbackOf()` constant) |
| 4 | « Remplir » depuis l'étape puis depuis la carte moteur | un seul nombre | 56 puis 42 ; la carte poste des retraits périmés | `AtelierPanneaux.jsx:339-347` |
| 5 | rouvrir un calepinage de 13 panneaux | « 13 posés » | « 198 posés » ; ailleurs « 70 panneaux » et « 7 posés » sur la même carte | `optimizer.ts:663`, `estimatorBrainV6.ts:693` |
| 6 | tracer au doigt (téléphone) | consignes de toucher, consigne de fermeture | consignes de souris, pas de consigne de fermeture, puce « Annuler » dans la zone de tracé | `mapDraw.ts:1408/1596` |
| 7 | fenêtre d'heures invalide en déclaration batterie | phrase en français | « (heures [12, 13]) » | `batterie.py:335-337` |
| 8 | déclarer des appareils de secours | décimales à virgule | « 4.6 kWh pour 4.0 h », « 1.15 kW » | `etapes/batterie.py` l.202-205 |
| 9 | onglet Batterie sans simulation | liste des batteries du stock | liste seulement après simulation | `PanneauBatterie.jsx:626` |
| 10 | ouvrir Expert par `?mode=expert`, tableau mensuel | 6 colonnes | « Mois / P50 » (6 colonnes par le bouton d'en-tête) | `PanneauProduction.jsx::TableauMensuel` |
| 11 | Résultats après simulation | une fois | « Aucune norme électrique… » deux fois | `cables.py` / `protections.py` |
| 12 | bandeau « Diagramme de pertes » | libellé métier | code brut « indisponibilite » | `BandeauProvenanceProduction.jsx:353` |
| 13 | motif Neige | français de métier | « VUE » en dur | `neige.py:56` |
| 14 | Documents › « Régler dans Documents » en étant sur Documents | amène au contrôle | ne fait rien | `PretAEnvoyer.jsx::regler` |
| 15 | « Resynchroniser » sur un devis à l'ancien niveau de règles | ligne verte ou motif | « Rien à changer… Rien n'a été écrit », ligne toujours orange (état posé par le shell : à confirmer) | ACAL1709 |
| 16 | télécharger le DXF du schéma | même unifilaire que le PDF | ni terre, ni coffret côté réseau, ni compteur | `sld_export.py::exporter_sld_dxf` (ancien `rendu_du_schema`) |
| 17 | dialogue « Envoyer » par WhatsApp à 1440 px | bouton entier | « Ouvrir WhatsApp » coupé à droite | ACAL1320 |
| 18 | rapport d'étude en anglais | tout en anglais | phrases et pied de page en français sur 24 pages | ACAL2058 |
| 19 | refus rouge de l'allée (pays non réglé) | lien vers Site & imagerie | pas de lien | `obstaclesUi.ts:1094` |
| 20 | relancer une simulation | point « simulation périmée » retiré | reste listé juste après la relance (à confirmer) | ACAL1634, 1646 |

| 21 | Résultats guidé avec un devis lié | une seule affirmation sur l'écart | « porte le même chiffre » et « Écart au devis non calculé » ensemble | `devis_retenu.py:451-462` |
| 22 | étape Panneaux à 390 × 664 | légende hors des panneaux | légende sur la rangée basse, note d'état sur le « + » | `56-coque-responsive.css:541-549` |

À confirmer, peut-être des artefacts du faux PVGIS : « Annual yield P50 0.0 kWh » et « Total losses 100 % » dans le rapport anglais ; « 14 pertes » et « 1 perte non renseignée » sur la même page.

## 5. Ce que seule la pile du poste peut prouver

- **WebKit** : ACAL1346 (cas WebKit), ACAL1813, ACAL1819, et la confirmation WebKit de 1815 / 1982 / 1808.
- **Performance** : ACAL1347, ACAL1758 (machine au repos avec carte graphique).
- **Chiffres comparés à un objet réel ou à PVGIS** : ACAL1933, et toute valeur de production (ici faux PVGIS).
- **Acceptations de lots sur la copie du poste** : ACAL490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028, 2029 ; ACAL487 (3D, carte graphique).
- **Fidélité aux maquettes** (relecteur neuf à côté de la maquette) : ACAL1825, 1828, 1831 — captures non produites ici.
- **Photo aérienne / clé de carte** : CAL107, CALX130.
- **Tests du dépôt (CI)**, non exécutés ici : ACAL982, 984, 1010, 1670, 1961, 351.
- **Images de référence** : à régénérer ou confirmer avec le Chromium de la CI.

## 6. Limites de ce rapport

- Aucune preuve de tâche n'a été rejouée sur la base migrée (base rapide seulement).
- Rejouables ici avec un geste corrigé, non refaits : ACAL1815, 1620, 1532, 1629 (refus météo), 450, 2052 (même lead), 1320 (capture de la phrase).
- Restes non joués faute de budget : reprises finales de ACAL1657, 1631, 1652, 1552, captures cadrées de 1633.
- Plusieurs états ont été préparés par le shell (dits dans chaque trace) ; laissés sur le calepinage 161 de démonstration : batterie Dyness × 2, groupe, charge voiture électrique, pente 20°, un obstacle ; réglages société `modele_degradation=lineaire`, `annees_exploitation=25`.
- Spec tactile souris / doigt et base des mesures d'écran : non corrigées, raisons au § 2.
