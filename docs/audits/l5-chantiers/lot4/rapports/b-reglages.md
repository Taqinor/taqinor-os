# Lot 4, lane b : montants servis hors du module Chantiers

Branche `lane/l5ch4b-reglages`, tirée de `origin/dev-l5-chantiers-lot3` (`137d610aa7`), qui y a été refusionnée
avant chaque poussée. Aucune PR, aucune fusion dans le lot, aucun déploiement.

| Point | SHA | État |
|---|---|---|
| 1. Réglages d'argent de la société | `98e04a956e` | corrigé ; tests par la route écrits, non lancés |
| 2. Montants dans les textes de visite | `fe13365799` | corrigé ; tests par la route écrits, non lancés |
| 3. Boutons de contact d'un lead opposé | aucun | relevé et question seulement |
| 4. Son d'un mémo réservé, copié dans les documents | `cea1b28be5` | corrigé ; tests par la route écrits, non lancés |
| 5. Demande de signature sur un document caché | `83642a9e61` | corrigé ; test par la route écrit, non lancé |
| 6. Boutons d'écriture offerts puis refusés | aucun | relevé seulement (section 5) |

`origin/lane/l5ch4-srv-terrain` (`a09677cce9`) est fusionnée dans cette branche, avec le lot 3 (`5ed2daa95e`, fusion
`57e009613`). Les deux avaient corrigé la même corbeille de photo : il reste une seule règle (`refus_photo`), et les
gardes de la route sont lues par `permissions.la_route_accepte`.

## 1. Réglages d'argent de la société

Correction à la demande : `config-export/` n'était pas ouvert à tout rôle. Il exige le palier responsable et
`parametres_voir` : le Technicien et le Commercial y reçoivent 403. Le Technicien responsable y passait et lisait
les montants. `GET /parametres/`, lui, servait bien tout à tous.

Droit retenu, existant : `core/texte_libre.py::voit_montants_vente` (`ventes_voir` ET `prix_vente_voir`).

**Champs d'argent, retirés sans ce droit** (`apps/parametres/montants_reglages.py`, seule liste) :
`prix_cible_kwc_defaut`, `bande_prix_kwc_ci`, `forfaits_ci`, `entretien_minimum_mad_kwc_an`, `taux_horaire_sav`,
`variante_pct`, `remise_max_pct`, `discount_approval_threshold`, `commission_mode`, `commission_valeur`,
`referral_reward`, `escompte_pct_defaut`, `escompte_jours_defaut`, `tolerance_ecart_reglement`, `arrondi_caisse` ;
et `approval_threshold` des règles d'automatisation exportées.

**Restent servis** : échéancier en %, RIB et banque (imprimés pour le client), TVA, tarif ONEE et barème (publics),
délais, interrupteurs, réglages techniques. Le classement de chaque champ, avec sa raison, est dans
`tests_montants_reglages.py` ; un champ ajouté au modèle sans être classé y fait échouer un test.

| Lecteur à l'écran | Champs d'argent lus |
|---|---|
| Layout, Sidebar, fuseau horaire, devise, `useStockFlags` (Mouvements, Inventaires), SecuriteIdentite, Confidentialite, SecuriteTerrain, Onboarding, Demarrage, `useFactureDocuments`, `useEnvoiDevis` | aucun |
| ParrainagePage | aucun (`referral_enabled`) |
| DevisPdfDialog, `useDevisPdf` | aucun (échéancier, RIB) |
| ParametresEntreprise et ses sections, DevisGenerator, ExportSauvegarde | oui |

- Les clés sont absentes, pas nulles, dans toutes les réponses du profil (lecture, écriture, logo, signature,
  démarrage) et dans l'export. Une vue qui oublierait sa requête reste masquée (requête du fil en cours).
- Écriture ou import par un compte sans le droit : clés ignorées, jamais écrites, dites dans `champs_ignores`.
- Réimport d'un export sans ces clés : le profil ne change pas et le seuil des règles est conservé (il aurait été
  remis à vide avant).

**Écrans d'un rôle sans le droit, non modifiés** :
- `pages/ventes/DevisGenerator.jsx:1278-1280` préremplit prix cible et remise maximale. Tous les rôles semés qui
  créent des devis ont le droit ; seul un rôle personnalisé perdrait le préremplissage.
- `ParametresEntreprise` : le Technicien responsable y voit désormais ces réglages vides ou « off » alors qu'ils
  ont une valeur. Il ne peut pas enregistrer (403), mais l'écran devrait dire « réservé ».

**Routes voisines qui servent encore ces réglages au Technicien, non corrigées** :
1. `ventes/devis/variante-config/` (`apps/ventes/views/devis.py:431`) : `variante_pct`. La même valeur sort donc encore par là.
2. Lecture des règles d'automatisation (`apps/automation/views.py:183`) : `approval_threshold` et configurations.
3. Conditions de paiement (`apps/parametres/views_referentiels.py:58`) : `escompte_pct`.

