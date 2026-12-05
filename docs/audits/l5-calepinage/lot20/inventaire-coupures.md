# Lot 20 — inventaire des dates de coupure (D-ACAL-194)

Décision fondateur du 05/12/2026 (D-ACAL-194, suite de D-ACAL-181) : les anciennes dates de
coupure encore dans le code sont retirées ; tout devis prend le rendu d'aujourd'hui, envoyé compris ;
**les devis signés électroniquement restent intouchés**.

Hors périmètre : les NIVEAUX de règles 1 à 16 (`Devis.regles_calcul`, D-ACAL-185) — rien n'y est touché.

## Compte réel : 13 constantes `COUPURE_*`

Toutes dans `backend/django_core/apps/ventes/domain/regles_calcul.py`. Douze passent par
`_ouvert_aux_nouveaux_rendus(devis, niveau, coupure)` : ouvert pour `None` (aperçu), une doublure sans
champ, un devis au niveau, un brouillon jamais envoyé, et tout devis dont le repère (`date_envoi`, à
défaut `date_creation`) est au jour de la coupure ou après ; fermé (ancien rendu) sinon. La treizième
(`COUPURE_LIAISON_DC_TRACEE`) est datée par le JOUR DU CALCUL du calepinage, sans devis.

(La 14e historique, `COUPURE_KW_DERIVE_POMPE_EXISTANTE`, a déjà été retirée par D-ACAL-181, commit
d8742c24a.)

## Comment le dépôt reconnaît un devis signé électroniquement

`DevisSignature` (`apps/ventes/models.py:1486`, loi 53-05, IMMUABLE, sceau `content_hash`,
`signed_pdf_key`) en OneToOne `related_name='signature'` : `devis.signature` existe seulement pour un
devis signé électroniquement. Un devis « accepté » à la main (sans `DevisSignature`) n'est pas signé
électroniquement. L'exemplaire signé figé est servi par `public_views._octets_pdf_signe` et produit par
`domain/pdf_signe.py` après vérification du sceau.

Mécanique retenue pour une coupure retirée (prédicat seul, lecteurs inchangés) :
`_ouvert_hors_signature_anterieure(devis, niveau, coupure)` = ouvert si l'ancienne règle l'ouvrait, SINON
ouvert sauf si le devis porte une `DevisSignature` dont `signed_at` précède `RETRAIT_COUPURES_LE`
(06/12/2026 00:00, heure de Casablanca, mise en service du retrait ; `signed_at` absent = antérieure). La
signature n'est lue que pour un devis envoyé avant la coupure. Un devis envoyé avant la coupure et signé
avant le retrait a signé l'ancien rendu et le garde ; signé à partir du retrait, il a signé le rendu neuf
et le garde (critique finale A1).

## Les 13 coupures

