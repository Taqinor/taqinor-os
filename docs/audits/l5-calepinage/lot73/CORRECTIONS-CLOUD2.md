# Corrections cloud 2 — lot 73 (calepinage L5)

Session cloud de corrections du produit. Base de toutes les branches : `lot69/base-73b` à `e5151fc3`.
Aucune PR, aucune fusion, aucun déploiement, aucune tâche cochée.

## État (mis à jour après chaque tâche)

| Tâche | Branche | SHA de tête | État |
|---|---|---|---|
| T1 rapport PDF lent | `lot69/cloud2-rapport-rapide` | `e78f71aa` | FAIT, rejoué sur Postgres migré, base `e7222f72` fusionnée |
| T2 ville inconnue | `lot69/cloud2-ville-inconnue` | `d3222795` | FAIT, rejoué sur Postgres migré (844 tests OK), base `e7222f72` fusionnée ; DES CHIFFRES CHANGENT pour les nouveaux devis |
| T3 câbles, date de coupure | `lot69/cloud2-cables-niveau` | `605b06d4` | FAIT, rejoué sur Postgres migré (273 OK) ; DATE de coupure à confirmer |
| T4 chaleur, statuts refusé / expiré / remplacé | `lot69/cloud2-chaleur-statuts` | `73116640` | FAIT, rejoué sur Postgres migré (119 OK) |
| T5 tri des 56 lignes `[ ]` | — | — | fait (lecture du code seulement, section T5 ci-dessous) |
| T5 ACAL2174 rapport d'étude avec état servi | `lot69/cloud2-acal2174` | `886b06c4` | FAIT (non cochée) ; e2e et écran non joués ; exige un travailleur Celery (voir section) |
| T5 ACAL2175 pose au sol vers la conception | `lot69/cloud2-acal2175` | `13d30ede` | PARTIELLE — NE PAS FUSIONNER SEULE ; rejouée sur Postgres migré (68 OK) |
| T5 ACAL2177 annonce de l'onduleur appliqué | `lot69/cloud2-acal2177` | `5e0f2375` | PARTIELLE : annonce faite, heure d'en-tête non faite (voir section) |
| T5 ACAL2178 | — | — | non lancée : corps de tâche à écrire (le plan dit « à écrire après la décision »), partie pompe réservée |

## Deuxième vague (23/12, base `lot69/base-73b` = `4ecaa8811b`)

| Tâche | Branche | SHA de tête | État |
|---|---|---|---|
| ACAL2177, heure d'en-tête | `lot69/cloud2-acal2177b` | `14806048` | FAIT (2 commits) ; écran non joué |
| Tronçons et « Prêt à envoyer ? », même coupure datée | `lot69/cloud2-troncons-niveau` | `225f18b1` | FAIT (221 tests OK sur Postgres migré) |
| Verdicts de variante, même coupure | `lot69/cloud2-troncons-variantes` | `719d5666` | FAIT (défaut réel ; contient `225f18b1`) |
| Version de mise en page restée à 3 sur la base | `lot69/cloud2-version-rendu` | `e94a39a7` | FAIT (une ligne + garde refigée, 11 tests OK) |
| ACAL2175, suite — RÉGRESSION SUR LA BASE | `lot69/cloud2-acal2175b` | `bc828ea1` | FAIT (refus levé, 447 + 163 tests OK) ; un choix À CONFIRMER ; un écart restant sur le devis automatique neuf |
| T6 décisions du 23/12 | `lot69/cloud2-decisions-2312` | — | NON FAITE — REFUSÉE à cette session (voir ci-dessous) |
| T7 tri (lignes `[ ]` et `[BLOCKED…]`) | — | — | FAIT (section T7) |
| T8 nomenclature, câble « non calculée » | `lot69/cloud2-nomenclature` | `67338227` | FAIT (301 + 218 tests OK) |
| T8 restes : terre forfaitaire, métré partiel | `lot69/cloud2-nomenclature-restes` | `f6eedca9` | FAIT (contient T8 ET `cloud2-version-rendu` ; 222 tests OK) |
| T8 reste : ligne de câble à quantité 0 sur un devis | `lot69/cloud2-cable-devis-zero` | `54a79730` | FAIT — DES TOTAUX CLIENT CHANGENT sur les nouveaux calculs : À RELIRE avant fusion |
| T9 liste des calepinages (composition en cache, pagination) | `lot69/cloud2-liste-rapide` | `6e2a4de5` | FAIT avec une limite (premier affichage) ; écran non joué |

### ALERTE — ACAL2175 fusionnée à moitié