`trigger_config` et `action_config` restent dans l'export : un montant tapé dans leur texte y serait lisible.

## 2. Montants dans les textes de visite

- **Lecture** : toutes les routes internes (détail, liste, ma journée, recherche, pré-visite, tableau de bord,
  assistant, notification) passent par `core/texte_libre.py`. Seule l'expression du montant est remplacée.
- **Écriture** (`apps/visites/textes_reserves.py`) : un texte masqué renvoyé, vidé ou réécrit garde l'original ; le
  reste s'enregistre et `champs_ignores` le dit, en ligne et hors ligne. Couvre notes, retour terrain,
  qualification, mesures, annotation et motif de reprise. Sur une visite terminée, renvoyer un texte masqué répond
  200 sans rien écrire ; un vrai changement reste refusé.
- **PDF** : `compte-rendu.pdf` est remis au client. Le montant en disparaît sans la mention, pour tout profil, texte
  posé sur les photos compris. Il est régénéré à chaque appel : aucun fichier rangé à reprendre. Il n'y a pas de PDF interne.
  L'ancien « (montant retiré) » n'existe plus ; deux tests qui l'exigeaient ont été adaptés.
- **Auteur** : seul le commentaire de photo en garde une trace. Ailleurs l'auteur est inconnu, donc un technicien qui
  écrit un montant ne peut plus le relire ni le corriger. Une trace d'auteur demanderait une migration.
- **Commercial terrain** : sans `ventes_voir`, il est masqué lui aussi.

**À connaître, non modifié** :
- Le panneau devis de la visite (montants TTC, pas un texte) reste servi au Technicien responsable et au Commercial
  terrain par `DROITS_PANNEAU_DEVIS` (`apps/visites/selectors.py:599`, D-ACAL-106).
