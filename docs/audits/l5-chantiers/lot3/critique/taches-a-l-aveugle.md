# Lot 3 Chantiers L5 : jugement à l'aveugle des tâches contre leur texte

Vérificateur neuf, lecture seule. `lot3/rapports/` n'a pas été lu. Lecture commencée à `caa1c4979e`, finie à `8e51d2276f` : les constats ci-dessous ont été relus à `8e51d2276f`. Les numéros de ligne des écrans Réception, Fin de journée, Ma journée et Sur le toit viennent de la première lecture et ont pu glisser.

Abréviations : INST = `backend/django_core/apps/installations`, FE = `frontend/src`, FI = `frontend/src/features/installations`, PI = `frontend/src/pages/installations`.

**39 tâches jugées : 32 FAIT, 7 PARTIEL, 0 NON FAIT, 0 CONTRAIRE À LA DÉCISION.**

Exécuté : vitest ciblé à `8e51d2276f` (réception, terrain, fiche, client, GPS, Sur le toit, Ma journée, Planning) : 16 fichiers, 340 tests verts ; vitest ciblé à `caa1c4979e` (rail, InstallationDetail.cht22, InstallationsPage.cht28, Réception, SuiviClient) : 133 verts ; `python -m unittest scripts.tests.test_check_api_shapes` : 100 verts. Les tests serveur avec base ont été LUS, pas exécutés.

## Constats de correction

### 1. BLOQUANT. ACHT1528 : une réserve retirée continue de bloquer et de s'imprimer
- Le code : `INST/views/commissioning.py::RetirerReserveView` pose `retiree_le`, `retiree_par`, `motif_retrait` et garde `statut='ouverte'`. `INST/services.py::reserves_ouvertes` ne filtre que `statut=OUVERTE`. `grep retiree_le` hors tests et migrations : le champ n'est lu que par la vue elle-même et par `selectors_recette.py::_retrait` ; aucun lecteur des « ouvertes » ne l'écarte.
- Lecteurs faux : `raison_reserves_bloquantes` (refus de remise), `raison_refus_reception_definitive`, `recette_a_reserve_ouverte`, `avertissement_reserves_ouvertes`, `selectors.py::pv_recette_ci` (PV remis au client), `selectors.py::recette_ci_portail` (portail client), `carte_chantier.py::_faits_de_la_page`, `serializers.py::get_reserves_ouvertes`, `views/intervention.py`, `intervention_pdf.py`.
- Attendu, texte d'ACHT1528 : « avant signature elle ne compte plus dans les réserves ouvertes ni dans le PV à émettre ». Le commentaire de `models_field.py::Reserve` le promet aussi.
- Scénario : un responsable note par erreur une réserve bloquante puis la retire avec un motif. L'écran Réception dit qu'elle ne compte plus (`FI/reception/ReceptionChantier.jsx`, `reserves = toutes.filter((r) => !r.retrait)`), mais le serveur refuse toujours la remise en la citant, et le PV d'un chantier industriel la liste.
- Le test ne le voit pas : `INST/tests_argent_chantier.py` (448-545) vérifie la marque, le motif, les droits et le 404, jamais que la réserve sort des « ouvertes ».

### 2. SÉRIEUX. ACHT1901 : la météo ne signale jamais un travail électrique à venir
- `INST/weather.py::memoriser_previsions`, écrite pour remplir la semaine, n'a AUCUN appelant (grep sur tout `backend/django_core` : seul `weather.py`). Le cache lu par le Planning n'est rempli que par `tasks.py::meteo_planning_j3` (type pose, à J+3) et `views_meteo.py::meteo_terrain` (jour même).
- Attendu, D-CHL5-2 : pluie annoncée ou vent de plus de 40 km/h, pose OU travail électrique.
- Scénario : une mise en service jeudi avec pluie annoncée ne porte aucun avertissement avant le jour même ; une pose avancée à après-demain non plus.
- Les tests remplissent le cache à la main : ils resteraient verts.

### 3. SÉRIEUX. ACHT1514 : à « Installé », aucune tranche ne devient exigible en réel
- `INST/jalon_reception.py::CLES_TRANCHE_PAR_PHASE['pose'] = ('pose', 'installation')`. Ces clés n'existent pas dans `apps/ventes/utils/company_settings.py::LIBELLES_JALONS` (acompte, materiel, solde, commande, livraison_materiel, mise_en_service, reception_definitive, reception_financeur, liberation_retenue). Seul un mock `{'cle': 'pose'}` le fait passer (`INST/tests_adoc172_jalons_statut.py`, vers 311).
- La tranche matériel à « Matériel commandé » est tenue.
- Déjà repris : la réponse de Reda du 24/12 (ACHT1533, commit 14c213110d) vise la tranche « mise en service ». Non construit à `8e51d2276f`.

