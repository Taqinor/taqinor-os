# Lane « api » — CRM fiche et liste des leads, tel quel

Base lue : worktree `loving-mclaren-fe7288`, HEAD `11dee73e6c`. Lecture seule. Aucun test exécuté ; seuls `check_actions_atomiques.py` (OK) et `codemap_fingerprint.py --check` (OK) ont tourné.
Chemins sans préfixe = `backend/django_core/apps/crm/`. URL sans préfixe = `/api/django/crm/`.

## 0. À retenir (constats lus dans le code, non joués à l'écran)

1. **SLA dépassé : les leads perdus et « ne plus contacter » ne sont pas écartés.** `leads_views.py::LeadIntakeActionsMixin.sla_breach` filtre `is_archived=False, stage=NEW, first_contacted_at null`, sans `perdu` ni `ne_plus_contacter`. `leads_selectors.py::leads_sla_depasse` fait de même. `management/commands/escalader_premier_contact.py` les écarte, lui (`perdu=False, ne_plus_contacter=False`). `CrmInsightsPanel.jsx` affiche `sla.count` en badge, `KanbanView.jsx::slaIds` marque les cartes. À confirmer à l'écran.
2. **Deux recherches divergentes.** Serveur (`views.py::LeadViewSet.search_fields`) : pas de `whatsapp`, pas de rapprochement sur 9 chiffres. Écran liste (`frontend/src/features/crm/stages.js::filterLeads`) : les deux. Les sélecteurs qui cherchent côté serveur (devis, calepinage) ne trouvent donc pas un lead par son seul numéro WhatsApp.
3. **`kpi-premier-contact` est borné à la société, pas à la portée du rôle** (`leads_views.py::kpi_premier_contact` appelle `_kpi(request.user.company, …)`). Agrégats seulement, aucun nom ; `tests_alea_garde_portee_actions.py` cherche des noms et PII, il ne peut pas voir un agrégat. Voulu ou non : à décider.
4. **`views.py` fait 2007 lignes, au-dessus du mur de 2000** (`scripts/forme_code/fichier_mur.py`) : il ne peut plus grandir sans budget de tâche. `serializers.py` : 1964.
5. **Frontière inter-apps** : `views.py` importe `apps.ventes.models.Devis` deux fois (imports locaux, listes chantier et export). Le contrat import-linter CRM n'interdit que les `views` d'autres apps, il ne le voit pas.
6. L'écran liste charge **toutes** les pages puis filtre et trie dans le navigateur ; `?stage`, `?source`, `?ordering` ne servent pas à cet écran.
7. `lock_version` (verrou optimiste) : grep sans résultat dans `features/crm`, `pages/crm`, `api/crmApi.js`. La fiche écrit donc sans détection de conflit.

## 1. Inventaire (lignes, `wc -l`)

| Fichier | L. | Rôle |
|---|---|---|
| urls.py | 243 | routeur + chemins hors routeur |
| views.py | 2007 | `LeadViewSet` (l.134 à ~1483), puis tags, motifs, canaux, payloads site, profils, vues enregistrées |
| leads_views.py | 714 | doublons, fusion, scan carte, SLA, ROI, délégation, liste froide ; PointContact ; rapport d'attribution |
| serializers.py | 1964 | PII, portée des relations, `LeadSerializer`, référentiels |
| services.py | 227 | façade de ré-export pure (docstring périmée) |
| selectors.py | 339 | façade + définitions propres |
| selectors_libelles.py | 73 | libellés pour l'agent |
| activity.py | 513 | journal `LeadActivity` |
| exports.py | 182 | export xlsx |
| params_requete.py | 338 | lecture typée des paramètres |
| kpis.py | 48 | KPI CRM (société) |
| leads_creation.py | 160 | création (écran, assistant) |
| leads_doublons.py | 574 | détection |
| leads_fusion.py | 362 | fusion, refus de suppression |
| leads_selectors.py | 594 | SLA, KPI premier contact, foyers |
| leads_score.py | 215 | score |
| leads_attribution.py / _consentement / _intake / _meta / _notifications / _premier_contact / _retention / _socle | 211 / 234 / 647 / 1133 / 270 / 73 / 116 / 137 | attribution, consentement, entrée, Meta, notifications, premier contact, rétention, socle |
| fiche_archivage.py | 119 | archivage |
| fiche_bulk.py | 719 | actions de masse |
| fiche_ecritures.py | 369 | bascules perdu / opposé / réouverture, restauration |
| fiche_funnel.py | 938 | règles d'étape |
| fiche_selectors.py | 1077 | lectures de la fiche |
| fiche_api_publique.py | 227 | API publique |

