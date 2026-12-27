# Lane « modèle » — comprendre (L5 CRM partie 1)

Surface : modèles de `backend/django_core/apps/crm/`. Lecture statique du worktree ; aucun test lancé.
Chemins ci-dessous relatifs à `backend/django_core/apps/crm/`.

## 0. Inventaire

| Fichier | Lignes | Responsabilité |
|---|---|---|
| `models.py` | 3053 | `Lead` (~1 800 lignes) + 17 autres modèles + validateurs + ré-exports de façade |
| `models_clients.py` | 1904 | Client et tout l'« autour » commercial (partenaires, salles de vente, équipes, forecast, comptes, playbooks) |
| `models_cadence.py` | 450 | suivi/cadence (hors périmètre) |
| `models_lead_pompage.py` | 129 | `LeadPompageMixin` abstrait (11 colonnes) + `valider_mois_irrigation` |
| `models_lead_puissance.py` | 63 | `LeadPuissanceMaxMixin` abstrait (2 colonnes) + `valider_cos_phi` |
| `champs_lead.py` | 278 | champs DRF/OpenAPI du `LeadSerializer` (JSON bornés, Maps, cos phi) |
| `champs_api.py` | 192 | champs DRF stricts transverses CRM (booléens, dates, GPS, gabarits) ; pas spécifique au lead |
| `apps.py` | 116 | `ready()` : receivers, actions agent, BI, DSR, rétention, corbeille, miroir Tiers |
| `receivers.py` | 909 | tous les `@receiver` (bus `core.events` + signaux Django) |
| `receivers_cadence.py` / `receivers_clients.py` | 658 / 272 | corps déplacés, sans décorateur (câblés par `receivers.py`) |
| `tiers_bridge.py` | 88 | miroir `post_save` `crm.Client` vers `tiers.Tiers` |
| `signaux.py` | 218 | PAS des signaux Django : signaux de comportement du score (CAD133) |
| `signup_hooks.py` | 27 | playbooks de segment posés à la création d'une société |
| `migrations/` | 167 fichiers `.py` (dont `__init__`), dernière `0166_lead_puissance_max_appelee` | |

## (a) Toutes les classes de `models.py`

| Lignes | Classe | Rôle | Appartient à |
|---|---|---|---|
| 215-2031 | `Lead` | l'opportunité : 209 champs directs + 13 hérités | fiche-lead / liste |
| 2034-2080 | `WebsiteLeadPayload` | charge brute d'intake avant mapping | autre (intake) |
| 2083-2170 | `LeadActivity` | chatter (auto + manuel, `outcome`, pièce jointe, épingle) | fiche-lead (aussi cadence) |
| 2173-2190 | `LeadTag` | référentiel d'étiquettes (`Lead.tags` reste du texte) | liste / fiche (réglages) |
| 2193-2217 | `Canal` | référentiel de canaux (`Lead.canal` = clé texte) | liste / fiche (réglages) |
| 2220-2246 | `MotifPerte` | référentiel des motifs de perte | fiche (réglages) |
| 2249-2274 | `MotifPerteStandardPropose` | mémoire des motifs standard déjà proposés | autre (réglages) |
| 2277-2369 | `Appointment` | rendez-vous sur un lead | visites / fiche |
| 2372-2458 | `PointContact` | journal d'attribution multi-touch | fiche-lead |
| 2461-2561 | `SiteProfile` | profil énergie/toit réutilisable PAR CLIENT | client |
| 2568-2610 | `ChatSessionPublique` | livechat du site public | autre |
| 2633-2675 | `BookingLink` | lien public de réservation de visite | visites |
| 2683-2737 | `TerritoireCommercial` | territoires (FG236) | autre (MORT, voir e) |
| 2740-2773 | `LeadActivityArchive` | copie froide du chatter | autre (rétention) |
| 2778-2818 | `SavedView` | vue enregistrée personnelle (user + page) | liste |
| 2879-2994 | `QuestionnaireLien` | lien public où le client complète SON lead | fiche-lead |
| 3018-3038 | `EmpreinteOpposition` | empreinte hachée d'un contact opposé puis effacé | autre (conformité) |

