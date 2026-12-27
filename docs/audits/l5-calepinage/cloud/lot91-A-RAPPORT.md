PRÊT À JUGER 44d2e369bb

# Lot 91, cloud A (serveur) : rapport

Branche `lot91/cloud-a-serveur`, tirée de `dev-lot90` (5b1c637200). Le retrait des doubles est à part, sur `lot91/retrait-doubles`.

## À lire d'abord

- **Retrait des doubles (D-ACAL-387) : corrigé, branche `lot91/retrait-doubles`, 7dbb797913.** Le défaut du critique était réel, rejoué sur le code d'avant : trois échecs.
- **CHIFFRE CLIENT QUI CHANGE, brouillons de pompage seulement (D-ACAL-390).** Quand la fiche du lead porte une pente et que des pans sont dessinés, le m³/jour suit maintenant la pente de chaque pan.
  Devis d'essai, pans à 10° est et 45° ouest, fiche à 20° : **114,7 m³/jour avant, 50,5 après**. Ces deux nombres viennent de la météo fictive des tests (PVGIS est en panne) : ils prouvent le sens, pas
  l'ampleur réelle. Les devis envoyés gardent leur eau.
- **PRIX QUI CHANGE, nouvelles variantes seulement (D-ACAL-392, réponse directe du fondateur : « Tout suit les panneaux »).** Devis de 48 panneaux affleurants, kit à 720 : la variante × 0,5 passe de 123 500
  à **102 800 TTC**, la × 1,5 de 270 900 à **291 600 TTC**. Aucun devis existant ne bouge.
- **Seconde vague, N1 à N5 : section juste en dessous.** N1, N2 et N3 (enregistrement bloqué) corrigés ; le refus électrique de N3 est à l'écran (cloud B) ; N4, la commande existe déjà.
- Aucun chiffre servi à un client ne change dans la seconde vague : N2 ne touche que l'écran du vendeur.
- D1, D3, D4, C21, C22 et A70 à A73 étaient déjà finis et sont partis avec le lot 90 (`lot90-A-RAPPORT.md`).
- **A74 finie : 106 tests rouges ici, les 106 rouges aussi sur `origin/main`. Zéro dû au lot.**

## Seconde vague : N1 à N5

### N1 (L90I-3) : corrigé, 6540010ddc

- **Cause** : le genre d'une ligne était lu sur le rôle de son article avant son nom. « Main d'oeuvre et pose » sous l'article de suivi passait pour du suivi, donc sans rapport avec « Installation ».
- **Maintenant** : quand l'article n'a rien à voir avec ce que dit la ligne, c'est la ligne qui compte. Elle reste, avec « gardée, à vérifier : peut faire double avec « Installation » ».
- « Protection anti-oiseaux », « Installation borne de recharge » et « Transport de gravats » restent aussi, avec le même avis.
- **Limite** : une ligne qui nomme un matériel (panneau, onduleur, batterie, structure, pompe, variateur) ou reprend un mot de son article est toujours jugée sur l'article.
- Test par la route, quatre articles porteurs, rouge avant : `test_err_qjr570_ligne_composee.py::…::test_lot91_n1_le_double_est_dit_quel_que_soit_l_article_porteur`. Module entier : 46 tests, OK.

### N2 (L90I-2) : corrigé, d66c4e6802

- **Cause** : l'aperçu d'un devis ouvert ne lisait jamais ses lignes. Il décrivait la proposition du moteur, ou le champ dessiné dans l'atelier (20 panneaux) ; les PDF, eux, lisent les lignes (12).
- **Maintenant** : `POST ventes/etude-pompage/preview/` avec `devis` décrit la pompe, le variateur, le champ et l'eau des lignes enregistrées. `tailles` et `kit` restent la proposition. Forme inchangée.
- Test, rouge avant (20 au lieu de 12) : `test_agr123_rafraichir_pompage.py::…::test_lot91_n2_l_ecran_d_un_devis_ouvert_decrit_ses_lignes`, écran, étude rangée et deux PDF au même m³/jour.
- **Limites** : une ligne modifiée mais pas encore enregistrée ne change pas l'aperçu. Les nombres 74,9 et 36,5 n'ont pas été rejoués ici ; le test utilise une météo fictive.
- **Pour cloud B** : `PanneauAgricole.jsx` titre « Pompe proposée » ; sur un devis ouvert, c'est maintenant la pompe du devis.