### 4. SÉRIEUX. ACHT1900 : retirer une indisponibilité l'EFFACE de la base
- `INST/views/equipe.py::retirer_indisponibilites` finit par `lignes.delete()`. Règle de la maison : rien n'est supprimé en base.
- La migration 0146 et `models_indispo.py::IndisponibiliteRessource.retiree_le` existent, avec le commentaire « chaque lecteur écarte `retiree_le` non nul », mais ni la vue ni un lecteur ne les utilise. Quand la vue marquera, il faudra filtrer partout : `planning_semaine.py::lire_indisponibilites`, `planification_lot.py`, `selectors.py` (deux lectures, vers 1373 et 1568), `services.py` (vers 7749).
- Scénario : « véhicule au garage » retirée par erreur : ni qui, ni quand, ni la ligne ne se retrouvent.

### 5. À ARBITRER. ACHT1908 : un bon envoyé qui ne couvre pas tout laisse « Signé » sans rien dire
- `apps/stock/views/bon_commande_fournisseur.py::_mark_bcf_envoye` appelle `avancer_materiel_commande_si_couvert` avec `exiger_couverture=True` et jette la raison renvoyée. La tâche dit que « exiger que le bon couvre tout le besoin » n'est pas l'option retenue. Comportement antérieur au lot.
- Tenu : un brouillon ne fait plus avancer (`tests_revue_chantier_appro.py::test_acht1908_*`).
- Le passage MANUEL sans bon envoyé est repris par ACHT1531.

### 6. MINEUR. ACHT1512 : la carte et la fiche ne disent pas la même phrase
- `carte_chantier.py::etape_utile` et `prochaine_action.py::_prochaine` ont chacun leurs libellés ; `tests_carte_chantier.py` (vers 290) ne compare que la CLÉ.
- Divergence de fond : la fiche passe par le dossier réseau avant la date de pose, la carte l'ignore. Un chantier au dossier 82-21 incomplet dit « date de pose à fixer » sur sa carte et « Faire avancer le dossier réseau » sur sa fiche.
- `a_encaisser` vient de `services.py::chantiers_a_facturer`, qui ne rend que les tranches NON FACTURÉES : un solde facturé mais impayé laisse la carte dire que tout va bien. Voisin d'ACHT1530.

### 7. MINEUR. ACHT1507 : absentes, la date et l'équipe sont omises
- Texte : « absentes, "à renseigner" ». `ReceptionChantier.jsx` fait `[...].filter(Boolean)` et son test fige l'omission (« Avant signature, sans équipe : rien d'inventé (date seule) »).

### 8. MINEUR. ACHT1904 (jugée FAIT)
- La carte se tait sur « sans nouvelle » quand le chantier est déjà « à régler ».
- `synthese_chantiers.py::dernieres_nouvelles` lit `crm.LeadActivity` et `visites.VisiteTerrain` par `apps.get_model` au lieu du sélecteur de crm demandé par la tâche.

## Tableau