Fonctions de module : `_valider_entiers_distincts`, `valider_jours_ouverture`, `valider_fermeture_mois`, `valider_releve_conso`, `normaliser_releve_conso`, `identite_entreprise`, `valider_facture_tranche_declaree`, `_default_*_token/_expiry` (chat, booking, salle, deal, questionnaire).
Lignes 3044-3053 : ré-export de `models_clients` (27 noms) et `models_cadence` (4). `VisiteTerrain`/`VisiteMedia` vivent dans `apps.visites` (commentaire avant `EmpreinteOpposition`).

Pour mémoire, `models_clients.py` : client = `Client`, `ConcurrentPerte` (fiche lead perdu), `Parrainage`, `PlanCompte`, `RevueCompte` ; liste/fiche = `Playbook*`, `LeadPlaybookProgress`, `PlanActivite`, `EtapePlanActivite`, `ForecastEntry` ; attribution = `EquipeCommerciale`, `PermanenceEquipe`, `RegleAttribution`, `AttributionEnAttente` ; traçage = `VisiteExterne`, `AppareilEquipe` ; autre = `Partenaire`, `SoumissionLeadPartenaire`, `CommissionPartenaire`, `SalleVente*`, `Apporteur`, `DealEnregistre`, `Defi`, `ForecastSnapshot`, `ObjectifCommercial`.

## (b) `Lead` : champs par bloc et qui les écrit

Comptage vérifié par AST : 209 champs directs, tous classés ci-dessous sans doublon ni manquant ; +11 (pompage) +2 (puissance). S'ajoutent les champs d'infrastructure (`id`, `is_deleted`, `deleted_at`, `deleted_by`, `lock_version`, `search_vector`) : 228 au golden.