### N3 : deux causes, une au serveur, une à l'écran

**« Enregistrer » bloqué après une 502 (L90I-2) : corrigé au serveur, 44d2e369bb.**

- **Cause** : le serveur réserve la requête avant de la traiter. Si son processus est tué, la réservation reste « en cours » pendant 15 minutes et le même « Enregistrer » est refusé. Changer une date
  changeait la requête, d'où le déblocage.
- **Maintenant** : un verrou PostgreSQL accompagne la réservation et tombe avec la connexion du processus. Le même geste repasse tout de suite ; une requête qui tourne vraiment est toujours refusée.
- Test, connexion réellement coupée : `test_agnr40_atomic_idempotent.py::…::test_reservation_en_cours_bloque_un_second_post` ; rouge si seule l'expiration décide.
- **Portée** : toutes les actions qui utilisent ce mécanisme (`core/idempotency.py`). Leurs 52 modules de test ont été joués, `test_api_generer_devis` pour son seul test de double envoi. Trois rouges
  dans `test_reception_abimes`, dus à ma première version, corrigés ; ce module et sept autres rejoués sur la version finale, OK. Les autres n'ont pas été rejoués après cette retouche : la CI les juge.
- **Limites** : je n'ai pas lu les journaux de l'ERP d'essai, donc je ne sais pas pourquoi le processus est mort. Avec pgbouncer (éteint par défaut), les 15 minutes restent. Si le processus meurt après
  avoir enregistré, le renvoi peut répondre « modifié depuis l'ouverture » : il faut recharger la page.

**409 du refus électrique après une pose (L90I-6) : le serveur a raison, l'écran le range mal. Pour cloud B.**

- **Cause** : la justification de la terre manque, donc le devis n'est pas mis à jour ; la conception, elle, est enregistrée. Le service lève un 422 que la route sert en 409
  (`calepinage/views/calepinages.py::_statut_refus_devis`).
- `ToitureDesign.jsx` l. 762 traite tout 409 comme un conflit de devis et sort avant `bloquageElectrique(err)`, l. 777. La liste des points bloquants et « Passer outre » ne s'affichent donc jamais.
- **À faire** : tester `bloquageElectrique(err)` avant `code === 409`. La fonction accepte déjà les deux statuts. Le test `ToitureDesign.acalResyncRefus.test.jsx` simule un 422, que le serveur n'envoie
  plus : le passer en 409. Lu dans le code, pas rejoué à l'écran.

### N4, ACAL2060 : la commande existe déjà

```bash
docker compose exec -T django_core python manage.py acal_dryrun_coupures_signature
```

- **Ligne à lire** : la dernière, « cas limite (signés à partir de la date mais avant l'instant réel) : N ». N = 0 veut dire qu'aucune signature n'est tombée entre le 6 décembre 00:00 (heure de
  Casablanca) et la mise en service enregistrée par l'ERP : la condition de D-ACAL-389 est tenue. Chaque devis signé est listé avec sa date.
- Si la sortie dit « instant réel … : non posé », le nombre ne prouve rien : le dire et s'arrêter.
- **N'écrit rien** : `ventes/management/acal_dryrun_commun.py` l. 73, `SET TRANSACTION READ ONLY`, PostgreSQL refuse toute écriture ; l. 79, la transaction est annulée d'office. La sortie doit afficher
  « transaction_read_only = on ».
- **Ne met rien en file** : la commande ne fait que lire `Devis`, `DevisSignature` et la clé de mise en service ; aucun `delay`, `apply_async`, `save` ni `create` dans son code.
- **Ne pose pas l'instant qu'elle lit** : seul un processus serveur l'écrit (`selectors_deploiement.py::brancher_mise_en_service`, l. 227 ; `core/health.py::est_processus_serveur`, l. 471).
- Sept tests, OK, dont `AcalDryrunCoupuresSignatureTests::test_aucune_ligne_modifiee`. Pas jouée sur la production.
- **Dépôt public** : la sortie porte des références de devis, sans nom ni montant. Ne coller que les nombres.

### N5 : les tâches encore ouvertes