| # | fichier::symbole (date) | Prédicat / drapeau | Ce que l'ancien rendu garde | Lecteurs (back / front) | Tests, goldens, contract_samples porteurs | Ce que voit le client si la coupure part |
|---|---|---|---|---|---|---|
| 1 | `regles_calcul::COUPURE_HYBRIDES_HT` (2026-11-25) | `hybrides_ht_ouverts` (niveau 16) | L'option C&I « avec batterie » composée en basse tension seulement (hybrides HT nommés, pas de recomposition HT) | `domain/etude_ci.py:1538` (`regles_ht=`), `domain/etude_ci_batterie_ht.py:122` ; front : aucun | `test_regles_calcul_nouveaux_rendus.py::test_niveau_16_haute_tension_nouveaux_devis_seulement` (l.64–89) ; `test_ciq116_taille_ci.py` l.1523–1567 (paramètre `regles_ht`, pas la date) ; golden d'origine : fixtures C&I en brouillon (déjà ouvertes) → inchangé | Un devis C&I déjà envoyé, recalculé, peut voir son option « avec batterie » composée avec un onduleur hybride haute tension et des batteries HT (matériel et prix de l'option changent) |
| 2 | `COUPURE_PHRASES_PROFIL` (2026-11-26) | `phrases_profil_ouvertes`, drapeau `phrases_profil_ouvertes` (commercial / industriel) | Les deux phrases C&I d'avant T4-U2-019 / 020 | `ci/synthese.py:1046`, `industriel/finance.py:1080`, `builder` via `drapeaux_nouveaux_rendus` ; front : aucun | `test_regles_calcul_nouveaux_rendus.py::test_d_acal_102*` (l.106–144) ; tests à drapeau en données (ciq307, ciq342, cj2b, moteur_zero_invention) ; goldens moteur : fixtures brouillon / aperçu | Le PDF C&I d'un devis déjà envoyé affiche les deux phrases corrigées sur le profil de consommation |
| 3 | `COUPURE_PDF_2511` (2026-11-26) | `phrases_pdf_2511_ouvertes`, drapeau `phrases_pdf_2511` (hors commercial / industriel) | D-ACAL-111 à 114 d'avant : pas de ligne sous la facture recalculée, titre numéroté du devis à une option, « à vérifier » sur le devis de pompage final | `agricole/pages.py:546`, `agricole/synthese.py:806`, `conditions_commerciales.py:223/275`, `etude_chiffrage.py:44`, `generate_devis_premium.py:3808`, `legacy_etude.py:765`, `residential/cover.py:126` ; front : aucun | `test_d_acal_111_114` (l.146–170), `test_t4_u1_009_rib` (l.213–246) ; agr304, agr310, qjr121, qjr666, quote_engine (drapeau en données) ; golden d'origine : clé masquée mais textes du PDF | Le PDF d'un devis résidentiel ou agricole déjà envoyé prend la phrase sous la facture recalculée, un titre sans numéro (une option) et perd le « à vérifier » du devis de pompage final |
| 4 | `COUPURE_SCHEMA_ELECTRIQUE` (2026-11-27) | `schema_electrique_ouvert`, drapeau `schema_electrique_annexe` | L'annexe PV46 avec l'ancienne planche (`_sld_svg`) | `quote_engine/artefacts_rendu.py:413` ; front : aucun | `test_regles_calcul_rendu_origine.py::SchemaElectriqueNouveauxRendusTests` (l.567–647) ; golden d'origine `golden/regles_calcul_origine.json` : 2 fixtures `accepte` SANS `DevisSignature` × option `include_annexe_technique` → peut bouger si elles portent une conception électrique | L'annexe technique d'un devis déjà envoyé dessine le schéma électrique (et une page par option quand les deux conceptions sont rangées) |
| 5 | `COUPURE_CHAINES_INEGALES` (2026-11-27) | `chaines_inegales_ouvertes` | Étude électrique sans chaînes inégales entre entrées MPPT | `electrical_service.py:876` ; front : aucun | Aucun test sur la date ; hors empreinte (une étude rangée n'est jamais recalculée) | Rien tant que l'étude rangée n'est pas recalculée ; recalculée, l'étude électrique d'un devis déjà envoyé peut répartir des chaînes de longueurs différentes entre les entrées de l'onduleur |
| 6 | `COUPURE_PROTECTION_FICHE` (2026-11-28) | `protection_fiche_ouverte` | La description du variateur de pompage garde « protection marche à sec » même si sa fiche ne la publie pas | `quote_engine/lignes_classement.py:441` ; front : aucun | `test_regles_calcul_nouveaux_rendus.py::test_t4_v2_010_protection_marche_a_sec_prouvee_par_la_fiche` (l.619–668) et `::test_t4_v2_010_la_preuve_est_figee_a_l_envoi` (l.694–731) ; golden d'origine : fixture agricole en brouillon (déjà ouverte) → inchangé | Sur un devis de pompage déjà envoyé, la ligne du variateur n'affirme plus « protection marche à sec » si la fiche technique du produit ne la publie pas |
| 7 | `COUPURE_SCHEMA_ATS_SRM` (2026-12-02) | `schema_ats_srm_ouvert` | Schéma sans ATS dans le coffret réseau, compteur « ONEE » ; l'ancien dessin de l'annexe PV46 | `electrical_service.py:1768` et `:1897` ; front : aucun | `test_regles_calcul_rendu_origine.py::test_02_12_ats_et_compteur_srm_*` (l.594–609) ; même risque de golden d'origine que #4 | Le schéma électrique d'un devis déjà envoyé dessine l'ATS (options avec batterie) et « Compteur SRM », et l'annexe passe au schéma en blocs |
| 8 | `COUPURE_VISITE_AVANT_SIGNATURE` (2026-12-02) | `visite_avant_signature_ouverte`, drapeau `visite_avant_signature` (hors agricole) | « Prochaines étapes » d'avant (visite après signature) | `residential/trust.py:574`, `generate_devis_premium.py:3808`, `i18n_labels.py:1571` ; front : `apps/web` `proposition.ts:139`, `propositionEtapes.ts`, `[...token].astro:2158` | `test_visite_avant_signature` (l.578–617) ; contract_samples `ventes/contract_samples/proposal_data.json:23` et `apps/web/src/contract_samples/proposal_data.json:23` ; `apps/web/tests/propositionPayload.test.ts:460` | Le PDF et la page en ligne d'un devis déjà envoyé annoncent la visite technique gratuite AVANT la signature |
| 9 | `COUPURE_TOIT_PLAT` (2026-11-28) | `toit_plat_ouvert` | La pente d'un toit plat lue sur le curseur (22° par défaut) | `calepinage_options.py:1395`, `geometrie.py:1242`, `resynchronisation.py:450`, `quote_engine/artefacts_rendu.py:312` ; docstring `calepinage/services/planche.py` ; front : aucun | `test_regles_calcul_rendu_origine.py` l.650–743 ; `test_acal_orientation_pose.py:150` ; `test_calepinage_options.py:1374` | Un devis déjà envoyé sur toit plat, re-synchronisé, compte une pente 0 : production et planche peuvent changer |
| 10 | `COUPURE_CLASSE_PAR_ROLE` (2026-12-05) | `classe_par_role_ouverte`, drapeau `classe_par_role` | Classement des lignes par mots-clés | `domain/classe_ligne.py:93`, `domain/lignes.py:627`, `quote_engine/lignes_classement.py:545`, `serializers.py:346/762` ; commentaires dans conditions_commerciales, pipeline, overrides, scenario, offres_tailles, etude_horaire_view, selectors_conception, valeurs ; front : `reouverture.js`, `solar.js` (+ tests `DevisListEnvoiPdf.test.jsx`, `compositionDesLignesRole.test.js`, `solar.batterie.test.mjs`) | `test_classification_parite.py` (l.447–664), `test_l_choix_avec_sld.py:864`, `test_offres_tailles_role_range.py:53/64`, `test_stkcat23_role_ligne.py:468` ; `test_regles_calcul_rendu_origine.py::test_devis_envoye_rendu_comme_avant_les_correctifs` exige l'ABSENCE de `classe_par_role` sur un envoyé (l.539) ; contract_sample `devis_classe_par_role.json:4` | Les lignes d'un devis déjà envoyé se classent par le rôle du produit (icône, regroupement, lecture batterie/onduleur) au lieu des mots du nom |
| 11 | `COUPURE_INCLINAISON_20` (2026-12-04) | `inclinaison_20_ouverte`, `angle_suppose_du_devis` | Inclinaison SUPPOSÉE 30° (au lieu de 20°) quand aucune n'est déclarée ni rangée | `inclinaison_etudes.py:48/58/60`, `inclinaison_residentielle.py:212`, `etude.py:189`, doc `etude_horaire.py` ; front : aucun | Tests inclinaison `test_regles_calcul_nouveaux_rendus.py` l.278–420 ; golden d'origine : 2 fixtures `accepte` sans production rangée → chiffres de production susceptibles de bouger | Un devis déjà envoyé SANS production rangée (5 sur 122 mesurés) recalcule sa production à 20° : la production et les économies imprimées changent |
| 12 | `COUPURE_PDF_2611` (2026-11-28) | `phrases_pdf_2611_ouvertes`, drapeau `phrases_pdf_2611` (hors commercial, agricole) | D-AMOT-9 (deux économies), puce CGV « ONEE/SRM », pas de ligne courte « Bases du calcul » industrielle, pas de RIB sous l'échéancier | `clauses_cgv.py:216`, `residential/renderer.py:119`, `etude_restitution.py:107`, `industriel/bases_courtes.py:61`, `rib_devis_final.py:42` ; front : aucun | `test_lot_8` (l.172–192), `test_t4_u1_009_rib` ; `test_qjr157_facture_actuelle.py:256` ; amot14, amot21, documents (drapeau en données) | Le PDF résidentiel/industriel d'un devis déjà envoyé imprime une seule économie « avec batterie », la puce CGV « barème national de référence », la ligne courte des bases du calcul et le RIB sous l'échéancier |
| 13 | `COUPURE_LIAISON_DC_TRACEE` (2026-12-05) | `liaison_dc_tracee_ouverte(jour)` | Liaison DC de la simulation sans le tracé mesuré du plan | `selectors_calepinage.py:785` → `calepinage/services/equipements.py:318` → `cables.py:629` | `calepinage/tests/test_elec_cables_longueurs_plan.py:238` ; contract_sample `calepinage/contract_samples/calepinage_resultat.json:2896` | Daté par le jour du calcul, sans devis : AUCUN moyen d'y distinguer un devis signé électroniquement → **non retirée ici, à trancher** |

## Ordre de retrait (au plus 5 dans ce lot, du plus simple au plus lié)

1. `COUPURE_PROTECTION_FICHE` — 1 lecteur, golden d'origine non touché (fixture agricole brouillon).
2. `COUPURE_CHAINES_INEGALES` — 1 lecteur, hors empreinte.
3. `COUPURE_HYBRIDES_HT` — 2 lecteurs (un seul prédicat), golden d'origine non touché (C&I brouillon).

Non retirées dans ce lot :

- #4 `SCHEMA_ELECTRIQUE` et #7 `SCHEMA_ATS_SRM` : **golden à recapturer en CI** possible
  (`golden/regles_calcul_origine.json`, fixtures `accepte_signe` / `variante_signee` sans
  `DevisSignature` × `include_annexe_technique`).
- #11 `INCLINAISON_20` : **golden à recapturer en CI** (production des fixtures acceptées).
- #10 `CLASSE_PAR_ROLE` : le test d'origine exige l'absence du drapeau sur un envoyé ; lot dédié.
- #2, #3, #8, #12 (drapeaux PDF) : nombreux lecteurs, contract_samples back et front ; lot dédié.
- #9 `TOIT_PLAT` : 4 lecteurs, deux suites calepinage ; lot dédié.
- #13 `LIAISON_DC_TRACEE` : aucun devis à cet endroit, l'exception « signé électroniquement » ne
  peut pas y être tenue.

## État après ce lot

(complété commit par commit ci-dessous)

- `COUPURE_PROTECTION_FICHE` — RETIRÉE (prédicat `_ouvert_hors_signature_anterieure`) ; tests
  `test_t4_v2_010_protection_marche_a_sec_prouvee_par_la_fiche` et
  `test_t4_v2_010_la_preuve_est_figee_a_l_envoi` adaptés (envoyé avant non signé = nouveau rendu,
  signé électroniquement avant = ancien rendu).
- `COUPURE_CHAINES_INEGALES` — RETIRÉE (même prédicat) ; aucun test ne portait la date, ajout de
  `test_d_acal_194_chaines_inegales_sans_coupure_sauf_signe` ; dans `test_pv41_conception_electrique.py`,
  `test_devis_envoye_avant_la_coupure_garde_le_calcul_d_avant` devient
  `test_devis_envoye_avant_la_date_prend_le_calcul_neuf` (nouveau calcul) +
  `test_devis_signe_avant_la_date_garde_le_calcul_d_avant` ; les comparaisons « avant » des tests
  écrêtage, conception égale et devis réel passent sur un devis signé (`_devis_deye(signe=True)`).
- `COUPURE_HYBRIDES_HT` — RETIRÉE (même prédicat, niveau 16 inchangé) ;
  `test_niveau_16_haute_tension_nouveaux_devis_seulement` adapté (envoyé / accepté avant non signé :
  ouvert ; signé électroniquement avant : fermé ; signé après : ouvert).

Lane `lot20/coupures-2` (suite, même procédé) :

- #9 `COUPURE_TOIT_PLAT` — RETIRÉE (`toit_plat_ouvert` → `_ouvert_hors_signature_anterieure`,
  lecteurs inchangés, docstrings de `geometrie`, `planche`, `artefacts_rendu` mis à jour) ; tests
  adaptés : `ToitPlatNouveauxRendusTests` (envoyé / accepté avant non signé : ouvert ; signé
  électroniquement avant : fermé ; planche du PDF idem), `test_acal_orientation_pose::
  test_annexe_et_planche_concordent_de_part_et_d_autre_de_la_coupure` (cas fermé = signé ; envoyé
  non signé = pente 0, inclinaison omise), `test_calepinage_options::test_zone_est_ouest_sans_pans_geometry`
  (signé avant : 180° / 0° ; non signé : inclinaison omise). Golden d'origine raisonné inchangé : aucune
  de ses fixtures ne porte de calepinage ni de `roof_layout`.

- #10 `COUPURE_CLASSE_PAR_ROLE` — RETIRÉE (`classe_par_role_ouverte` → `_ouvert_hors_signature_anterieure` ;
  lecteurs serveur et écran inchangés : l'écran lit le booléen servi `classe_par_role`) ; contrat
  `devis_classe_par_role.json` mis à jour (envoyé avant non signé : vrai ; signé avant : faux) ; tests
  adaptés : `test_regles_calcul_rendu_origine::test_devis_envoye_rendu_comme_avant_les_correctifs`
  (les fixtures sorties du brouillon non signées PORTENT la clé ; signées avant : drapeau absent),
  `test_classification_parite`, `test_l_choix_avec_sld`, `test_offres_tailles_role_range`,
  `test_stkcat23_role_ligne`, `test_regles_calcul_nouveaux_rendus` (chaque cas « avant » est signé, un
  cas non signé lit le rôle). Golden d'origine raisonné inchangé : clé masquée, `make_produit` ne range
  aucun rôle ni fiche, les lignes des fixtures acceptées classent pareil par mots-clés. Point de
  performance : `DevisSerializer.get_classe_par_role` lit `signature` d'un vieux devis envoyé non signé
  (une requête par devis d'une liste sans `select_related('signature')`).

- #2 `COUPURE_PHRASES_PROFIL` — RETIRÉE (`phrases_profil_ouvertes` → `_ouvert_hors_signature_anterieure` ;
  lecteurs `ci/synthese.py`, `industriel/finance.py` inchangés : ils lisent le drapeau ; front : aucun) ;
  test adapté : `test_regles_calcul_nouveaux_rendus::test_d_acal_102_phrases_profil_nouveaux_rendus`
  (envoyé avant non signé : ouvert et drapeau posé ; signé électroniquement avant : fermé, aucune clé).
  Goldens raisonnés inchangés : fixtures C&I du golden d'origine en brouillon (déjà ouvertes), goldens
  moteur tous ouverts (ils portent déjà `classe_par_role`, coupure plus tardive).

- #8 `COUPURE_VISITE_AVANT_SIGNATURE` — RETIRÉE (`visite_avant_signature_ouverte` →
  `_ouvert_hors_signature_anterieure` ; lecteurs serveur `generate_devis_premium.py`, `residential/trust.py`
  et apps/web `proposition.ts`, `propositionEtapes.ts` inchangés : ils lisent le drapeau) ; contrats jumeaux
  `proposal_data.json` (serveur et apps/web) mis à jour à l'identique ; tests adaptés :
  `test_regles_calcul_nouveaux_rendus::test_visite_avant_signature_nouveaux_rendus_coupure_du_02_12`
  (envoyé avant non signé : ouvert, drapeau posé ; signé électroniquement avant : fermé, aucune clé) et
  `test_d_acal_102_phrases_profil_nouveaux_rendus` (le devis envoyé avant non signé porte aussi la visite).
  Golden d'origine raisonné inchangé : les clés `visite_avant_signature` et `libelles_document` y sont
  masquées ; goldens moteur tous ouverts.