Portes d'écriture communes :
- Fiche (PATCH/POST) : `serializers.py::LeadSerializer` (`exclude=['search_vector']`, donc TOUT champ non listé dans `read_only_fields` est inscriptible) ; création par `leads_creation.py::creer_lead_saisi` (aussi appelée par l'assistant).
- Site web : `webhooks.py` (`Lead.objects.create` ; payload brut dans `WebsiteLeadPayload`).
- Autres créations : `leads_meta.py` (Meta Lead Ads), `leads_intake.py` (OCR/carte, WhatsApp, livechat, ticket, événement), `fiche_api_publique.py` (API publique, `setattr` générique), `management/commands/import_odoo_leads.py` et `odoo_sync.py`, `cadence_reponses.py` (deuxième affaire).
- Questionnaire public : `questionnaire.py` (`setattr(lead, cle, valeur)` sur liste blanche).
- Fusion de doublons : `leads_fusion.py::merge_leads` (complète les champs vides du survivant).
- Table de référence : `parcours/PA1.json` liste les 13 portes de création (les précédentes, plus `apps/dataimport/services.py::_commit_raw`) et les écrivains automatiques.
- En masse : `fiche_bulk.py`.

| Bloc | Champs | Écrit par (en plus de la fiche) |
|---|---|---|
| Identité/contact (20) | `company nom prenom civilite societe email telephone whatsapp langue_preferee adresse ville ville_reference contact_secondaire_{nom,telephone,fonction,email} fonction_contact client tiers entite` | site, Meta, intake, import, questionnaire (`contact_secondaire_email`) ; `company` serveur ; `client` = `clients_identite.py::resolve_client_for_lead` ; `tiers` = pont ARC56 (lecture seule API) |
| Pipeline (21) | `stage owner priorite tags perdu motif_perte parc_etat parc_raison parc_jusqu_au relance_date ne_plus_contacter montant_estime date_cloture_prevue note canal source first_contacted_at score score_ajustement mql_assigned_at type_installation` | `stage` : `fiche_funnel.py`, `fiche_bulk.py` (et fiche) ; `perdu/motif_perte` : `receivers.py` (devis refusé/signé), `cadence_reponses.py`, `fiche_bulk.py`, `leads_intake.py` ; `owner` : `leads_attribution.py` (tour de rôle, responsable par défaut), `leads_score.py`, `leads_intake.py`, `fiche_funnel.py`, `fiche_ecritures.py`, `fiche_bulk.py`, `cadence_reponses.py` ; `relance_date` : cadence (`cadence_plan.py`, `cadence_placement.py`), bulk, funnel ; `parc_*` : `fiche_funnel.py` ; `score` : `leads_score.py` ; `first_contacted_at` : `leads_premier_contact.py` ; `ne_plus_contacter` : fiche, et `leads_doublons.py::relire_opposition` ; lecture seule : `source`, `score_ajustement`, `mql_assigned_at`, `first_contacted_at`, `parc_*` |
| Énergie/réseau (24 + 2) | `facture_hiver facture_ete ete_differente conso_mensuelle_kwh bill_kwh tranche_onee facture_tranche_declaree releve_conso raccordement tension_raccordement tension_source contrat_electricite option_tarifaire_bt compteur_puissance_kva puissance_souscrite_source distributeur regularisation_8221 cos_phi cos_phi_source groupe_electrogene groupe_kva groupe_litres_mois groupe_depense_mad_mois pv_existant_kwc` + `puissance_max_appelee_kva charge_moyenne_pct` | site, Meta (tranche), questionnaire, `intake_photo.py` (`conso_mensuelle_kwh`), visites ; `*_source` posés serveur |
| Équipements/foyer (20) | `occupation_jour equip_* (piscine, pompe, VE, clim, chauffe-eau : présence, kW, créneau) equip_ve_statut nb_personnes_foyer chauffage_electrique_hiver futures_charges` | script d'appel (fiche/panneau), questionnaire ; `futures_charges` = site web |
| Toit/site/technique (20) | `gps_lat gps_lng lien_maps roof_type roof_point roof_outline type_toiture surface_toiture_m2 surface_source type_surface orientation inclinaison_deg ombrage ombrage_notes nb_etages roof_age structure_pref structure_produit taille_souhaitee_kwc batterie_souhaitee` | site (`roof_point/outline`, lecture seule API) ; fiche ; `roof_type` n'est plus écrit (LEGACY) |
| Visite (5) | `visite_prevue_le visite_effectuee visite_notes visit_window_part visit_window_week` | `cadence_visite.py`, `visites_retour_lead.py`, fiche ; `visit_window_*` = site |
| Projet/qualification (10) | `ownership project_timeline financing_intent type_bien objectif_projet decideur devis_concurrents budget_client_mad frein_principal declencheur` | site (les 3 premiers, `Lead.CHAMPS_SITE`), script d'appel |
| Pro (17) | `facility_type site_count categorie_commerciale reponses_categorie secteur_industriel export_ue_declare regime_equipes jours_ouverture heure_debut heure_fin equipements_hors_horaires fermeture_mois tva_recuperable ice rc if_fiscal adresse_siege` | site, questionnaire pro, fiche |
| Pompage (33 + 11) | `pompe_* source_eau niveau_statique_* profondeur_forage_m debit_forage_* besoin_eau_* culture surface_irriguee_ha irrigation_methode region_agricole mois_irrigation distance_forage_champ_m electricite_sur_place autorisation_* compteur_eau projet_pompage deja_beneficiaire_fda dossier_subvention* pompage_heures_jour carburant_litres_mois` + mixin (`mode_pompe`, plaque, `jours_irrigation_semaine`, butane/carburant/électricité) | site, questionnaire pompage, script d'appel, visites |
| Attribution/web (23) | `external_system external_id bill_range_bucket token roi_band fbclid gclid utm_* meta_* client_ref client_ref_provisoire phone_is_foreign page web_questionnaire web_estimate appareil_id` | webhooks site/Meta/import ; serveur (`token`) ; plusieurs exclus du chatter (`activity.py::CHAMPS_NON_SUIVIS` : `utm_source`, `fbclid`, `meta_ad_id`, `appareil_id`, `web_estimate`...) |
| Consentement/contact (4) | `whatsapp_opt_in contact_preference contact_preference_set_at consent_timestamp` | site, `leads_meta.py`, `cadence_signaux.py` (`contact_preference`) ; `leads_consentement.py` tient le registre sans réécrire ces colonnes ; 3 en lecture seule API |
| Technique (12) | `saisies_humaines is_archived custom_data archived_by archived_at updated_by date_creation date_modification date_creation_origine phone_normalise email_normalise whatsapp_normalise` | serveur : `Lead.save` (colonnes normalisées), `LeadViewSet.perform_update`, actions archiver, sérialiseur (`saisies_humaines`), Odoo (`date_creation_origine`) |

Signaux post/pré-save sur `Lead` (`receivers.py`) : `_emit_lead_created`, `_photographier_entrees_moteur` + `_emit_lead_entrees_modifiees` (recalcul du moteur), `_dispatch_mise_en_attente`, arrêt de cadence à l'archivage, `_empreinte_opposition_lead`, garde + rejeu de restauration corbeille. Sur `LeadActivity` : `_avancer_stage_on_contact_activity` (NEW vers CONTACTED) et arrêt de cadence. Un `QuerySet.update` les contourne.

Limite : la colonne « écrit par » vient de grep et d'une recherche des affectations `lead.x =` / `instance.x =` ; les écritures par `.update()`, dictionnaire de création ou `setattr` ne sont pas toutes attribuées champ par champ.

## (c) Logique métier logée dans les modèles

| Élément | Appelants | Destination naturelle |
|---|---|---|
| `models.py::Lead.save` (dédup normalisée + opposition, import paresseux de `leads_doublons`) | toute écriture | RESTE (point unique voulu : QW10, ACRM62) |
| `models.py::identite_entreprise` + `IDENTITE_ENTREPRISE_REQUIS_POUR` | `serializers.py`, `serializers_clients.py` | selector (règle pure, aucun rapport avec la table) |
| `models.py::normaliser_releve_conso` | `serializers.py`, `questionnaire.py` | service |
| `valider_releve_conso`, `valider_facture_tranche_declaree`, jours/mois ; `valider_mois_irrigation`, `valider_cos_phi` | champs et migrations | module `validators` (ré-exporté sous `apps.crm.models`) |
| `Lead.date_origine` | `leads_selectors.py`, `cadence_selectors.py`, `cockpit_equipe.py`, `apps/visites/selectors_tableau.py` | reste (dérivé d'une ligne) |
| `Lead.CHAMPS_SITE`, `Lead.PERIODICITES_FACTURE` | `fiche_selectors.py`, `fiche_ecritures.py`, `champs_lead.py` | constantes ; la règle « bimestriel vers mensuel » est déjà dans `fiche_ecritures.py` |
| `QuestionnaireLien.question_posee / sections_actives`, `is_expired`, `BookingLink.is_used` | flux publics | reste |
| `models_clients.py::_lead_identity_keys`, `DealEnregistre.clean`, `Client.save/clean` | partenaires / client | hors fiche |

Aucun manager personnalisé dans `models.py` : `objects`/`all_objects` viennent de `core.models.SoftDeleteModel`.

## (d) Découpe proposée (tables, app_label, migrations inchangés)

**Recommandé : modules frères `models_<x>.py` + ré-export en bas de `models.py`** (patron SPL91-93 déjà en place). `models.py` garde son nom (empreinte CODEMAP, tests qui lisent le chemin).
1. `models_validateurs.py` : validateurs, constantes de relevé ; `identite_entreprise` vers un selector/service (ré-exporté).
2. `models_referentiels.py` (`LeadTag`, `Canal`, `MotifPerte`, `MotifPerteStandardPropose`), `models_activite.py` (`LeadActivity`, `LeadActivityArchive`), `models_liens_publics.py` (`BookingLink`, `QuestionnaireLien`, `ChatSessionPublique`, `WebsiteLeadPayload`), `models_satellites.py` (`Appointment`, `PointContact`, `SiteProfile`, `SavedView`, `TerritoireCommercial`, `EmpreinteOpposition`), avec leurs `_default_*`. Les FK vers `Lead` passent en chaîne `'crm.Lead'` (vérifier que le golden reste identique).
3. `models.py` descend alors vers environ 1 850 lignes (estimation d'après les plages de la table (a)), sous le seuil de 2 000, sans toucher `Lead`.
4. Optionnel : les 60 classes de choix imbriquées dans `Lead` vers un module de choix, ré-attachées dans le corps (`Canal = choix.Canal`). Effet sur `__qualname__` (golden façades, sérialisation des migrations) : non vérifié.

**Non recommandé : un paquet `apps/crm/models/`** (app_label, tables et migrations inchangés, mais imports relatifs à réécrire, tests par chemin cassés, empreinte CODEMAP et `check_db_invariants` aveugles).

Pièges, par gravité :
1. **NE PAS déplacer des champs existants dans de nouveaux mixins.** Les champs hérités passent en tête de `_meta` (dans `golden/scission_crm/modele__Lead.json` : `mode_pompe` en position 6, `puissance_max_appelee_kva` en 17, `nom` en 20). Réordonner casserait `tests_scission_golden.py::test_modeles` (liste ordonnée), probablement `test_serialiseurs` (ordre des champs ; non exécuté) et changerait l'ordre du schéma/réponse API. Les mixins ne valent que pour des colonnes NEUVES (ou avec re-capture assumée du golden). Les migrations, elles, ne sont pas affectées.
2. `test_facades` (`facade__models.json`) : tout nom exposé aujourd'hui par `apps.crm.models`, y compris `_default_*`, `_valider_*`, `Lower` et les validateurs référencés par les migrations, doit rester importable.
3. `tests_cad72_parrainage_catalogue_unique.py` lit `models.py` et `models_clients.py` par chemin : un paquet le casse.
4. `scripts/codemap_fingerprint.py` empreinte le CONTENU de `backend/**/models.py` seulement : après découpe, les modules frères (déjà le cas des `models_lead_*`) et un paquet `models/` sortent de l'empreinte. Décision à prendre (élargir le motif) + `--write`.
5. `scripts/check_db_invariants.py` lit `models.py` + `models_*.py` (la liste de chemins autour de la l. 218 n'inclut pas un paquet `models/`) ; `check_company_fk`, `check_fk_scoping`, `check_get_or_create`, `check_choices_declares`, `check_machine_etats_statut_readonly` lisent aussi le paquet. Préférer les `models_<x>.py` frères.
6. `forme_code/fichier_mur.py` : un fichier >= 2 000 lignes ne grossit pas (lignes déplacées décomptées à l'entrée). `Lead` seul fait ~1 800 lignes. `forme_code/facade.py` juge les ré-exports : non analysé, à vérifier avant le lot.
7. `.importlinter` : `apps.crm.models` est dans le contrat `independence` et dans des `forbidden_modules` ; (grep : contrat `independence` l. ~42-44). Le nom du paquet/module `apps.crm.models` doit rester. Jamais d'import de `apps.visites.models` ni d'un autre `*.models` (string-FK `'stock.Produit'`, `'entites.Entite'`, `'tiers.Tiers'`).
8. `Client = 'crm.Client'` (référence paresseuse) puis ré-export en bas de fichier : à préserver (le corps de `Lead` et `SiteProfile` en dépend) ; les classes déplacées doivent garder `app_label` implicite (`apps.crm.*`).
9. `test_parcours_pa1.py` (AMET18) vérifie par AST que chaque `source`/`fonction_entree` de `parcours/PA1.json` désigne un symbole existant : déplacer `Lead.save` ou une porte de création impose de mettre PA1.json à jour.

## (e) Mort / double / mal rangé

Mort :
- `TerritoireCommercial` + `matche_ville` : `grep -rn "TerritoireCommercial\|matche_ville" apps` hors migrations = définition, un commentaire dans `urls.py` (WIR81, « gardé pour NTDST11 ») et un dans `clients_selectors.py` (ligne ~888). Aucun lecteur ni route. Supprimer = migration destructive, hors restructuration.
- `Lead.roof_type` : plus écrit (`activity.py::CHAMPS_NON_SUIVIS` le dit) ; encore listé dans `fiche_selectors.py` (~l. 422). `grep -rnE "\.roof_type\b|roof_type=|'roof_type'"` : les autres occurrences (`apps/ventes/calepinage_*`) sont des clés JSON sans rapport.

Double (règles ou données parallèles) :
- Énergie/toit sur `Lead` ET `SiteProfile` (assumé DC12 ; `devis_selectors.py` lit `SiteProfile`). `type_installation` : seul celui du lead est lu par score/playbooks (CAD145).
- Deux consommations : `conso_mensuelle_kwh` (éditable) et `bill_kwh` (site), ordre de repli codé dans `devis_selectors.py` (~l. 529-533 et `conso_mensuelle_kwh_pour_devis`) ET `apps/crm/devis_auto.py::_ORDRE_SOURCE_CONSO` (qui met `releve_conso` d'abord ; côté ventes : `selectors` `devis_selectors.py`).
- Facture : `facture_hiver`, `bill_range_bucket`, `facture_tranche_declaree`.
- `futures_charges` (web) vs `equip_*` (appel) ; `equip_voiture_electrique` vs `equip_ve_statut`.
- Pompe : `pompe_actuelle_cv` vs `pompe_actuelle_kw` (+ alias déprécié dans `devis_selectors.py`).
- Visite : champs `visite_*` du lead vs `apps.visites` / `Appointment` / `visit_window_*`.
- `whatsapp_opt_in` / `contact_preference` / `ne_plus_contacter` : trois notions distinctes, documentées, pas un doublon.
- Vues enregistrées : TROIS mécanismes. Liste des leads = `crm.SavedView` (`LeadsPage.jsx` via `hooks/useAccountViews.js('crm.leads')`, `/crm/vues-enregistrees/`) ; liste clients = `hooks/useSavedViews.js` (localStorage) ; `apps.uxviews.SavedView` (`/uxviews/saved-views/`, partage équipe, défaut par rôle) non utilisé par la liste des leads.

Mal rangé :
- Règles pures dans `models.py` (identité entreprise, normalisation du relevé).
- `champs_api.py` (utilitaire transverse) vs `champs_lead.py` : noms proches, rôles différents.
- `signaux.py` nommé comme des signaux Django.
- Commentaire `.importlinter` périmé : cite `Lead.save → crm.services.normalize_phone` alors que le code importe `leads_doublons`.

## Tests couvrant la surface et trous

- Structure : `tests_scission_golden.py` (modèles, sérialiseurs, façades, récepteurs, permissions, routes, `test_aucune_migration_en_attente`), `tests_services_split_golden.py`, `tests_services_facade_pure.py`.
- Lead/données : `tests_alea_lead_decimal_normalise.py`, `tests_alea_lead_fk_societe.py`, `tests_alea_chatter_champs_fiche.py`, `tests_ciq401_lead_pro.py`, `tests_agr400_lead_pompage.py`, `tests_ciq405_entrees_ci.py`, `tests_cad149_vague1_champs.py`, `tests_cad150_champs_site_editables.py`, `tests_perf_n1_leads.py`, `test_parcours_pa1.py` (portes de création), `tests_lb48_saved_views.py`.
- Trous constatés : aucun test identifié sur `TerritoireCommercial` hors golden ; pas de test recherché sur la cohérence des deux ordres de repli de consommation. La recherche des tests est par nom de fichier, pas exhaustive.
