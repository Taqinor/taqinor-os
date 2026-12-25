# Lot 4, lane b : montants servis hors du module Chantiers

Branche `lane/l5ch4b-reglages`, tirée de `origin/dev-l5-chantiers-lot3` (`137d610aa7`), qui y a été refusionnée
(`cd45cec818`) avant la poussée. Aucune PR, aucune fusion dans le lot, aucun déploiement.

| Point | SHA | État |
|---|---|---|
| 1. Réglages d'argent de la société | `98e04a956e` | corrigé ; tests par la route écrits, non lancés |
| 2. Montants dans les textes de visite | `fe13365799` | corrigé ; tests par la route écrits, non lancés |
| 3. Boutons de contact d'un lead opposé | aucun | relevé et question seulement |
| 4. Son d'un mémo réservé, copié dans les documents | `cea1b28be5` | corrigé ; tests par la route écrits, non lancés |

`origin/lane/l5ch4-srv-terrain` (`a09677cce9`) est fusionnée dans cette branche, avec le lot 3 à jour (`def50bce0`).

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

**Contournement restant, non corrigé** : créer une demande de signature (`apps/ged/views.py:3233` et `:3362`) borne le
document à la société, pas à ce que le compte voit. D'après le code, un Technicien responsable qui devine le numéro
d'un document caché pourrait donc le lire par le lien de signature. Cela vaut pour tout document caché, pas seulement les sons.
Le partage public, lui, exige déjà un document visible.

## Vérifications

Lancé sur la branche, `lane/l5ch4-srv-terrain` et lot 3 compris :
- 20 tests sans base des sept modules touchés : OK ; 100 tests de ces modules exigent la base et n'ont pas tourné ;
- flake8 (120 colonnes) : OK ; `lint-imports` : 22 gardés, 0 cassé ;
- `check_api_shapes`, `check_duplicats_litteraux`, `check_ownership`, `check_platform` : OK ;
- `check_forme_code` contre `origin/main` : OK. Contre `dev-l5-chantiers-lot3` : ÉCHEC, deux constats
  (`apps/installations/selectors.py` et `serializers.py`, +2 lignes chacun), fichiers modifiés par `lane/l5ch4-srv-terrain` seule ;
- empreinte de structure du CODEMAP : PÉRIMÉE, déjà sur `lane/l5ch4-srv-terrain` seule (le lot 3 est à jour).

Lancé dans chaque lane avant l'intégration, rapporté par elle : rejeu sans base des vraies vues pour les rôles semés
(réglages : 15 clés pour Directeur, Commercial responsable et Commercial, 0 pour les deux techniciens ; visites :
42 contrôles sur 43, le dernier étant une attente fausse du script).

**N'a PAS tourné** (exige la base, le navigateur ou un fichier interdit) :
- `ReglagesArgentParLaRouteTests` (8 tests) et les classes avec base de `visites/tests/test_montants_reserves.py` ;
- `test_visite_compte_rendu_calque.py` (adapté), `GelSelecteursTests` de `test_l5_gel.py`, les suites existantes des deux
  applications, l'offline et le CRM ;
- les tests avec base de `ged/tests/test_wir73_beat_task.py` et les suites existantes de la GED ;
- le vrai rendu WeasyPrint ;
- `docs/openapi-schema.yml` : non régénéré, `champs_ignores` n'y est pas décrit pour ces routes.

`check_test_placement` demande une ligne sur une tâche cochée du plan pour chaque fichier neuf. À poser par l'orchestrateur :
- Nouveau fichier car : les tests de réglages existants ne jouent aucune route par profil — `backend/django_core/apps/parametres/tests_montants_reglages.py`
- Nouveau fichier car : `test_visite_terrain.py` dépasse 2000 lignes — `backend/django_core/apps/visites/tests/test_montants_reserves.py`

## Reste à faire et questions

1. Lancer avec la base les tests de la liste « N'a PAS tourné ».
2. Fusionner la branche dans le lot, poser les deux lignes « Nouveau fichier car : », rafraîchir le CODEMAP.
3. Régénérer `docs/openapi-schema.yml` si `champs_ignores` doit y être décrit.

Questions fermées pour le fondateur, sans réponse à ce jour :
1. Lead opposé, « Appeler » et « WhatsApp » : (a) éteints avec la raison (recommandé), (b) avertissement puis permis, (c) inchangés ?
2. Variantes de devis, seuil d'approbation des automatisations et escompte, encore lus par le Technicien : (a) même règle
   que les réglages (recommandé), (b) laissés ouverts ?
3. Total TTC du devis dans une visite, lu par le Technicien responsable et le Commercial terrain : (a) laissé (D-ACAL-106),
   (b) retiré au Technicien responsable seul, (c) retiré aux deux ?
4. Réglages d'argent vides à l'écran pour le Technicien responsable : (a) afficher « réservé » (recommandé), (b) laisser vides ?
5. Demande de signature sur un document que le compte ne voit pas : (a) refusée comme un document inconnu (recommandé), (b) laissée ?