Aucun `filters*.py` ni `permissions*.py` dans l'app. Voisins utiles : `clients_views.py`, `devis_views.py`, `lead_devis_payload.py`, `signaux.py`, `portee_selectors.py`, `views_archive.py`, `roof_views.py`, `views_assistant.py`.

## 2. (a) Routes lead

`LeadViewSet` = mixins Cadence, Intake, Clients, Visites, Devis + `EntiteScopeMixin` + `CompanyScopedModelViewSet`.

Filtrage société : **Q** = `get_queryset` (`TenantMixin` / `core/mixins.py::company_qs` puis `portee_selectors.py::portee_leads`) ; **E** = `_leads_en_portee()` ; **S** = société seule. Un superutilisateur sans société voit tout (voulu par `company_qs`).

Droits : `get_permissions()` **prime** sur `@action(permission_classes=)`. « R+x » = `IsResponsableOrAdmin` + code de la grille x. Action non listée = `IsAdminRole`.

| Méthode, chemin | vue::action | Réponse | Droit effectif | Société |
|---|---|---|---|---|
| GET `leads/` | views::list | LeadSerializer en lot | crm_voir | oui Q |
| POST `leads/` | views::create/perform_create | LeadSerializer | R+crm_creer | oui (société forcée) |
| GET `leads/{id}/` | views::retrieve | LeadSerializer + blocs fiche | crm_voir | oui Q |
| PUT, PATCH `leads/{id}/` | views::perform_update | LeadSerializer | R+crm_modifier ; `owner` présent : crm_reassign | oui Q |
| DELETE `leads/{id}/` | views::destroy (soft) | refus 409 possible | IsAdminRole+crm_supprimer | oui Q |
| POST `{id}/archiver/`, `{id}/restaurer/` | views | LeadSerializer / dict | R+grille | oui Q |
| POST `{id}/resume-associe/` | views::resume_associe | dict | IsResponsableOrAdmin | oui Q |
| POST `{id}/synchroniser-client/` | views | dict | R+grille | oui Q |
| GET `{id}/historique/` | views::historique | activités, épinglées d'abord ; `?archive` | crm_voir | oui Q |
| GET `{id}/references-proches/`, `{id}/jalons-devis/` | views | listes | crm_voir | oui Q |
| POST `{id}/activites/{a}/epingler/`, `…/desepingler/` | views | activité | crm_modifier | oui Q |
| POST `resoudre-gps/`, `ville-statut/` | views | dict | R+grille | sans fiche ciblée |
| GET, POST `{id}/locataire/` | views::locataire | dict | crm_voir / crm_modifier | oui Q |
| POST `{id}/noter/` (multipart) | views::noter | activité | R+grille | oui Q |
| POST `{id}/log-interaction/` | views::log_interaction | activité | R+grille | oui Q |
| POST `bulk/` | views::bulk → `fiche_bulk.py::apply_bulk_action` | compte rendu | R + crm_reassign ou crm_supprimer ; `delete` réservé admin | oui E (ids hors portée ignorés en silence) |
| POST `export-xlsx/` (ids) | views::export_xlsx | xlsx (PII masquée, audit ; archivés inclus) | crm_voir + crm_export | oui Q |
| GET `{id}/duplicates/`, `check-duplicates/` | leads_views | dicts | crm_voir | oui E |
| POST `scan-carte/` | leads_views | dict (throttle `crm_ocr_scan`) | crm_voir | oui E |
| GET `doublons/` | leads_views | groupes | crm_voir | oui E |
| POST `{id}/merge/` | leads_views::merge | dict, 409 `FusionRefusee` | crm_modifier | oui (survivant Q ; `merge_leads` non relu) |
| GET `{id}/points-contact/` | leads_views | liste | crm_voir | oui Q |
| POST `{id}/questionnaire-lien/` | leads_views | dict | IsResponsableOrAdmin | oui Q |
| GET `roi-sources/` | leads_views | agrégats | crm_voir | oui Q |
| GET `kpi-premier-contact/` | leads_views | agrégats | crm_voir | société oui, **portée non** |
| GET `sla-breach/` | leads_views | LeadSerializer en lot | crm_voir | oui Q |
| GET, POST `deleguer/` | leads_views | compteurs / délégation | crm_reassign | oui (sondes de `tests_alea_garde_portee_actions`, corps non relu) |
| GET, POST `liste-froide/` | leads_views | compteurs / action | crm_modifier | idem |
| POST `{id}/convertir-client/` | clients_views | dict, 404 hors portée | crm_modifier | oui |
| GET `{id}/client-match/` | clients_views | dicts masqués | crm_voir | oui (`company` + `scope_client_queryset`) |
| GET `{id}/salle-vente-analytics/` | clients_views | dict ou null | crm_voir | oui Q |
| POST `{id}/devis-auto/`, `{id}/whatsapp-devis/`, `…-apercu/` | devis_views | dict | IsResponsableOrAdmin | oui Q |