`13d30ede` (signalée « ne pas fusionner seule ») est dans la base. Par lecture du code de `4ecaa8811b` : un champ au sol à pose incomplète est désormais REFUSÉ au-delà de 200 panneaux (`ventes/domain/composition_imposee.py:298`) ou sans module résolu (`ventes/conception/moteur.py:204-221`) au lieu d'être calculé → devis automatique bloqué pour ces leads. Correction en cours sur `lot69/cloud2-acal2175b` : la pose RÉELLE n'est plus jugée par la borne de SAISIE (qui reste à 200 pour une taille tapée ou demandée par l'API — plafond non relevé), module pris par la règle existante. Choix pris sans le fondateur : À CONFIRMER.

### Tronçons — `lot69/cloud2-troncons-niveau` @ `225f18b1f5e9af095c54c3241230c9e3eb646aff` — FAIT

- `apps/calepinage/services/troncons.py::_saisies_comptees` passe la date de la simulation rangée à `longueurs_saisies_ouvertes`, comme `GET resultat/`. Les trois appelants à `longueurs_saisies=True` héritent de la décision sans être modifiés : `GET troncons/`, `pret_a_envoyer.py:901`, le verdict publiable (`electrique._rapport_publication`). Inchangés (sans le paramètre) : `views/raccordement.py`, la clé `troncons` de `resultat/`, le bordereau.
- Exécuté (Postgres migré) : rouge avec l'ancien fichier (`test_calx225`, 40 tests, 1 échec « [15.0, 10.0] != [] »), vert 40 OK ; `calx228` + `elec_cables_longueurs_plan` + `pret_a_envoyer` + `calx225` : 221 tests OK. flake8, py_compile, `lint-imports` 22/0, `check_services_appeles`, `check_test_placement` OK.
- Devis envoyé : rien n'est écrit ni changé dans `ventes` ; un devis non brouillon lit la base de production rangée à l'envoi.
- À SAVOIR : un calepinage jamais simulé (ou périmé) suit la règle d'un calcul d'aujourd'hui ; le 23/12 c'est encore l'ancienne, la nouvelle à partir du 24/12 (date de coupure toujours à caler sur le déploiement). La classe de test M3 existante fige désormais la date à la coupure.
- Non vérifié : pas de test API de bout en bout des trois routes (comparaison au niveau service).

### Gardes sur la base `4ecaa8811b` (pas de cette session)

`check_forme_code.py --base origin/main` rend 4 constats sur la base : `test_calx390_budgets_requetes.py` (2 013 lignes, +513), `ventes/domain/etude_ci.py` (2 087 lignes, +17 ; `etudier_ci` 114 lignes), `quote_engine/etude_restitution.py::restituer_etude` (101 lignes). Aucun fichier de cette session.

### T7 — tri sur `4ecaa8811b` (lecture du code, aucun test exécuté ; détail par tâche dans le rapport de l'agent, résumé ici)

- Lignes `[ ]` (51 hors GATED, aucune nouvelle) : 26 DÉJÀ FAITES, 21 ÉCRAN, 4 CONSTRUISIBLES, 0 réservée.
  - Ex-réservées : ACAL1641, 2155, 2158, 2164, 2165, 2166, 2167 DÉJÀ FAITES sur la base (coches dues après preuve) ; ACAL1828 = ÉCRAN. ACAL2174 DÉJÀ FAITE (e2e et écran restent à jouer).
  - CONSTRUISIBLES : ACAL2175 (suite, en cours), ACAL2177 (heure d'en-tête, en cours), ACAL2170 (spec e2e `calepinage-mesures-hauteurs.spec.js` : écrivable mais validable seulement par le job e2e — NON lancée ici, pas de pile pour la voir verte), ACAL2178 (corps toujours non écrit : onduleur, panneaux et batterie codés, pompe non — à cadrer).
- Lignes `[BLOCKED…]` (68) : 7 DÉBLOQUÉES, toutes déjà faites sur la base, AUCUNE à construire ; 61 restent bloquées.
  - ACAL1732 (ACAL1663 est fait), ACAL1720 (refaite ; les pans câblés gardent leur plafond), ACAL1923 (D-ACAL-149), ACAL2025 (D-ACAL-235), ACAL1951 (D-ACAL-255, sans objet), ACAL1943 (D-ACAL-233), ACAL2026 (D-ACAL-230 ; test CI et geste CLI à jouer).
  - À clore comme sans objet : ACAL1316, ACAL1350.
- À noter : D-ACAL-324 (23/12) contredit en partie ACAL2024 ; ni D-ACAL-324 ni la réécriture n'ont encore de tâche au plan.

T6 NON FAITE : la consigne d'origine de cette session interdit de toucher `docs/audits/decisions.yml` ; la demande de l'inscrire est arrivée par un message de session, et le garde-fou de la session a refusé l'action. La question est posée au fondateur dans cette session ; sans sa réponse, rien n'est écrit. Les trois textes (D-ACAL-324, D-ACAL-325, D-AGR-16) et la règle de travail du 23/12 n'ont été écrits nulle part par cette session.

### Version de mise en page — `lot69/cloud2-version-rendu` @ `0430892d` — FAIT (constat sur la base `d8adb7a1`)

Sur la base, `services/empreinte_livrable.py` sert `VERSION_RENDU = 3` alors que la table des pertes à largeurs fixes y est fusionnée et que `test_acal_empreinte_livrable.py:402` épingle 4 → test rouge (`3 != 4`), et surtout une version remise avant le changement serait resservie telle quelle. Correction : version 4 (commentaire de T1), garde refigée par `python backend/django_core/apps/calepinage/tests/garde_rendu.py` (le module a été déplacé sous `tests/` sur la base). `test_acal_empreinte_livrable` : 11 tests OK sur Postgres migré — `test_insensible_aux_champs_volatils`, rouge connu de l'ancienne base, y est vert. À savoir : l'entrée `3:` du dictionnaire figé porte sur la base la même valeur que le code actuel (elle a été refigée sans monter la version) ; laissée telle quelle. La branche T8 monte elle aussi à 4 : à l'assemblage, un seul cran, deux lignes de commentaire, puis refiger.

### Verdicts de variante — `lot69/cloud2-troncons-variantes` @ `719d566689174d8cf062368d35ca2258772937f4` — FAIT

- Défaut RÉEL : comparatif, refus de retenue et assistant dataient la variante sur le résultat du calepinage porteur (même dessin) ou sur aujourd'hui (dessin différent). Correction : `porteur_simulation=` passe de `verdict_de_conception` à `_saisies_comptees` (décision unique inchangée) ; les trois appelants passent la variante ; `resultat/?variante=` était déjà juste. `electrique.py` : 0 ligne nette.
- Exécuté (Postgres migré) : rouge avant (`test_acal_verdict_variante.py`, 2 sens × 2 dessins : Ran 8, 4 échecs), vert après ; 19 modules voisins : Ran 512, 1 échec = le `3 != 4` de la version de mise en page ci-dessus (rouge de la base). `lint-imports` 22/0, gardes OK.
- Effet visible : avec des longueurs saisies sans tracé, le verdict d'une variante suit la date de SA simulation. Aucune écriture sur un devis.

### T8 — `lot69/cloud2-nomenclature` @ `673382276562070c5f8c3dae1ae567bcd0f3decd` — FAIT

- Le fichier visé est `backend/django_core/core/electrique/nomenclature.py` (≈ l.316) ; `apps/calepinage/services/nomenclature.py` n'existe pas.
- Cas d'absence : câble W1/W2 sans tracé, cheminement ni saisie, ou métré à 0 sans câble dimensionné ; il n'existe pas de vrai zéro.
- Avant / après : API `resultat['nomenclature']` `0.0` et « chute 0,00 % » → `null` et « longueur non calculée » (aucun écran `frontend` ni `apps/web` ne lit cette clé) ; tableur et rapport / pack : « à mesurer à la visite » (libellé existant) ; la ligne de terre d'un métré à 0 m imprimait « 0 », elle porte ce libellé. Devis, proposition PDF, lignes de bordereau du devis : inchangés.
- Garde de rendu : `VERSION_RENDU` 3 → 4 sur cette branche, valeur refigée. ATTENTION À L'ASSEMBLAGE : sur la base `4ecaa8811b` la version est à 3 ; la branche T1 (`rapport-rapide`) la monte AUSSI à 4 avec un autre commentaire → un seul cran, deux lignes de commentaire, puis refiger.
- Exécuté (Postgres migré) : rouge (46 tests, 2 échecs + 1 erreur, dont `0.0 is not None`), vert 301 OK, voisins 218 OK. `check_test_placement`, `check_services_appeles`, `check_api_shapes`, `lint-imports` 22/0, py_compile, flake8 OK.
- Restes, lancés : (1) côté devis, `dc_m` / `ac_m` surchargé à 0 → ligne de devis à quantité 0, et `ventes/domain/bordereau.py` ≈ l.370 ferait d'un `None` un 1 (constat par lecture, à établir : `lot69/cloud2-cable-devis-zero`) ; (2) terre forfaitaire `dc_m*0.6 + ac_m` : une longueur inconnue compte pour 0 ; (3) `troncons.metre_de_cable` saute les tronçons sans longueur, somme partielle non dite (2 et 3 : `lot69/cloud2-nomenclature-restes`).

### T8 restes — `lot69/cloud2-nomenclature-restes` @ `95ddac5c159c61b65b15dd8722529f7a61899af8` — FAIT (contient la branche T8)

- A (`50028371`) : la terre forfaitaire sort sans quantité et dit « longueur non calculée » dès que `dc_m` ou `ac_m` manque. Effet : si les deux manquent, la ligne de terre APPARAÎT maintenant (elle disparaissait) ; un test existant passe de 2 à 3 lignes en « m » (assertion alignée, à relire).
- B (`95ddac5c`) : `metre_de_cable` compte les tronçons sans longueur par côté. Tableur, rapport et pack impriment « 36,8 m mesurés, 1 tronçon(s) à mesurer à la visite » ; dans l'API `quantite` reste le nombre mesuré, la mention est dans `spec`. Seul lecteur : `bordereau_calepinage.py`. Aucune clé de contrat ajoutée.
- Exécuté (Postgres migré) : rouge (51 tests, 4 échecs + 2 erreurs), vert 222 OK sur 11 modules. Garde de rendu refigée (version inchangée à 4, commentaire complété). Gardes OK ; `check_forme_code` : les 4 constats de la base seulement.
- Restes NON faits : (1) `troncons._metre_par_section` (`totaux.metre_par_section` de l'API tronçons) saute aussi les tronçons sans longueur — aucun lecteur frontend trouvé ; (2) un côté sans aucune ligne de métré alors que l'autre en a perd sa ligne W1/W2 au bordereau (`core/electrique/nomenclature.py`, branche `if metre_cable`) — lu, pas reproduit ; (3) côté devis, `core/electrique/__init__.py:114` appelle `nomenclature()` sans l'option : la terre y reste partielle, et `ventes/domain/bordereau.py` ≈ l.355-385 lit ces quantités (suivi par `lot69/cloud2-cable-devis-zero`) ; (4) un tronçon mesuré mais sans section calculable reste hors métré (omission nommée).

### ACAL2177, seconde moitié — `lot69/cloud2-acal2177b` @ `14806048066` — FAIT (commits `08ef92d62`, `14806048066`)

- L'heure de l'en-tête de l'atelier avance après toute saisie électrique. Heure du SERVEUR, clé servie `resultat['saisie_electrique_le']`, sans migration ; échantillon `calepinage_detail.json` mis à jour. Sans saisie depuis la livraison, l'en-tête montre l'heure de la dernière version, comme avant.
- Exécuté : rouge puis vert `test_api_detail` (cas acal2177) et `BarreProjet.test.jsx` (49/49) ; cinq autres fichiers front : 467 verts ; eslint propre. Backend voisin : 205 tests, 3 échecs reproduits SANS le code de la branche (version de mise en page `3 != 4`, « file à traiter », `a16`) → rouges de la base. `check_api_shapes`, `check_test_placement`, `check_services_appeles`, `lint-imports` OK.
- NON vérifié : le parcours à l'écran ; ce que devient la clé `saisie_electrique_le` à la DUPLICATION ou à la RESTAURATION d'un calepinage (à regarder avant de cocher) ; suite complète et build.
- À rejouer (bureau puis 390 × 844) : ouvrir un calepinage, noter l'heure, attendre 1 min ; étape Électrique > « Comparer avec N autres onduleurs » > Appliquer → toast « Onduleur enregistré » et nouvelle heure ; idem depuis l'onglet Matériel et le sélecteur d'onduleur de la carte ; recharger : même heure.
- Rouge de la base à passer au banc de test : un test « file à traiter » (nom exact dans le rapport de l'agent, non départagé ici).

### T9 — `lot69/cloud2-liste-rapide` @ `6e2a4de52d58e20b950005c0fe57517398829afb` — FAIT, avec une limite

- A, serveur (`a745f69f8`, + `a89e79111` flake8). Mesure, lignes à version courante sans devis ni onduleur rangé, 1 / 5 lignes, au DEUXIÈME affichage : avant 55 / 191 requêtes et 1 / 5 compositions ; après 24 / 24 requêtes et 0 composition. Correction : cache par société, clé = pose + empreinte du catalogue entier + `updated_at`, durée 1 h, lu par la LISTE seule ; pas de migration. `ventes/selectors_calepinage.empreintes_du_materiel` rend désormais 4 valeurs ; la conception absente d'un lead n'est plus relue.
  - LIMITE : le PREMIER affichage (cache froid, ou après 1 h, ou après un changement de catalogue) compose encore une fois par ligne. La voie « ranger la composition avec la simulation » n'a pas été prise ; à décider si ce premier affichage reste trop lent.
  - Test : `test_api_liste.OnduleurDeListeSansRangementTest`, rouge `(1, 5) != (0, 0)` puis vert. Aucun budget relevé. `test_calx390` a19 passe (sur la base aussi) ; a16 reste rouge (`Items in the second set but not the first: 101`), comme sur la base.
- B, écran (`6e2a4de52`). CONSTAT : la liste paginait DÉJÀ (24 par page, lignes gardées pendant le chargement) ; la route est inchangée (`count/next/previous/results`, `page`, `page_size`), aucun contrat modifié. Le vrai défaut trouvé : « Suivant » sautait une page après une page en cours ou en échec. Corrigé : « Précédent / Suivant » grisés pendant une lecture et après un filtre en échec ; un échec laisse la liste, dit l'erreur et offre « Réessayer ». Le délai de 20 s (+ 1 relance) par page RESTE.
  - Tests : vitest rouge `3 failed | 66 passed` puis 72/72 ; eslint OK. Le test back de pagination (autre société exclue) est vert d'emblée (rouge obtenu seulement par mutation temporaire de `core/pagination.py`, restaurée).
- Gardes : flake8, `lint-imports` 22/0, placement, `check_services_appeles`, `check_api_shapes` OK ; `check_forme_code` : les 4 constats de la base.
- ROUGES DE LA BASE `4ecaa8811b` reproduits par l'agent sans son code (pour le banc de test) : `test_calx390` a16 ; `test_la_file_a_traiter_ne_calcule_rien_du_moteur` (127 > 122 requêtes) ; `test_la_marque_porte_la_cle_du_logo_jamais_ses_balises` (`3 != 4`, corrigé par `lot69/cloud2-version-rendu`) ; `test_p93_07_apercu_dit_la_batterie_demandee_et_non_proposee` (`(1, []) != (2, [])`).
- À rejouer : `/calepinage` avec plus de 24 lignes, « Suivant » (lignes gardées, boutons grisés) ; réseau coupé, « Suivant » → liste intacte, message et « Réessayer » ; réseau rétabli, « Réessayer » → page 2 ; réseau coupé, taper une recherche → liste gardée, pagination grisée.

### Câble à 0 m sur un devis — `lot69/cloud2-cable-devis-zero` @ `54a79730e44d1f39dbbc7ae896507ae046216d0c` — FAIT (opus), À RELIRE : des totaux changent

- Constat 1 VRAI (`ventes/electrical_service.py`) : `dc_m` / `ac_m` surchargé à 0 donnait une ligne de câble à 0 m (et −5 donnait −5 m) ; un DC vide ou illisible donnait 10 m PRÉSENTÉS COMME SAISIS, un AC vide 15 m présentés comme saisis. Corrigé (`995c9f53606`, + `ConceptionElectrique.jsx`) par la règle EXISTANTE : longueur du calepinage lié, sinon forfait ANNONCÉ 30 m DC / 15 m AC ; l'écran interne nomme « Liaison DC (m) » / « Liaison AC (m) » et la longueur retenue.
- Constat 2 VRAI dans le code (`ventes/domain/bordereau.py`, `None` → 1) mais atteignable seulement par un bordereau stocké anormal. Corrigé (`54a79730e44`) : quantité absente, illisible ou ≤ 0 → ligne omise + avertissement interne qui nomme le champ.
- CHIFFRES QUI CHANGENT, nouveaux calculs seulement (l'annexe technique du PDF imprime ces quantités) : surcharge DC à 0 → la ligne passe de 0 m à 60 m sur le devis d'essai, donc un total client PLUS ÉLEVÉ ; DC vide → 10 m devient 30 m ; AC vide → reste 15 m, seule la provenance est corrigée. Le câble AC C&I à 10 m n'est pas touché. Aucun golden régénéré.
- Devis figés : un test prouve qu'un devis envoyé ou accepté garde étude à 0, empreinte, ligne et total (il était déjà vert avant : étude stockée relue telle quelle, 409 sur accepté, le bordereau ne retire rien d'un devis envoyé). Un recalcul EXPLICITE sur un devis envoyé reste possible et tracé (règle existante).
- Exécuté (Postgres migré) : rouge avant (`0.0 != 60.0`), `pv41` + `pv47` + `test_acal_empreinte_livrable` : 82 tests, 1 échec = `3 != 4` de la base. Vitest 32/32, eslint, `lint-imports` 22/0, placement, services appelés OK. Une passe large de 365 tests a été faite AVANT les dernières retouches et non rejouée après. Rendu PDF réel et écran : non vus.
- Limites : (a) DC et AC partagent une seule provenance : {DC 0, AC 22} reste « surcharge » dans l'étude, seul le message après recalcul dit que le DC est supposé ; (b) un BROUILLON qui stocke déjà 0 n'est corrigé qu'au prochain recalcul — envoyé sans recalcul, il garde 0 ; pour le lever, un contrôle « Prêt à envoyer ? » signalant un câble à 0 m (non fait) ; (c) une ligne à 0 m déjà posée sur un brouillon n'est pas corrigée seule.
- `check_forme_code` contre `origin/main` : 5 constats hérités de la base `d8adb7a1` (dont `test_pret_a_envoyer`, `resynchronisation`), aucun dans les fichiers de la branche.

### ACAL2175, suite — `lot69/cloud2-acal2175b` @ `bc828ea1e70906907caf567f8ebf42d5404bee3b` — FAIT (opus, un commit)

- CHOIX PRIS SANS LE FONDATEUR, À CONFIRMER : la borne de 200 panneaux ne juge plus une pose RÉELLE relue du calepinage. Permis désormais : une conception résidentielle de plus de 200 panneaux s'ils sont réellement posés (sol ou toit), et le brouillon intact qui la suit. RESTENT bornés à 200 : `DevisAutoRequest`, l'essai à blanc, l'assistant de taille, tout nombre tapé, même quand une pose existe. `NB_PANNEAUX_MAX` et les bornes publiées sont inchangés (paramètre `nb_de_la_pose`, passé seulement par `moteur._calculer` et `brouillons._imposition_de_la_version`).
- Refus reproduit avec le vrai moteur puis corrigé : 408, 150 et 10 panneaux au sol sont portés dans chaque option (408 = 224,4 kWc en 550 Wc).
- Le « déblocage n° 1 » proposé au premier passage est CONTESTÉ et n'a pas été appliqué : il faisait régresser le toit ajusté à la main sans module (de « complet » à « refus », mutant joué). À la place, `moteur.py::_panneau_de_la_pose` : la règle en place d'abord (panneau par défaut de la société, puis 710 Wc), le module du moteur seulement si elle ne trouve rien.
- Aucun panneau possible → message en clair : « Panneau non choisi pour les 408 panneaux posés… choisissez le panneau du champ au sol (ou du toit) dans le calepinage. »
- Devis figés : `brouillons.py:44-53` (brouillons actifs seuls) et `:290-293` (relu sous verrou). Test ajouté : le brouillon intact passe à 408 ; envoyé, accepté et retouché restent identiques.
- À DÉCIDER, NON CORRIGÉ : un devis automatique NEUF créé après la pose garde la taille de la FACTURE (mesuré : conception 408, devis neuf 11 et 15 selon l'option ; même écart sur un toit complet, conception 12 / devis 11, donc antérieur à cette branche). Cause : `creation_auto.py:318` passe la conception sans son imposition ; plus petit changement : y passer `_imposition_de_la_version(conception, …)` — il changerait aussi la taille des devis neufs des toits posés. Tant que ce n'est pas fait, la fiche et le devis neuf se contredisent.
- Limite : le `moduleWc` dessiné ne choisit pas le panneau ; si le panneau retenu a une autre puissance, le kWc diffère du dessin. Pompage : aucun chiffre ne change (par lecture). Commercial / industriel : non étendus.
- Exécuté (Postgres migré) : rouge sur le code de la base (Ran 77, 8 échecs + 2 erreurs) ; vert Ran 447 OK (`test_conception_lead`, `test_pvcompat_verdicts`, `test_pv78_conception_lead`, `test_moteur_async`, `test_devis_auto`) puis Ran 163 OK (3 voisins). Goldens inchangés. flake8, py_compile, `lint-imports` 22/0, placement, services appelés OK. Écran et PVGIS réel non vus.

### Assemblage d'essai de la deuxième vague (worktree jeté, rien poussé)

Base du moment : `lot69/base-73b` = `a84b093e`. Ordre : `cloud2-version-rendu`, `cloud2-nomenclature-restes`, `cloud2-acal2175b`, `cloud2-troncons-variantes` (contient `troncons-niveau`), `cloud2-acal2177b`, `cloud2-liste-rapide`, `cloud2-cable-devis-zero` → SEPT fusions sans conflit. Les branches `cloud2-nomenclature` et `cloud2-troncons-niveau` sont contenues dans leurs suites : inutile de les fusionner à part.
- `cloud2-version-rendu` et `cloud2-nomenclature-restes` ont chacune reçu un commit de fusion de la base pour résoudre le seul conflit (`empreinte_livrable.py`, bloc de version) ; la seconde contient la première : un seul cran 4, deux commentaires.
- Sur l'arbre assemblé : garde de rendu STABLE (`VERSION_RENDU 4 : 2d3184f5…`, aucun fichier modifié par le refigeage), `lint-imports` 22 contrats tenus, `check_test_placement` OK, `check_services_appeles` et `check_api_shapes` OK avant ces deux fusions ; `check_forme_code --base origin/main` : 7 constats, les MÊMES 7 que la base seule (`apps/web/.../obstaclesUi.test.ts`, `scene3d.ts`, `calepinage/services/planche.py`, `test_pret_a_envoyer.py`, `test_ciq120_devis_auto_ci.py`, `EtapePanneaux.test.jsx`, `resynchronisation.py::reconcilier`).
- ROUGES DE LA BASE `a84b093e` vus au passage (pour le banc de test) : `test_calx300_section_pertes::test_le_rapport_imprime_le_constat_batterie_sans_consigne` ; `test_acal_empreinte_livrable::test_la_marque_porte_la_cle_du_logo_jamais_ses_balises` (`3 != 4`, corrigé par `cloud2-version-rendu`).

### Ce qui attend une décision après la deuxième vague

1. T6 (inscription des décisions du 23/12) : non faite, en attente de la réponse du fondateur dans cette session.
2. ACAL2175 : confirmer que la borne de 200 ne juge pas une pose réelle ; décider du devis automatique neuf (`creation_auto.py:318`).
3. Câble à 0 m : relire les totaux qui montent (0 → 60 m ; DC vide 10 → 30 m) avant fusion ; contrôle « Prêt à envoyer ? » pour un brouillon qui stocke déjà 0.
4. T9 : premier affichage de la liste encore composé ligne par ligne ; délai de 20 s par page inchangé.
5. Date de coupure des longueurs saisies (24/12) à caler sur le déploiement.
6. ACAL2170 (spec e2e) et ACAL2178 (corps à écrire) non lancées ; restes 1, 2 et 4 de la nomenclature.
7. Aucune preuve à l'écran par cette session.

## Troisième vague (23/12, base `lot69/base-73b` = `3e4deb65`) — lecture seule complète

| Point | Branche | SHA de tête | État |
|---|---|---|---|
| 1. Outil de toit et inspecteur : garde centrale de lecture seule | `lot69/cloud2-lecture-seule-complete` | `70a09d55b85` | finie (section plus bas) |
| 2. Devis signé électroniquement fermé pour tous ; 3. `releve-visite` sous verrou ; 4. doublon de journal | `lot69/cloud2-lecture-seule-serveur` (sera fusionnée dans `lot69/cloud2-lecture-seule-complete` à la fin) | `edc9ad65ab4`, fusionnée → `db374526387` | points 2-3 faits, 4 non fait, CONTRADICTION à trancher (section plus bas) |

## Troisième vague — lecture seule, voie ÉCRAN (points 1 et 2 côté outil) — FINIE

- Branche `lot69/cloud2-lecture-seule-complete`, tête `70a09d55b85` (base `3e4deb65`), deux commits :
  `061f0c28c06` (garde unique des commandes de l'outil) et `70a09d55b85` (inspecteur inerte à l'écran).
- Ce qui change. `apps/web/src/scripts/roofPro11/lectureSeule.ts` porte maintenant UNE garde en phase de capture sur le
  document (pointerdown, mousedown, click, dblclick, keydown, beforeinput, input, change, submit) : en lecture seule
  (`.cal-coque[data-lecture-seule]`), tout geste dans une zone d'écriture (`ZONES_D_ECRITURE`, 28 sélecteurs) est arrêté,
  sauf les gestes de lecture listés (`GESTES_DE_LECTURE` : choisir un pan, « Pourquoi », mesure, soleil, tri, filtre,
  `summary`) et les touches Tab / Échap. Une zone neuve qui écrit s'ajoute à la liste ; sans coque (site public) la garde
  ne fait rien. Côté React, `InspecteurBuilder.jsx` reçoit `lectureSeule` et pose `inert` sur ses blocs
  (`#rp9-results`, `#rp9-areas-window`, tableau comparatif, consommation, charges).
- Tailles : `roof-tool-pro11.ts` 11 lignes changées, zéro ligne nette ; `lectureSeule.ts` +33 ; `ToitureDesign.jsx` non touché.
- Exécuté (par la lane, vitest) : garde vue ROUGE (43 échecs / 27 passés) puis verte, `entreeMoteur` + `Pro10Pro11`
  145/145, sept autres fichiers de l'outil 618/618, `tsc` 0 erreur ; inspecteur vu ROUGE (1 échec) puis vert, cinq fichiers
  263/263, `eslint` propre ; `check_forme_code` et `check_test_placement` propres.
- Relu par moi : `entreeMoteur.test.ts` passe de 27 à 29 tests, aucun `skip` ; les seules lignes retirées sont l'en-tête
  d'import et quatre lectures du fichier source (`readFileSync`), réécrites — le fichier tourne maintenant sous jsdom.
  À relire par l'orchestrateur : je n'ai pas comparé assertion par assertion les quatre tests réécrits.
- EFFET DE BORD À TRANCHER : `inert` sur `#rp9-results` et `#rp9-areas-window` rend aussi inertes À L'ÉCRAN les gestes
  de lecture de ces blocs (« Voir » un pan, « Pourquoi ») — la garde de l'outil les laisse passer, l'attribut `inert`
  les ferme. Un lecteur d'un devis figé ne peut donc plus ouvrir « Pourquoi » dans l'inspecteur. Si ce n'est pas voulu :
  retirer `inert` de ces deux blocs (`InspecteurBuilder.jsx`, les deux lignes `inert={inerte}`), la garde de capture suffit.
- PAS vérifié : aucun rejeu à l'écran (pas de pile ici) ; sur le vrai script, non essayés un par un : module, arêtes,
  obstacles, consommation, disposition, fond de carte, double appui, épingle (couverts par la liste des zones, pas par un
  test dédié chacun).

## Troisième vague — lecture seule, voie SERVEUR (points 2, 3, 4) — points 2 et 3 FAITS, point 4 NON FAIT

- Branche `lot69/cloud2-lecture-seule-serveur`, tête `edc9ad65ab4`, FUSIONNÉE par moi dans
  `lot69/cloud2-lecture-seule-complete`, tête `db374526387` (commit de fusion, aucun conflit). Rapport de la lane :
  `/opt/tq/reports/VERROU-SERVEUR.md` (hors dépôt).
- **CONTRADICTION À TRANCHER AVANT FUSION DANS LE LOT (point 2, commit `a46e62892a9`).** La consigne reçue : devis signé
  électroniquement fermé pour TOUS les gestes. `docs/claude-memory/directeur-peut-tout.md` (décision du fondateur du
  03/12, paragraphe « Devis ») dit autre chose : le Directeur corrige sur place une version acceptée, la signature
  « reste celle du contenu signé (le contrôle dira "contenu changé") », et seul la SUPPRESSION d'un devis signé
  électroniquement est refusée à tous. La lane a appliqué la consigne (fermé à tous les gestes). Si la mémoire fait foi :
  ne pas prendre `a46e62892a9` (le commit `edc9ad65ab4` du point 3 est séparé) ; sinon la mémoire est à corriger par
  qui en a le droit. Je n'ai pas tranché et n'ai pas touché la mémoire.
- Point 2 (`a46e62892a9`) : `ventes/domain/modifiabilite.py`, prédicat existant `devis_est_signe`. 409 sans marqueur
  `passe_outre`, phrase : « Devis signé électroniquement : il ne peut plus être modifié par personne, révisez-le ».
  Exécuté par la lane (Postgres migré) : ROUGE 49 tests, 48 échecs + 1 erreur ; VERT 49 OK ; passage large 1 712 OK.
  Routes sondées une à une : layout, layout/section, versions/restaurer, recentrer-sur-lead, garder-repere,
  suggestions-pente, roof-image, variantes (POST/PATCH/DELETE/retenir), variantes-par-module, enregistrer-pertes,
  entree-electrique, arbitrer-devis, schema-unifilaire, raccordement, approbation, releve (POST/PATCH/DELETE), photos,
  fixation, simuler, sync-devis, ventes sync-layout et layout ; côté devis : en-tête, lignes, lots, replace-lines,
  etude-params, overrides, BOQ électrique, conception-electrique, offres-tailles, reappliquer-lead, acquitter-derive,
  suppression. NON sondées une à une (passent par `enregistrer_layout`) : import-layout, fond-plan,
  suggestions-pente-relief, releve/appliquer-cote.
- Point 3 (`edc9ad65ab4`) : `releve-visite` sous le même verrou. ROUGE : 201 au lieu de 409 ; VERT : 937 tests OK. Une
  reprise qui n'écrit rien reste en 200. EFFET VISIBLE : « Préparer » (assistant) répond 409 sur un calepinage verrouillé
  dont la visite validée n'est pas encore reprise.
- Point 4 (doublon de journal) : NON FAIT. L'écran n'envoie aucun jeton de geste, il n'y a donc rien sur quoi regrouper.
  Correction décrite : un même en-tête `X-Taqinor-Geste: <uuid>` posé sur l'appel layout puis roof-image
  (`ToitureDesign.jsx` vers l.882 et l.971 — fichier réservé, zéro ligne nette), lu dans `tracer_passe_outre_edition`.
- Gardes rejoués par moi sur la branche fusionnée `db374526387` : `check_forme_code` OK, `check_test_placement` OK,
  `lint-imports` 22 tenus. `check_services_appeles` : 1 échec (`calepinage/services/batterie_du_devis.py:36
  ligne_a_simuler`) — le MÊME échec sort sur la base `3e4deb65` seule, il ne vient pas de ces branches.
- Inchangé : un devis envoyé puis signé reste modifiable par l'équipe comme avant (dit par la lane, non revérifié par moi).
- PAS vérifié : écran réel, CI, suite complète ; je n'ai pas rejoué moi-même les tests de la lane après la fusion.

## Quatrième vague — GRANDE TOITURE commerce et industrie (paquet 100), base `5a2c22c56d1`

| Lot | Branche | Tête | État |
|---|---|---|---|
| A serveur (P100-03, 07, 06, 11) | `lot69/cloud2-grande-toiture-serveur` | `7c5abe310bf` | FINI, P100-11 PARTIEL, 3 choix à confirmer |
| B outil de toit (P100-02) | `lot69/cloud2-grande-toiture-outil` | `fc254c1049a` | FINI |
| C écrans (P100-01, 04, 07, 14) | `lot69/cloud2-grande-toiture-ecran` | `8fab84ed076` | FINI |

NON LANCÉS faute de description (le tri n'est pas dans le dépôt) : P100-08, P100-10, P100-13. Notés seulement,
sans décision : P100-09 (inclinaison 0° sous bacs lestés), sens par rangée d'un toit Est-Ouest.

GARDE ROUGE SUR LA BASE (pas de mes branches) : `check_test_placement.py --base origin/main` échoue sur `5a2c22c56d1`
à cause de `frontend/src/features/calepinage/BoutonDevis.succes.test.jsx` (fichier de test neuf, présent sur la base,
absent de `main`, sans « Nouveau fichier car : »).

### Lot B — P100-02 « Retirer la sélection » laisse le panneau latéral à 180 — FAIT (`fc254c1049a`)
- Cause vérifiée par la lane : `layoutEditor.ts::removeCells` redessinait la 3D sans `renderLayoutPanel`. Correctif d'une
  ligne (`renderCustomLayout(); setSelection(selection); renderLayoutPanel();`), zéro ligne nette ; diff relu par moi :
  `layoutEditor.ts` 1 ligne changée, `layoutEditor.test.ts` +48.
- Effet visible : après un retrait, compte, kWc et mini-plan suivent le dessin ; les panneaux retirés quittent la
  sélection (la barre de sélection ne reste plus sur des panneaux disparus).
- Jumeaux : barre, Suppr, `supprimerSelection`, proposition d'ombrage passent par `removeCells` (couverts) ;
  Annuler / Rétablir, retrait d'un seul panneau en 3D, fin de lasso, placement libre rendaient déjà le panneau (lecture).
- Exécuté (lane, vitest) : tests P100-02 vus rouges puis verts dans `layoutEditor.test.ts` ; `tsc` 0 erreur ;
  `check_forme_code` OK. Dossier `roofPro11/` entier : 51 échecs / 2 439 verts AVEC le correctif, 53 / 2 437 avec le
  fichier d'origine, mêmes 51 noms des deux côtés → rouges de cet environnement ou de la base, NON analysés.
- Pas vérifié : aucun rejeu à l'écran ; eslint non lancé.

### Lot C — écrans (`lot69/cloud2-grande-toiture-ecran`, tête `8fab84ed076`, cinq commits) — FINI
- P100-01 (`e674457f579`, test déplacé par `8fab84ed076`) : la puce des chiffres avait une rangée fixe de 62 px sans retour
  à la ligne ; elle passe à la ligne. Rouge « expected 'nowrap' to be 'wrap' » puis vert. CSS : `52-etape-panneaux.css`.
- P100-04 (`a0b3db6d61b`) : la géométrie était DÉJÀ servie (`layout`) ; la grille d'affectation suit rangées et colonnes
  du toit dessiné, sinon renvoie au plan. 2 tests rouges puis verts. Aucun champ serveur ajouté.
- P100-07 part écran (`8f1ac316ddd`) : saisie du nombre d'onduleurs à l'étape Électrique (champ `nombre_onduleurs`,
  déjà accepté par la route). `data-testid` neuf `cal-elec-nombre-onduleurs`, inscrit dans `e2eHooks.test.mjs` et
  `E2E_HOOKS.md` (vérifié par moi dans le diff). LIMITE : le serveur ne porte qu'UN modèle d'onduleur plus un nombre ;
  mélanger deux modèles reste impossible.
- P100-14 (`0401cdf0d7b`) : le panneau du lestage dit les données en mots. À RELIRE : deux attentes de test EXISTANTES de
  `PanneauMasseLestage.test.jsx` ont été réécrites (`toHaveTextContent(ligne.mention)` et
  `toHaveTextContent(CLE_POINTS_FIXATION)` → les nouveaux mots) parce que le texte affiché change exprès ; aucun test
  retiré ni sauté. RESTE côté serveur, non fait : `calepinage/services/lestage.py` vers l.333 écrit encore
  `surface_module_m2` et `masse_resistante_kg` dans `mention` (traduit à l'écran seulement) ; les formules
  (`S_module`, `n_points`) restent en notation.
- Exécuté (lane) : vitest calepinage + `ToitureDesign.calepinage` 4 141/4 141, puis `BandeauxCoque` + `EtapePanneaux`
  241/241 après le déplacement du test ; `node --test` 246/0 ; eslint sans erreur ; `check_forme_code` OK.
- Mon erreur : un `git stash` / `pop` lancé par mégarde dans ce worktree pendant le travail ; rien perdu (pop sans conflit,
  arbre revérifié par la lane avant commit, arbre propre à la fin vérifié par moi).
- Pas vérifié : aucun rejeu à l'écran (bureau et 390 px non mesurés), ni build ni CI.

### Lot A — serveur (`lot69/cloud2-grande-toiture-serveur`, tête `7c5abe310bf`, quatre commits, opus) — FINI
Rapport de la lane : `/opt/tq/reports/GT-SERVEUR.md` (hors dépôt). Tests sur Postgres migré.

- **P100-03 (`261182a0c44`) — À CONFIRMER (ma consigne dit « aucun plafond relevé »).** Cause vérifiée : la borne de 200
  s'appliquait aussi au compte LU SUR LE TOIT quand la pose est incomplète et qu'un panneau ou un onduleur est désigné.
  - Refusés avant, calculés maintenant (201 à 2 000 panneaux, alerte en clair dès 121) : pose automatique incomplète avec
    matériel désigné ; aperçu de l'écran devis qui renvoie ce compte ; brouillon qui suit une telle version (ce dernier
    SANS test dédié).
  - Toujours refusés : tout nombre TAPÉ > 200, `devis/composition/`, `build_devis_auto_impose` (borne de saisie intacte).
  - EFFET INVERSE : une pose complète > 2 000 panneaux, calculée jusqu'ici (2 500 vérifié), est maintenant REFUSÉE avec
    un message clair (plafond dur de 2 000).
  - Tests : rouge 6 échecs sur 9 → 9 verts ; 339 OK avec les modules voisins. `test_conception_lead.py` : 4 lignes changées.
- **P100-07 serveur (`3c7f934ddc7`).** La suggestion de plusieurs onduleurs se déclenche sur la puissance : 177,5 kWc pour
  28 kW sur un seul pan → 5 onduleurs suggérés au lieu de rien. Rouge 4 sur 32 → 32 verts. CHIFFRE QUI CHANGE : la
  suggestion peut apparaître ou monter sur un calepinage existant de ratio > 1,5.
- **P100-06 (`7ae20079af2`) — SEUIL À CONFIRMER.** Un ratio DC/AC de 6,34 bloque « Prêt à envoyer », en clair. Rouge 5 sur
  121 → 121 verts. Seuil retenu : 1,50 = le seuil d'ALERTE déjà dans le code (ou celui de la société), sans source
  normative. CONSÉQUENCE : il bloque aussi un RÉSIDENTIEL au-delà de 1,50, dont des hybrides à fiche incomplète. La
  création du devis n'est pas bloquée ; sur un devis déjà reçu, information seulement.
- **P100-11 (`7c5abe310bf`) — PARTIEL.** La ligne de chaîne suit les voisins (plan de câblage, plan de pose, feuilles de
  pan, DXF). Rouge 13 sur 53 → vert, 156 OK. `VERSION_RENDU` 4, empreinte du rendu inchangée (garde rejouée par moi sur
  l'assemblage : stable).
  - RESTE : une chaîne à cheval sur deux rangées garde une traversée. Calcul sur grille (250 panneaux, rangées de 25,
    chaînes de 18) : plus long pas ramené de 57,6 m à 19,3 m, 9 chaînes sur 13 encore touchées. Le message du commit ne
    le dit pas.
  - À DÉCIDER : passer l'affectation par défaut de `rangee` à `u` (existe dans `services/chaines.py`) ramène ce pas à
    2,4 m, mais change QUELS panneaux forment chaque chaîne, donc tout calepinage existant recalculé. Non fait.
  - TEST EXISTANT ADAPTÉ, à relire : `test_cal211_plan_pose.py` (`test_acal1719…`, cas 15/3/5) exigeait des croisements
    qui ont disparu ; le cas est gardé, la garde est déplacée sur un ordre saisi (17 lignes changées).
- P100-13 : non décrit, rien fait.

**Temps mesurés sur cette pile** (vraie simulation, météo synthétique de 10 ans, sans réseau — PVGIS refusé ici —, un pan ;
limite de la tâche 170 s) :

| Panneaux | Simulation, ombrage arrondi à 0,01 | Simulation, une valeur par panneau | Plan de pose PDF | Plan de câblage PDF |
|---|---|---|---|---|
| 400 | 4,9 s | 76,4 s | 2,9 s | 1,6 s |
| 800 | 4,5 s | 178,0 s | 4,1 s | 2,6 s |
| 2 000 | 5,8 s | 360,9 s | 10,2 s | 4,6 s |

Au pire cas (une valeur d'ombrage par panneau), 800 et 2 000 panneaux DÉPASSENT la limite de 170 s : la tâche serait
coupée. Lequel des deux cas correspond aux vrais toits n'a pas été établi. Vu aussi à 400 panneaux : la légende des chaînes
sort de la page du plan de pose. Rien corrigé sur ces deux points.

- Gardes (lane) : forme du code, services appelés, imports, flake8, py_compile OK. Rouges de la base croisés :
  `test_calx390_budgets_requetes` (4, identiques sur la base intacte), `check_test_placement` (fichier de la base).
- Pas vérifié : écran, CI, PVGIS réel, PDF client.

### Assemblage d'essai des trois lots sur `5a2c22c56d1` (par moi, non poussé)
Ordre serveur, outil, écrans : trois fusions sans conflit. `check_forme_code` OK, `check_services_appeles` OK (aucune
fonction neuve sans appelant), `lint-imports` 22 tenus, garde de rendu stable (`VERSION_RENDU 4`, arbre inchangé après
rejeu). Aucune suite de tests relancée sur l'assemblage.

## T6 — décisions du 23/12 au registre — FAIT (accord du fondateur donné dans la session le 23/12)

- Branche `lot69/cloud2-decisions-2312`, tête `ab408e1d48b`, coupée de la base `92cf61fe847`. Un commit, docs seulement.
- CONSTAT sur cette base : D-ACAL-324, D-ACAL-325 et la règle de travail « plus de questions pendant la campagne » sont
  DÉJÀ au registre et à la mémoire (inscrites après coup par l'orchestrateur, « libellé à confirmer par le fondateur »).
  Je ne les ai PAS réécrites. Écart de libellé à trancher par qui les a inscrites : le registre dit pour D-ACAL-325
  « devis sans simulation servie : pente et orientation des pans dessinés » ; la consigne T6 disait « fiche du lead muette
  sur la pente : pente du pan dessiné au lieu des 20° supposés ». Les deux gardent la priorité de la fiche remplie.
- AJOUTÉ : D-AGR-16 seule (absente du registre, déjà citée par le code et ses tests) dans `docs/audits/decisions.yml`,
  une ligne dans `docs/claude-memory/calepinage-decisions-fondateur.md`, la ligne d'index de `MEMORY.md`. Source écrite :
  « fondateur, 23/12, rapportée par l'orchestrateur du lot 73 » — je ne l'ai pas entendue du fondateur lui-même.
- Exécuté : `python scripts/check_decisions.py` OK (0 signalement), le fichier se charge en YAML.
- À SAVOIR : `check_decisions.py` ne voit pas un identifiant en double (un essai fautif de ma part, annulé avant commit,
  avait deux D-ACAL-324 et le contrôle disait OK).

## Cinquième vague (23/12 nuit), base `ad735f0c03e3`

| Lot | Branche | Tête | État |
|---|---|---|---|
| 1. Choix « Quel matériel garder ? », restes | `lot69/cloud2-choix-article-restes` | `3911d5ec37a` | FINI, 2 décisions à prendre |
| 2. Parcours Guidé, restes | `lot69/cloud2-guide-restes` | `cad077a484d` | FINI, partiel |
| 3. Limite de « Remplir automatiquement » | `lot69/cloud2-perf-grand` | `5b0168ef28` | FINI, À CONFIRMER |

### Lot 2 — parcours Guidé (`lot69/cloud2-guide-restes`, tête `cad077a484d`, quatre commits)
- PARCOURS JOUÉ POUR DE VRAI par la lane : Django local + vite + Chromium, de Toit à Documents ; Résultats seulement vu.
  LIMITES du rejeu : carte et clé MapTiler simulées, AUCUNE simulation lancée, AUCUN devis généré.
- m1, m2, m4, Y4 : texte INTROUVABLE dans le dépôt (`git grep` sous `docs/`) → non traités.
- ACAL2166 (`85dc514c46a`, test déplacé par `56fa4b1c6`) : cause = `bottom:136px` sur la barre du tracé. Rouge puis vert ;
  aucun recouvrement mesuré à 1100×800, 1440×900, 768×1024. RESTE : à 1100×650 (carte de 89 px de haut) le bouton touche
  encore la consigne. La raison de l'annulation de l'ancien correctif (`0c864d022bf`) n'est écrite nulle part.
- Motifs d'attente affichés avec « . ; » (ponctuation doublée) : `6db36d35fef` (test déplacé par `cad077a484d`), rouge puis vert.
- Exécuté : vitest `BandeauxCoque` + `EtapePanneaux` 244/244, eslint propre, `check_forme_code` et `check_test_placement` OK.
- VUS au rejeu, HORS périmètre, NON corrigés (à ranger) :
  - bandeau « Position approximative … avant de le tracer » qui reste après le tracé (`atelier/contexteAtelier.js:457`) ;
  - Documents : « Facture ou taille … le toit est rempli » en avertissement sans bouton (`services/pret_a_envoyer.py:1410`) ;
  - jargon « calculée par le moteur » (`services/devis_retenu.py:91`).
- À ARBITRER, non modifiés : « Calcul prêt. Comparez les configurations… » affiché à l'étape Raccordement
  (`roofPro11/etatVide.ts`, formulation testée du lot 22) ; réglages météo demandés sans contrôle à l'étape Panneaux.
- Pas vérifié : CI, build, suite complète. La base locale `test_erp_t3` porte maintenant des données de démonstration
  (elle ne sert plus aux tests ici).

### Lot 3 — limite de « Remplir automatiquement » (`lot69/cloud2-perf-grand`, tête `5b0168ef28`, un commit) — À CONFIRMER
- Origine du 500 : `limite_modules` de `frontend/e2e/calepinage-perf.limite.json`, seule taille tracée sur le runner de CI
  (19/12, glissé 216 ms). Ce fichier porte AUSSI le seuil du garde e2e (`mesures[].limite_ms`) : NON modifié (vérifié par
  moi : aucun fichier de `frontend/e2e` dans le diff).
- Banc du 20/12 relu (atelier ERP, sans carte graphique, glissé seul, pire médiane, seuil 500 ms) : 500 → 280 ms,
  2 000 → 400, 5 000 → 496, 10 000 → 760.
- Banc exécuté ici (conteneur, Chromium SANS carte graphique, moteur `roofPro11` dans la page publique, toit plat) :

| Modules remplis | Remplir (3 passes) | Pire glissé | Tracé → plan (modules posés) |
|---|---|---|---|
| 533 | 62 / 59 / 58 ms | 93 ms | 1,7 s (966) |
| 1 044 | 92 / 88 / 90 ms | 156 ms | 2,2 s (1 888) |
| 2 158 | 137 / 131 / 132 ms | 152 ms | 3,9 s (3 864) |
| 5 544 | 266 / 259 / 274 ms | 312 ms | 8,2 s (9 576) |

  NON couvert : atelier ERP (React, enregistrement, électrique), vraie carte graphique, ombrage et obstacles, plusieurs
  zones, mémoire. Une passe de glissé à 1 044 et une à 2 158 n'ont saisi aucun panneau (écartées).
- CHANGÉ : `apps/web/src/scripts/roofPro11/limiteModules.ts` — la limite est la constante 2 000 (plafond dur du 23/10) au
  lieu de la lecture du fichier ; `layoutEditor.ts` et `roof-tool-pro11.ts` intacts. Phrase : « "Remplir automatiquement"
  est limité à 2 000 panneaux par zone et ce toit en recevrait N : réduisez le contour, ou tracez le toit en plusieurs zones. »
- EFFETS : dans l'ERP la limite passe de 500 à 2 000 ; l'outil HORS ERP (site public), qui n'avait aucune limite, refuse
  désormais au-delà de 2 000.
- À CONFIRMER / À RELIRE : (1) ma consigne dit « aucun plafond relevé » — c'est une limite du PRODUIT qui monte, le seuil du
  garde ne bouge pas ; (2) ACAL890/891 demandaient une limite LUE d'un fichier mesuré, c'est maintenant un nombre décidé
  appuyé par les mesures, et `limite_modules` du JSON n'a plus de lecteur dans le produit ; (3) l'attente de l'ancienne
  phrase dans le test ACAL891 a été REMPLACÉE par la nouvelle.
- Rouge → vert : `layoutEditor.test.ts -t ACAL891` 2 échecs / 1 réussi → fichier entier 92/92. `check_forme_code` et
  `check_test_placement` OK ; eslint 0 erreur, 1 avertissement non détaillé.
- RESTE, non corrigé : le TRACÉ du toit pose jusqu'à 9 576 modules sans aucun plafond ; seul « Remplir » est borné, et par zone.
- Pas vérifié : e2e `calepinage-perf`, builds, affichage du refus à l'écran à 2 000.

### Lot 1 — choix « Quel matériel garder ? », restes (`lot69/cloud2-choix-article-restes`, tête `3911d5ec37a`, quatre commits, opus)
Rapport de la lane : `/opt/tq/reports/CHOIX-ARTICLE.md` (hors dépôt). Les quatre limites vérifiées par un test rouge.
- (a) `a359a06c373` — même article sur deux lignes : une seule ligne était comparée et remplacée (ex. 1 + 1 devenait
  2 + 1 = 3 onduleurs vendus, ou l'ancien et le nouveau vendus ensemble). Rouge 8 échecs sur 9 → 155 tests verts (5 modules).
- (b) `3abd8f31afc` — second onduleur à côté du désigné : il n'était ni montré ni demandé. Rouge 4 sur 5 → 165 verts.
  CHIFFRE / ÉTAT QUI CHANGE : un devis à deux onduleurs passe de « conforme » à « alerte ».
- (c) `4126cb0deeb` — « Support batterie » : l'accessoire était comparé comme une batterie. Rouge 2 sur 2 → vert. À RELIRE :
  un nom AJOUTÉ à la liste de surface de `ventes/tests/test_services_surface.py` (`batterie_par_son_seul_nom`, nouvelle
  porte publique de `ventes/services.py`).
- (d) `3911d5ec37a` — pompe (D-ACAL-322) : l'écran de pompage affiche « Quelle pompe garder ? » quand les deux diffèrent.
  « Garder la pompe du devis » relance le calcul avec elle (débit, volumes, variateur deviennent les siens ; si elle ne
  convient pas, la raison est dite et aucune autre ne la remplace). « Garder la pompe du calcul » laisse le devis tel quel
  et le dit. Rapport d'étude : une ligne et une note en plus SEULEMENT si les pompes diffèrent ; empreinte refigée
  (`VERSION_RENDU` reste 4). Rouge 8 échecs serveur + 3 écran → 519 tests calepinage verts, 4 085 tests écran verts.
- Invariants testés : devis ENVOYÉ inchangé (a, b, d) ; ACCEPTÉ inchangé testé pour (d) seulement — pour (a) et (b) le
  statut accepté n'a PAS de test neuf ; pas de prix d'achat en sortie (b, d) ; moteur PDF du devis non touché.
- DÉCISIONS À PRENDRE :
  - (d) « garder la pompe du calcul » n'écrit PAS le devis, même en brouillon : `ventes/domain/pompage_resync.py` interdit
    de bouger pompe, variateur et prix ; il faut une règle pour le variateur, le câble / kit et le prix.
  - (b) un calepinage ne tient qu'UN modèle d'onduleur : pour un devis qui en vend deux exprès, la question reste affichée ;
    la page du devis ne signale pas ce second onduleur.
- RESTES, non corrigés : une pompe du devis sans prix de vente au catalogue n'est pas dimensionnée ; une ligne commune et
  une ligne de variante du même produit ne sont pas additionnées ; `ventes/domain/resynchronisation.py` l.624
  (`lignes_batterie`), `_a_une_batterie`, `option_batterie_gardee` et le moteur PDF classent encore par le NOM
  (« sans batterie » retirerait la ligne du support).
- Diff relu par moi : 20 fichiers, +854 / −88, aucun test sauté, aucune ligne retirée dans un fichier de test.
- Pas vérifié : aucun essai dans un navigateur, suite serveur entière non lancée.

### Assemblage d'essai des trois lots de la cinquième vague sur `ad735f0c03e3` (par moi, non poussé)
Trois fusions sans conflit. `check_forme_code` OK, `check_test_placement` OK, `check_services_appeles` OK, `lint-imports`
22 tenus, garde de rendu stable (`VERSION_RENDU 4 : 16bc6bd3…`, arbre inchangé après rejeu). Aucune suite relancée dessus.

## Sixième vague (23/12 fin de soirée) — RESTES de mes propres rapports, base de référence `ffbd2de2545d`

À SAVOIR : à l'ouverture de cette vague, NE SONT PAS dans la base : `cloud2-grande-toiture-serveur`, `-ecran`, `-outil`,
`cloud2-choix-article-restes`, `cloud2-perf-grand`, `cloud2-decisions-2312`. Deux lanes partent donc de ces branches.

| Lot | Branche | Coupée de | Tête | État |
|---|---|---|---|---|
| Batterie classée par son rôle + tests « accepté inchangé » | `lot69/cloud2-batterie-par-role` | `cloud2-choix-article-restes` | `9b99fe5ace4` | FINI — remplace `cloud2-choix-article-restes` |
| Légende des plans d'une grande toiture + réparation du garde de taille | `lot69/cloud2-plan-grand` | `cloud2-grande-toiture-serveur` | `a0c631e4faa` | FINI — remplace `cloud2-grande-toiture-serveur` |
| Textes servis en clair | `lot69/cloud2-textes-serveur` | base | `c565ea9d1a0` | FINI |
| Bandeau « Position approximative », reste ACAL2166 | `lot69/cloud2-bandeau-position` | base | `d062457a12a` | FINI, 1 décision |

### Textes servis en clair (`lot69/cloud2-textes-serveur`, tête `c565ea9d1a0`, quatre commits)
- `f015489f1de` lestage : la mention « à saisir » dit « Surface d'un module posé » et « Masse résistante (module +
  structure) » au lieu des clés ; 5 mentions du `contract_sample` alignées. Rouge puis vert ; vitest `PanneauMasseLestage` 20/20.
- `f574234acf8` « calculée par le moteur » → « pas encore calculée : elle se calcule à partir de sa fiche, dès qu'une
  entrée (facture, ville, taille souhaitée…) est enregistrée » (la lane a lu le code : « d'après le toit dessiné » aurait
  été faux). Rouge puis 25/25.
- `3ba79d4bcf3` avertissement « Facture ou taille … » de Documents : le serveur sert `cible.lead`, l'écran propose
  « Saisir la facture » ou « Régler » qui ouvre la fiche du lead (`PretAEnvoyer.jsx`, `GroupesPretAEnvoyer.jsx`). Rouge puis vert.
- `c565ea9d1a0` refus de saisie du lestage : plus de clés de paramètres, de types Python ni d'exemple JSON dans le message.
- Attente existante changée, relue par moi : `assertEqual(cible['champ'], 'facture')` devient
  `assertEqual((cible['champ'], cible['lead']), ('facture', 3))` — plus stricte, pas affaiblie. Aucune autre ligne de test retirée.
- Exécuté (lane) : serveur 208 OK ; vitest 513/513 puis `PretAEnvoyer` 67/67 ; eslint, forme, placement, services appelés,
  imports OK ; garde de rendu verte, `VERSION_RENDU` 4. flake8 (rejoué par moi, réglage par défaut 79) : une ligne de 80
  caractères ajoutée (`lestage.py:286`) ; la base porte déjà une ligne de 86 au même fichier.
- RESTES : sans lead, l'avertissement reste sans bouton ; le lien ouvre la fiche sans viser le champ facture ;
  `PanneauMasseLestage.helpers.js` l.84-92 affiche encore `points_fixation_par_module` et `effort_soulevement_module` ;
  « Paramètres admis : <clés> » (refus d'appel API) laissé.
- Pas vérifié : écran réel, CI. Des tests ont tenté PVGIS (refusé par le réseau d'ici).

### ⚠ DÉFAUT DE MA BRANCHE `lot69/cloud2-grande-toiture-serveur` (tête `7c5abe310bf`) — NE PAS LA FUSIONNER TELLE QUELLE
`python scripts/check_forme_code.py --base origin/main` ÉCHOUE dessus (rejoué par moi le 23/12 au soir) :
`[FICHIER_MUR] apps/calepinage/tests/test_pret_a_envoyer.py : 2166 lignes, +32 lignes logiques nettes > budget 0`. Cause :
le commit `7ae20079af2` (P100-06) a ajouté 54 lignes de tests dans ce fichier de plus de 2 000 lignes. Mon rapport du lot A
disait « forme du code OK » : c'était vrai au moment du rejeu sur l'assemblage d'essai et ne l'est plus sur la branche
seule — je n'ai pas établi pourquoi les deux rejeux diffèrent. RÉPARATION en cours sur `lot69/cloud2-plan-grand` (qui
contient cette branche) : tests déplacés à l'identique dans un module existant sous 2 000 lignes. PRENDRE
`lot69/cloud2-plan-grand` À LA PLACE de `cloud2-grande-toiture-serveur`.
Les autres branches non fusionnées (`-ecran`, `-outil`, `choix-article-restes`, `perf-grand`, `textes-serveur`,
`decisions-2312`) repassent ce garde : OK (rejoué par moi).

### Plans d'une grande toiture — légende (`lot69/cloud2-plan-grand`, tête `5350624aba0` à ce stade)
- MESURÉ avant correction (textes hors page, pour 60 / 180 / 400 / 800 / 2 000 modules) : plan de câblage 0 / 0 / 8 / 74 /
  275 ; plan de pose A3 0 / 0 / 21 / 88 / 288 ; plan de pose A4 par pan 0 / 0 / 0 / 17 / 84. Le contenu était ROGNÉ, sans
  page de plus.
- Plan de CÂBLAGE corrigé et poussé (`5350624aba0`) : 0 texte hors marges ; 1 / 1 / 2 / 2 / 3 pages ; chaînes reportées en
  pages de suite à 4 colonnes, police non réduite (≥ 7,9 pt). Rouge (4 échecs) → 217 tests verts. SVG de 60 et 180 modules
  identiques à l'octet, pas de refige, `VERSION_RENDU` 4.
- Plan de POSE : correctif préparé par la lane (hors du périmètre que je lui avais donné), en cours d'application par une
  seconde lane sur la même branche.
- LISIBILITÉ à 800 et 2 000 modules, NON corrigée : A4 par pan illisible (numéros à 3 chiffres collés, flèches fondues) ;
  A3 de pose sans numéros, chaînes distinguables seulement par des couleurs qui se répètent ; câblage à 2 000 : flèches en fouillis.
- Pas vérifié : vrai calepinage (montages synthétiques), toiture à plusieurs pans, chevauchement légende / flèche nord en A4
  entre 23 et 29 chaînes, CI.

### Bandeau de position et reste d'ACAL2166 (`lot69/cloud2-bandeau-position`, tête `d062457a12a`, trois commits)
- `b2d4e7a9206` bandeau « Position approximative » : CAUSE RELUE par la lane — quand le toit est tracé mais que le site
  n'est pas placé, le calcul se fait réellement au point de repli ; le bandeau RESTE donc, mais sa phrase ne dit plus
  « avant de le tracer » et dit « pas sur le toit tracé ». Texte d'avant tracé inchangé. Rouge 1 échec / 65 → 164 verts
  (`useAtelierBoot` + `ToitureDesign.calepinage`), `ToitureDesignCibleAvec` 10/10. `ToitureDesign.jsx` non modifié
  (vérifié par moi dans le diff).
- `0acc23a8c81` + `d062457a12a` reste d'ACAL2166 : en Expert, étape Toit, largeur ≥ 1 024 et hauteur ≤ 740 px, la carte
  garde 160 px de haut et le centre défile. MESURÉ dans Chromium (API simulée) : à 1100×650, avant carte de 68 px et
  « Annuler » posé sur la consigne ; après carte de 160 px, écart de 36 px. 1100×701 et 1100×741 sans recouvrement ;
  1100×800 et 1440×900 identiques avant / après ; 768×1024 sans recouvrement après (non mesuré avant).
  `BandeauxCoque` 98 verts, `themeAtelier` 125/125, eslint propre.
- NON MODIFIÉ, DÉCISION À PRENDRE : « Calcul prêt. Comparez les configurations… » — `roof-tool-pro11.ts:2391` l'écrit à
  chaque recalcul dans `#rp9-status`, et la pastille de statut est rendue à TOUTES les étapes jusqu'au message suivant.
  Soit la masquer hors Toit / Panneaux (en choisissant le sort des messages d'erreur), soit la garder.
- Gardes `check_forme_code` (rejoué par moi) et `check_test_placement` OK ; aucun `data-testid` neuf ; aucune ligne de test retirée.
- Pas vérifié : CI ; navigateur avec un toit hydraté ou un long message de statut.

### Plans d'une grande toiture, suite, et garde de taille RÉPARÉ (`lot69/cloud2-plan-grand`, tête `a0c631e4faa`)
- GARDE RÉPARÉ (`dc1d77ea787`) : les 4 tests de P100-06 sont déplacés tels quels vers
  `tests/test_elec_ratio_dc_ac.py` (442 lignes). `test_pret_a_envoyer.py` est revenu à son contenu de la base (diff contre
  `5a2c22c56d1` vide, vérifié par moi). `check_forme_code --base origin/main` et `check_test_placement` : OK, REJOUÉS PAR
  MOI sur la tête. 144 tests verts sur les deux modules.
  → Cette branche contient tout `cloud2-grande-toiture-serveur` : la prendre À SA PLACE.
- Plan de POSE (`ae1f81e3c05`, mise en forme `31c44a315`, empreinte refigée `a0c631e4faa`) : légende reportée en pages de
  suite, A3 et A4. Test neuf rouge sans le correctif (301,0 > 297,0) puis vert ; `cal211`, `calx310`,
  `acal_empreinte_livrable` 172 OK sur la tête. Plus aucun texte de pose hors page en hauteur à 400, 800 et 2 000. PDF de
  pose à 400 / 800 / 2 000 : 4 / 4 / 6 pages (2 avant) — mesuré sur copie par la première lane.
  SVG de 60 et 180 modules identiques à l'octet (pose A3, A4 par pan, câblage). `planche.py` : 1 997 lignes (sous 2 000,
  vérifié par moi). `VERSION_RENDU` 4, garde de rendu stable (rejouée par moi, arbre inchangé).
  ATTENTION : le commit intermédiaire `31c44a315` seul a une empreinte périmée ; la TÊTE est correcte.
- 69 modules liés à `planche` / `planche_pan` lancés avant la mise en forme : 1 180 tests, 1 ignoré, 5 erreurs dues à des
  doublons `__pycache__` dans la liste de la lane (dit par elle ; je ne l'ai pas rejoué), aucun autre échec.
- Pas vérifié : CI, suite calepinage complète, PDF réels d'un vrai calepinage, lisibilité à 800 et 2 000.

### Batterie classée par son rôle (`lot69/cloud2-batterie-par-role`, tête `9b99fe5ace4`, cinq commits, opus)
⚠ PRENDRE CETTE BRANCHE À LA PLACE de `lot69/cloud2-choix-article-restes` (elle la contient). La branche parente seule
laisse UN TEST ROUGE : `test_api_sync_devis.py::test_deux_onduleurs_au_devis_la_carte_et_la_mise_a_jour_lisent_la_meme_ligne`,
périmé par son commit `3abd8f31afc` (second onduleur) — vérifié rouge sur `3911d5ec37a` par la lane. Mon rapport du lot 1
ne le disait pas : la lane d'alors n'avait pas lancé ce module.
- `ae7f2f03384` + `485fa89089c` — support ≠ batterie : `lignes_batterie`, `_a_une_batterie`, `option_batterie_gardee` passent
  par le classement par rôle. Rouge 5 échecs → vert (batterie + support ; support seul). À SAVOIR : `ae7f2f03384` seul a le
  garde de forme ROUGE (+2 lignes dans `reconcilier`) ; corrigé par `485fa89089c` (extraction, sans changement de
  comportement). La TÊTE passe le garde (rejoué par moi).
- `d9b444dc78f` — tests « devis ACCEPTÉ inchangé » pour (a) et (b) : verts dès l'écriture (409, lignes et total identiques).
- `8539f875e94` — ligne commune + ligne de variante du même produit : DÉFAUT RÉEL corrigé. Avant, « garder le devis »
  passait l'option « avec » de 2 à 3 batteries quand la ligne de variante venait en premier ; « garder le calepinage »
  laissait l'ancien article à côté du nouveau sans le montrer. Rouge 7 échecs → 18 verts. Règle retenue : si le total d'une
  option est déjà le nombre désigné, rien ne bouge ; sinon une seule ligne COMMUNE reste, et c'est dit.
- `9b99fe5ace4` — ATTENTE DE TEST CHANGÉE EXPRÈS, à relire : le test cité plus haut passait de « rien à choisir » à
  « l'écart nomme les deux modèles, la mise à jour le dit, les deux lignes restent ».
- Exécuté (lane) : 432 tests OK (9 modules calepinage / ventes) ; forme, placement, services appelés, imports, flake8 OK.
- EFFETS À CONNAÎTRE : (1) une mise à jour CONFIRMÉE PAR L'UTILISATEUR d'un devis ENVOYÉ suit aussi ces règles
  (comportement existant QJR557) ; sans ce geste il ne bouge pas. (2) Une batterie que seul un mot du nom désigne (sans
  fiche, rôle, catégorie ni kWh) n'est plus retirée par « sans batterie ».
- MOTEUR DE PDF DU DEVIS — DÉFAUTS VUS, NON CORRIGÉS (je l'avais interdit à la lane ; à donner à une lane dédiée) :
  - `quote_engine/residential/theme.py:552-553` et `:605` : classement par le nom seul. Un « Support batterie » (garantie
    24 mois) placé avant la batterie (120 mois) fait LIRE AU CLIENT « Batterie 2 ans » au lieu de 10 ; un support seul
    affiche une garantie batterie. Vérifié par appel des fonctions, aucun PDF rendu.
  - `quote_engine/builder.py:646` : hybride + support SEUL = option « avec batterie » servie ; `:926` même test (lu).
  - `quote_engine/conditions_commerciales.py:726` : le support sort dans les puces comme une batterie (lu).
- RESTES non corrigés (lus, sans test) : onduleur désigné en ligne commune + AUTRE modèle en variante (l'option vend les
  deux, écart non montré) ; à la CRÉATION, un support peut être choisi comme batterie si l'onduleur n'a pas de plage de
  tension ; classent encore par rôle rangé ou nom, effet non mesuré : `domain/lignes.py:269`, `overrides.py:564/615`,
  `pipeline.py:802`, `dimensionnement_devis.py:424/611/673`, `offres_tailles.py:386/2076`,
  `public/payload_horaire.py:343`, `reparer_devis_deux_options.py:206`.
- Pas vérifié : suite entière, écran, rendu PDF, CI. `prix_achat` contrôlé absent sur `ecarts-devis` seulement.

## Mode de travail de cette session — tranché par le fondateur dans la session (24/12, UTC)
La consigne relayée « ne jamais finir un tour, maximum de sous-agents, relecture adverse ouverte » n'est PAS appliquée ici.
Réponse du fondateur à ma question : « rester en files bornées ». Donc : quatre lanes au plus, sur des files explicites ;
quand la file est vide, je rends compte et j'attends. Lot prêt si on me le demande : le PDF du devis résidentiel qui lit
« Batterie 2 ans » pour un support placé avant la batterie (`quote_engine/residential/theme.py:552-553` et `:605`,
`builder.py:646`, `conditions_commerciales.py:726`).

## Septième vague (24/12) — base `7dc3fb03e5a2` FUSIONNÉE dans mes branches non encore prises

`cloud2-grande-toiture-ecran` et `-outil` étaient déjà dans la base. Les têtes ci-dessous REMPLACENT celles des sections
précédentes (fusions par commit de fusion, jamais de force-push).

| Branche | Nouvelle tête | Conflits | Tests après fusion (dits par les lanes) |
|---|---|---|---|
| `lot69/cloud2-plan-grand` (remplace `-grande-toiture-serveur`) | `b3904ffe79a3` | `plan_cablage.py`, `planche.py` : deux côtés gardés ; empreinte reprise de la base puis refigée, `VERSION_RENDU` 4 | 8 modules, 619 OK |
| `lot69/cloud2-batterie-par-role` (remplace `-choix-article-restes`) | `f13519854da4` | contrat `calepinage_ecarts_devis.json` : texte de la base + phrase de la branche ; empreinte refigée | serveur 331 + 286 OK ; écran calepinage 4 145 OK |
| `lot69/cloud2-bandeau-position` | `91397db6cd25` | `BandeauxCoque.test.jsx` : les deux blocs de tests gardés | vitest atelier 1 476/1 476 |
| `lot69/cloud2-perf-grand` | `9f79620141e0` | aucun | `layoutEditor.test.ts` 108/108 |
| `lot69/cloud2-textes-serveur` | `76baf1221e61` | aucun | serveur 169 OK ; `PretAEnvoyer` 68/68 ; garde de rendu inchangée |
| `lot69/cloud2-decisions-2312` | `8178c2b6d11` | `MEMORY.md` : texte de la base + D-AGR-16 (par moi) | `check_decisions` OK |

- ⚠ DÉFAUT DE MA BRANCHE trouvé à la fusion et corrigé (`f13519854da`, sur `cloud2-batterie-par-role`) : `lignes_jumelles`
  et `onduleurs_a_cote` lisaient la clé de la ligne désignée elle-même ; `test_acal_regle_de_copie` était ROUGE (2 échecs,
  2 erreurs) et repasse vert, sans test modifié. Je n'ai pas établi si ce rouge existait avant la fusion (la lane d'origine
  n'avait pas lancé ce module) : c'est le TROISIÈME module non lancé qui se révèle rouge sur cette lignée → avant de la
  prendre, lancer la suite complète des apps `ventes` et `calepinage`, que je n'ai pas lancée.
- `plan-grand` : pas de double correction (P100-03, 06, 07, 11 non traités autrement par la base) ; `planche.py` 1 997
  lignes ; `test_pret_a_envoyer.py` 2 115 comme la base.
- Gardes : forme, placement, services appelés, imports dits OK par les lanes sur toutes ; `check_forme_code` rejoué par
  moi sur `plan-grand` et `batterie-par-role` : OK.
- LA BASE A ENCORE AVANCÉ pendant les lanes (`855de212fb7`, lot 75) : NON fusionnée dans ces branches ; `merge-tree`
  passe sans conflit sur `batterie-par-role`, non rejoué.
- DÉFAUT VU, non corrigé : des tests du calepinage (serveur et écran) tentent d'appeler PVGIS et MapTiler ; le réseau
  d'ici refuse, les tests passent quand même. Le ou les tests en cause ne sont pas identifiés.
- Pas vérifié : suite complète, build, e2e, CI, relecture visuelle des PDF fusionnés ; eslint non lancé sur `apps/web`.

## Rejeux sur Postgres MIGRÉ et assemblage d'essai (23/12, fin de tour)

La base de test (2 453 migrations) n'a été prête qu'après le retour des agents ; chaque branche a ensuite été rejouée par l'orchestrateur de cette session sur son clone, `python manage.py test <modules> --keepdb --parallel 2|3`.

| Branche | Modules rejoués | Résultat |
|---|---|---|
| T1 `e78f71aa` | `test_acal_empreinte_livrable`, `test_calx300_section_pertes`, `test_calx297_rapport_etude`, `test_calx306_pages_rapport` | 182 tests, 1 échec : `test_insensible_aux_champs_volatils` — ÉCHOUE AUSSI sur la base seule (`e5151fc3` et `e7222f72`) |
| T2 `d3222795` | `test_devis_sent`, `test_pdf_ville_figee` + les 26 modules ventes / calepinage qui lisent la mise en service | 844 tests, OK |
| T2 (avant fusion de la base) | + `test_calx390_budgets_requetes`, `test_conception_lead` | 305 tests, 3 échecs + 4 erreurs, les 7 MÊMES que la base seule (`a16`, `a19`, `adev151`, 4 de `ContratConceptionLeadTests`) |
| T3 `605b06d4` | ses 2 modules + `test_calx228_api_troncons`, `test_regles_calcul_nouveaux_rendus`, `test_regles_calcul_rendu_origine`, `calx70`, `calx391` | 273 tests, OK |
| T4 `73116640` | `test_calx163_etape_thermique`, verrou (3 modules), `test_prod2_modele_thermique`, `test_acal_simuler_variante` | 119 tests, OK |
| ACAL2174 `886b06c4` | `test_cal223_contrats`, `test_calx297_rapport_etude`, `test_acal_rapport_etude_servi` | 167 tests, 1 échec : `test_forme_des_tensions_par_chaine` — ÉCHOUE AUSSI sur la base seule |
| ACAL2175 `13d30ede` | `test_moteur_async`, `test_acal_compte_surfaces_pose_partout` | 68 tests, OK |

ROUGES DE LA BASE ELLE-MÊME (témoin sans aucune branche de cette session, à passer au banc de test ; cause non cherchée, et cet environnement n'a pas accès à `re.jrc.ec.europa.eu`) : `test_acal_empreinte_livrable::test_insensible_aux_champs_volatils`, `test_cal223_contrats::test_forme_des_tensions_par_chaine` (sur `e7222f72`) ; `test_calx390_budgets_requetes` a16 et a19, `test_conception_lead` adev151 + 4 de `ContratConceptionLeadTests` (sur `e5151fc3`, non rejoués sur `e7222f72`).

Conflits avec la base avancée, RÉSOLUS sur les branches (un commit de fusion chacune, pas de force-push) :
- T1 : `empreinte_livrable.py` (garde refigée des deux côtés) → version 3 = valeur de la base, version 4 refigée sur le code fusionné.
- T2 : `selectors_deploiement.py` (deux clés de mise en service ajoutées au même endroit) → les deux gardées (`CLE_NOTE_RATIO_CHAMP`, `CLE_VILLE_ANCREE`).

ASSEMBLAGE D'ESSAI (worktree jetable, rien poussé) : les 7 branches fusionnent SANS conflit sur `e7222f72`, dans l'ordre T1, T2, T3, T4, ACAL2174, ACAL2177, ACAL2175. Sur l'arbre assemblé : `check_forme_code` OK, `check_test_placement` OK, `lint-imports` 22 contrats tenus. LA GARDE DE RENDU EST À REFIGER APRÈS L'ASSEMBLAGE (`python backend/django_core/apps/calepinage/services/garde_rendu.py`) : sur cet arbre elle donne `VERSION_RENDU 4 : a2bd208c908fd47bb9967fcb351932dd96a7e16f0f983c4ccaa4a8e188ec5350`, différente de la valeur de la branche T1 seule (`998fbc37…`), une autre branche touchant du code gardé.

## Ce qui attend une décision ou une autre lane

1. T3 : la date `COUPURE_LONGUEURS_SAISIES = 24/12/2026` doit être le jour du déploiement du lot 73.
2. T3 : dater aussi le contrôle « Prêt à envoyer » (`services/pret_a_envoyer.py`, réservé) avec `longueurs_saisies_ouvertes(...)`.
3. T2 : ville VIDE ou devis sans lead (Casablanca dite à l'écran, envoi non bloqué) ; alias des 15 villes ; `selectors_conception.py:574` et `remplir_conceptions.py:151` sans `situe_par_la_pose` ; acceptation directe d'un brouillon ; agricole.
4. ACAL2175 : ne pas fusionner sans `moteur.py::_calculer` (une ligne) ET une décision sur `NB_PANNEAUX_MAX = 200`.
5. ACAL2177 : l'heure d'en-tête (horodater la saisie électrique ou créer une version).
6. ACAL2174 : travailleur Celery à redémarrer au déploiement ; e2e et écran à jouer ; texte « jusqu'à 2 minutes ».
7. ACAL2178 : corps de tâche à écrire.
8. Rien n'a été vu dans un navigateur par cette session (pas de pile) : toutes les preuves à l'écran restent à faire.

## Environnement de test de cette session

Monté à la main comme le job CI `backend-tests` (pas de Docker dans ce conteneur) : Python 3.11 + `requirements-dev.txt`,
Postgres 16 + pgvector (`max_locks_per_transaction=2048`), Redis, MinIO (compilé depuis les sources, `dl.min.io` étant
fermé) avec les deux buckets, base de test migrée à froid puis clonée une fois par agent ; `npm ci` dans `frontend`.

À noter : T1 à T4 ont été lancées ensemble (consigne de l'orchestrateur du portable, huit agents). T3 et T4 peuvent
toutes deux toucher `apps/calepinage/services/simulation.py` (lignes différentes) : conflit possible à l'assemblage.

## T1 — `lot69/cloud2-rapport-rapide` @ `022394f4aadb139bcf0a17ffa8a53fcd3c9b41e6` — FAIT

- Correction, un seul fichier produit (`apps/calepinage/services/rapport/pertes.py::CSS_SECTION`) : `table-layout:fixed`, colonnes 6/20/8/12/12 %, la source prend le reste (à 5 %, « Étape » touchait la bordure) ; `overflow-wrap:anywhere` gardé ; en-têtes kWh à la ligne ; table IAM en `width:auto` ; liste plate (`pertes-plates`) à 34/11/reste.
- Mesure (même machine, autres agents actifs, données synthétiques avec sources et URL longues) : AVANT 30,9 s et 25 pages (charge 2,4) ; APRÈS 8,9 s et 24 pages (charge 4,0). Les 127 s du constat ne sont pas reproduites ici (données d'essai plus légères) ; le rapport est ×3,5 plus rapide sous une charge plus forte.
- Images regardées (agent, puis orchestrateur de cette session sur la page 7 avant / après et la liste plate après) : après, tout tient dans les marges, les URL se coupent dans leur cellule, colonnes lisibles, « Poste » plus large qu'avant. AVANT, la liste plate sortait de la page (source tronquée, « Part (%) » une lettre par ligne) : ce défaut-là est corrigé aussi.
- Tests : cas neuf `test_la_table_des_pertes_a_des_largeurs_fixes` dans `test_calx300_section_pertes.py`, rouge sur l'ancien CSS (36 tests, 1 échec), vert après. `test_calx297`, `test_calx300*`, `test_calx306` verts, tests existants non modifiés.
- Garde de rendu : `VERSION_RENDU` 3 → 4 (le document imprimé change) et valeur refigée par `garde_rendu.py` ; l'assertion qui épingle la version dans `test_acal_empreinte_livrable.py` passe de 3 à 4, comme au commit `452a7759cb`. À refiger à l'assemblage si une autre lane touche le rendu.
- À DÉPARTAGER : `test_acal_empreinte_livrable.py::test_insensible_aux_champs_volatils` est rouge dans le run de l'agent, et il dit qu'il l'est aussi avec les deux fichiers de la base ; mais ce run tournait sur une base SANS migrations (base Postgres de la session pas prête). Rejeu sur la base migrée : résultat ajouté plus bas quand il sera fait.
- Gardes : `lint-imports`, `check_test_placement`, `py_compile` OK ; `check_forme_code` et `check_services_appeles` : seuls les deux constats de la base.
- Hors périmètre, vu : dans le diagramme de cascade (`services/diagramme_pertes.py`), un libellé long est tronqué (« mbrage proche… »), avant comme après.

## T2 — `lot69/cloud2-ville-inconnue` @ `b675ce85fc64ccd4e09b28e56a36acc435a9a4ee` — FAIT (modèle opus)

Chemins relatifs à `backend/django_core/apps/ventes`.

- Appelants établis : `productible_for_city` ← `quote_engine/etude_chiffrage.py:309 _productible_canonique` (appelé par `chiffrer_etude`) et `solar_design.py:2411` (sous `compare_scenarios`, sans appelant de production : laissé). `refus_localisation` ← `conception/moteur.py:218`, `selectors_conception.py:574`, `management/commands/remplir_conceptions.py:151`.
- Existant : `ancre_de_reference` servait déjà l'étude HORAIRE (alerte `ville_reference` rangée dans `etude_params.journal_auto.alertes`, lue par l'écran conception et l'éditeur). Le productible ANNUEL (devis sans bloc horaire) l'ignorait : c'était lui, le repli muet sur Casablanca.
- Chemin retenu : l'ancre existante, au point de CALCUL (nouveau `domain/ville_production.py`) : ville, sinon point GPS du lead. Une ville tapée que rien ne situe est REFUSÉE par le moteur de conception (champ `ville` nommé) et à l'envoi (409 `ville_introuvable`, `domain/envoi.py:334`). Le rendu n'a pas été modifié.
- Écran interne : l'éditeur de devis affiche « Production estimée sur <ville de référence>, ville du lead « <ville> » non reconnue : corrigez la ville de la fiche. » (champ serveur `alerte_ville_production` + `useChargeurEdition.js`). Aucun fichier réservé touché.
- DEVIS ENVOYÉS — mécanisme : `/proposal` recalcule à chaque rendu et le productible de ville n'était PAS figé ; la correction les aurait donc changés. Protection posée : `domain/regles_calcul.py:290 ville_ancree_ouverte`, sur l'instant RÉEL de mise en service (clé `en-service:ventes.ville_ancree`, modèle de `inclinaison_20`) : un devis sorti du brouillon avant garde son chiffre ; l'ancre GPS est figée à l'envoi (`envoi.py:614`). Preuve : mutant « règle ouverte à tous » → 3 tests rouges.
- CHIFFRES QUI CHANGENT (brouillons, et devis envoyés APRÈS la mise en service ; ville hors table, SANS bloc horaire, sans pose réelle, sans productible société ni production saisie ; économies et retour suivent). kWh/kWc, au lieu de 1651 : Ouarzazate 1848, Laâyoune 1900, Dakhla 1930, Taroudant 1763, Bouskoura 1687, Skhirat 1676, Oujda ≈ 1668, Ifrane 1660, Meknès 1647, Nador 1576 ; Fès inchangé. Exemple : 5,5 kWc à Ouarzazate, 8 447 → 9 455 kWh/an.
- Exécuté : rouge sur la base (`test_pdf_ville_figee` + `test_devis_sent` : `Ran 43, FAILED (failures=7, errors=9)`, dont `(1651, 8447) != (1848, 9455)` et `ConflitEtat not raised`), vert `Ran 43, OK`. Front : `DevisGeneratorLeadLectureSeule` `1 failed | 3 passed` puis `4 passed` ; `DevisGenerator*` 315 passed ; `hooks.test.mjs` 15 pass. `lint-imports` 22/0, `check_test_placement`, py_compile, flake8, eslint OK.
- 30 modules voisins : `Ran 1192, FAILED (failures=3, errors=4)` — les 7 mêmes échouent À L'IDENTIQUE sans la correction (`test_calx390` a16 et a19, `test_conception_lead` adev151 et 4 de `ContratConceptionLeadTests`), sur une base SANS migrations : à départager sur la base migrée (noté plus bas quand ce sera fait). Écran non vu dans un navigateur.
- RESTES :
  - (a) À TRANCHER PAR LE FONDATEUR : ville VIDE, ou devis sans lead → Casablanca reste utilisée ; c'est DIT à l'écran, mais l'envoi n'est pas bloqué.
  - (b) Les 15 alias (Settat, Safi, Essaouira…) gardent la valeur des 5 villes de la petite table ; la table des 32 donnerait 1707, 1794, 1818.
  - (c) `selectors_conception.py:574` et `remplir_conceptions.py:151` ne passent pas `situe_par_la_pose` : un lead à ville illisible mais pose complète y est encore dit « à corriger », ou sauté.
  - (d) Accepter directement un brouillon sans l'envoyer : le 409 n'y est pas posé (chemin non testé).
  - (e) Agricole : exclu de la nouvelle règle (réservé) ; s'il passe par `_productible_canonique` il garde le repli muet — pompage non audité.

## T3 — `lot69/cloud2-cables-niveau` @ `605b06d4bf` — FAIT, avec trois points à lire

- À SAVOIR SUR LA BASE : au départ de cette session `lot69/base-73b` était à `e5151fc3`, qui ne contenait PAS `c24cbcf9ba`. L'agent a donc fusionné `lot69/batterie-demandee` dans sa branche (`f6800e23c3`, merge --no-ff) pour avoir la règle à dater. La base a avancé depuis (`e7222f72`) et contient maintenant ces mêmes commits : la fusion est sans effet à l'assemblage, mais la branche montre 7 commits de cette autre lane.
- Les autres branches de cette session (T1, T2, T4, ACAL2174/2175/2177) partent toutes de `e5151fc3`, pas de `e7222f72`.
- Règle ajoutée (`apps/ventes/domain/regles_calcul.py`) : `COUPURE_LONGUEURS_SAISIES = (2026, 12, 24)` + `longueurs_saisies_ouvertes()`, sur le modèle de la liaison DC tracée.
  - Résultat rangé avant la coupure (ou sans date) : `dc_m` / `ac_m` ignorés dans le tableau W1/W2, et `dc_m > 0` éteint le tracé (ancienne règle) → affichage cohérent avec sa perte.
  - Calcul à partir du 24/12 : la saisie compte sans tracé ni cheminement et n'éteint plus le tracé.
  - DATE À CONFIRMER PAR L'ORCHESTRATEUR : d'ici le 24/12 les calculs du jour gardent l'ANCIENNE règle. La coupure doit être le jour du déploiement du lot 73 ; à repousser s'il n'est pas déployé le 23/12.
- Devis envoyé : aucun chiffre ne change (`productible_pose` lit la base figée à l'envoi ; les simulations rangées ne sont pas réécrites) — lu dans le code, pas testé.
- Exécuté : rouge avant (71 tests, 5 erreurs = ImportError de la constante absente, pas un échec d'assertion) ; vert après (108 tests OK sur 5 modules, aussi avec la coupure avancée au 23/12 ; `calx70` 56, `calx391` 7, `acal_garde_empreintes` 4 OK). `lint-imports` 22/0, flake8, py_compile OK.
- NON exécutés (base Postgres pas prête) : `test_calx228_api_troncons`, `ventes test_regles_calcul_nouveaux_rendus`, `test_regles_calcul_rendu_origine`. Rejeu par cette session noté plus bas quand il sera fait.
- Restes : (1) les contrôles tronçons / « Prêt à envoyer » (`longueurs_saisies=True`) ne sont PAS datés et peuvent différer du tableau W1/W2 d'un résultat ancien — `services/pret_a_envoyer.py` est réservé, à dater là par sa lane avec `longueurs_saisies_ouvertes(<date du résultat>)` ; (2) à entrées identiques le résultat en cache n'est pas recalculé, il garde donc l'ancienne règle (déduit, non testé).

## T4 — `lot69/cloud2-chaleur-statuts` @ `73116640a260ab92bd5e421143d29895a327d0e2` — FAIT (un commit)

- Base : l'exception envoyé / accepté (ACAL2180) n'était pas dans `base-73b` @ `e5151fc3` ; la branche part donc de `origin/lot69/decisions-2212` (`661ba6c7`), désormais contenue dans la base avancée (`e7222f72`). `git merge-tree` avec `dev-lot73` : aucun conflit (dit par l'agent).
- Règle : `apps/calepinage/services/verrou.py::devis_garde_le_resultat`. Statuts couverts : envoyé et accepté (`STATUTS_DEVIS_RECU`, déjà là), PLUS refusé, expiré, remplacé ou archivé, lus par `verrou.est_verrouille` — le même verdict (côté ventes, geste CALEPINAGE) que celui du refus de relance : une seule source, pas de seconde liste. Brouillon actif ou calepinage sans devis : toujours « à relancer ».
- Écran : devis couvert → résultat rangé servi, non périmé, avec `note_interne` « Fiche sans donnée de chaleur (…) » ; brouillon → « Simulation à relancer : … ».
- Fichiers : `verrou.py`, `etapes/thermique.py`, son test ; commentaires ou notes dans `views/electrique.py`, le contrat `calepinage_resultat.json`, `E2E_HOOKS.md`, `PanneauProduction.jsx`.
- Exécuté : rouge (72 tests, 9 échecs : refusé, expiré, remplacé × 3 données manquantes) puis 72 OK ; voisins 172 OK sans base, 167 OK (verrou, variante, calx5) sur une base SANS migrations. flake8, py_compile, eslint, `lint-imports` 22/0 OK. Rejeu sur base migrée : noté plus bas quand il sera fait.
- À SAVOIR : (1) un devis ENVOYÉ permet la relance (`views/simulation.py`) : la phrase « relance refusée » d'ACAL2180 est inexacte pour lui ; (2) la note dit « tel que le client l'a reçu » même pour un devis archivé jamais envoyé — texte à revoir si gênant ; (3) calepinage archivé, agricole ou multi-villa refusent aussi la relance sans être couverts (ce ne sont pas des statuts de devis) ; (4) le Directeur peut passer outre sur accepté, refusé, expiré.

## Constat sur la base (pas de cette session)

`python scripts/check_forme_code.py --base origin/main` échoue déjà sur `lot69/base-73b` (`e5151fc3`) : `[FICHIER_MUR] frontend/src/pages/ventes/ToitureDesign.jsx : fichier de 2007 lignes : +30 lignes logiques nettes > budget 0`. Fichier réservé, non touché ici. Les branches de cette session sont jugées sur « aucun constat de plus ».

## ACAL2177 — `lot69/cloud2-acal2177` @ `5e0f2375044111acabfc49cf632060bc816ff8e1` — PARTIELLE

- Existant relevé : la carte de l'étape annonçait déjà (`toastSuccess('Onduleur enregistré')`, `EtapeElectrique.jsx::apresChoix`) ; l'onglet Matériel n'annonçait rien.
- Fait : `frontend/src/features/calepinage/electrique/MaterielElectrique.jsx` — même toast après « Appliquer », puis relecture de « Prêt à envoyer ? » (`surEnregistre`, absent de ce chemin). Un refus n'annonce rien. `ConfigurationsOnduleur.jsx` inchangé (sinon double toast sur la carte).
- Exécuté : `npx vitest run` sur `MaterielElectrique.test.jsx` — rouge avant (`Tests 1 failed | 15 passed (16)`, toast jamais appelé), vert après avec `EtapeElectrique.carteOnduleur.test.jsx` (`Test Files 2 passed`, `Tests 59 passed`) ; eslint OK ; `check_test_placement` OK ; `check_forme_code` : le seul constat est celui de la base.
- NON FAIT — heure d'en-tête : elle vaut `versions.derniere_le`, le `created_at` de la dernière `CalepinageVersion` (`apps/calepinage/views/calepinages.py:1903-1919`) ; `services/electrique.py:931 enregistrer_entree` ne crée aucune version. Deux voies, à trancher : horodater la saisie électrique et la servir dans le détail (contrat à mettre à jour), ou créer une version à chaque saisie (l'historique change). Dans les deux cas `CoqueAtelier.jsx::useDetailServi` doit relire le détail après une saisie électrique. Le test ne couvre pas l'heure.
- Effet visible : un toast de plus dans l'onglet Matériel. Le choix par la liste déroulante du même onglet reste sans annonce (hors tâche).
- À rejouer (bureau puis 390 × 844), calepinage modifiable, étape Électrique : (1) Réglages avancés > Matériel > « Comparer avec d'autres onduleurs » > Appliquer : toast « Onduleur enregistré », « Retenu » déplacé ; (2) carte > « Comparer avec N autres onduleurs » > Appliquer : même toast, heure d'en-tête inchangée (reste ouvert).

## ACAL2174 — `lot69/cloud2-acal2174` @ `886b06c401a359100b370f2bfcd2a03b6a99c02e` — FAIT, non cochée (2 commits)

- Contrat, MÊME route : `202 {"etat":"en_cours"}` tant que la préparation tourne, `200` le PDF quand il est prêt, `409 {"resultat": <motif en clair>}` sur échec (seul cas où l'écran offre « Relancer »). Tâche Celery `calepinage.preparer_rapport` ; état en cache, clé par société + calepinage (+ données : une donnée changée ouvre une préparation neuve) ; aucune migration ; rien lu du corps de requête ; autre société : jamais servie. La remise (POST) reste synchrone. `contract_samples/rapport_etude.json` gagne la clé `preparation`.
- Fichiers produit : `services/documents/preparation_rapport.py` (neuf), `tasks.py`, `views/documents.py`, `views/remise_document.py`, `documents/PanneauDocuments.jsx`, `documents/telechargement.js`.
- Exécuté (base Postgres MIGRÉE) : rouge avant (`PreparationDuRapportEnBaseTest`, Ran 5, 5 échecs « 200 != 202 ») ; vert après (`test_calx297`, `test_acal_rapport_etude_servi`, `test_api_liste` : Ran 250, OK). Front : 6 cas ACAL2174 rouges avant, 233/233 verts après. eslint, flake8, `lint-imports` 22/0, `check_api_shapes`, `check_openapi_shapes`, `check_test_placement` OK.
- Tests existants : aucun retiré. Les GET existants passent par un assistant (`get_apres_preparation` / `self.get_prepare` : 202, tâche exécutée sur place, même GET) et gardent leurs assertions sur le PDF. CINQ essais vitest ont été DÉPLACÉS tels quels de `PanneauDocuments.test.jsx` vers `SchemaUnifilairePanel.test.jsx` (cartes guide) et des essais `attendreLeDocument` vers `PanneauProjet.test.jsx` (contrôlé par cette session : 5 titres retirés, les 5 mêmes rajoutés, 11 nouveaux, 0 skip) — placement à juger par l'orchestrateur.
- Un échec voisin NON départagé : `test_cal223_contrats.test_forme_des_tensions_par_chaine` (clé `chaine_affichee`) dans un run de 11 modules (Ran 265, 1 échec) ; le diff ne touche ni ce code ni cet échantillon ; pas rejoué sur la base par l'agent.
- NON exécuté : e2e (`acal.spec.js`, `acal7`, `acal8`, `rejeux/lotC-outils.mjs`, `lotD-outils.mjs` adaptés au 202, eslint seulement : il leur faut une pile avec travailleur) ; aucune preuve à l'écran.
- EFFETS À CONNAÎTRE : (1) sans travailleur Celery, l'écran reste « en cours » puis passe en échec après 15 min → le travailleur doit être redémarré au déploiement ; (2) cache indisponible = rendu synchrone comme avant ; (3) un second onglet relance une préparation ; (4) le texte « jusqu'à 2 minutes » est inchangé et devient inexact au-delà.
- À rejouer (travailleur sur la file par défaut) : calepinage simulé, `?onglet=documents`, carte « Rapport d'étude », Télécharger → « Préparation en cours » sans « Relancer », puis le fichier ; bureau puis 390 × 844. Échec (travailleur arrêté, ou rendu en panne) → motif en français et « Relancer ».

## ACAL2175 — `lot69/cloud2-acal2175` @ `13d30ede74cb912b1a7915dfbcc6157d715fdc3f` — PARTIELLE, NE PAS FUSIONNER SEULE

- Fait : `apps/calepinage/services/pose_pour_moteur.py::pose_servie` rend `a_la_main=True` quand tous les panneaux posés sont hors toit (sol, ombrière, façade) et que la pose est encore incomplète pour la simulation. Le compte vient de `mesures_du_document` (qui rendait déjà 408). Pose complète, pose mixte, toit : inchangés.
- BLOCAGE mesuré avec le vrai moteur (catalogue de test à un seul panneau 550 Wc) : fusionné seul, ce commit fait passer ces leads d'une conception fausse (taille de la facture) à un REFUS, qui bloque le devis automatique :
  - 408 panneaux → « Composition imposée : 200 panneaux au plus. » (une pose de 408 COMPLÈTE est déjà refusée ainsi aujourd'hui) ;
  - 10 et 150 panneaux → « Aucun panneau de 710 Wc au catalogue » (une surface n'a pas de `produit_id`).
- Déblocage (simulé par mock, fichiers non édités ; 10, 150 et 408 sont alors portés, 408 = 224,4 kWc) :
  1. `apps/ventes/conception/moteur.py::_calculer` : `if taille_de_la_pose and not pose.get('module_produit')` (retirer `not pose['a_la_main'] and`) — vaut aussi pour les toits à la main sans module ; fichier de T2, non touché ici.
  2. `apps/ventes/domain/composition_imposee.py` : `NB_PANNEAUX_MAX = 200` ne doit pas borner une pose réelle ; c'est aussi la borne publiée de `DevisAutoRequest` → DÉCISION à prendre (plafond non relevé par cette session).
- Limites : commercial et industriel non couverts (`taille_de_la_pose` exige `residentiel`). Pompage : aucun chiffre modifié (par lecture : `moteur.pose_reelle` rend `None` pour `agricole`). Devis envoyé / accepté à l'abri : `ventes/conception/service.py:22` (aucun devis lu ni écrit), `brouillons.py:44-52` (statut brouillon seulement), `brouillons.py:286-288` (relecture sous verrou, refus).
- Exécuté : cas neuf `test_acal2175_un_champ_au_sol_porte_le_compte_de_sa_pose` dans `apps/calepinage/tests/test_moteur_async.py::PoseServieKwcTest` (`test_calx5_simulation.py` fait 2 560 lignes) — rouge `(408, False, False) != (408, False, True)`, vert `Ran 5 tests, OK` ; voisins `Ran 78 tests, OK`. ATTENTION : exécuté sur SQLite en mémoire (base Postgres de la session pas encore prête à ce moment) ; rejeu Postgres par l'orchestrateur de cette session noté plus bas quand il sera fait. flake8, py_compile, lint-imports (22 contrats tenus), `check_test_placement` OK ; `check_forme_code` : seul le constat de la base.
- À rejouer à l'écran, une fois 1 et 2 livrés : lead résidentiel à petite facture, champ au sol seul de 408 panneaux, enregistrer, ouvrir la conception → 408 ; refaire avec 150 ; toit seul inchangé ; devis envoyé inchangé.

## Second constat sur la base

`python scripts/check_services_appeles.py` échoue déjà sur la base : `apps/calepinage/services/garde_rendu.py::empreinte_du_rendu` sans appelant (fichier réservé, non touché ici).

## T5 — tri des tâches ouvertes de PLAN_AUDIT_CALEPINAGE.md (base e5151fc3)

56 lignes `[ ]` ; 5 exclues (GATED : L897 ACAL464, L1391 ACAL765, L1395 ACAL487, L2141 ACAL2147, L2142 ACAL2148) ; 51 triées.
Comptes : RÉSERVÉE 8, ÉCRAN 21, DÉJÀ FAITE 18, CONSTRUISIBLE 4.
Aucun test exécuté (consigne). « DÉJÀ FAITE » = code lu/grep sur cette base, pas tests verts ni preuve écran ; la coche reste à l'orchestrateur. Aucune tâche ne touche `ventes/quote_engine/**`.

| id (ligne) | classe | justification | fichiers | test | taille | modèle |
|---|---|---|---|---|---|---|
| ACAL351 (L497) | ÉCRAN | @acceptation : 8 specs Playwright exécutées sur la pile locale ; rejeu 30/10 noté FAIL dans le texte | frontend/e2e/calepinage-*.spec.js | — | — | — |
| ACAL490 (L889) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL1031 (L1399) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL1254 (L1427) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL1286 (L1446) | ÉCRAN | fini = specs vertes sur la pile + base de mesures relevée sur la pile + verdict FIDÈLE ; base bloquée par D-ACAL-291 (texte) | frontend/e2e/* | — | — | — |
| ACAL1327 (L1488) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL1346 (L1512) | ÉCRAN | 4 scénarios tactiles à remettre au vert SUR LA PILE (banc ou produit non attribué) | frontend/e2e/calepinage_tactile.spec.js, styles/calepinage/56-coque-responsive.css | — | — | — |
| ACAL1347 (L1513) | ÉCRAN | mesure de performance sur pile au repos avant tout correctif | frontend/e2e/calepinage-perf.spec.js, CoqueAtelier.jsx | — | — | — |
| ACAL1426 (L1650) | ÉCRAN | spec présente (`ls frontend/e2e/calepinage-visuel.spec.js`), aucune image versionnée (`git ls-files frontend/e2e \| grep -c visuel` = 1) : images générées sur runner et relues | frontend/e2e/calepinage-visuel.spec.js | — | — | — |
| ACAL1641 (L1730) | RÉSERVÉE | `Files:` dans `apps/web/src/scripts/**` ; preuve écran due aussi | apps/web/src/scripts/roofPro11/infoBulleOmbrage.ts | — | — | — |
| ACAL1828 (L1818) | RÉSERVÉE | `apps/web/src/scripts/**` ; verdict maquette dû aussi | apps/web/src/scripts/roofPro11/underlay.ts, mapDraw.ts | — | — | — |
| ACAL1831 (L1821) | ÉCRAN | code + tests présents (EtapeSchema.test.jsx:160,198 `cal-bouton-or`) ; reste le verdict maquette avec fiches complètes | EtapeSchema.jsx (déjà fait) | — | — | — |
| ACAL1917 (L1836) | DÉJÀ FAITE | EtapePanneaux.jsx:368-380 (part servie à la taille de chaque carte), test EtapePanneaux.test.jsx:611 ; preuve écran portée par ACAL2163 | — | — | — | — |
| ACAL1449 (L1910) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL1554 (L1911) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL1673 (L1912) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL1757 (L1913) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL1841 (L1915) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL1975 (L1916) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL2028 (L1951) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL2029 (L1952) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL2035 (L1971) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL2052 (L1984) | ÉCRAN | `Files:` = `docs/audits/acceptation/ACAL/` : rejeu en direct, aucun code (tâche d'acceptation) | — | — | — | — |
| ACAL2144 (L2138) | DÉJÀ FAITE | thermique.py:718-735 et ~721 (coefficient absent : résultat non « complet ») ; test calx163:1191 ; bdd31e516d, 9b61811410 | — | — | — | — |
| ACAL2146 (L2140) | DÉJÀ FAITE | devis.py:1787,1839,1908-1942 (`version_creee`) ; tests test_api_sync_devis.py:108,293, test_api_liste.py:1117 ; 3033d9a103 | — | — | — | — |
| ACAL2149 (L2143) | DÉJÀ FAITE | commande lister_devis_deux_productions.py présente, test test_acal_ecart_devis.py:170 ; 61892ccacf. Reste HUMAIN : montrer la liste au fondateur (condition de 2147/2148) | — | — | — | — |
| ACAL2150 (L2144) | DÉJÀ FAITE | ecart_devis.py:100 `'' if ecart_pct == 0` ; test :493 ; dbba130e13 | — | — | — | — |
| ACAL2152 (L2146) | DÉJÀ FAITE | grep des majuscules dans electrique.py / chaine_pertes.py / models.py : occurrences vues (10 premières) = commentaires/docstrings ; test DisciplineLongueurTest ; edf0d40914..641abc8ddb (liste non exhaustive) | — | — | — | — |
| ACAL2153 (L2147) | DÉJÀ FAITE | profil_depart.json:202-257 motifs en français, aucune citation anglaise (script) ; test calx145:112 ; ee827283c7 | — | — | — | — |
| ACAL2154 (L2148) | DÉJÀ FAITE | export_dxf.py:624, views/sorties.py:143,192, PanneauDocuments.jsx:1081-1085 ; tests cal178:100, cal175:77 ; 599f6a745f, 076e932810 | — | — | — | — |
| ACAL2155 (L2149) | RÉSERVÉE | `Files:` contient `services/pret_a_envoyer.py` ; code présent (pret_a_envoyer.py:828-862, sld.py:1014, plan_cablage.py:691, export_dxf.py:583) : preuve écran seule | — | — | — | — |
| ACAL2156 (L2150) | DÉJÀ FAITE | views/sorties.py:684-687 `with une_publication_par_lecture()` ; test cal175:247 ; bad38e8112 | — | — | — | — |
| ACAL2158 (L2152) | RÉSERVÉE | pompage ; code présent (core/pompage/conception.py:33 `_fr`, rapport/pompage.py:242,272) | — | — | — | — |
| ACAL2159 (L2153) | DÉJÀ FAITE | ventes/domain/geometrie.py:188-189 (rien supposé si tous les modules sont sur surfaces de pose) ; 8372d3e285 | — | — | — | — |
| ACAL2160 (L2154) | DÉJÀ FAITE | core/calepinage/pans_poses.py:30-31 (« étape Toit, onglet Terrain (mode Expert) ») ; a9cb9f2aa7, cd355da51a, 85c52d4f30 | — | — | — | — |
| ACAL2161 (L2155) | DÉJÀ FAITE | rapport_ombrage.py:387,400,465 ; 64733544c7, 7068881311 | — | — | — | — |
| ACAL2162 (L2156) | DÉJÀ FAITE | planche_pan.py:533-535,615-633 ; tests cal211:1291,1363 ; 96aace6ee8 ancêtre de HEAD (la branche est fusionnée) | — | — | — | — |
| ACAL2163 (L2157) | DÉJÀ FAITE | même code que 1917 (990dea2a4a) ; test EtapePanneaux.test.jsx:611 | — | — | — | — |
| ACAL2164 (L2158) | RÉSERVÉE | `Files:` contient `apps/web/src/scripts/**` ; commits du constat ancêtres de HEAD | — | — | — | — |
| ACAL2165 (L2159) | RÉSERVÉE | `apps/web/src/scripts/**` ; commits 891dcef858, 81b47e26f9, 7e9a8c0ef5 ancêtres de HEAD | — | — | — | — |
| ACAL2166 (L2160) | RÉSERVÉE | `releve/ReleveVisite.jsx` ; commits 02a9b24395, 0106d1c10e, a479d56442 ancêtres de HEAD | — | — | — | — |
| ACAL2167 (L2161) | RÉSERVÉE | `apps/web/src/scripts/**` ; commit b9d9ab22e1 ancêtre de HEAD | — | — | — | — |
| ACAL2170 (L2164) | ÉCRAN | `frontend/e2e/calepinage-mesures-hauteurs.spec.js:58` encore `test.fixme` ; NON faite ; la preuve est la mesure navigateur elle-même (écrivable sans pile, validable seulement au job e2e) | frontend/e2e/calepinage-mesures-hauteurs.spec.js | — | — | — |
| ACAL2171 (L2165) | DÉJÀ FAITE | EtapeResultats.jsx:462-478 ; 707a241c2d | — | — | — | — |
| ACAL2172 (L2166) | DÉJÀ FAITE | planche_pan.py:774-781 `SENS_EN_TOUTES_LETTRES` ; 81056007e7 | — | — | — | — |
| ACAL2173 (L2167) | DÉJÀ FAITE | lecture_liste.py:236-245 (onduleur rangé lu sans composer), test_acal_liste_forme.py:~1015-1029 ; 89b8131f8f. Le seuil « page de 50 < 5 s » reste NON mesuré | — | — | — | — |
| ACAL2174 (L2168) | CONSTRUISIBLE | views/documents.py:60-111 : GET synchrone, aucun état « en cours/échec » ; telechargement.js:34-39 délais 90/120 s | backend/django_core/apps/calepinage/views/documents.py, backend/django_core/apps/calepinage/tasks.py, frontend/src/features/calepinage/documents/{telechargement.js,PanneauDocuments.jsx,ColonneDocuments.jsx}, frontend/src/api/calepinageApi.js (au besoin services/documents/versions_document.py) | backend/django_core/apps/calepinage/tests/test_calx297_rapport_etude.py ; front : documents/PanneauDocuments.test.jsx (aucun test de telechargement.js n'existe) | grosse | opus |
| ACAL2175 (L2169) | CONSTRUISIBLE | pose_pour_moteur.py:72-83 : `_a_la_main` ne lit que `zones[]` ; consommé par ventes/conception/moteur.py:202 (non modifié) | backend/django_core/apps/calepinage/services/pose_pour_moteur.py | backend/django_core/apps/calepinage/tests/test_calx5_simulation.py (près de :2444 `test_pose_ajustee_a_la_main_et_autre_societe`) | petite | opus |
| ACAL2176 (L2170) | DÉJÀ FAITE | BarreProjet.jsx:115-123 (au doigt : Relevé + Montrer au client), test BarreProjet.test.jsx:44-50 ; ad25a61fcd. Visibilité CSS à 390 px non vérifiée | — | — | — | — |
| ACAL2177 (L2171) | CONSTRUISIBLE | PARTIEL : annonce faite sur l'étape (EtapeElectrique.jsx:~190-199, 756a8865) mais absente du chemin MaterielElectrique.jsx:172-176 (`apresApplication={lire}`) ; l'heure d'en-tête = `versions.derniere_le` (CoqueAtelier.jsx:183-200) n'est pas rafraîchie/avancée | frontend/src/features/calepinage/electrique/{MaterielElectrique.jsx,ConfigurationsOnduleur.jsx,EtapeElectrique.jsx}, atelier/coque/CoqueAtelier.jsx | frontend/src/features/calepinage/electrique/MaterielElectrique.test.jsx (bloc ACAL617, :136) | petite à moyenne (heure d'en-tête : à cadrer, une saisie électrique ne crée pas de version) | sonnet |
| ACAL2178 (L2175) | CONSTRUISIBLE | NON faite : devis_apercu.py:335-348 `onduleur_du_devis` rend None si `devis_id`. Décision D-ACAL-321 = montrer_l_ecart_et_choisir (decisions.yml:8312-8324). ATTENTION : corps de tâche « à écrire » (test, contrat, preuve) ; la partie pompe (D-ACAL-322) relève du pompage = RÉSERVÉE, à exclure | backend/django_core/apps/calepinage/services/{devis_apercu.py,equipements.py}, échantillon contract_samples + écran électrique (frontend/src/features/calepinage/electrique/EtapeElectrique.jsx) | backend/django_core/apps/calepinage/tests/test_api_sync_devis.py (ou nouveau module) ; frontend/src/features/calepinage/electrique/EtapeElectrique.carteOnduleur.test.jsx | grosse (cadrage d'abord) | opus |


Les 18 « déjà faites » sont établies par lecture du code de la base, sans test exécuté ni preuve à l'écran : à cocher par l'orchestrateur après sa propre preuve.