- `facture_mensuelle_dh` de la pré-visite (facture d'électricité déclarée) devient la mention pour un compte sans le droit.
- Le retour de visite est recopié sur le lead (`crm/visites_retour_lead.py`). Aucun des deux rôles technicien n'a
  `crm_voir` ; les routes CRM n'ont pas été rejouées une à une.
- Un Directeur qui enregistrerait la mention elle-même dans `notes` l'écrirait telle quelle.

## 3. Contact d'un lead opposé (`ne_plus_contacter`)

Aucune de ces lignes de `frontend/src` ne regarde l'opposition :

| Écran | Lignes |
|---|---|
| Fiche lead, rail | `features/crm/workspace/IdentityRail.jsx:634` (numéro), `:850-863` (WhatsApp), `:907-913` (Appeler) |
| Fiche lead, barre mobile | `features/crm/workspace/LeadWorkspace.jsx:998-1019` (Appeler, WhatsApp) |
| Fiche lead, questionnaire | `features/crm/workspace/QuestionnaireDialog.jsx:115-119` (lien par WhatsApp) |
| Liste des leads | `pages/crm/leads/views/ListView.jsx:320-337`, `:388` |
| Kanban | `pages/crm/leads/views/LeadCard.jsx:539-567` |
| Fiche client | `pages/crm/ClientDetailPanel.jsx:152-165` |

Déjà refusés par le serveur, donc hors de la question : WhatsApp en masse (`crm/fiche_bulk.py:309-315`),
confirmation de rendez-vous (`crm/visites_views.py:205-206`), WhatsApp de devis (`crm/devis_views.py:25`).
Précédents : D-ACVI-7 (message de devis, visite ou cadence refusé) et D-ACVI-10 (messages contractuels à un client permis).

**Question pour le fondateur** : sur la fiche d'un lead qui a demandé à ne plus être contacté, que font « Appeler » et « WhatsApp » ?
- (a) éteints, avec la raison écrite, jusqu'à ce que l'opposition soit levée sur la fiche (recommandé : c'est déjà la
  règle des messages préparés) ;
- (b) permis, après un avertissement à confirmer ;
- (c) inchangés.

## 4. Son d'un mémo réservé, copié dans les documents de l'ERP

- **Tâche du lundi** : elle appelle le même import que la commande manuelle, donc elle saute déjà ces sons depuis la
  correction de `lane/l5ch4-srv-terrain`. Ajouté : un test de la tâche elle-même et le nombre de sons sautés dans son journal.
- **Son déjà copié** (`apps/ged/selectors.py::_sans_les_sons_reserves`) : la visibilité des documents l'écarte. Liste,
  fiche, versions, aperçu et corbeille répondent comme pour un document inexistant. La règle est celle du mémo
  (`son_reserve`) : qui voit les montants et l'auteur du mémo l'entendent toujours. Elle est relue à chaque demande :
  un montant ajouté au texte après la copie ferme le son, un montant retiré le rouvre.
- **Trou trouvé en plus** : supprimer un mémo efface sa pièce jointe, mais la copie garde le fichier et plus aucun mémo
  ne dit qu'il est réservé. Un son importé dont la pièce a disparu n'est donc servi, sans le droit des montants, qu'à
  qui l'a déposé. Une autre copie du même fichier est écartée aussi.
- Tests par la route, cinq profils : `apps/ged/tests/test_wir73_beat_task.py`.

**Demande de signature** (`demandes-signature/` et `creer-multi/`) : le document est cherché parmi ceux que le compte
voit. Caché ou inconnu, la réponse est la même (404, « Document inconnu. ») et rien n'est créé. Test par la route :
`apps/ged/tests/test_permissions_contract.py`. Restent bornés à la société seule, sans lecture du contenu : l'archivage
légal (`apps/ged/views.py:2899`) et le gel légal (`:3007`), qui disent donc encore si un numéro existe. Non corrigés.

## 5. Relevé : boutons d'écriture offerts à un profil que la route refuse

Lecture seule, sur `83642a9e61`. 35 cas distincts. Droits (403) : gardes réelles des routes jouées en mémoire avec les
rôles semés. Portée (404) : requête SQL des vraies fonctions, sans appel réel sur une base. Côté écran : lu dans le code.
Les comptes sans rôle fin et les rôles créés à la main n'ont pas été examinés.

- **Lecteurs** : Viewer et Utilisateur. **Hors portée** : Technicien ou Technicien responsable qui lit la fiche par son
  équipe, alors que ni lui ni les siens n'en sont responsables, désignés ou créateurs. La lecture est large, l'écriture stricte.
- Chemins : `P/` = `frontend/src/pages/`, `I/` = `frontend/src/features/installations/`, `S/` = `backend/django_core/apps/installations/`,
  `A/` = `backend/django_core/apps/`.

### Fiche du chantier et demandes d'achat (écran Matériel : aucun cas)

| # | Bouton | Profils | Écran | Route et garde | Réponse | Drapeau lu |
|---|---|---|---|---|---|---|
| 1 | Fil : écrire une note | Lecteurs, Admin Ventes ; hors portée | `I/fiche/FicheChantier.jsx:128`, `FilChantier.jsx:189` | `noter/`, `S/views/installation.py:390` | 403 ; 404 | aucun |
| 2 | Fil : déposer un fichier | Lecteurs ; Admin Ventes | `I/fiche/FicheChantier.jsx:132`, `FilChantier.jsx:192` | `records/attachments/`, `A/records/views.py`, `A/records/serializers.py:106` | 403 ; 404 | aucun |
| 3 | Photos : ajouter, changer de phase | Lecteurs | `P/installations/ChantierPhotos.jsx:370, 422` | même garde que 2 | 403 | aucun |
| 4 | Check-list : cocher | Lecteurs, Admin Ventes ; membre d'équipe non désigné | `P/installations/ChantierChecklist.jsx:128, 246` | `cocher-checklist/`, `S/views/installation.py:390`, `S/selectors_portee.py:126` | 403 ; 404 | aucun |
| 5 | Check-list : photo d'une étape | Lecteurs, Admin Ventes ; hors portée (le fichier est déposé, PUIS 404) | `P/installations/ChantierChecklist.jsx:171, 262` | `checklist-photo/`, `S/views/installation.py:1043` | 403 ; 404 | aucun |
| 6 | Fiche de recette et pompage : ouvrir, enregistrer, relevé I-V, réserves | Lecteurs, Admin Ventes ; hors portée | `P/installations/ChantierGateTimeline.jsx:358, 390, 449, 718, 984` | `recette/`, `reserves/`, `lever/` : `S/views/installation.py:338` ; `S/views/commissioning.py:104, 292` | 403 ; 404 | aucun |
| 7 | Générer le pack de remise (échec MUET) | Lecteurs, Admin Ventes ; hors portée | `P/installations/ChantierGateTimeline.jsx:941, 1039` | `pack-remise/`, `S/views/installation.py:338` | 403 ; 404 | aucun |
| 8 | Noter mes relevés | hors portée | `P/installations/InstallationDetail.jsx:1627` | `recette/`, même garde | 404 | code de rôle, pas `peut_remplir` |
| 9 | Équipement : Supprimer | Technicien responsable, toujours | `P/installations/InstallationDetail.jsx:589, 1744` | `sav/equipements/<id>/`, `A/sav/views.py:439` | 403 | `equipement_gerer`, la route exige un administrateur |
| 10 | Replanifier la pose (ordinateur) | Technicien responsable hors portée | `I/fiche/FicheChantier.jsx:198` | `planifier-pose/`, `S/views/assistant.py:141` | 404 | codes de rôle, pas `peut_modifier` |
| 11 | Noter l'appel | Technicien responsable hors portée | `I/fiche/PretAPoser.jsx:69` | `confirmation-date-pose/`, `S/confirmation_pose.py:54` | 404 | `peut_confirmer`, calculé sans la portée |
| 12 | Rappel par WhatsApp (GET, rien n'est écrit) | Technicien responsable hors portée | `I/fiche/FicheChantier.jsx:222` | `lien-whatsapp/`, `S/views/assistant.py:179` | 404 | geste servi, calculé sans la portée |
| 13 | Demandes d'achat : créer, soumettre | Lecteurs | `P/installations/DemandesAchatList.jsx:469, 664, 781` | `demandes-achat/`, `S/views/demande_achat.py:163` | 403 | aucun |

### Intervention

| # | Bouton | Profils | Écran | Route et garde | Réponse | Drapeau lu |
|---|---|---|---|---|---|---|
| 14 | Corbeille d'un n° de série | les deux techniciens si la désignation porte un montant écrit par un autre ; tous si déjà au parc (409) | `I/InterventionCapturePanels.jsx:485` | `supprimer-serial/`, `S/views/intervention_liens.py:330` | 403 ; 409 | aucun, alors que `peut_supprimer` est servi |
| 15 | Commander les manques | les deux techniciens, Responsable | `I/InterventionFieldExecution.jsx:341` | `commander-manques/`, `S/views/intervention.py:300` | 403 | aucun |
| 16 | Statut (glisser, menu), note et toutes les écritures des panneaux | Lecteurs | `P/interventions/InterventionsPage.jsx:129, 152, 396, 463, 517` | `S/views/intervention.py:337` | 403 | aucun, sauf « Validée », valider la consommation et le lien du compte rendu |
| 17 | Un mot pour demain | techniciens affectés, chantier hors portée | `I/terrain/FinDeJournee.jsx:489` | `chantiers/<id>/noter/`, `S/views/installation.py:263` | 404 | aucun |
| 18 | Mémos : enregistrer, corriger, supprimer | hors portée | `I/InterventionCapturePanels.jsx:764, 777, 790` | `S/selectors_portee.py:81` | 404 | corbeille seule, sans la portée |
| 19 | Consommé : quantité, ajouter, valider | hors portée | `I/InterventionCapturePanels.jsx:541, 671, 680` | idem | 404 | `peut_valider`, sans la portée |
| 20 | Réserves : ajouter, résoudre | hors portée | `I/InterventionCapturePanels.jsx:862, 876` | idem | 404 | aucun |
| 21 | Outils : rendu, confirmer le retour | hors portée | `I/InterventionCapturePanels.jsx:922, 929` | idem | 404 | aucun |
| 22 | Sur le toit : cocher | hors portée | `I/InterventionFieldExecution.jsx:1319, 1463` | `cocher-checklist/`, `S/selectors_portee.py:126` | 404 | aucun |
| 23 | Liens de suivi et du compte rendu | hors portée | `P/interventions/InterventionsPage.jsx:428, 463` | `S/selectors_portee.py:81` | 404 | `peut_partager_rapport`, sans la portée |
| 24 | Ajouter la note | Technicien, intervention d'un collègue | `P/interventions/InterventionsPage.jsx:517` | `S/views/intervention_liens.py:169` | 403 | aucun |
| 25 | Départ dépôt, Check-in | technicien n'ayant pas accepté la notice GPS | `I/InterventionFieldExecution.jsx:626, 630` | `S/views/intervention.py:830, 882` | 403 | aucun (Ma journée bloque avant) |

### Réception et Planning

| # | Bouton | Profils | Écran | Route et garde | Réponse | Drapeau lu |
|---|---|---|---|---|---|---|
| 26 | Générer le pack de remise | Lecteurs, Admin Ventes | `I/reception/ReceptionChantier.jsx:655` | `pack-remise/`, `S/views/installation.py:338` | 403 | aucun |
| 27 | Le même | hors portée | idem | `S/views/installation.py:263` | 404 | aucun |
| 28 | Calendrier général : glisser | Lecteurs, Commercial terrain | `P/CalendarPage.jsx:78, 195` | `reporting/calendar/reschedule`, `A/reporting/calendar.py:35` | 403 | `editable`, toujours vrai |
| 29 | Le même | Technicien responsable hors portée | idem | `A/reporting/calendar.py:411, 424` | 404 | `editable`, toujours vrai |
| 30 | Ma journée : statut, arrivée | Lecteurs nommés dans l'équipe (rare) | `P/interventions/MaJourneePage.jsx:697, 1488, 1544` | `S/views/intervention.py:378` | 403 | aucun |
| 31 | Chantiers : glisser étape ou date, action groupée | Technicien responsable hors portée | `P/installations/InstallationsPage.jsx:173, 209` | PATCH, `S/views/installation.py:263` | 404 | `peut_modifier` de la liste, sans la portée |
| 32 | Planning semaine : redater, retirer | idem | `P/installations/PlanificationPage.jsx:1507, 1622` | `planifier-pose/`, PATCH | 404 | `peut_modifier`, sans la portée (`S/planning_semaine.py:607`) |
| 33 | Calendrier par technicien : glisser | idem | `P/installations/PlanificationPage.jsx:314, 368, 434` | PATCH, `S/views/intervention.py:219` | 404 | `technicien_assign` seul |
| 34 | Déposer sur « Validée » | idem | `P/interventions/InterventionsPage.jsx:608` | PATCH, `S/selectors_portee.py:81` | 404 | `peut_valider`, sans la portée |
| 35 | Aujourd'hui : Replanifier, Donner des nouvelles | idem | `I/ecrans/AujourdhuiChantiers.jsx:142, 170, 237` | `S/views/chantier_synthese.py:61`, `planifier-pose/` | 404 | `geste` servi, sans la portée |

**Pour corriger ensuite** :
- le refus de portée est un choix écrit du serveur : cacher le bouton, ne pas élargir la route sans décision du fondateur ;
- `peut_remplir`, déjà servi par la fiche, suit la règle des routes pour 1 et 5 à 8 ; pour 4 il est trop étroit : le
  technicien désigné a le droit de cocher et le perdrait.

**Vu en passant, côté serveur, non corrigé** : `gps-consentements/` accepte le rôle Technicien pour lister, créer et révoquer le
consentement d'un collègue de la société (gardes jouées pour chaque rôle ; `S/views/gps_tracking.py:206`), alors que le
commentaire réserve ces gestes au responsable et à l'administrateur. La liste des positions passe la même garde, bornée à la
portée du compte (`:300`). Aucun écran n'y mène le Technicien.

## Vérifications

Lancé sur `83642a9e61`, lot 3 (`5ed2daa95e`) compris :
- `check_forme_code` contre `origin/main` ET contre `dev-l5-chantiers-lot3` : OK ; `selectors.py` et `serializers.py` sont
  revenus sous leur limite sans changer de comportement ; empreinte du CODEMAP : OK ;
- flake8 (120 colonnes) sur les fichiers modifiés, `lint-imports` (22 gardés, 0 cassé), `check_api_shapes`, `check_duplicats_litteraux`, `check_ownership`,
  `check_platform` : OK ;
- vitest, `ReceptionChantier` et `InterventionFieldExecution.materiel` : 87 tests OK ;
- sans base : les deux routes de signature rendent 404 « Document inconnu. » quand le document n'est pas visible (visibilité
  simulée) ; `peut_supprimer` d'une photo et d'un relevé joué pour les 15 rôles semés ; l'adresse de la photo d'une réserve.

Lancé sur `cea1b28be5`, AVANT cette fusion : 20 tests sans base des sept modules touchés OK ; leurs 100 tests avec base n'ont
pas tourné.

Lancé dans chaque lane avant l'intégration, rapporté par elle : rejeu sans base des vraies vues pour les rôles semés
(réglages : 15 clés pour Directeur, Commercial responsable et Commercial, 0 pour les deux techniciens ; visites :
42 contrôles sur 43, le dernier étant une attente fausse du script).

**N'a PAS tourné** (exige la base, le navigateur ou un fichier interdit) :
- `ReglagesArgentParLaRouteTests` (8 tests) et les classes avec base de `visites/tests/test_montants_reserves.py` ;
- `test_visite_compte_rendu_calque.py` (adapté), `GelSelecteursTests` de `test_l5_gel.py`, les suites existantes des deux
  applications, l'offline et le CRM ;
- les tests avec base de `ged/tests/test_wir73_beat_task.py` et `test_permissions_contract.py`, ceux des corbeilles
  (`installations/tests_montants_reserves.py`, `tests_argent_chantier.py`) et les suites existantes de la GED ;
- le vrai rendu WeasyPrint ;
- `docs/openapi-schema.yml` : non régénéré, `champs_ignores` n'y est pas décrit pour ces routes.

`check_test_placement` demande une ligne sur une tâche cochée du plan pour chaque fichier neuf. À poser par l'orchestrateur :
- Nouveau fichier car : les tests de réglages existants ne jouent aucune route par profil — `backend/django_core/apps/parametres/tests_montants_reglages.py`
- Nouveau fichier car : `test_visite_terrain.py` dépasse 2000 lignes — `backend/django_core/apps/visites/tests/test_montants_reserves.py`

## Reste à faire et questions

1. Lancer avec la base les tests de la liste « N'a PAS tourné ».
2. Fusionner la branche dans le lot, poser les deux lignes « Nouveau fichier car : ».
3. Régénérer `docs/openapi-schema.yml` si `champs_ignores` doit y être décrit.

Questions fermées pour le fondateur, sans réponse à ce jour :
1. Lead opposé, « Appeler » et « WhatsApp » : (a) éteints avec la raison (recommandé), (b) avertissement puis permis, (c) inchangés ?
2. Variantes de devis, seuil d'approbation des automatisations et escompte, encore lus par le Technicien : (a) même règle
   que les réglages (recommandé), (b) laissés ouverts ?
3. Total TTC du devis dans une visite, lu par le Technicien responsable et le Commercial terrain : (a) laissé (D-ACAL-106),
   (b) retiré au Technicien responsable seul, (c) retiré aux deux ?
4. Réglages d'argent vides à l'écran pour le Technicien responsable : (a) afficher « réservé » (recommandé), (b) laisser vides ?
5. Consentements GPS : (a) réservés au responsable, à l'administrateur et au Directeur (recommandé, règle déjà écrite
   dans le code), (b) laissés ouverts au Technicien ?