| Tâche | Verdict | Preuve (code ; test) | Ce qui manque |
|---|---|---|---|
| ACHT1428 | FAIT | `apps/documents/views_contrats.py::ActeEmettreView.post`, `INST/regles_etape.py::refus_emission_pv_reception` ; `apps/documents/tests/test_contrats_rendu.py` ~1137, `INST/tests_acht_machine_etats.py::PvReceptionAvantInstalleTests` | Suite par la signature du bon de livraison : ACHT1532 |
| ACHT1500 | FAIT | `INST/regles_etape.py::changer_ou_sauter`, `FI/fiche/ChampStatut.jsx`, `PI/views/KanbanView.jsx::refusDuDepot` ; `test_acht1500_*`, `InstallationDetail.cht22.test.jsx`:73, `KanbanView.vx192.test.jsx`:326 | |
| ACHT1501 | FAIT | `INST/entete_chantier.py::salutation_client`, `FI/client/SuiviClient.jsx::appelClient` ; `tests_prochaine_action.py`:506, `tests_suivi_client.py`:178, `SuiviClient.test.jsx`:310 | |
| ACHT1502 | FAIT | `INST/entete_chantier.py::conseiller_du_chantier`, `SuiviClient.jsx` ; `SuiviClient.test.jsx`:331 | |
| ACHT1503 | FAIT | `NomPersonneLu`, `nom_personne` ; aucun `.username` servi (grep vide) ; `tests_fil_chantier.py`:160, 203 | |
| ACHT1504 | FAIT | `apps/crm/selectors.py::ligne_assignable` ; `apps/crm/tests.py::test_acht1504_*` | Sélecteur du Planning : à prouver au rejeu |
| ACHT1505 | FAIT | `INST/fil_chantier.py::_sorties_par_la_vente` ; `tests_fil_chantier.py`:241 | |
| ACHT1506 | FAIT | `seed_demo.py::_nommer_les_comptes` ; `authentication/tests/test_seed_demo_company.py`:295, 301 (titres vus, corps non relu) | |
| ACHT1507 | PARTIEL | `INST/selectors_recette.py::reception_du_chantier`, `ReceptionChantier.jsx` ; `ReceptionChantier.test.jsx` | Constat 7 |
| ACHT1508 | FAIT | `INST/selectors_recette.py::signature_de_reception`, `INST/views/chantier_fiche.py` ; `tests_argent_chantier.py`:322-430, `ReceptionChantier.test.jsx` | |
| ACHT1509 | FAIT | `INST/views/commissioning.py::PhotoReserveView`, `selectors_recette.py::ligne_reserve` ; mêmes tests | |
| ACHT1510 | FAIT | `INST/argent_chantier.py`, `entete_chantier.py::entete` (`onduleur_kw`, repris dans `resume_materiel` affiché par `BandeauChantier.jsx`), `ArgentChantier.jsx`, `FriseEtapes.jsx`, `ClientChantier.jsx` ; `tests_argent_chantier.py`:90-129, `tests_prochaine_action.py`:338, 363, 421, `ArgentChantier.test.jsx`:87 | |
| ACHT1511 | FAIT | `INST/carte_chantier.py::position_du_site`, `synthese_chantiers.py::_position`, `KanbanView.jsx`, `PlanificationPage.jsx::PlanningCarte` ; `tests_planning_semaine.py`:283, `InstallationsPage.cht28.test.jsx`:660, `PlanificationPage.test.jsx`:386 | Rendu de la carte : à prouver au rejeu |
| ACHT1512 | PARTIEL | `INST/carte_chantier.py::etape_utile` ; `tests_carte_chantier.py`:290, 328 | Constat 6 |
| ACHT1513 | FAIT | `INST/planning_semaine.py::sorties_du_jour`, `materiel_chantiers.py::_a_charger`, `MaterielChantiers.jsx` ; `tests_materiel_chantiers.py`:306-347, `MaterielChantiers.test.jsx` | |
| ACHT1514 | PARTIEL | `INST/jalon_reception.py::tranche_exigible` ; `tests_adoc172_jalons_statut.py` | Constat 3 |
| ACHT1515 | FAIT | `INST/journee_terrain.py` : `heure_depart_depot` reste `None`, aucune heure prévue n'est enregistrée ; cas admis par le texte de la tâche | Rien n'est donc affiché en réel |
| ACHT1516 | FAIT | `INST/journee_terrain.py::contact_site`, `MaJourneePage.jsx::contactSite` ; `tests_journee_terrain.py`, `MaJourneePage.test.jsx` | |
| ACHT1517 | FAIT | `INST/journee_terrain.py::chantier_nettoye`, `FinDeJournee.jsx` ; `FinDeJournee.test.jsx` | |
| ACHT1518 | FAIT | `INST/views/intervention_liens.py::JourChantierMixin`, `InterventionFieldExecution.jsx::libelleJour` ; `InterventionFieldExecution.materiel.test.jsx`, `FinDeJournee.test.jsx` | |
| ACHT1519 | FAIT | `INST/suivi_client.py::arrivee_a_venir` ; `tests_suivi_client.py`:153-279, `InterventionPublicPages.test.jsx`:101 | Voir OPTIONNEL, `technicien_nom` |
| ACHT1520 | FAIT | `INST/suivi_client.py::garanties`, `::nouvelles`, `SuiviClient.jsx` ; `SuiviClient.test.jsx`:230 | |
| ACHT1521 | FAIT | `MaJourneePage.jsx::etatJournee`, `InterventionFieldExecution.jsx` ; `MaJourneePage.test.jsx`, `GpsTrackingToggle.test.jsx` | Enchaînement : à prouver au rejeu |
| ACHT1522 | FAIT | `PI/InstallationsPage.jsx::poseKey` ; `InstallationsPage.cht28.test.jsx`:498 | |
| ACHT1523 | FAIT | `module.config.jsx` (`plein: 'bureau'`), `e2e/helpers.js::ECRANS_PLEIN_ECRAN` ; `RailChantiers.test.jsx` | Rendu : à prouver au rejeu |
| ACHT1524 | FAIT | `FE/features/calepinage/atelier/PoseReelle.test.jsx`, aucune assertion affaiblie | Les vingt passages verts non rejoués |
| ACHT1525 | FAIT | `FI/coque/EnteteModule.jsx`, `contexteCoque.js::useBadgeMateriel` ; `RailChantiers.test.jsx` | |
| ACHT1527 | FAIT | `INST/planning_semaine.py::LEGENDE`, `::_nommer_les_remedes` ; `tests_planning_semaine.py`:297, `PlanificationPage.test.jsx`:220, 580 | |
| ACHT1528 | PARTIEL, BLOQUANT | Tenus : geste, motif, droits, Directeur après signature, écran et historique (`ReceptionChantier.test.jsx`, « ACHT1528 ») | Constat 1 |
| ACHT1900 | PARTIEL | Lecture, saisie, hachure, refus tenus : `planning_semaine.py::lire_indisponibilites`, `PlanificationPage.jsx::DialogueIndisponibilite` ; `tests_planning_semaine.py`:345-388, `tests_fg302_indispo.py`:197, `PlanificationPage.test.jsx`:238 | Constat 4 |
| ACHT1901 | PARTIEL | Seuil et écran tenus ; `PlanificationPage.test.jsx`:308, `AujourdhuiChantiers.test.jsx`:313 | Constat 2 |
| ACHT1902 | FAIT | `INST/confirmation_pose.py`, `public_views.py::DatePosePubliqueView`, `PretAPoser.jsx`, `SuiviClient.jsx::ConfirmationDate` ; `tests_suivi_client.py`:350-528, `PretAPoser.test.jsx`, `SuiviClient.test.jsx`:141, 424 | |
| ACHT1903 | FAIT | `INST/photos_client.py`, `public_views.py::PhotoClientPubliqueView`, `PhotosDuClient.jsx` ; `tests_suivi_client.py`:573-676, `PhotosDuClient.test.jsx` | |
| ACHT1904 | FAIT | `INST/synthese_chantiers.py::dernieres_nouvelles`, `KanbanView.jsx::EtatCarte` ; `tests_synthese_chantiers.py`:619-680, `KanbanView.vx192.test.jsx`:369 | Constat 8 |
| ACHT1905 | FAIT (rien construit) | `EnteteModule.jsx` : place vide, aucun bouton « Nouveau chantier » | |
| ACHT1906 | FAIT | `INST/views/intervention_liens.py::LienRapportAuBureauMixin` ; `tests_lien_whatsapp.py`:158-178, `FinDeJournee.test.jsx` | Aucun test nommé pour « technicien d'un autre chantier » (tenu par la portée) |
| ACHT1907 | FAIT (rien construit) | Aucun ajout vu dans la partie lue du diff de `InterventionSuiviPublicPage.jsx` | |
| ACHT1908 | PARTIEL | `INST/regles_etape.py`, `_mark_bcf_envoye` ; `tests_revue_chantier_appro.py::test_acht1908_*` | Constat 5 |
| ACHT1993 | FAIT | `scripts/check_api_shapes.py` ; `scripts/tests/test_check_api_shapes.py`:150, exécuté | |

## OPTIONNEL
- `public_views.py` sert `technicien_nom` (prénom ET nom) dans le JSON public ; la page ne l'affiche plus. Déjà le cas avant le lot.
- `regles_etape.py::garder_emission_pv_reception` n'a pas d'appelant de production.
- Régénérer un PV déjà émis après un recul du chantier n'est pas gardé par l'étape.
- Un client peut créer une tâche par date différente proposée.
- `photos_client.choisir` supprime les lignes encore en attente.

## Non couvert
- L'écran réel : tout ce qui est noté « à prouver au rejeu ».
- L'exécution des tests serveur avec base.
- Les vingt passages d'ACHT1524.
- Les tâches de fidélité ACHT1341, 1342, 1400 à 1408, et ACHT1529 à 1533 (nées après cette mission).
- Les commits postérieurs à `8e51d2276f`.
