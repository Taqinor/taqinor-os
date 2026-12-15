# Clauses « ÉCRAN » du calepinage jouées sur pile de démonstration (session cloud, écran 2)

## Totaux (8 jugées sur 52)

DÉFAUT : 1 · NON COCHABLE : 2 · POSTE : 1 · AVEC TEST NOMMÉ : 4 · SANS RÉSERVE : 0 · EN COURS : 44

État au 15/12/2026. Branche `cloud/ecran-2`. Aucun code du produit modifié, aucune tâche cochée, aucune PR, aucune fusion, rien contre la production, aucun envoi.

Liste : les tâches classées `ÉCRAN` (seules ou avec un `TEST NOMMÉ`) dans `verdicts-cloud-mixte-a|mixte-b|serveur.md` (61), moins les 9 déjà prises par `tri-demo.md` de `cloud/preuves-demo` (ACAL1330, 1347, 1661, 1808, 1828, 1939, 1980, 2052, 2053) : 52 tâches.

Méthode : un joueur (`relecteur-leger`, sonnet) exécute le geste à l'écran par scripts Playwright et ouvre ses captures ; un juge neuf (`verificateur-leger`, opus) rouvre les captures et juge contre le texte entier de la tâche (`origin/lot25/documents-2`). Verdicts : `SANS RÉSERVE`, `AVEC TEST NOMMÉ` (chemin::nom), `NON COCHABLE` + clause, `DÉFAUT` (entrée, attendu, vu), `POSTE` (geste à faire sur le poste). Détail par paquet : `docs/audits/acceptation/ACAL/traces/2026-12-15-cloud-2/verdicts/`, traces des joueurs dans `traces/`, scripts dans `scripts/`, captures dans `captures/`.