En attendant, le choix le plus prudent est tenu : aucune donnée ni aucun droit ouvert, et rien changé sur ces cinq points.

## 6. Boutons du relevé corrigés

Règle unique : la lecture que l'écran fait déjà sert un drapeau calculé par les gardes de la route d'écriture ; l'écran retire
le bouton quand il vaut `false` ; absent, l'écran se comporte comme avant. Socle : `686e920ec9` (`S/permissions.py`, `S/ecritures_ouvertes.py`,
clé `ecritures` du chantier, de l'intervention et de chaque arrêt de Ma journée ; `I/ecritures.js`). Les 35 cas ont leur
correction ; mêmes préfixes de chemin qu'à la section 5. Le drapeau juge les refus 403 et 404, jamais un refus d'état (409).

| # | Commit | Où | Drapeau |
|---|---|---|---|
| 1 | `aa312195d6` | `I/fiche/FicheChantier.jsx:230` | `noter` |
| 2 | `6f4742f732` | `I/fiche/FicheChantier.jsx:230`, `FilChantier.jsx` | `joindre` |
| 3 | `0c12e9f957` | `P/installations/ChantierPhotos.jsx:106` | `joindre` |
| 4 | `04eabd986b` | `P/installations/ChantierChecklist.jsx:63` | `cocher_checklist` |
| 5 | `e728cafdf3` | `P/installations/ChantierChecklist.jsx:66` | `checklist_photo` et `joindre` |
| 6 | `a5f9e30d40` | `P/installations/ChantierGateTimeline.jsx:276, 277, 932` | `reserves`, `lever_reserve`, `recette`, `recette_pompage` |
| 7 | `94481da803` | `P/installations/ChantierGateTimeline.jsx:1047` | `pack_remise` ; l'échec se lit sous le bouton |
| 8 | `93bb27705e` | `P/installations/InstallationDetail.jsx:1627` | `recette`, `recette_pompage` |
| 9 | `c38703c052` | `P/installations/InstallationDetail.jsx:1745`, `A/sav/serializers.py` (`get_peut_supprimer`) | `peut_supprimer` |
| 10 | `7d284a4098` | `I/fiche/FicheChantier.jsx:178` | `planifier_pose` |
| 11 | `f794bca038` | `S/views/confirmation_pose.py:76, 104` | `peut_confirmer`, portée comprise |
| 12 | `f960fb7f7e` | `I/fiche/FicheChantier.jsx:55` | `lien_whatsapp` |
| 13 | `6620cfe50a`, `c81384db20` | `S/views/demande_achat.py` (`get_paginated_response`), `P/installations/DemandesAchatList.jsx:79, 90-94, 809-812` | `peut_creer`, `ecritures` |
| 14 | `5c66b1dd30` | `I/InterventionCapturePanels.jsx:338` | `peut_supprimer` de la ligne, `ajouter_serial` |
| 15 | `89f0b9d595` | `I/InterventionFieldExecution.jsx:383` | `commander_manques` |
| 16 | `7761145a27`, `d1e8ffb2f7`, `b51b8d2ce1`, `967d20a302`, `d5d3b346c0`, `a9c16582cb`, `20639d7b5a`, `9c46e26be4` | `P/interventions/InterventionsPage.jsx:96` ; `I/InterventionCapturePanels.jsx:1006, 1073` ; `I/InterventionFieldExecution.jsx:354, 376, 402, 532, 722, 1239, 1457, 1458, 1574` ; `I/SignatureClientPanel.jsx:32` | un drapeau par geste |
| 17 | `3feda0175d` | `I/terrain/FinDeJournee.jsx:348` | `chantier_noter`, ou `noter` sans chantier |
| 18 | `70794e8111` | `I/InterventionCapturePanels.jsx:792, 804, 813` | gestes des mémos |
| 19 | `cf46042833` | `I/InterventionCapturePanels.jsx:619, 620, 676` | gestes de la consommation |
| 20 | `872de52c1c` | `I/InterventionCapturePanels.jsx:866, 892` | gestes des réserves |
| 21 | `2deb2fd3bf` | `I/InterventionCapturePanels.jsx:934, 948` | gestes du retour d'outillage |
| 22 | `509b97a60f` | `I/InterventionFieldExecution.jsx:1294, 1456` | `chantier_cocher_checklist` |
| 23 | `2f88e867c0` | `I/InterventionLiensPublicsPanel.jsx:107-110`, `I/terrain/FinDeJournee.jsx:773` | `lien_client`, `lien_rapport`, `couper_lien_rapport` |
| 24 | `7c01d71526`, `247fac1817` | `P/interventions/InterventionsPage.jsx:531` | `noter` |
| 25 | `14d7d38133` | `I/InterventionFieldExecution.jsx:514-516` | `depart_depot`, `checkin`, `position` ; notice GPS non acceptée : une phrase mène à Ma journée |
| 26 | `5bca461744` | `I/reception/ReceptionChantier.jsx` | `pack_remise` |
| 27 | `80c19c5086` | `S/views/chantier_fiche.py` (`reception`) | `peut_ajouter_reserve`, `peut_lever_reserve` ; le pack lui-même est réglé par `5bca461744` |
| 28, 29 | `4454bc08ce` | `A/reporting/calendar.py:121, 136, 146` | `editable`, vrai seulement si la route accepte |
| 30 | `f82b33e649` | `P/interventions/MaJourneePage.jsx:698, 1464, 1482`, `I/terrain/FinDeJournee.jsx:411, 416` | `statut`, `valider`, `depart_depot`, `checkin`, `retour` |
| 31 | `252ef2d716` | `S/carte_chantier.py` (`cartes_de_la_liste`) | `peut_modifier`, portée comprise |
| 32 | `d6983ed4a4` | `S/planning_semaine.py` (`_dire_ce_qui_se_deplace`) | `peut_modifier`, portée comprise |
| 33 | `059c99624d` | `S/views/intervention.py` (`calendrier`), `P/installations/PlanificationPage.jsx:98, 319` | `redater` |
| 34 | `bbc8b614ed` | `P/interventions/InterventionsPage.jsx:94` | `peut_valider` et `valider` |
| 35 | `db05afbbbc` | `S/synthese_chantiers.py` (`_retirer_les_gestes_refuses`) | geste servi seulement si la route accepte |