Hors périmètre (mêmes URL `leads/…`) : visites (`visites_views`), cadence (`cadence_views` : appliquer-plan, relances, placement, panneau d'appel…).

Routes voisines de la fiche ou de la liste : `leads/{id}/playbook/` (résolution `leads_en_portee`, POST crm_modifier) ; `leads/{id}/resume/` (`views_assistant`, `leads_en_portee`, crm_voir) ; `leads/{id}/brouillon-suivi/` (commentaire : aucun écran ERP) ; `leads/{id}/roof-footprint/`, `photo-toit/` (`roof_views._leads_visibles` = `LeadViewSet.get_queryset` ; droits non relus) ; `tags/`, `motifs-perte/`, `canaux/` (société via `CompanyScopedModelViewSet` ; le GET liste **sème** les défauts ; droits non détaillés ici) ; `vues-enregistrees/` (société + utilisateur) ; `website-lead-payloads/` (IsResponsableOrAdmin, portée par le lead) ; `site-profiles/` (`?client=` non validé) ; `points-contact/` ; `rapports/attribution/` (`leads_en_portee`) ; `assignable-users/` (IsResponsableOrAdmin). Routes publiques à jeton (lead-ref, questionnaire, booking, salle-vente, webhooks) : non vérifiées.

## 3. (b) La liste

**Paramètres serveur** (`views.py::LeadViewSet`)

| Paramètre | Comportement |
|---|---|
| `search` | icontains sur nom, prenom, societe, email, telephone, ville, client_ref, client_ref_provisoire ; `_RechercheSansPii` retire email/téléphone sans `client_pii_voir`. La colonne FTS `search_vector` existe mais n'est pas utilisée ici |
| `ordering` | nom, date_creation, stage, score ; défaut `-date_creation,id`. `stage` est la clé texte : tri alphabétique probable, pas l'ordre du funnel (non exécuté) |
| `stage`, `source` | égalité, sans validation |
| `archived` | `only` ou `all`, liste seulement ; défaut : archivés exclus |
| `entite` | `EntiteScopeMixin` |
| `page`, `page_size` | 50 par défaut, 200 max |

**Une ligne** = tout `LeadSerializer` (`exclude=['search_vector']`) + champs calculés (nom responsable, avatar, ville effective, client, devis, champs requis devis auto, repère toit, prochaine activité, ancienneté d'étape, prochaine touche, tentatives, signaux). Les blocs « retrieve seul » sont omis.

**Coût** : `select_related('owner','client','updated_by','archived_by')`, `prefetch_devis_liste_leads()` (via `ventes.selectors_listes`, sans `etude_params` complet), annotations de touches + `signaux.annotations_signaux` (sous-requêtes), cartes en lot `views.py::_serialiser_leads_en_lot` (aussi utilisé par `sla_breach` et `cadence_views`). Budgets : `tests_yopsb13_lead_query_budget`, `tests_perf_n1_leads` (nombre de requêtes constant). `structure_produit` hors `select_related` : requête par ligne possible, non vérifiée.

**Écran** : `crmSlice.js::fetchLeads` charge toutes les pages (`LEADS_PAGE_SIZE = 50`, concurrence 3 ; commentaire K15 : une page de 200 ≈ 17 s sur serveur chargé). Filtres (canal, responsable, mes leads, priorité, tag, étape, type, relance, perdus, préférence de contact, chaud, touche, tentatives, texte) = `stages.js::filterLeads` ; tri = `stages.js::LEAD_SORTERS`. Seul `archived` provoque un rechargement serveur.

**N+1 connus** hors liste : `duplicates`, `check_duplicates` (`d.devis.count()`), `doublons` (devis, activités, relances par membre), `client_match` (parcourt **tous** les clients visibles en Python à chaque ouverture de fiche : `IdentityRail.jsx` l'appelle au montage ; puis `devis.count()`/`installations.count()` par résultat).

## 4. (c) La fiche

**Détail** : la ligne de liste + `chatter_recent` (50), `conception`, `provenance_site`, `reponses_meta`, `entrees_pompage`, `identite_entreprise`, `entrees_ci`, `indicateurs_internes`, `incoherence_segment`, `segment_suggere`, et le bloc vente. PII masquée en `•••` sans `client_pii_voir` (`LEAD_PII_FIELDS`, `masquer_valeurs_chatter` pour le chatter).

**Écriture partielle** (PATCH / autosave)
1. Objet pris dans `get_queryset` (société + portée) ; relations bornées par `_CompanyScopedRelationsMixin` et les mixins « en portée ».
2. `serializers.py::LeadSerializer` : `validate_telephone`/`whatsapp` (canonique), `validate_ville` (autocorrection), `validate_owner`, `validate_canal` (409), puis `validate` (117 l.) : périodicité ; **perdu exige motif_perte** (409) ; **perdu fige l'étape** ; recul d'étape seulement avec `confirme_recul` ou annulation sous 300 s (`fiche_funnel.py::_bulk_stage_allowed`) ; COLD exige `parc_raison` ; effacer le GPS exige `effacer_gps` ; champs personnalisés, pompage, pro.
3. `views.py::perform_update` (208 l.) : heure de relance ; écriture sans changement détectée ; `updated_by` ; remise à zéro `ville_reference` ; `whatsapp` suit `telephone` ; `update_fields` bornés. Dans une transaction : sortie de SIGNED désaccepte les devis (409), save, `activity.log_changes`, synchro relance, premier contact, score, événement d'étape (au mieux), report de la prochaine touche (500 et rollback). Puis : rappel FDA, tag décideur, playbooks pompe butane / 82-21, synchro identité client, `fiche_ecritures.appliquer_bascules_fiche` (perdu / opposé : arrête la cadence, annule les RDV, registre de consentement ; réouverture : reprend).

**Étapes** : clés de `STAGES.py` via `stages.py` ; garde `scripts/check_stages.py` (littéral toléré : `leads_views.py: 1`, le `stage='NEW'` du SLA).

**Journal** : `activity.py::TRACKED_FIELDS` + `log_changes` (diff avant/après), `log_creation`, `log_note`, `log_bulk_change`, `log_archive`, `log_restore`. Un champ absent de `TRACKED_FIELDS` change sans trace.

**Portée « Commercial responsable »** : `portee_leads` = `core/scoping.py::scope_queryset(qs, user, ['owner'])` puis portée d'entité. `visible_user_ids` = `None` : tout ; sinon `owner__in` + `distinct()`, donc **un lead sans responsable est invisible** à une portée restreinte. Corps de `visible_user_ids` et affectation des portées par rôle non relus.

**Autres écrivains d'une fiche** (hors écran) : webhooks site et Meta, rejeu de payload, assistant (`leads_creation.py::creer_lead_pour_assistant`, qui passe par le serializer), actions de masse, fusion, tâches planifiées (escalade, recyclage), renommage motif/tag (`views.py::_renommer_motif_sur_leads`, `_renommer_tag_sur_leads`, en `update` avec journal de masse, filtrés société).

## 5. (d) Règles métier dans les vues et serializers

| Symbole | Taille | Contenu |
|---|---|---|
| `views.py::LeadViewSet` | ~1349 l. | plusieurs responsabilités |
| `views.py::LeadViewSet.perform_update` | 208 | orchestration complète d'une écriture |
| `serializers.py::LeadSerializer` | 1131 | présentation + règles |
| `serializers.py::LeadSerializer.validate` | 117 | règles d'étape, perdu, parc, GPS |
| `views.py::get_permissions` | 75 | table des droits en `if` |
| `views.py::log_interaction` | 71 | journal + premier contact + relance |
| `views.py::resume_associe` | ~70 | composition du résumé |
| `views.py::ville_statut` | ~60 | bornes géographiques du Maroc en dur |
| `views.py::noter` | n.m. | note + pièce jointe `records` + premier contact |
| `views.py::epingler`, `desepingler` | n.m. | écriture directe |
| `views.py::_renommer_motif_sur_leads`, `_renommer_tag_sur_leads`, `seed_*` | n.m. | données référentielles |
| `leads_views.py::doublons` | 79 | aperçu de fusion |
| `leads_views.py::roi_sources` | 72 | calcul du taux de gain ; importe des privés `_devis_en_vigueur_ids`, `_devis_compte_comme_signe` |
| `clients_views.py::client_match` | ~65 | rapprochement client |

## 6. (e) Mort et double

**Mort**
- `frontend/src/api/crmApi.js::checkDevisAuto` : `grep -rnE "checkDevisAuto|devis-auto/" frontend/src` (hors tests) ne rend que la définition. La route `devis-auto` n'a donc pas d'appelant écran ; appelants serveur ou agent non cherchés à fond : ne pas retirer la route sur cette seule preuve.
- `clients_views.py::client_match` : `conditions.append(Lead._meta.model.objects.none())  # placeholder`, liste jamais relue (lecture de la fonction).
- `?stage`, `?source`, `?ordering` : inutilisés par l'écran liste, **pas** prouvés morts (registre agent `crm.lead.list`, sélecteurs).

**Double**
- Recherche serveur / `filterLeads` (constat 0.2).
- SLA : `sla_breach` réécrit le filtre de `leads_sla_depasse` ; règle d'exclusion différente de l'escalade (0.1).
- Perdu / réouverture : `fiche_bulk.py::apply_bulk_action` (set_perdu, unset_perdu) et `fiche_ecritures.py::appliquer_bascules_fiche`.
- Deux modèles `SavedView` : `apps/crm/models.py::SavedView` (LeadsPage) et `apps/uxviews/models.py::SavedView` ; `ClientList` utilise en plus `hooks/useSavedViews.js` (stockage local).
- `epingler` / `desepingler` quasi identiques ; même dict de doublon construit trois fois dans `leads_views.py` ; premier contact traité dans `noter`, `log_interaction`, `perform_update`.

**Docstrings périmées** : `views.py::bulk` cite `services.apply_bulk_action` ; en-tête de `services.py`.

## 7. (f) Découpe proposée (comportement et URL inchangés)

Ordre du moins au plus risqué. Déplacements purs d'abord, extractions de logique ensuite et séparément.

**views.py**
1. `referentiels_views.py` : tags, motifs, canaux, seeds, renommages.
2. `site_views.py` : payloads site, profils ; `vues_views.py` : vues enregistrées. (1 + 2 retirent environ 520 lignes : sous le mur.)
3. Mixins, sur le modèle SPL70-81 : `archivage_views.py` (archiver, restaurer, destroy), `chatter_views.py` (historique, épingler, noter, log-interaction), `masse_export_views.py` (bulk, export), `geo_views.py` (resoudre-gps, ville-statut).
4. `_serialiser_leads_en_lot` et les cartes → `liste_views.py` (mixin).
5. Ensuite seulement : `perform_update` vers `fiche_ecritures.py` ; `get_permissions` en table déclarative.

**serializers.py**
1. `serializers_communs.py` : PII, mixins de portée, champs.
2. `serializers_referentiels.py` : tags, motifs, canaux, payloads, profils, rendez-vous, points de contact, vues.
3. `serializers_lead.py`, avec les blocs « retrieve seul » en mixin `serializers_lead_fiche.py`.
4. Ensuite : règles de `validate` vers un module de règles.

**Pièges**
- Nommer les nouveaux modules de vues `*_views.py` : `check_actions_atomiques.py::fichiers_vues` et `check_version_en_vigueur` les couvrent par ce motif. La clé d'allowlist `views.py::LeadViewSet.locataire` suit le fichier.
- Allowlists à clé `chemin::symbole` à déplacer avec le code : `scripts/fk_scoping_allow.txt` (4 lignes serializers), `liste_page1_non_paginees.txt`, `palier_seul_dette.txt`.
- `check_forme_code` / `facade.py` : aucun nouveau ré-export, sauf symbole déplacé prouvé par empreinte, dans le fichier quitté. Fonction neuve ≤ 60 lignes.
- Imports par chemin : `apps.crm.serializers::LeadSerializer` (18 fichiers), `pii_masquee_pour` (11), `masquer_pii_dict`, `nom_affichable_responsable` (4) ; `apps.crm.views::LeadViewSet` (8, dont `roof_views` en import tardif et `views_assistant`), `_DEFAULT_TAGS`, `_DEFAULT_MOTIFS_PERTE`, `seed_*` (tests). Risque de cycle avec `roof_views`.
- `tests_scission_golden.py` : routes, permissions, serializers par nom de classe (`serializers*.py`), empreintes AST par symbole (53 pour views, 39 pour serializers), façades. Un déplacement pur garde l'empreinte ; tout corps modifié demande une recapture justifiée (précédents : commits `0980fad522`, `2c11664170`). Golden HTTP : `golden/scission_crm_http/`.
- OpenAPI figé et `api-fuzz` : garder les noms de classes de serializers, les noms d'actions et les `@extend_schema` sur la méthode. Effet réel non exécuté : à juger en CI (`backend-openapi`, `api-fuzz-pr`).
- `check_stages.py` : allowlist par fichier ; déplacer `sla_breach` oblige à déplacer son entrée.

## 8. Tests existants et manques

Présents (dans `apps/crm/`) : détail et chatter (`test_lead_detail_chatter`, `test_chatter_pin`, `tests_alea_garde_chatter_complet`, `tests_alea_chatter_champs_fiche`, `tests_lw8_historique_query_budget`) ; PATCH (`tests_alea_patch_atomique`, `tests_alea_patch_sans_changement`, `tests_lb39_undo_stage`, `tests_mry22_motif_obligatoire`, `tests_crx20_stage_events`) ; portée et PII (`tests_alea_portee_actions_lead`, `tests_alea_garde_portee_actions`, `tests_acrm_recherche_leads_portee`, `tests_acrm_pii_vues`, `tests_lw29_pii_masked`, `tests_fg20_pii`) ; liste (`tests_yopsb13_lead_query_budget`, `tests_perf_n1_leads`, `tests_aprf18_jumeaux_liste_leads`) ; masse, archive, doublons, fusion (`tests_bulk`, `tests_archive`, `tests_doublons`, `tests_acrm_fusion_*`, `test_acal_fusion_suppression_lead`) ; vues (`tests_lb48_saved_views`) ; structure (`tests_scission_golden`).

Manques à combler avant de découper (par noms de fichiers et URL, non exhaustif) : aucun test relevé sur le sort d'un lead perdu dans `sla-breach` ; `client-match` sans budget de requêtes repéré ; rien qui compare la recherche serveur et `filterLeads`.

## 9. Non vérifié

Schéma OpenAPI et api-fuzz ; corps de `visible_user_ids`, `merge_leads`, `views_archive`, `deleguer`, `liste_froide` ; droits de `roof_views`, des référentiels et des routes publiques ; serializer exact renvoyé par chaque action d'écriture ; statut de `apps.records` comme app fondation ; comportement à l'écran avec les trois rôles (autre lane) ; production.
