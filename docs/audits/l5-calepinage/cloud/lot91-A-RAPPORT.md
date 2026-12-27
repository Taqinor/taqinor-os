PRÊT À JUGER ba0b5ed6bf

# Lot 91, cloud A (serveur) : rapport

Branche `lot91/cloud-a-serveur`, tirée de `dev-lot90` (5b1c637200). Le retrait des doubles est à part, sur `lot91/retrait-doubles`.

## À lire d'abord

- **Retrait des doubles (D-ACAL-387) : corrigé, branche `lot91/retrait-doubles`, 7dbb797913.** Le défaut du critique était réel, rejoué sur le code d'avant : trois échecs.
- **CHIFFRE CLIENT QUI CHANGE, brouillons de pompage seulement (D-ACAL-390).** Quand la fiche du lead porte une pente et que des pans sont dessinés, le m³/jour suit maintenant la pente de chaque pan.
  Devis d'essai, pans à 10° est et 45° ouest, fiche à 20° : **114,7 m³/jour avant, 50,5 après**. Ces deux nombres viennent de la météo fictive des tests (PVGIS est en panne) : ils prouvent le sens, pas
  l'ampleur réelle. Les devis envoyés gardent leur eau.
- **PRIX QUI CHANGE, nouvelles variantes seulement (D-ACAL-392, réponse directe du fondateur : « Tout suit les panneaux »).** Devis de 48 panneaux affleurants, kit à 720 : la variante × 0,5 passe de 123 500
  à **102 800 TTC**, la × 1,5 de 270 900 à **291 600 TTC**. Aucun devis existant ne bouge.
- Plus aucune question ouverte pour le fondateur dans ce rapport.
- D1, D3, D4, C21, C22 et A70 à A73 étaient déjà finis et sont partis avec le lot 90 (`lot90-A-RAPPORT.md`).
- **A74 finie : 106 tests rouges ici, les 106 rouges aussi sur `origin/main`. Zéro dû au lot.**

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