Hors relevé, même défaut : relire une photo du client (`ac9651b6c6`, `S/views/photos_client.py`), « prendre la photo » de Fin
de journée (`c7ac44cda2`), photo d'une réserve à la réception (`f6674e3c56`).

**Reste, non corrigé** :
- « Changer de phase » une photo : l'écran suit la garde du dépôt, la route `phase/` (`A/records/views.py:1236`) n'exige que la
  lecture de la cible. L'écran est donc plus strict que la route ; c'est la route qu'il faudrait resserrer.
- Fiche de recette EXISTANTE : son PATCH (`S/views/commissioning.py`) ne juge ni la portée ni le chantier, alors que le bouton
  suit le POST. Un compte hors portée n'a plus le bouton, mais la route directe l'accepterait. À resserrer aussi. Sans le
  bouton, les essais de cette fiche ne se lisent plus dans ce panneau ; le résultat reste affiché.
- « Autre besoin non prévu, Nouvelle demande d'achat » (Préparation) reste un lien : un lecteur arrive sur la liste en lecture seule.
- Planning : un seul drapeau pour redater et retirer ; un chantier dont une pose est à un autre compte est figé en entier.
- Pack de remise : en cas d'échec, le message sous le bouton s'ajoute au message général.
- `P/CalendarPage.jsx:78` garde une ancienne règle propre au Technicien, tenue par un test.