| Tâche | État | Suite |
|---|---|---|
| ACAL464 | **prouvée par test ; l'étiquette GATED est périmée** : les deux champs de fiche existent, le calcul aussi | `test_calx162_niveau_irradiance.py`, huit tests `test_acal464_…`, OK. Interrupteur éteint par défaut (D-ACAL-305, à confirmer par le fondateur) |
| ACAL2150 | prouvée par test | tests cités au rapport du lot 90, A71 ; à cocher |
| ACAL2178 | prouvée par test côté serveur | `test_api_equipements.py` et `test_agr125_parite_devis.py::test_dacal322_…` ; le choix d'une pompe ne modifie jamais le devis, c'est voulu et dit |
| ACAL2060 | prouvée par test ; reste le compte de N4 | orchestrateur, puis l'annexe en PDF |
| ACAL2173 | nombre de requêtes et file prouvés par test (deux tests `test_lot90_…`, OK) | écran : 50 lignes en moins de 5 s sur la pile de revue au repos |
| ACAL2149 | commande prouvée par test | bloquée PVGIS, puis liste à montrer au fondateur |
| ACAL2147, ACAL2148 | bloquées PVGIS et fondateur | déjà répondu : attendre la liste chiffrée (D-ACAL-381) |
| ACAL1917 | **répondue par le fondateur (D-ACAL-393, « Accepter cette attente »)** : « en attente de la simulation » est admis juste après un enregistrement | orchestrateur : préciser le « fini quand » et juger la coche ; le retour du % après simulation n'a pas été joué (PVGIS) |
| ACAL487 | écran ; l'étiquette GATED semble périmée, le réglage du mois est dans `viewerSoleil.ts` | voir la page client |
| ACAL2166, ACAL2170, ACAL1286, ACAL1346, ACAL1347, ACAL1426 | écran | cloud B ou orchestrateur ; ACAL2170 demande aussi un résultat simulé (PVGIS) |
| ACAL351, 490, 1031, 1254, 1327, 1449, 1554, 1673, 1757, 1841, 1975, 2028, 2029, 2035, 2052 | écran (acceptations) | orchestrateur ; celles qui relisent une production attendent PVGIS |

Je n'ai pas écrit de nouveau test pour N5 : là où un test suffit, il existait déjà.

## Le retrait des doubles (D-ACAL-387)

- **Une ligne ne part que si son nom ne dit que son genre.** Les mots permis sont listés par genre (`MOTS_DU_GENRE`) ; la marque de l'article et les calibres (« 63A ») ne comptent pas. Un mot inconnu garde
  la ligne. Le nom de l'article est lu aussi.
- **Restent, avec l'avis « à vérifier : peut faire double »** : « Pose d'un garde-corps », « Pose d'une borne de recharge », « Montage échafaudage », « Grille de protection anti-oiseaux »,
  « Installation, entretien compris ».
- **Restent, sans cet avis** : « Contrat annuel de nettoyage de l'installation », « Maintenance du tableau de protection ». **Écart voulu avec la commande**, qui demandait l'avis pour l'entretien aussi : il
  dirait encore à tort qu'un nettoyage double la pose (règle de C18). La réponse dit « ligne hors conception, gardée ».
- **Partent** : « Coffret de protection AC/DC », la même en « 63A », « Main d'oeuvre et pose ».
- **Le même trou existait par un second chemin**, `_contredite` : un travail vendu sous un article classé « installation », ou à fiche « protection », partait sans même regarder son nom. Fermé, et testé.
  Cette fonction sert aussi à « Mettre à jour » sur un brouillon, qui garde donc plus de lignes qu'avant.
- **Une ligne en option n'est jamais retirée**, même quand la version ne vend plus l'option qui la portait. Seule exception : une ligne posée par le moteur, qu'il repose lui-même.
- **Contrepartie** : un vieux coffret au nom inhabituel reste à côté du neuf, avec l'avis. Le vendeur le retire à la main.
- **Tests**, par la route : `test_err_qjr570_ligne_composee.py::ReviserSansPerdreUneLigneTests::test_lot91_seul_un_nom_qui_ne_dit_que_son_genre_est_retire` (sans rôle, puis articles classés ; total compris) et
  `…::test_lot91_une_ligne_en_option_n_est_jamais_retiree`. Quatre mutants rouges : règle des mots, chemin de l'article, entretien en tête seulement, option. Module entier : 45 tests, OK. Révision dans
  `test_conception_lead` : 6 tests, OK. Les cinq gardes et `lint-imports` : verts.

## La liste fermée, L1 à L6