Pile (trois exemplaires indépendants, un seul joueur écrit par exemplaire) : code `origin/dev-lot25` (`2909ce1b`), Postgres 16 + pgvector, Redis, faux S3 (`moto`), base créée par `migrate --run-syncdb` (migrations sautées : les données posées par des migrations n'y sont pas), `seed_demo`, `seed_catalogue`, `semer_exemples_calepinage`, frontend construit avec `VITE_E2E=1`, Celery en marche, site public `apps/web` servi en mode développement, Chromium 1243 préinstallé (alias de la révision attendue par Playwright 1.65).

Limites : PVGIS est un FAUX local (réglages hors dépôt) qui rejoue les réponses enregistrées du dépôt (Casablanca, 2020) : aucun chiffre de production n'a de valeur, seuls textes, formes, présences et cohérences se jugent. NASA POWER fermé. Tuiles de carte fermées (fond de repli, pas de photo aérienne). WebKit absent (Chromium seul). Objets numérotés de la production remplacés par des objets de démonstration fabriqués dans le même état ; quand le chiffre propre de l'objet est la clause : `POSTE`.

## Tableau (une ligne par tâche)

| Tâche | Zone | Verdict | Clauses vues (capture ouverte, valeur lue) | Reste (clause manquante, défaut, geste POSTE) | Captures gardées |
|---|---|---|---|---|---|
| ACAL1240 | mixte-a | NON COCHABLE | Rien n'a été vu. Les captures _1440 et _390 montrent la 404 de l'ERP (localhost:4173 sert l'ERP, pas apps/web). | Clause « fini quand » : page publique d'un devis d'extension (pan A existant de 10 modules, pan B neuf de 6), à 1440×900 et 390×844 : 16 modules ne doivent pas être présentés comme vendus. Il faut jouer ce geste sur une pile qui sert apps/web. La preuve serveur est `backend/django_core/apps/ventes/tests/test_acal_liste_blanche_3d_publique.py` (le fichier existe ; non lancé). L'affirmation curl du joueur (panels=6) n'a laissé aucune trace écrite. | ACAL1240_1440.png, ACAL1240_390.png |
| ACAL1272 | mixte-a | DÉFAUT (S2) | 390×664 et 820×1180, tracé en cours (JSON ACAL1272_390/820) : `rp9-finish` mesure 139×44 et `rp9-undo-point` 181×44, chacun sur 1 ligne (white-space nowrap), entiers dans la fenêtre (390 : x 31→170 et 178→359 ; 820 : 108→247 et 255→436 ; scrollX 0). Ids présents. Un tap près du bas pose un coin : à 820, tap à y=1178 (2 px du bas), 4e coin visible ; à 390, tap à y=502 (2 px au-dessus du tiroir), coin visible en bas à gauche. | Le défaut ci-dessous (à 820, la pastille d'état cache le haut des deux boutons). À poster : iPhone 13 et iPad réels sous Safari. La spec produit `frontend/e2e/calepinage_tactile.spec.js::ACAL1272 — boutons du tracé` existe (l.514) mais n'a pas été lancée et n'est pas jouée en CI. | ACAL1272_820_tap4.png, ACAL1272_820_tap3.png, ACAL1272_390_tap4.png |
| ACAL1290 | mixte-a | AVEC TEST NOMMÉ | La carte affiche « 22° · face sud », la pastille « À confirmer », « Confirmer » (bleu nuit) et « Je ne la connais pas ». « Confirmer » envoie POST `/layout/section/` `{cle:zones, zone_id:z1, champs:{pitchDeg:22, pitchSource:{mode:degres,degres:22}}}` ; ensuite « Pente enregistrée sur le pan « Pan Sud » », sans « À confirmer », et c'est encore le cas à la réouverture. « Je ne la connais pas » : 0 écriture, « Valeur de départ gardée… Rien n'est enregistré », et le choix revient à la réouverture. Fidélité à la maquette v2 Main : FIDÈLE pour la carte, PROCHE pour l'écran (lien « Modifier la pente » en plus, ni obstacles ni « Besoin d'après la facture » sur l'objet fabriqué). | « Modifier la pente » n'a pas été ouvert. Le « second pan » a été joué sur un second calepinage. Couvert par `frontend/src/features/calepinage/atelier/coque/etapes/EtapeToit.test.jsx::« Étape Toit — « Pente et orientation » » › « une pente déjà confirmée (pitchSource posé) : ni « À confirmer » ni boutons ; « Modifier la pente » reste »` (l.368), plus l.312, l.346 et l.356 (vert). | ACAL1290_2_carte.png, ACAL1290_3_apres_confirmer.png, ACAL1290_5_B_inconnue.png, ACAL1290_6_B_rouvert.png |
| ACAL1295 | mixte-a | AVEC TEST NOMMÉ | Deux cartes, chacune avec ses chiffres : « Couvrir la facture » avec badge bleu nuit « Recommandé », 6 panneaux 4,26 kWc « Factures du lead » ; « Le plus » à 30 panneaux 21,30 kWc. Les trois orientations ont des icônes. `[data-orient=landscape]` aria-pressed=true. Le cal 9, enregistré puis rechargé, garde 30 panneaux · 21,30 kWc, Paysage et « Le plus » encadré. Sans enregistrement, la seule écriture est un PUT /brouillon/. Fidélité à la maquette v2 Panneaux : PROCHE (pas de « 82 % de la facture » ni de « dépasse la consommation », bandeau KPI différent, note « module de départ » en plus). | Le clic sur « Couvrir la facture » n'a pas été joué à l'écran. Couvert par `.../EtapePanneaux.test.jsx::« la carte non choisie garde ses chiffres : « Le plus de panneaux » dès l'ouverture, la part de la facture après le clic, le sens dit »` (l.546) et par « « Couvrir la facture » = la taille servie des factures (cible_factures)… » (l.376) (vert). Les valeurs réelles de data-orient sont auto/portrait/landscape/mixed : le texte de la tâche se trompe. |  |
| ACAL1297 | mixte-a | AVEC TEST NOMMÉ | La puce affiche Panneaux 30 · Puissance 21,30 kWc · Production la première année 8 800 kWh. La légende montre le dégradé et « Ombragé / Plein soleil ». Le bouton ▶ « Lire la journée » fait passer l'heure de 12 à 6, 7, 9, 11 puis 13 en environ 6 s. « Été » affiche « 20 juin » (aria-pressed) et « Hiver » affiche « 20 décembre · 13 h ». Fidélité : PROCHE (puce à 3 chiffres, légende sans les %). | Le 4e chiffre « De la consommation » (D-ACAL-204) n'a pas été vu en direct : il n'y avait pas de couverture servie, donc il est omis à raison (optimizer.ts, rp9-reco-cover '—'). Couvert par `.../EtapePanneaux.test.jsx::« puce : les quatre chiffres lus ; un chiffre absent est omis »` (l.1161) et par « lecteur du soleil : ▶, curseur d'heure, date et saisons renvoyés aux vrais contrôles » (vert). | ACAL1297_2_lecture.png, ACAL1297_3_ete.png, ACAL1297_4_hiver.png |
| ACAL1310 | mixte-a | AVEC TEST NOMMÉ | « Calepinages », « 6 projets », recherche, bouton or « Nouveau calepinage ». Pastilles Tous 6 / Brouillon 6 / Validé 0 / Périmé 0 / Refusé 0. Grille de 3 colonnes. Ligne « 21,30 kWc 30 panneaux · 8 800 kWh/an » ; sur la carte « Fumee », seulement « 150 panneaux », sans 0 kWc inventé. « ⚠ 5/6 points à régler », « Modifié aujourd'hui à… ». 7 filtres. « Mes calepinages » donne 3 projets. Le titre mesure 34 px, ce qui est la bonne valeur (maquette v2 Liste h1 à 34px, D-ACAL-233). Fidélité : FIDÈLE sur les faits 1 à 5, PROCHE sur l'ensemble (pas de « Ctrl K », libellés de statut servis par le serveur, aperçus vides, initiales sur une lettre). | Pas vus : le singulier « 1 point », le cas null/0, les initiales sur deux lettres. Couverts par `frontend/src/features/calepinage/CalepinageList.test.jsx::« « points à régler » : seulement quand le serveur le sert et > 0 ; avatar = initiales du responsable »` (l.545) et « la ligne « kWc · panneaux · kWh/an » n'affiche que les morceaux servis » (l.519) (vert). | ACAL1310_1_liste.png, ACAL1310_2_filtres.png, ACAL1310_3_mes.png, ACAL1310_4_maquette_Liste.png |
| ACAL1328 | mixte-a | NON COCHABLE | En Plan, 4 cotes en pastilles blanches (12,4 m / 8,1 m). Après avoir glissé le coin haut-droit : 17,3 / 11,8 / 12,4 / 8,1. Ma vérification des pixels (environ 18,3 px/m) confirme que seul ce coin a bougé. Aucune cote en 3D, aucune en présentation (/calepinage/25/client). Fidélité à la maquette v2 Main : PROCHE (2 cotes dans la maquette, 4 à l'écran). | Clause « site public : aucune cote » : il faut ouvrir `/devis/mon-toit` sur le site Astro servi, avec un toit tracé. La capture _5_public est la 404 de l'ERP et elle est identique (cmp) à ACAL1240_1440. Clause « 0 requête d'écriture en déplaçant un sommet puis en annulant » : il faut glisser un coin, cliquer « Annuler » et relever les requêtes autres que GET (un PUT /brouillon/ est à surveiller). Le script n'avait pas d'écouteur réseau. Pour la fonction pure : `apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1328 — cotesDesAretes` (l.1889, non lancé). | ACAL1328_1_plan.png, ACAL1328_2_glisse.png, ACAL1328_3_3d.png, ACAL1328_4_presentation.png |
| ACAL1612 | mixte-b | POSTE | Sur l'objet de remplacement, le cal 2 T6-demo, colonne Expert (JSON innerText) : « Année 1 ~7 983 kWh/an (simulation). Dans la durée : non estimée — la fiche du module ne porte pas sa dégradation » ; aucun « %/an » sur la page ; « TOTAL — TOUTES LES ZONES 7 983 kWh/an · simulation », sans écart puisque le Total est la simulation. | L'objet de production 1898 n'a pas été joué. Geste : ouvrir 1898 en Expert à 1440×900 et lire « Dans la durée » et le Total « simulation : P50 (écart ± n %) ». Le cas avec écart est couvert par `apps/web/src/scripts/roofPro11/zones.test.ts::ACAL1612 — bande sans taux inventé ; Total qui nomme la simulation` (l.1705, non lancé). Les captures 1 et 2 ne montrent pas les blocs : la preuve vient du seul JSON. | ACAL1612_1.png, ACAL1612_2.png |
| ACAL2023 | mixte-b | EN COURS | | |
| ACAL1412 | mixte-b | EN COURS | | |
| ACAL1505 | mixte-b | EN COURS | | |
| ACAL2086 | mixte-b | EN COURS | | |
| ACAL1409 | mixte-b | EN COURS | | |
| ACAL1410 | mixte-b | EN COURS | | |
| ACAL1441 | mixte-b | EN COURS | | |
| ACAL1501 | mixte-b | EN COURS | | |
| ACAL1515 | mixte-b | EN COURS | | |
| ACAL1516 | mixte-b | EN COURS | | |
| ACAL1519 | mixte-b | EN COURS | | |
| ACAL1606 | mixte-b | EN COURS | | |
| ACAL1621 | mixte-b | EN COURS | | |
| ACAL1802 | mixte-b | EN COURS | | |
| ACAL1821 | mixte-b | EN COURS | | |
| ACAL1839 | mixte-b | EN COURS | | |
| ACAL1900 | mixte-b | EN COURS | | |
| ACAL1904 | mixte-b | EN COURS | | |
| ACAL2030 | mixte-b | EN COURS | | |
| ACAL2037 | mixte-b | EN COURS | | |
| ACAL2047 | mixte-b | EN COURS | | |
| ACAL2087 | mixte-b | EN COURS | | |
| ACAL2088 | mixte-b | EN COURS | | |
| ACAL1917 | mixte-b | EN COURS | | |
| ACAL1239 | serveur | EN COURS | | |
| ACAL1252 | serveur | EN COURS | | |
| ACAL1253 | serveur | EN COURS | | |
| ACAL1322 | serveur | EN COURS | | |
| ACAL1342 | serveur | EN COURS | | |
| ACAL1343 | serveur | EN COURS | | |
| ACAL1531 | serveur | EN COURS | | |
| ACAL1551 | serveur | EN COURS | | |
| ACAL1602 | serveur | EN COURS | | |
| ACAL1607 | serveur | EN COURS | | |
| ACAL1623 | serveur | EN COURS | | |
| ACAL1659 | serveur | EN COURS | | |
| ACAL1702 | serveur | EN COURS | | |
| ACAL1713 | serveur | EN COURS | | |
| ACAL1718 | serveur | EN COURS | | |
| ACAL1954 | serveur | EN COURS | | |
| ACAL1987 | serveur | EN COURS | | |
| ACAL2016 | serveur | EN COURS | | |
| ACAL2019 | serveur | EN COURS | | |
| ACAL2020 | serveur | EN COURS | | |

## Défauts (à part)

### paquet-1

- **ACAL1272 — S2 — tablette 820×1180 : la pastille d'état recouvre « Terminer le tracé » et « Annuler le dernier point ».**
  - Entrée : calepinage vide, mode Guidé, étape Toit, 3 coins tapés (`zzP-1272.spec.js`, 820×1180, hasTouch).
  - Attendu : chaque bouton tient sur une ligne, entier et lisible dans la carte, sans aide posée dessus.
  - Vu : la pastille « Touchez « Terminer le tracé » pour fermer le toit et lancer le calcul. » couvre la moitié haute des deux boutons. Leurs libellés sont coupés (captures ACAL1272_820_tap3 et _tap4). Les boutons occupent y 972–1016, soit un bas à 164 px (ACAL1272_820.json).
  - Cause : dans le bloc `@media (min-width: 640px) and (max-width: 1023px)` de `frontend/src/styles/calepinage/56-coque-responsive.css`, deux règles se chevauchent :
    - l.537 pose la rangée des boutons à `bottom: calc(28px + 56px + 12px + 56px + 12px)` = 164 px ; elle occupe donc 164 à 208 px ;
    - l.541 pose `.cal-coque-statut` à `bottom: 172px` ; elle est au-dessus, avec un z-index base+11 (`50-coque-atelier.css` l.330-336) contre z-10 pour la rangée (`BuilderCarte.jsx` l.118).
  - Aucun test ne voit ce chevauchement : `themeAtelier.test.mjs` vérifie « la rangée passe au-dessus de la pastille » pour le bureau seulement (l.411-421) ; le test tablette ACAL1272 (l.423) ne compare la rangée qu'au repère Soleil.