## 7. Quatre restes transverses

**1. Tests instables à minuit.** Cause : les tests posaient une heure du jour calculée depuis l'heure réelle ; juste après minuit,
l'arrivée tombait la veille. Le comportement servi n'a pas changé. `fbc62cc354` (`tests_journee_terrain.py:444`, celui signalé),
`abf5347377` (`tests_revue_chantier_gps.py:265`), `3b0d95ab52` (`tests_acht43_parite_checkin.py:51`). Logique rejouée sans base
à 00:05, 00:10, 12:00 et 23:30.
Vu en passant, non corrigé : `S/gps_tracking_service.py:203` ne regarde que le jour courant ; une journée terminée à 23:55
n'empêche plus une position après minuit.

**2. « jour N sur M ».** Le serveur était juste. Le Maroc est à GMT toute l'année depuis le 20/09/2026 ; un téléphone dont la base
de fuseaux est ancienne se croit à GMT+1, donc demain dès 23 h. `25453b90e4` : `todayLocalIso()` donne le jour du Maroc sur tout
poste, et `materiel_chantiers.py`, `suivi_client.py`, `planification_pose.py` et Ma journée passent par la seule fonction
`core.dates.aujourd_hui_local()`. `a8e90a6a16` : la semaine servie par défaut. `bc9c0453b8` : Planification, Chantiers (retard, poses à
venir, calendrier) et suivi GPS. Rejoué : avant, une pose du jour était dite en retard à 23 h 30 sur un tel poste.
Test serveur à 23 h 30 : `test_jour_n_sur_m_a_23h30_le_meme_que_ma_journee`. Écran : `dateLocale.test.mjs`, `statuses.test.mjs`.
Limite : l'heure est celle de Casablanca pour toutes les sociétés ; `CompanyProfile.fuseau_horaire` existe mais cette fonction ne le lit pas.