| Point | État | Preuve |
|---|---|---|
| L6, D-ACAL-390 (pente d'un pompage) | construit, e18ea3c8b7 | trois tests `test_d_acal_390_…` et `test_d_acal_386_ecran_et_deux_pdf_…`, `test_agr123_rafraichir_pompage.py` ; six mutants rouges |
| L1, ACAL1675 (POST des plages) | test, 5db5e2858a | `test_api_raccordement.py::…::test_acal1675_une_plage_refusee_repond_409_et_nomme_son_rang` |
| L2, ACAL2044 (mémoire) | joué trois fois, OK | tableau plus bas |
| L3, ACAL927 (kit à 720) | test, 889ceed0ff | `test_from_layout_endpoint.py::…::test_acal927_quarante_huit_affleurants_ne_vendent_que_le_kit_a_720` |
| L4, C21 (variante), D-ACAL-392 | défaut déjà sur `main`, corrigé, ba0b5ed6bf | `test_qj15_variants.py::VarianteEntiereTest::test_d_acal_392_…` (deux tests), six mutants rouges |
| L5, ACAL1219 (facture recalée) | test de la route, 965e492d22 | `test_l_qa1_etude_horaire_preview_lead.py::…::test_acal1219_une_facture_dans_un_saut_du_tarif_est_dite_au_generateur` |
| Registre | D-ACAL-324 et 362 confirmées, D-ACAL-390, 391 et 392 ajoutées | `check_decisions.py` et `test_check_decisions` (16 tests) verts |

Les tests de L1, L3 et L5 passent aussi sur `origin/main` (dec20238fe) : ils prouvent un comportement déjà là, ils ne corrigent rien.

### L6 : la pente de chaque pan (D-ACAL-390, réponse du fondateur transmise par l'orchestrateur)

1. Pans à 10° et 45°, fiche à 25° : le calcul prend 10° et 45°. Rouge sur le code d'avant (il lisait la pente de la fiche pour les deux).
2. Sans pan dessiné, rien ne change : l'eau se calcule au plan de référence du site. **À savoir : dans ce cas la pente de la fiche ne servait pas non plus avant**, seule l'inclinaison supposée sert.
   Un pan dessiné sans pente saisie prend celle de la fiche. Un champ au sol garde la sienne.
3. Résidentiel, commercial et industriel gardent la priorité de la fiche (D-ACAL-325), testé pour les trois.
4. Un devis envoyé garde son eau **sans clé `en-service:…`** : il lit le plan rangé avec lui, jamais les pans du jour. **Défaut trouvé en le testant** : renvoyé au brouillon, il repassait au plan de
   référence du site (114,7 devenait 143,5 dans l'essai). Corrigé : le plan rangé sert encore. Limite : cela vaut pour un plan estimé d'après les pans dessinés ; un plan simulé suit la règle d'avant.
5. Écran, PDF complet et PDF une page donnent le même volume, avec une fiche à 20° et un pan à 45°.

### L2 : la mémoire (ACAL2044)

| Passage | Test | Processus entier | Mémoire ajoutée de la 1re à la 20e simulation | Plafond | Pic du processus |
|---|---|---|---|---|---|
| 1 | OK | 33 s | 67 Mo | 300 Mo | 436 Mo |
| 2 | OK | 29 s | 67 Mo | 300 Mo | 436 Mo |
| 3 | OK | 28 s | 70 Mo | 300 Mo | 436 Mo |

Le conteneur de 1 500 Mo n'est pas joué.

### L3 : 48 modules affleurants, kit à 720 DH HT

Devis neuf par la route : 6 onduleurs à 14 000, 48 panneaux à 1 100, **48 kits à 720 = 34 560**, ni structure ni socle. Sous-total 171 360, arrondi commercial − 26,67, total 171 333,33 HT, 205 600 TTC.
Le PDF de `/proposal` porte la ligne et ne dit ni « Structure » ni « Socle ». Un devis envoyé avant, au même toit, garde ses 48 structures et 96 socles, en base et au PDF. Le stockage des fichiers est
simulé dans le test ; le PDF est vraiment composé puis relu. Le rejeu à l'écran reste à faire.

### L4 : la variante plus grande ou plus petite (C21, D-ACAL-392)

Même devis de 48 panneaux affleurants, route `dupliquer-variante`. Le défaut était déjà sur `main`, mêmes nombres que sur le lot 90.

| | Panneaux | Kits avant | Total TTC avant | Kits après | Total TTC après |
|---|---|---|---|---|---|
| Original | 48 | 48 | 205 600 | 48 | 205 600 |
| × 0,5 | 24 | 48 | 123 500 | **24** | **102 800** |
| × 1,5 | 72 | 48 | 270 900 | **72** | **291 600** |

- Chaque ligne de structure, de socle et de kit suit maintenant les panneaux de son option, à partir de sa quantité d'origine. Avant, seules la plus grosse structure et le plus gros socle suivaient.
- **Toit mixte** : 40 kits et 8 structures pour 48 panneaux donnent 60 et 12 à × 1,5. Les proportions du devis d'origine sont gardées.
- **À savoir : « 1 structure » vendue comme un lot** devient 2 à × 1,5 et reste 1 à × 0,5. Avant, elle prenait le nombre de panneaux (18 pour 18 panneaux).
- Une ligne proposée en option non vendue garde sa quantité. Un devis à structures simples donne les mêmes totaux qu'avant (96 700 et 273 300).
- **Limite, rien changé** : la variante n'est pas liée au calepinage. Si le vendeur y retouche ensuite les panneaux à la main, structures et socles suivent, pas le kit.
- Joués et verts : `test_qj15_variants` (26 tests), neuf autres modules qui dupliquent un devis (68 tests), et les trois tests de variante de `test_pv78_conception_lead` et `test_api_generer_devis`. Ces deux
  gros modules n'ont pas été rejoués en entier : la CI les juge.

### L5 : la facture recalée (ACAL1219)

Le rejeu demandé : au générateur, une facture d'hiver de 900 MAD, et la phrase « 900 MAD… le calcul retient 831,61 MAD » sous l'aperçu. Joué par la route de l'aperçu, sans PVGIS : elle rend 900 déclarés,
831,61 retenus, 510 kWh, pour un lead et pour une facture tapée seule ; hors saut, rien. La carte à l'écran reste à voir (cloud B).

**Constat, déjà sur `main`, rien changé** : quand un lead est lié, l'aperçu lit la facture de la fiche et ignore celle que l'écran envoie. Lead sans facture et 900 MAD envoyés : « consommation absente ».

## A74, la grande passe

- **Joué** : `apps.ventes`, `apps.calepinage`, `apps.installations` et `core` en entier, 29 752 tests. Les 29 premières tranches ont tourné sur 37b5a36e68, les 11 autres sur f6bfdcb489 ; les modules `ventes` des
  29 premières ont été rejoués ensuite sur f6bfdcb489 (8 972 tests). Le code de f6bfdcb489 est celui de la tête du lot 90 : après lui, seul le rapport a changé.
- **Limites** : la fusion avec les fichiers serveur de cloud B n'a pas été jouée en entier ici, c'est la CI qui la juge. Sur 5b1c637200, sept lots de tests serveur sur huit y sont verts ; le huitième a été annulé
  par une poussée plus récente. `lot91/retrait-doubles` est postérieure à cette passe : seuls son module et les tests de révision voisins ont été joués.
- **Preuve** : chaque rouge a été rejoué sur `origin/main` (094de81818), même machine. Les 106 y sont rouges.

| Rouges | Classement | Sortie sur `main` |
|---|---|---|
| 94 | environnement : ces tests rangent ou relisent un fichier, et MinIO est absent | `Could not connect to the endpoint URL: "http://localhost:9000/…"`, ou l'effet : `500 != 201`, `502 != 200`, `0 != 1`, `None` |
| 3 | environnement : mes bases sont créées sans les migrations | `NodeNotFoundError` : `test_acal_empreinte_imprimee` (2), `tests_apdf_bom_nature` (1) |
| 3 | environnement probable : rendus témoins d'une autre machine | `test_moteur_golden_legacy`, `test_split_devis_solar`, `test_quote_engine_snapshot` (écart visuel 18,40 %) |
| 1 | environnement : ordre alphabétique de ma base | `test_acal_liste_forme`, tri par titre |
| 3 | déjà sur `main`, cause non cherchée | `test_parquer_app` (2), `test_startapp_erp` (1) |
| 2 | déjà sur `main`, cause non cherchée | `test_aud131_cadence_relance` |

Pour les 94, la cause MinIO est lue directement dans une partie des traces ; pour les autres elle est déduite de ce que fait le test. Le point prouvé pour tous est « rouge aussi sur `main` ».