- #3 `COUPURE_PDF_2511` et #12 `COUPURE_PDF_2611` — NON RETIRÉES dans ce lot : elles changent textes et
  données du PDF des fixtures résidentielles acceptées (non signées) du golden d'origine, qui bougerait.

Restent 6 coupures (#3, #4, #7, #11, #12, #13) pour les raisons listées plus haut.

Lane `lot20/coupures-3` (05/12/2026) — AUCUNE coupure retirée, arrêt demandé par le brief dès qu'un
fichier de référence devrait être recapturé (jamais sous Windows) :

- #3 `COUPURE_PDF_2511` — ARRÊT. Le golden `golden/moteur/build_quote_data/accepte_signe__*.json`
  (8 cas, `test_moteur_golden_build_quote_data`) rend un devis `accepte` SANS `DevisSignature`, créé le
  01/10/2026 (temps figé) : aujourd'hui fermé, sa liste `cles` ne porte pas `phrases_pdf_2511`. Retirée,
  `_ouvert_hors_signature_anterieure` l'ouvre : `drapeaux_rendu` (builder `_avec_regles_pose_reelle`)
  ajoute `phrases_pdf_2511`, et `conditions_commerciales.branche_echeancier` ajoute
  `echeancier_option_signee` (option acceptée) → sha256 et `cles` changent, recapture runner requise.
  Le golden d'origine (`regles_calcul_origine.json`) reste raisonné inchangé : ces deux clés y sont
  masquées et `divergence_par_kwc` ne bouge pas (mêmes panneaux pour les deux options des fixtures acceptées).
  Ce que verrait le client : le PDF d'un devis résidentiel ou agricole déjà envoyé prend la phrase sous
  la facture recalculée, un titre sans numéro quand il n'a qu'une option, un échéancier d'une seule option
  quand une option est acceptée, et le devis final de pompage perd « à vérifier ».
- #12 `COUPURE_PDF_2611` — ARRÊT. Même golden `accepte_signe__*` (8 cas) : `phrases_pdf_2611` entre dans
  `cles`, et `etude_restitution.economie_unique_ouverte` s'ouvre (fixture résidentielle aux règles
  COURANTES) → l'exemple chiffré change de valeur dans `build_quote_data` : recapture runner requise.
  Golden d'origine raisonné inchangé (niveau 1 : économie unique fermée ; `phrases_pdf_2611` et la puce
  CGV masquées ; RIB réservé aux marchés commercial / industriel / agricole, fixtures acceptées résidentielles).
  Ce que verrait le client : le PDF résidentiel d'un devis déjà envoyé imprime une seule économie « avec
  batterie » (l'exemple chiffré de la facture avec solaire en dérive), la puce CGV « barème national de
  référence », et, en industriel, la ligne courte des bases du calcul et le RIB sous l'échéancier du devis final.
- #13 `COUPURE_LIAISON_DC_TRACEE` — NON SIMPLE, non retirée. Sans devis (le jour du calcul décide) ; une
  LECTURE rejoue la date de la simulation servie (`cables.jour_du_calcul_servi`) pour que le câble W1
  affiché reste celui dont la simulation rangée a tiré ses pertes. Retirer la date ferait afficher pour une
  simulation rangée d'avant le 05/12 une liaison DC différente de celle de ses pertes (deux chiffres pour une
  valeur) ; tests porteurs `calepinage/tests/test_elec_cables_longueurs_plan.py`
  (`test_avant_la_coupure_le_trace_ne_sert_pas`, `test_simulation_fraiche_d_avant_la_coupure_le_w1_reste_celui_qu_elle_a_compte`).
  À trancher : recalculer les simulations rangées, ou garder la date pour elles seules.