**3. Pied de page des PDF.** Rien à changer : `31f60dd6e7`, déjà dans le lot, corrige le décalage, testé dans
`A/documents/tests/test_aud308_date_generation.py`. Rejoué ici : 23:30 le 25/12/2026 s'imprime 23:30, même avec une horloge
système à +1 ; un document du 01/07/2026 à 23:30 UTC s'imprime 02/07 à 00:30, l'heure légale d'alors. Même limite de fuseau qu'au point 2.

**4. Pièces jointes.** Oui, le montant se lisait. Relevé (`A/records/views.py`, garde commune : société et lecture de la cible) :

| Route | Avant | Maintenant, pour un compte sans le droit des prix |
|---|---|---|
| `attachments/`, `attachments/<id>/`, `attachments/all/`, `<id>/phase/` | nom entier | montant masqué dans le nom |
| `<id>/download/`, document | servi | 404 si le nom porte un montant réservé |
| `<id>/download/`, image | servie, nom entier | servie, nom masqué |
| `<id>/download/`, son d'un mémo réservé | déjà 404 | inchangé |

La légende n'est rendue par aucune de ces routes. L'auteur du dépôt garde son fichier et son nom. `75fa8e91e0` pour ces routes ;
`2137e370ff` pour les noms à tirets bas (« acompte_12000.pdf »), le fil du chantier, les photos de l'intervention et des réserves,
et l'adresse des photos de l'intervention, qui refuse un document réservé (403).
Limites : un nom comme « devis 45000.pdf », sans devise ni mot d'argent reconnu, n'est pas détecté ; un document au nom neutre
dont le CONTENU porte un prix reste téléchargeable ; un document refusé garde son lien dans la liste (404 au clic).
Non corrigé, hors de `records` : la GED recopie le nom brut (`migrate_attachments_to_ged`) et ses listes de documents n'ont pas ce
masque ; `A/calepinage/services/photos.py:344` rend le nom brut. Les rôles qui les lisent n'ont pas été rejoués.

## 8. Vérifications des sections 6 et 7

Sur la branche avec le lot 3 à jour (`03c2fac56e`) :
- drapeaux `ecritures` contre les vraies gardes : 504 comparaisons, 0 écart ; Planning 84, liste 24, calendrier des techniciens 14,
  demandes d'achat 49, photos du client et fiche 30 chacune, équipements 18 : 0 écart (sans base, requêtes simulées) ;
- vitest des écrans Chantiers, Interventions, hors ligne et Calendrier : 2 150 tests réussis ; `node --test` : 35 réussis ;
- sans base : 149 tests du module, seule erreur le module `factory` absent d'ici ; 46 tests des montants réservés OK ;
- `check_forme_code` contre `origin/main` et contre le lot, `check_stages`, `check_api_shapes`, `check_choices_declares`,
  `check_date_jour_utc`, `check_platform`, `check_duplicats_litteraux`, empreinte du CODEMAP, flake8, `lint-imports` (22 gardés), eslint : OK ;
- `check_ownership` : 1 refus, présent à l'identique dans le lot 3 : ACHT1908 (`PLAN_AUDIT_CHANTIERS.md:762`) cite un fichier de
  « stock ». Plan non touché ici.

Pendant ces contrôles, un test hors ligne (`T4-TOIT-5`) a échoué une fois sur la suite complète, puis réussi trois fois seul et à
chaque suite complète suivante. Cause non trouvée.

**N'a PAS tourné** : aucun test avec base, y compris tous les tests serveur « drapeau faux si et seulement si la route refuse » et
celui de 23 h 30 ; les tests à nombre de requêtes figé (Planning lit une portée de plus, la liste une requête de plus par page) ;
aucun navigateur ; `docs/openapi-schema.yml`, à régénérer (`ecritures`, `peut_supprimer`).