Constat sur la lane `lot20/coupures-2` (non corrigé ici, hors brief) : le même golden
`accepte_signe__*` (8 cas) ne porte ni `classe_par_role` ni `visite_avant_signature` dans `cles` ; après
le retrait de #10 et #8 ce devis accepté non signé électroniquement les reçoit → ce golden est rouge sur
`lot20/coupures-2` tant qu'il n'est pas recapturé sur un runner (l'inventaire disait « goldens moteur tous
ouverts » : faux pour ce cas). Une seule recapture runner de ces 8 cas peut couvrir #8, #10, #3 et #12.
Non vérifié localement (Django absent de l'hôte) : l'exécution des suites ; la CI tranche, en
particulier `golden/regles_calcul_origine.json` (raisonné inchangé : fixtures agricole et C&I en
brouillon, déjà ouvertes ; les deux fixtures acceptées sont résidentielles) et les goldens de
conception agricole (`golden/conception/agr_pompe_*.json`, qui citent « marche à sec » : statut de
leurs fixtures non vérifié).

Lane `lot20/coupures-4` (05/12/2026) :

- #3 `COUPURE_PDF_2511` — RETIRÉE (`phrases_pdf_2511_ouvertes` → `_ouvert_hors_signature_anterieure` ;
  lecteurs inchangés : `drapeaux_pdf_2511` (builder), `conditions_commerciales.branche_echeancier`,
  `etude_chiffrage.divergence_par_kwc`, gabarits résidentiel / agricole qui lisent le drapeau ; front : aucun).
  Tests adaptés : `test_regles_calcul_nouveaux_rendus::test_d_acal_111_114_une_coupure_un_predicat_cas_ouvert`
  (envoyé / accepté avant non signé : ouvert, drapeau posé ; signé électroniquement avant : fermé, aucune clé ;
  signé après : ouvert) et `test_qjr666_premium_residentiel_options::test_drapeau_pose_par_le_builder_cas_ouvert_seulement`
  (option acceptée d'un devis envoyé le 20/11 non signé : `echeancier_option_signee` posé ; signé avant : rien).
  Ce que voit le client : le PDF d'un devis résidentiel ou agricole déjà envoyé prend la phrase sous la facture
  recalculée, un titre sans numéro quand il n'a qu'une option, un échéancier d'une seule option quand une option
  est acceptée, et le devis final de pompage perd « à vérifier ». Golden moteur `accepte_signe__*` : à recapturer
  (Linux seulement).
  Commit : 1af02e0a9.
- #12 `COUPURE_PDF_2611` — RETIRÉE (`phrases_pdf_2611_ouvertes` → `_ouvert_hors_signature_anterieure` ;
  lecteurs inchangés : `drapeaux_pdf_2611` (builder, `etude_restitution.economie_unique_ouverte`),
  `rib_devis_final.drapeau_rib`, gabarits qui lisent `phrases_pdf_2611` ; front : aucun). Tests adaptés :
  `test_regles_calcul_nouveaux_rendus::test_lot_8_une_coupure_un_drapeau_marches_dont_le_pdf_change`
  (envoyé avant non signé : drapeau posé ; signé électroniquement avant : aucune clé ; signé après : posé),
  `::test_t4_u1_009_rib_sous_echeancier_nouveaux_rendus_seulement` (le cas fermé est signé),
  `::test_d_acal_102_phrases_profil_nouveaux_rendus` (l'industriel envoyé avant non signé porte aussi
  `phrases_pdf_2611`) et `test_qjr157_facture_actuelle::test_le_predicat_suit_la_coupure_du_lot_8`.
  Ce que voit le client : le PDF résidentiel d'un devis déjà envoyé imprime une seule économie « avec batterie »
  (l'exemple chiffré de la facture avec solaire en dérive), la puce CGV « barème national de référence », et, en
  industriel, la ligne courte des bases du calcul et le RIB sous l'échéancier du devis final. Golden moteur
  `accepte_signe__*` : à recapturer (Linux seulement).
  Commit : 56a84a31d.
- Recapture golden `accepte_signe__*` (8 cas) — sous Linux, conteneur jetable `l5t-django:t0` + base
  Postgres jetable dédiée (ni la pile de revue ni `test_erp_db`), `UPDATE_GOLDEN=1` sur
  `test_moteur_golden_build_quote_data`. Diff relu fichier par fichier : seuls `sha256` et 5 clés ajoutées à
  `cles` (`echeancier_option_signee`, `classe_par_role`, `phrases_pdf_2511`, `phrases_pdf_2611`,
  `visite_avant_signature`) ; `sharelinks` inchangé. Les 96 autres cas : aucun changement de contenu.
