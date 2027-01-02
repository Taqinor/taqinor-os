# Paramètres : qui voit et change quoi, et ce que chaque réglage change vraiment (02/01/2027)

Fichier tiré des tests eux-mêmes : les deux tableaux ci-dessous sont ceux que les tests jouent.

## 1. Rôle × section

Source unique : `backend/django_core/apps/parametres/contract_samples/tables/acces_par_role.json`. Chaque case est jouée deux fois :

- **serveur (S)** : `tests_acces_par_role.AccesParRoleTests`. `test_chaque_route_laisse_passer_les_roles_du_tableau` joue chaque route avec chaque rôle ; `test_une_section_cachee_ou_lue_est_refusee_par_le_serveur` refuse toute route laissée ouverte sans raison écrite.
- **écran (E)** : `frontend/src/pages/parametres/accesParRole.test.jsx`. E1 « les onglets : au menu quand le tableau les ouvre, absents sinon » ; E2 « les pages : ouvertes ou refusées comme le tableau le dit » ; E3 « « X » cachée : son adresse ouvre « Société & identité » » ; E4 « « X » en lecture : rien ne s’y saisit ni ne s’y enregistre ».

| section | Directeur | Commercial responsable | Technicien responsable | Commercial | Technicien | routes jouées |
|---|---|---|---|---|---|---|
| Prise en main | modifie (E1) | modifie (E1) | modifie (E1) | caché (E1) | caché (E1) | 0 |
| Société & identité | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Leads | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 15 |
| Clients | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 1 |
| Devis & Factures | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Modèles de documents | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 2 |
| Tarification & ROI | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 2 |
| Stock | modifie (S E1) | voit (S E1 E4) | modifie (S E1) | caché (S E1) | caché (S E1) | 6 |
| Données | modifie (S E1) | voit (S E1 E4) | modifie (S E1) | caché (S E1) | caché (S E1) | 13 |
| Statuts | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 2 |
| Supervision | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Checklists | modifie (S E1) | caché (S E1 E3) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Étapes chantier | modifie (S E1) | caché (S E1 E3) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Kits d'outillage | modifie (S E1) | caché (S E1 E3) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 8 |
| Documentation terrain | modifie (S E1) | caché (S E1 E3) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Automatisations | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 11 |
| Notifications | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 19 |
| Sécurité & terrain | modifie (S E1) | caché (S E1 E3) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Équipe & rôles | modifie (S E1) | modifie (S E1) | modifie (S E1) | caché (S E1) | caché (S E1) | 21 |
| Messages & relances | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Ce que vos clients reçoivent | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 2 |
| Email | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 3 |
| API & Webhooks | modifie (S E1) | caché (S E1 E3) | caché (S E1 E3) | caché (S E1) | caché (S E1) | 11 |
| Calculs, chantiers et champs | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 6 |
| Sécurité du compte | modifie (E1) | modifie (E1) | modifie (E1) | caché (E1) | caché (E1) | 0 |
| Traductions | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 2 |
| Couverture des traductions | voit (E1) | voit (E1 E4) | voit (E1 E4) | caché (E1) | caché (E1) | 0 |
| Confidentialité | modifie (S E1) | modifie (S E1) | modifie (S E1) | caché (S E1) | caché (S E1) | 6 |
| Applications | modifie (S E1) | caché (S E1 E3) | caché (S E1 E3) | caché (S E1) | caché (S E1) | 5 |
| Référentiels | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 16 |
| Réalisations | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Modèles brandés | modifie (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 4 |
| Exports planifiés | modifie (S E1) | modifie (S E1) | modifie (S E1) | caché (S E1) | caché (S E1) | 5 |
| Démo & Onboarding | voit (S E1) | voit (S E1 E4) | voit (S E1 E4) | caché (S E1) | caché (S E1) | 3 |
| Export / Sauvegarde | modifie (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 3 |
| Mes notifications | modifie (S E2) | modifie (S E2) | modifie (S E2) | modifie (S E2) | modifie (S E2) | 3 |
| Alertes KPI | modifie (S E2) | modifie (S E2) | modifie (S E2) | caché (S E2) | caché (S E2) | 4 |
| Vues sauvegardées | voit (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 2 |
| Playbooks | modifie (S E2) | modifie (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 4 |
| Achats | modifie (S E2) | voit (S E2) | voit (S E2) | caché (S E2) | caché (S E2) | 5 |
| Clôture des achats du mois | voit (S E2) | voit (S E2) | voit (S E2) | caché (S E2) | caché (S E2) | 1 |
| Gammes & marques | modifie (S E2) | voit (S E2) | voit (S E2) | caché (S E2) | caché (S E2) | 2 |
| Doublons tiers | voit (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 1 |
| IA (diagnostic) | voit (E2) | caché (E2) | caché (E2) | caché (E2) | caché (E2) | 0 |
| Objets personnalisés | modifie (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 4 |
| Pièces jointes | voit (S E2) | voit (S E2) | voit (S E2) | caché (S E2) | caché (S E2) | 1 |
| Plans de commission | modifie (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 4 |
| Corbeille | modifie (S E2) | modifie (S E2) | modifie (S E2) | caché (S E2) | caché (S E2) | 3 |
| UX | modifie (S E2) | voit (S E2) | voit (S E2) | caché (S E2) | caché (S E2) | 2 |
| Sauvegardes | voit (S E2) | voit (S E2) | voit (S E2) | caché (S E2) | caché (S E2) | 1 |
| Export de réversibilité | modifie (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 3 |
| Limites & usage | voit (S E2) | voit (S E2) | voit (S E2) | caché (S E2) | caché (S E2) | 1 |
| État des dépendances | voit (S E2) | voit (S E2) | voit (S E2) | caché (S E2) | caché (S E2) | 1 |
| SLA | voit (S E2) | voit (S E2) | voit (S E2) | caché (S E2) | caché (S E2) | 1 |
| Réglages fiabilité | modifie (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 2 |
| Fenêtre de maintenance | modifie (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 3 |
| Messages d’accueil | modifie (S E2) | modifie (S E2) | modifie (S E2) | caché (S E2) | caché (S E2) | 3 |
| Historique brut (statuts) | voit (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 1 |
| Journal des réglages | voit (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | caché (S E2) | 2 |

Sans route à elles (guide ou renvoi vers une autre section) : Prise en main, Sécurité du compte, Couverture des traductions, IA (diagnostic).

### Routes qui restent ouvertes à un rôle qui ne voit pas la section

Un autre écran en a besoin. Aucune ne porte de secret.

| section | route | pourquoi |
|---|---|---|
| Leads | `get /api/django/crm/equipes/` | équipe commerciale affichée sur les leads |
| Leads | `get /api/django/crm/message-templates/` | messages proposés sur la fiche lead |
| Leads | `get /api/django/crm/tags/` | étiquettes des leads |
| Leads | `get /api/django/crm/motifs-perte/` | motif choisi en perdant un lead |
| Leads | `get /api/django/crm/canaux/` | canal choisi sur un lead |
| Devis & Factures | `get /api/django/stock/produits/pret-devis-ci/` | écrans Stock et Devis |
| Devis & Factures | `get /api/django/ventes/devis/variante-config/` | nom des options dans la liste des devis |
| Tarification & ROI | `get /api/django/parametres/tarification/` | calculs du générateur de devis |
| Stock | `get /api/django/stock/nomenclatures-code-barres/` | écrans Stock et Devis |
| Données | `get /api/django/stock/fiches-techniques/` | écrans Stock et Devis |
| Données | `get /api/django/stock/kits/` | écrans Stock et Devis |
| Statuts | `get /api/django/parametres/statuts/effective/` | nom des statuts sur tous les écrans |
| Supervision | `get /api/django/monitoring/settings/` | seuils affichés dans la supervision |
| Checklists | `get /api/django/installations/checklist-templates/` | écrans Chantiers et Interventions |
| Étapes chantier | `get /api/django/installations/etapes-chantier/` | écrans Chantiers et Interventions |
| Kits d'outillage | `get /api/django/outillage/kits/` | le technicien tient l’outillage depuis son écran |
| Kits d'outillage | `get /api/django/outillage/outils/` | le technicien tient l’outillage depuis son écran |
| Kits d'outillage | `post /api/django/outillage/outils/` | le technicien tient l’outillage depuis son écran |
| Kits d'outillage | `patch /api/django/outillage/outils/999999/` | le technicien tient l’outillage depuis son écran |
| Kits d'outillage | `delete /api/django/outillage/outils/999999/` | le technicien tient l’outillage depuis son écran |
| Documentation terrain | `get /api/django/installations/shotlist-slots/` | écrans Chantiers et Interventions |
| Notifications | `get /api/django/notifications/annonces/` | page Annonces |
| Notifications | `get /api/django/notifications/holidays/` | calendrier de la société, aucune donnée sensible |
| Notifications | `get /api/django/notifications/preferences/` | préférences de chacun |
| Notifications | `get /api/django/notifications/whatsapp-templates/` | choix du modèle dans une campagne |
| Notifications | `get /api/django/notifications/working-hours/` | calendrier de la société, aucune donnée sensible |
| Sécurité & terrain | `get /api/django/installations/consignes-securite/` | écrans Chantiers et Interventions |
| Équipe & rôles | `get /api/django/crm/equipes/` | équipe commerciale affichée sur les leads |
| Équipe & rôles | `get /api/django/installations/equipes/` | écrans Chantiers et Interventions |
| Équipe & rôles | `get /api/django/roles/departements/` | annuaire interne et organigramme (périmètre de la session Rôles) |
| Équipe & rôles | `get /api/django/roles/organisation/` | annuaire interne et organigramme (périmètre de la session Rôles) |
| Équipe & rôles | `get /api/django/roles/postes/` | annuaire interne et organigramme (périmètre de la session Rôles) |
| Messages & relances | `get /api/django/parametres/messages/` | textes WhatsApp envoyés depuis les fiches |
| Messages & relances | `get /api/django/ventes/niveaux-relance/` | relances depuis les factures |
| Calculs, chantiers et champs | `get /api/django/installations/fiche-intervention-templates/` | écrans Chantiers et Interventions |
| Traductions | `get /api/django/parametres/traductions/effective/` | libellés de tous les écrans |
| Applications | `get /api/django/core/module-toggles/` | menu de chaque compte |
| Applications | `get /api/django/core/modules/` | menu de chaque compte |
| Référentiels | `get /api/django/parametres/cadence-relance/` | cadence suivie par les relances |
| Référentiels | `get /api/django/parametres/conditions-paiement/` | conditions choisies sur les documents |
| Référentiels | `get /api/django/parametres/taux-tva/` | taux choisis sur les documents |
| Référentiels | `get /api/django/parametres/unites-mesure/` | unités choisies sur les produits |
| Réalisations | `get /api/django/parametres/realisations/` | réalisations proposées sur les devis |
| Modèles brandés | `get /api/django/core/branded-templates/` | lecture à fermer dans core, demandée à Sécurité (rapport « Demandes ») |
| Exports planifiés | `get /api/django/core/saved-queries/datasets/` | requêtes enregistrées |
| Exports planifiés | `get /api/django/core/scheduled-exports/` | lecture à fermer dans core, demandée à Sécurité (rapport « Demandes ») |
| Export / Sauvegarde | `get /api/django/parametres/config-export/` | réglages déjà lisibles par les responsables (droit « parametres_voir », ADRG83) |
| Playbooks | `get /api/django/crm/playbooks/` | étapes du playbook suivies sur la fiche lead |
| Achats | `get /api/django/installations/regles-approbation-achat/` | écrans Chantiers et Interventions |
| Achats | `get /api/django/stock/achats-parametres/` | écrans Stock et Devis |
| Clôture des achats du mois | `get /api/django/stock/achats-parametres/checklist-cloture/` | écrans Stock et Devis |
| Gammes & marques | `get /api/django/ventes/parametres-gammes/` | gammes du générateur de devis |
| Objets personnalisés | `get /api/django/custom-fields/objects/` | champs et objets personnalisés sur les fiches |
| Pièces jointes | `get /api/django/records/attachments/all/` | pièces jointes des fiches, bornées à ce que chacun voit |
| UX | `get /api/django/uxviews/parametres/` | réglages d’affichage appliqués à chaque écran |
| Sauvegardes | `get /api/django/core/mes-sauvegardes/` | lecture à fermer dans core, demandée à Sécurité (rapport « Demandes ») |
| Limites & usage | `get /api/django/core/usage-limites/` | lecture à fermer dans core, demandée à Sécurité (rapport « Demandes ») |
| État des dépendances | `get /api/django/core/degraded-mode-status/` | bandeau de service dégradé |
| SLA | `get /api/django/core/sla/` | badge de disponibilité du tableau de bord |
| Messages d’accueil | `get /api/django/notifications/messages-accueil/` | chacun lit le message qui lui est adressé |

## 2. Chaque réglage change-t-il quelque chose ?

`tests_effets_couverture.py` refuse un réglage de la société, des tarifs ou des textes de documents qui n’a ni preuve ni raison écrite.

**475 réglages prouvés** : le test change le réglage et lit le résultat dans l’autre module. **92 sans effet.**

### Sans effet

| réglage | ce qui a été constaté |
|---|---|
| `CompanyProfile.rendement_global` | Servi par tariff_for mais aucun appelant ne lit la clé ; l'écran n'a plus de champ (AMOT64). |
| `CompanyProfile.recette_echantillon_iv_pct` | Aucun lecteur de production ; seulement saisi dans les réglages C&I (reglagesCi.js). |
| `CompanyProfile.garantie_production_validation` | Aucun lecteur hors Paramètres : le texte ne sert qu'à accepter la case garantie_production_autorisee. |
| `TariffSettings.structure_tarif` | Paramètres > Tarification : lu par tariff.facture_mensuelle, que personne n’appelle. |
| `TariffSettings.pays_tarif` | Paramètres > Tarification : lu par tariff.facture_mensuelle, que personne n’appelle. |
| `TariffSettings.prix_unique_kwh` | Paramètres > Tarification : lu par tariff.facture_mensuelle, que personne n’appelle. |
| `TariffSettings.poste_haut` | Paramètres > Tarification : lu par tariff.facture_mensuelle, que personne n’appelle. |
| `TariffSettings.poste_bas` | Paramètres > Tarification : lu par tariff.facture_mensuelle, que personne n’appelle. |
| `TariffSettings.prix_incluent_taxes` | Paramètres > Tarification : lu par tariff.facture_mensuelle, que personne n’appelle. |
| `TariffSettings.taxes` | Paramètres > Tarification : lu par tariff.facture_mensuelle, que personne n’appelle. |
| `TariffSettings.charge_minimale_mad_jour` | Paramètres > Tarification : lu par tariff.facture_mensuelle, que personne n’appelle. |
| `TariffSettings.mecanisme_compensation` | Paramètres > Tarification : lu par tariff.mecanisme_depuis_reglages, que personne n’appelle. |
| `TariffSettings.report_periode` | Paramètres > Tarification : lu par tariff.mecanisme_depuis_reglages, que personne n’appelle. |
| `TariffSettings.plafond_annuel_kwh` | Paramètres > Tarification : lu par tariff.mecanisme_depuis_reglages, que personne n’appelle. |
| `TariffSettings.ratio_compensation` | Paramètres > Tarification : lu par tariff.mecanisme_depuis_reglages, que personne n’appelle. |
| `TariffSettings.taux_imposition_pct` | Paramètres > Tarification : lu par tariff.fiscalite_depuis_reglages, que personne n’appelle. |
| `TariffSettings.amortissement_mode` | Paramètres > Tarification : lu par tariff.fiscalite_depuis_reglages, que personne n’appelle. |
| `TariffSettings.amortissement_duree_ans` | Paramètres > Tarification : lu par tariff.fiscalite_depuis_reglages, que personne n’appelle. |
| `TariffSettings.amortissement_coefficient` | Paramètres > Tarification : lu par tariff.fiscalite_depuis_reglages, que personne n’appelle. |
| `TariffSettings.autoconsommation_pct_defaut` | Paramètres > Tarification : lu seulement par POST tarification/roi/, qu’aucun écran n’appelle. |
| `TariffSettings.surplus_prix_kwh_ttc` | Paramètres > Tarification : lu seulement par POST tarification/roi/, qu’aucun écran n’appelle. |
| `TariffSettings.pertes_systeme_pct` | Paramètres > Tarification : aucun lecteur. |
| `TariffSettings.tolerance_kwh` | Paramètres > Tarification : retirée puis rajoutée aux bornes, aucune facture ne change. |
| `DocumentTemplates.garantie_perf_label` | Paramètres > Documents : aucun rendu ne le lit. |
| `TauxTVA.taux` | Paramètres > Référentiels : taux_pour_code n’a aucun appelant. |
| `TauxTVA.actif` | Paramètres > Référentiels : aucun lecteur hors de l’écran. |
| `ConditionPaiement.actif` | Paramètres > Référentiels : seul le libellé est lu. |
| `ConditionPaiement.delai_jours` | Paramètres > Référentiels : seul le libellé est lu. |
| `ConditionPaiement.fin_de_mois` | Paramètres > Référentiels : seul le libellé est lu. |
| `ConditionPaiement.escompte_pct` | Paramètres > Référentiels : seul le libellé est lu. |
| `Realisation.lien_suivi` | Paramètres > Réalisations : enregistré et journalisé, jamais lu. |
| `StatutConfig.actif` | Paramètres > Statuts : ni les écrans chantier ni SAV ne lisent la visibilité. |
| `StatutConfig.libelle[bon_commande]` | Paramètres > Statuts : aucun écran n’applique ce domaine. |
| `StatutConfig.ordre[bon_commande]` | Paramètres > Statuts : aucun écran n’applique ce domaine. |
| `StatutConfig.actif[bon_commande]` | Paramètres > Statuts : aucun écran n’applique ce domaine. |
| `ApprovalPolicy.action_type` | requires_approval n’a aucun appelant ; ni route ni écran. |
| `ApprovalPolicy.seuil` | requires_approval n’a aucun appelant ; ni route ni écran. |
| `ApprovalPolicy.approver_tier` | requires_approval n’a aucun appelant ; ni route ni écran. |
| `ApprovalPolicy.enabled` | requires_approval n’a aucun appelant ; ni route ni écran. |
| `ApprovalPolicy.note` | requires_approval n’a aucun appelant ; ni route ni écran. |
| `PlanCommission.paliers` | Plans de commission : taux_effectif n’a aucun appelant. |
| `ParametresGammes.nom_essentielle` | Gammes et marques : tout libellé inconnu retombe déjà sur l’Essentielle. |
| `ParametresPos.*` | aucune référence hors modèle et migrations : ni écran ni lecteur. |
| `BoutiquePos.*` | aucune référence hors modèle et migrations : ni écran ni lecteur. |
| `CompanyProfile.numero_declaration_cndp` | Saisi et enregistré, aucun code de production ne le lit. |
| `CompanyProfile.double_optin_actif` | Saisi et enregistré, aucun code de production ne le lit. |
| `CompanyProfile.pression_marketing_max_par_contact` | Saisi et enregistré, aucun code de production ne le lit. |
| `CompanyProfile.pression_marketing_periode_jours` | Saisi et enregistré, aucun code de production ne le lit. |
| `CompanyProfile.sunset_fenetre_jours` | Saisi et enregistré, aucun code de production ne le lit. |
| `CompanyProfile.seuil_approbation_envoi_masse` | Saisi et enregistré, aucun code de production ne le lit. |
| `CompanyProfile.timezone_affichage` | Saisi et enregistré, aucun code de production ne le lit. |
| `EmailTemplate.notification` | Modèle listé dans Paramètres › E-mails, aucun envoi ne prend cette clé. |
| `WorkingHoursConfig.hours_per_day` | Mémorisé : aucun calcul de date ne le lit. |
| `NotificationPreference.whatsapp` | Aucun message ne part : _dispatch_whatsapp rend toujours False. |
| `KpiAlerte.nom` | Libellé de l'écran seulement : la notification nomme l'indicateur. |
| `CompanyProfile.comptabilite_auto_ecritures` | Aucun lecteur hors modèle et test des montants ; absent des écrans. |
| `CompanyProfile.mode_garde_habilitation` | Aucun lecteur hors modèle et libellé du journal ; absent des écrans. |
| `CompanyProfile.stock_colisage_actif` | Chargé par useStockFlags mais aucun écran ne le consomme ; visible dans Paramètres, Stock. |
| `CompanyProfile.stock_scan_actif` | Chargé par useStockFlags mais aucun écran ne le consomme ; visible dans Paramètres, Stock. |
| `CompanyProfile.ocr_serie_provider` | Fournisseur sans implémentation : toute valeur donne le même résultat ; visible dans Sécurité terrain. |
| `CompanyProfile.transcription_provider` | Fournisseur sans implémentation : toute valeur donne le même résultat ; visible dans Sécurité terrain. |
| `CompanyProfile.photo_qa_provider` | Ne change qu’un drapeau d’une route que le frontend n’appelle jamais ; visible dans Sécurité terrain. |
| `AchatsParametres.tolerance_quantite_pct` | Aucun lecteur en production ; visible sur la page des paramètres achats. |
| `AchatsParametres.rapprochement_3voies_auto` | Aucun lecteur hors modèle ; absent des écrans. |
| `AchatsParametres.plafond_notes_frais_actif` | Son sélecteur n’est appelé que par un test. |
| `ParametresNegoce.van_sales_active` | Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans. |
| `ParametresNegoce.seuil_alerte_rfa_pct` | Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans. |
| `ParametresNegoce.heures_tournee_defaut` | Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans. |
| `ParametresNegoce.seuil_alerte_marge_pct` | Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans. |
| `ParametresNegoce.cout_rupture_jour_mad` | Aucun lecteur, l’API refuse la saisie (400) ; absent des écrans. |
| `KitProduit.is_archived` | Lu seulement par exploser_kit_par_id, sans appelant en production ; absent des écrans. |
| `CompanyProfile.nif_cif` | Jamais relu hors saisie/export ; tax_id_validators ne valide que la valeur reçue ; aucun écran. |
| `CompanyProfile.adresse_provincia` | Aucun lecteur de production ; aucun écran. |
| `CompanyProfile.adresse_comunidad_autonoma` | Aucun lecteur de production ; aucun écran. |
| `CompanyProfile.adresse_rue` | Seul lecteur : parametres.selectors.adresse_affichage, que personne n'appelle ; aucun écran. |
| `CompanyProfile.adresse_code_postal` | Seul lecteur : parametres.selectors.adresse_affichage, que personne n'appelle ; aucun écran. |
| `CompanyProfile.adresse_ville` | Seul lecteur : parametres.selectors.adresse_affichage, que personne n'appelle ; aucun écran. |
| `CompanyProfile.adresse_pays` | Seul lecteur : parametres.selectors.adresse_affichage, que personne n'appelle ; aucun écran. |
| `CompanyProfile.step_up_actions` | apps.identity.stepup.require_recent_mfa n'est posée sur aucune route ; aucun écran. |
| `CompanyProfile.langue_interface_verrouillee` | Les deux sélecteurs qui la lisent (parametres.selectors) ne sont appelés par personne. |
| `Company.benchmarking_opt_in` | Aucune agrégation n'existe, la console plateforme l'affiche seulement ; visible dans Paramètres > Confidentialité. |
| `ModuleToggle.rtl_pret` | core.rtl.module_rtl_pret et modules_rtl_prets ne sont appelés par personne. |
| `BrandedTemplate.sujet` | Lu seulement par l'aperçu du modèle, aucun envoi ne l'utilise. |
| `FieldPermissionRule.role_id` | FieldPermissionMixin n'est posé sur aucun sérialiseur de production ; aucun écran. |
| `FieldPermissionRule.field_name` | FieldPermissionMixin n'est posé sur aucun sérialiseur de production ; aucun écran. |
| `FieldPermissionRule.acces` | FieldPermissionMixin n'est posé sur aucun sérialiseur de production ; aucun écran. |
| `SlaCreditPolicy.valide` | Seulement le libellé du barème (__str__) : un barème non validé calcule les mêmes crédits. |
| `AdminOpsSettings.seuil_alerte_sieges_pct` | Aucun lecteur ; visible et modifiable dans les réglages adminops (AdminSettingsPage). |
| `UxParametres.duree_hover_peek_ms` | Aucun composant ne le lit ; visible dans /parametres/ux. |
| `UxParametres.duree_undo_toast_s` | Aucun composant ne le lit ; visible dans /parametres/ux. |
| `RegistreTraitement.actif` | Recopié dans l'export CSV du registre seulement ; visible dans Paramètres > Confidentialité. |
| `RegistreTraitement.donnees_sensibles` | Seul lecteur : core.selectors.traitements_haut_risque, que personne n'appelle. |

### Prouvés

| réglage | test |
|---|---|
| `CompanyProfile.payment_terms` | `apps.ventes.tests.test_preview_v3_conditions_publiques.PreviewV3ConditionsPubliquesTests.test_conditions_reprennent_les_pourcentages_de_la_societe` |
| `CompanyProfile.quote_validity_days` | `apps.crm.tests_cad59_validite_message_pdf.LaMemeRegleTests.test_le_repli_suit_le_reglage_societe` |
| `CompanyProfile.agricole_pump_hours` | `apps.parametres.tests_effets_devis.PompageTests.test_heures_de_pompage_et_salissure` |
| `CompanyProfile.agricole_part_debit_forage_pct` | `apps.ventes.tests.test_agr124_devis_auto_agricole.DevisAutoAgricoleTests.test_besoin_incouvrable_sous_le_plafond_du_forage_409` |
| `CompanyProfile.agricole_marge_cable_descente_m` | `apps.parametres.tests_effets_devis.PompageTests.test_marge_du_cable_de_descente` |
| `CompanyProfile.agricole_salissure_supp_pct` | `apps.parametres.tests_effets_devis.PompageTests.test_heures_de_pompage_et_salissure` |
| `CompanyProfile.reperes_energie_agricole` | `apps.parametres.tests_effets_devis.ReglagesLusTests.test_reperes_energie` |
| `CompanyProfile.delai_visite_technique` | `apps.ventes.tests.test_adev30_envoye_ne_suit_pas_catalogue.BaremeGeleEnvoiTests.test_portee_delais_changent_aussi_le_devis_envoye` |
| `CompanyProfile.delai_installation` | `apps.ventes.tests.test_adev30_envoye_ne_suit_pas_catalogue.BaremeGeleEnvoiTests.test_portee_delais_changent_aussi_le_devis_envoye` |
| `CompanyProfile.doc_prefixes` | `apps.ventes.tests.test_settings.TestDevisSettings.test_edited_prefix_changes_reference` |
| `CompanyProfile.doc_numbering` | `apps.parametres.tests_effets_devis.ReglagesLusTests.test_numerotation` |
| `CompanyProfile.tva_standard` | `apps.ventes.tests.test_apar49_tva_defaut_societe.TvaDefautSocieteTests.test_portes_sans_devise_ni_tva_prennent_la_societe` |
| `CompanyProfile.tva_panneaux` | `apps.ventes.tests.test_dc4_tva_panneaux.TestDC4TvaPanneaux.test_panneau_fallback_uses_company_tva_panneaux` |
| `CompanyProfile.onee_tarif_kwh` | `apps.monitoring.tests_apdf_tarif.TarifPortailTests.test_tarif_societe` |
| `CompanyProfile.productible_kwh_kwc` | `apps.ventes.tests.test_dc2_company_tariff.TestDC2CompanyTariff.test_company_productible_changes_built_quote_roi` |
| `CompanyProfile.prix_cible_kwc_defaut` | `frontend/src/pages/ventes/DevisGeneratorReglagesEdition.test.jsx::prix cible d'un devis neuf : %s, le réglage société` |
| `CompanyProfile.remise_max_pct` | `apps.ventes.tests.test_settings.LecturesMoteurSansCreationTests.test_anomalies_d_emission_seuil_de_remise` |
| `CompanyProfile.discount_approval_threshold` | `apps.ventes.tests.test_discount_guard.TestDiscountGuard.test_over_threshold_blocks_responsable` |
| `CompanyProfile.seuil_regime_declaration_kwc` | `apps.parametres.tests_effets_devis.ReglagesLusTests.test_seuils_de_regime` |
| `CompanyProfile.seuil_regime_anre_kwc` | `apps.parametres.tests_effets_devis.ReglagesLusTests.test_seuils_de_regime` |
| `CompanyProfile.recette_pompage_ecart_max_pct` | `apps.installations.tests_agr609_comparaison_recette.ComparaisonRecetteTests.test_seuil_10_sans_commentaire_400_avec_commentaire_200` |
| `CompanyProfile.forfaits_ci` | `apps.parametres.tests_effets_devis.ForfaitsTests.test_forfait_pose_sur_la_ligne` |
| `CompanyProfile.recette_ecart_pmax_pct` | `apps.installations.tests_ciq626_recette_ci.RecetteCITest.test_seuil_cinq_ecart_moins_six_defaut` |
| `CompanyProfile.recette_pr_seuil_interne` | `apps.ventes.tests.test_ciq654_seuils_recette_ventes.SeuilPrTests.test_seuil_societe_08_refuse` |
| `CompanyProfile.recette_isolement_min_mohm` | `apps.installations.tests_ciq625_resultat_derive.ResultatDeriveTests.test_isolement_juge_contre_le_seuil_societe` |
| `CompanyProfile.delai_intervention_suivi_heures` | `apps.sav.tests_ciq640_contrat_om.ContratOmCiTest.test_delai_societe_48h_repris` |
| `CompanyProfile.delai_reception_definitive_mois` | `apps.installations.tests_ciq629_reception.ReceptionDefinitiveTests.test_delai_douze_mois_date_prevue` |
| `CompanyProfile.entretien_minimum_mad_kwc_an` | `apps.parametres.tests_effets_devis.ReglagesLusTests.test_entretien_minimum` |
| `CompanyProfile.facteur_co2_reseau_g_kwh` | `apps.parametres.tests_effets_devis.ReglagesLusTests.test_facteur_co2_du_devis` |
| `CompanyProfile.facteur_co2_reseau_source` | `apps.parametres.tests_effets_devis.ReglagesLusTests.test_facteur_co2_du_devis` |
| `CompanyProfile.facteur_co2_reseau_date` | `apps.parametres.tests_effets_devis.ReglagesLusTests.test_facteur_co2_du_devis` |
| `CompanyProfile.garantie_production_autorisee` | `apps.monitoring.test_ciq644_sla_sans_defaut.SlaSansDefautTest.test_reglage_vrai_penalite_actuelle` |
| `CompanyProfile.bande_prix_kwc_ci` | `apps.ventes.tests.test_ciq118_etude_ci_preview.ContratTests.test_bande_prix_kwc_posee_hors_bande_alerte_interne` |
| `CompanyProfile.variante_pct` | `apps.ventes.tests.test_qg9_variante_pct.VariantePctScalingTests.test_configured_pct_drives_scales` |
| `CompanyProfile.devise_defaut` | `apps.ventes.tests.test_apar49_tva_defaut_societe.TvaDefautSocieteTests.test_portes_sans_devise_ni_tva_prennent_la_societe` |
| `CompanyProfile.devis_auto_depuis_tunnel` | `apps.ventes.tests.test_auto_pipeline.CreerDevisAutomatiqueDepuisLeadTest.test_reglage_coupe_la_creation` |
| `TariffSettings.surplus_injecte_compense` | `apps.ventes.tests.test_pv72_full_chain.TestPV72FullChain.test_surplus_compensation_toggle_wires_through_to_net_metering` |
| `TariffSettings.tou_heures` | `apps.parametres.tests_effets_tarifs_documents.EtudeBancableReglagesTests.test_grille_horaire` |
| `TariffSettings.tou_source` | `apps.parametres.tests_effets_tarifs_documents.EtudeBancableReglagesTests.test_grille_horaire` |
| `TariffSettings.tou_date_source` | `apps.parametres.tests_effets_tarifs_documents.EtudeBancableReglagesTests.test_grille_horaire` |
| `TariffSettings.indexation_source` | `apps.parametres.tests_effets_tarifs_documents.EtudeBancableReglagesTests.test_indexation` |
| `TariffSettings.tou_tarifs` | `apps.parametres.tests_effets_tarifs_documents.EtudeBancableReglagesTests.test_grille_horaire` |
| `TariffSettings.indexation_tarif_pct_an` | `apps.parametres.tests_effets_tarifs_documents.EtudeBancableReglagesTests.test_indexation` |
| `TariffSettings.selective_threshold_kwh` | `apps.parametres.tests_effets_tarifs_documents.EtudeBancableReglagesTests.test_seuil_selectif` |
| `TariffSettings.azimut_defaut_deg` | `apps.parametres.tests_effets_tarifs_documents.PvgisTests.test_azimut_envoye_a_pvgis` |
| `TariffSettings.pvgis_actif` | `apps.parametres.tests_effets_tarifs_documents.PvgisTests.test_pvgis_coupe_aucun_appel` |
| `TariffSettings.inclinaison_defaut_deg` | `apps.ventes.tests.test_pv73_pvgis_cache.InclinaisonParDefautDuDevisTests.test_defaut_societe_suit_le_plan_du_devis` |
| `TariffSettings.productible_manuel_kwh_kwc` | `apps.parametres.tests_tariff.PvgisFallbackTest.test_manual_fallback_respects_edited_value` |
| `TariffSettings.residential_tiers` | `apps.calepinage.tests.test_acal_consommation_proposee.ProposerTest.test_lead_factures_bareme_societe` |
| `TariffSettings.redevance_compteur_mad_mois` | `apps.parametres.tests_effets_tarifs_documents.BaremeReglagesTests.test_redevance` |
| `TariffSettings.force_motrice_prix_kwh_ttc` | `apps.parametres.tests_effets_tarifs_documents.BaremeReglagesTests.test_force_motrice` |
| `TariffSettings.charges_pompage_solaire` | `apps.ventes.tests.test_agr206_economie_pompage_branchee.PorteeReglagesPompageTests.test_portee_charges_changent_aussi_le_devis_envoye` |
| `TariffSettings.regle_fda_pompage` | `apps.ventes.tests.test_agr206_economie_pompage_branchee.PorteeReglagesPompageTests.test_portee_aide_fda_change_aussi_le_devis_envoye` |
| `TariffSettings.mention_credit_bail_autorisee` | `apps.ventes.tests.test_ciq210_branchement.PorteeReglagesCiTests.test_portee_credit_bail_change_aussi_le_devis_envoye` |
| `TariffSettings.sensibilites_ci` | `apps.parametres.tests_effets_tarifs_documents.SensibilitesTests.test_scenarios_saisis_servis` |
| `DocumentTemplates.validite_badge_p1` | `apps.ventes.tests.test_quote_engine_documents.TestDocLiteralTemplates.test_editing_templates_changes_rendered_html` |
| `DocumentTemplates.cgv_titre` | `apps.ventes.tests.test_quote_engine_documents.TestDocLiteralTemplates.test_editing_templates_changes_rendered_html` |
| `DocumentTemplates.cgv_bullets` | `apps.ventes.tests.test_quote_engine_documents.TestDocLiteralTemplates.test_editing_templates_changes_rendered_html` |
| `DocumentTemplates.garantie_titre` | `apps.ventes.tests.test_quote_engine_documents.TestDocLiteralTemplates.test_editing_templates_changes_rendered_html` |
| `DocumentTemplates.bpa_titre` | `apps.ventes.tests.test_quote_engine_documents.TestDocLiteralTemplates.test_editing_templates_changes_rendered_html` |
| `DocumentTemplates.acceptance_stamp` | `apps.ventes.tests.test_quote_engine_documents.TestDocLiteralTemplates.test_acceptance_stamp_label_is_editable` |
| `DocumentTemplates.bpa_mention` | `apps.ventes.tests.test_ciq311_conditions_ci.ConditionsCi.test_textes_bpa_edites_imprimes` |
| `DocumentTemplates.garantie_detail` | `apps.parametres.tests_effets_tarifs_documents.TextesDocumentsTests.test_detail_des_garanties` |
| `DocumentTemplates.validite_onepage` | `apps.parametres.tests_effets_tarifs_documents.TextesDocumentsTests.test_validite_du_format_une_page` |
| `DocumentTemplates.cgv_par_mode` | `apps.ventes.tests.test_ciq218_cgv_ci.GelVarianteTest.test_industriel_gele_sa_variante_puis_moteur_la_sert` |
| `UniteMesure.actif` | `apps.parametres.tests_effets_tarifs_documents.UniteActiveTests.test_unite_desactivee_disparait_du_libelle` |
| `Realisation.actif` | `apps.parametres.tests_realisations.SelecteurTests.test_une_realisation_inactive_est_ignoree` |
| `Realisation.segment` | `apps.parametres.tests_realisations.SegmentPreuveTests.test_c_lead_residentiel_jamais_l_agricole_meme_dans_sa_ville` |
| `Realisation.puissance_kwc` | `apps.parametres.tests_realisations.SelecteurTests.test_le_repli_prefere_la_puissance_la_plus_proche_du_devis` |
| `Realisation.mise_en_service` | `apps.parametres.tests_effets_tarifs_documents.RealisationRecenteTests.test_la_plus_recente_meme_saisie_en_premier` |
| `Realisation.url_page` | `apps.crm.tests_j4_preuve.AvecRealisationTests.test_le_mois_la_ville_et_le_lien_sont_remplis` |
| `Realisation.lien_video` | `apps.crm.tests_j4_preuve.AvecRealisationTests.test_avec_video_le_lien_est_propose_a_cote_du_texte` |
| `StatutConfig.libelle` | `frontend/src/features/parametres/useStatutConfig.test.jsx::chantiers : « Clôturé » renommé « Livré » dans Paramètres › Statuts s'affiche` |
| `StatutConfig.libelle[sav]` | `frontend/src/features/parametres/useStatutConfig.test.jsx::tickets SAV : « Résolu » renommé « Clos » s'affiche (liste + filtre)` |
| `StatutConfig.ordre` | `frontend/src/features/parametres/useStatutConfig.test.jsx::ordre : le tri par statut suit l'ordre réglé (chantier et SAV)` |
| `TranslationOverride.locale` | `frontend/src/i18n/overrides.test.jsx::n’applique la surcharge qu’à la locale visée` |
| `TranslationOverride.key` | `frontend/src/i18n/overrides.test.jsx::charge les surcharges au montage (fetch réussi)` |
| `TranslationOverride.value` | `frontend/src/i18n/overrides.test.jsx::charge les surcharges au montage (fetch réussi)` |
| `ParametresGammes.deux_gammes` | `apps.ventes.tests.test_gammes_marques.MarquePrefereeGagneTests.test_les_deux_gammes_ont_chacune_leur_propre_marque` |
| `ParametresGammes.nom_premium` | `apps.ventes.tests.test_gammes_marques.RenommageLibelleTests.test_renommer_premium_en_luxe_ne_deplace_pas_les_cles_json` |
| `ParametresGammes.marques` | `apps.ventes.tests.test_gammes_marques.MarquePrefereeGagneTests.test_la_marque_preferee_gagne_meme_moins_chere_pas_premiere` |
| `ParametresGammes.ordre_lignes` | `apps.ventes.tests.test_composition_source_unique.LesReglesMigreesViventCoteServeur.test_pvord_l_ordre_par_defaut_de_la_societe_est_applique` |
| `PlanCommission.taux_pct` | `apps.reporting.tests_insights.TestCommissions.test_dedicated_plan_overrides_company_mode` |
| `PlanCommission.owner` | `apps.reporting.tests_insights.TestCommissions.test_dedicated_plan_overrides_company_mode` |
| `PlanCommission.montant_par_kwc` | `apps.reporting.tests_insights.TestCommissions.test_plan_par_kwc_base` |
| `PlanCommission.base` | `apps.reporting.tests_insights.TestCommissions.test_plan_par_kwc_base` |
| `PlanCommission.actif` | `apps.reporting.tests_insights.TestCommissions.test_inactive_plan_ignored_falls_back_to_mode` |
| `CompanyProfile.responsable_defaut_leads` | `apps.parametres.tests_effets_suivi.ProfilTests.test_responsable_par_defaut` |
| `CompanyProfile.responsable_leads_pro` | `apps.crm.tests_ciq416_routage_pro.RoutagePro.test_commercial_avec_reglage_va_au_responsable_pro` |
| `CompanyProfile.round_robin_leads_actif` | `apps.crm.tests_xsal11_round_robin.RoundRobinOnBalancedTests.test_deux_leads_successifs_vont_a_deux_commerciaux_differents` |
| `CompanyProfile.round_robin_plafond_leads_ouverts` | `apps.crm.tests_xsal11_round_robin.RoundRobinOnBalancedTests.test_tous_satures_sans_fallback_none` |
| `CompanyProfile.salles_vente_actif` | `apps.crm.tests_acrm_salles_vente_parquees.SallesVenteParqueesTests.test_allume_inchange` |
| `CompanyProfile.apporteurs_actif` | `apps.crm.tests_acrm_apporteurs_parques.ApporteursParquesTests.test_allume_inchange` |
| `CompanyProfile.lead_sla_hours` | `apps.crm.tests_fg_features.TestL5F278SlaBreachResume.test_seuil_desactive` |
| `CompanyProfile.message_heure_debut` | `apps.crm.tests_mry8_fenetres_appel.FenetreDuJourTests.test_les_heures_du_profil_priment_sur_les_defauts` |
| `CompanyProfile.appel_heure_debut` | `apps.crm.tests_mry8_fenetres_appel.FenetreDuJourTests.test_les_heures_du_profil_priment_sur_les_defauts` |
| `CompanyProfile.appel_heure_fin` | `apps.crm.tests_mry8_fenetres_appel.FenetreDuJourTests.test_fenetre_au_fuseau_de_la_societe` |
| `CompanyProfile.vendredi_pause_debut` | `apps.parametres.tests_effets_suivi.ProfilTests.test_debut_de_la_pause_du_vendredi` |
| `CompanyProfile.vendredi_pause_fin` | `apps.crm.tests_mry8_fenetres_appel.PlanCompletParJourTests.test_le_deuxieme_appel_saute_le_creux_de_l_apres_midi` |
| `CompanyProfile.ramadan_debut` | `apps.crm.tests_mry8_fenetres_appel.RamadanPacingTests.test_vrai_pendant_la_periode_saisie` |
| `CompanyProfile.ramadan_fin` | `apps.crm.tests_mry8_fenetres_appel.RamadanPacingTests.test_vrai_pendant_la_periode_saisie` |
| `CompanyProfile.ramadan_appel_debut` | `apps.crm.tests_cad38_ramadan_09_15.FenetreRendueTests.test_une_societe_qui_a_edite_sa_fenetre_la_garde` |
| `CompanyProfile.ramadan_appel_fin` | `apps.crm.tests_cad38_ramadan_09_15.FenetreRendueTests.test_une_societe_qui_a_edite_sa_fenetre_la_garde` |
| `CompanyProfile.premier_contact_objectif_min` | `apps.crm.tests_cad31_escalade_toutes_sources.LesDeuxPaliersTests.test_lobjectif_a_zero_desactive_toujours_la_surveillance` |
| `CompanyProfile.premier_contact_alerte_min` | `apps.crm.tests_cad31_escalade_toutes_sources.LesDeuxPaliersTests.test_un_palier_dalerte_plus_haut_retarde_lescalade` |
| `CompanyProfile.premier_contact_escalade_min` | `apps.crm.tests_cad31_escalade_toutes_sources.LesDeuxPaliersTests.test_le_superieur_nest_prevenu_quau_SECOND_palier` |
| `CompanyProfile.seuil_mql` | `apps.crm.tests_xmkt21_mql.MqlThresholdCrossingTests.test_crossing_threshold_assigns_and_notifies_once` |
| `CompanyProfile.lead_sla_deassign_hours` | `apps.crm.tests_ylead14_sla_recycling.RecyclerLeadsCommandTests.test_deassign_after_second_threshold` |
| `CompanyProfile.referral_enabled` | `apps.crm.tests_crx38_lien_parrainage.LesCasOuRienNePart.test_reglage_parrainage_eteint_aucun_lien` |
| `CompanyProfile.referral_reward` | `apps.crm.tests_parrainage.TestParrainage.test_create_prefills_reward_from_settings` |
| `CompanyProfile.commission_mode` | `apps.reporting.tests_insights.TestCommissions.test_pct_devis_per_commercial` |
| `CompanyProfile.commission_valeur` | `apps.reporting.tests_insights.TestCommissions.test_pct_devis_per_commercial` |
| `CompanyProfile.rappel_pre_echeance_jours` | `apps.parametres.tests_rappel_avant_echeance.RappelAvantEcheanceTests.test_zero_coupe_le_rappel_et_cinq_le_remet` |
| `CompanyProfile.envois_client_coupes` | `apps.ventes.tests.test_qjr134_acceptation_atomique.LaConfirmationVaAuxDeuxParties.test_confirmation_coupee_par_la_societe` |
| `CompanyProfile.lien_avis_google` | `apps.crm.tests_cad71_avis_google.MessagePourEtapeAvisGoogleTests.test_avec_lien_google_cest_ce_lien_qui_est_rendu` |
| `CompanyProfile.fuseau_horaire` | `apps.parametres.tests_apar53_fuseau_unique.FuseauUniqueTests.test_reglage_localisation_change_l_affichage` |
| `CadenceRelanceEtape.delai_jours` | `apps.parametres.tests_effets_suivi.CadenceTests.test_les_dates_suivent_le_gabarit` |
| `CadenceRelanceEtape.delai_minutes` | `apps.parametres.tests_effets_suivi.CadenceTests.test_les_dates_suivent_le_gabarit` |
| `CadenceRelanceEtape.heure_cible` | `apps.parametres.tests_effets_suivi.CadenceTests.test_les_dates_suivent_le_gabarit` |
| `CadenceRelanceEtape.samedi_ok` | `apps.parametres.tests_effets_suivi.CadenceTests.test_le_week_end_suit_les_deux_cases` |
| `CadenceRelanceEtape.dimanche_ok` | `apps.parametres.tests_effets_suivi.CadenceTests.test_le_week_end_suit_les_deux_cases` |
| `CadenceRelanceEtape.canal` | `apps.parametres.tests_effets_suivi.CadenceTests.test_l_etape_posee_recopie_le_gabarit` |
| `CadenceRelanceEtape.libelle` | `apps.parametres.tests_effets_suivi.CadenceTests.test_l_etape_posee_recopie_le_gabarit` |
| `CadenceRelanceEtape.template_cle` | `apps.parametres.tests_effets_suivi.CadenceTests.test_l_etape_posee_recopie_le_gabarit` |
| `CadenceRelanceEtape.ordre` | `apps.parametres.tests_effets_suivi.CadenceTests.test_ordre_et_actif_choisissent_le_premier_barreau` |
| `CadenceRelanceEtape.actif` | `apps.parametres.tests_effets_suivi.CadenceTests.test_ordre_et_actif_choisissent_le_premier_barreau` |
| `FollowupLevel.ordre` | `apps.parametres.tests_effets_suivi.NiveauImpayeTests.test_ordre_choisit_le_niveau_suivant` |
| `FollowupLevel.delai_jours` | `apps.parametres.tests_effets_suivi.NiveauImpayeTests.test_delai_date_la_premiere_relance` |
| `FollowupLevel.nom` | `apps.parametres.tests_effets_suivi.NiveauImpayeTests.test_nom_et_message_partent_dans_l_email` |
| `FollowupLevel.message` | `apps.parametres.tests_effets_suivi.NiveauImpayeTests.test_nom_et_message_partent_dans_l_email` |
| `FollowupLevel.canal` | `apps.ventes.tests.test_xfac8_canal_relance.XFAC8CanalRelanceTests.test_whatsapp_canal_does_not_send_email` |
| `FollowupLevel.taux_interet_annuel` | `apps.ventes.tests.test_xfac6_penalites_relance.XFAC6PenalitesRelanceTests.test_calcul_penalite_exact_at_j30` |
| `FollowupLevel.frais_fixes` | `apps.ventes.tests.test_xfac6_penalites_relance.XFAC6PenalitesRelanceTests.test_calcul_penalite_exact_at_j30` |
| `MessageTemplate.devis_unique` | `apps.parametres.tests_effets_suivi.MessagesTests.test_factures_devis_et_associe` |
| `MessageTemplate.devis_multi_entete` | `apps.parametres.tests_effets_suivi.MessagesTests.test_factures_devis_et_associe` |
| `MessageTemplate.devis_multi_ligne` | `apps.parametres.tests_effets_suivi.MessagesTests.test_factures_devis_et_associe` |
| `MessageTemplate.facture` | `apps.parametres.tests_effets_suivi.MessagesTests.test_factures_devis_et_associe` |
| `MessageTemplate.relance` | `apps.parametres.tests_effets_suivi.MessagesTests.test_factures_devis_et_associe` |
| `MessageTemplate.relance_devis` | `apps.parametres.tests_effets_suivi.MessagesTests.test_factures_devis_et_associe` |
| `MessageTemplate.ticket_recu` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_tickets` |
| `MessageTemplate.ticket_planifie` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_tickets` |
| `MessageTemplate.ticket_resolu` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_tickets` |
| `MessageTemplate.livraison_en_transit` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_livraisons` |
| `MessageTemplate.livraison_livree` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_livraisons` |
| `MessageTemplate.rappel_rdv` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_rappel_de_rendez_vous` |
| `MessageTemplate.identite` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_ouverture` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.repondeur` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_relance` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_dernier` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.valeur_j1` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.vocal_j3` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_dimanche` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.je_classe_j7` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.cloture_j14` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.reveil_a2` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.rappel_plus_tard` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.stop_contact` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.j1_pdf` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_suivi_j2` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.j4_preuve` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.j6_garanties` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_suivi_j7` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.j9_validite` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_suivi_j11` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.j13_dernier` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.j14_pause` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.dimanche_famille` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.annonce_appel_reda` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.offre_reda` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.reveil_a1` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.reveil_a3` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.reveil_b` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.avis_google` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.parrainage` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.visite_proposition` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.visite_confirmation` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.debrief_visite` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.visite_releve_point_eau` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.dossier_8221` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.dossier_fda` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.identite_reference` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.identite_telephone` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.identite_whatsapp_entrant` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.identite_ancien_dossier` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.deuxieme_affaire` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.relance_email_j10` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.resume_associe` | `apps.parametres.tests_effets_suivi.MessagesTests.test_factures_devis_et_associe` |
| `MessageTemplate.attente_accord_accuse` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.reactivation_k3` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.reactivation_k6_p1` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.reactivation_k6_p2` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.relance_pieces` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_ouverture_reference` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_ouverture_telephone` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_ouverture_whatsapp_entrant` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_ouverture_ancien_dossier` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_ouverture_deuxieme_affaire` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_validite` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_dernier_suivi` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_reveil_devis` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_reveil_sans_devis` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.message_creneau` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_rappel_convenu` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_planifier_visite` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.passation` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.appel_apres_reponse` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.corps_fr` | `apps.parametres.tests_effets_suivi.MessagesTests.test_chaque_cle_assignable_a_une_touche` |
| `MessageTemplate.corps_darija` | `apps.parametres.tests_effets_suivi.MessagesTests.test_la_darija_saisie_remplace_le_francais` |
| `MessageTemplate.corps_ar` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_les_versions_arabe_et_anglaise` |
| `MessageTemplate.corps_en` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_les_versions_arabe_et_anglaise` |
| `EmailTemplate.sujet_ar` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_les_versions_arabe_et_anglaise` |
| `EmailTemplate.corps_ar` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_les_versions_arabe_et_anglaise` |
| `EmailTemplate.sujet_en` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_les_versions_arabe_et_anglaise` |
| `EmailTemplate.corps_en` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_les_versions_arabe_et_anglaise` |
| `EmailTemplate.devis` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_documents_relance_et_avant_echeance` |
| `EmailTemplate.facture` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_documents_relance_et_avant_echeance` |
| `EmailTemplate.relance` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_documents_relance_et_avant_echeance` |
| `EmailTemplate.pre_echeance` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_documents_relance_et_avant_echeance` |
| `EmailTemplate.envoi_devis` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_envoi_du_devis_depuis_la_fiche` |
| `EmailTemplate.ticket_recu` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_tickets` |
| `EmailTemplate.ticket_planifie` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_tickets` |
| `EmailTemplate.ticket_resolu` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_tickets` |
| `EmailTemplate.livraison_en_transit` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_livraisons` |
| `EmailTemplate.livraison_livree` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_livraisons` |
| `EmailTemplate.rappel_rdv` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_rappel_de_rendez_vous` |
| `EmailTemplate.sujet` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_tickets` |
| `EmailTemplate.corps` | `apps.parametres.tests_effets_suivi.EnvoisClientTests.test_tickets` |
| `AutomationRule.enabled` | `apps.automation.tests.RuleMatchingTests.test_disabled_rule_never_runs` |
| `AutomationRule.trigger_type` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_declencheur_action_et_ordre` |
| `AutomationRule.action_type` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_declencheur_action_et_ordre` |
| `AutomationRule.ordre` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_declencheur_action_et_ordre` |
| `AutomationRule.trigger_config` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_conditions_du_declencheur` |
| `AutomationRule.action_config` | `apps.automation.tests.SetFieldActionTests.test_set_field_updates_record` |
| `AutomationRule.requires_approval` | `apps.automation.tests.ApprovalGatingTests.test_action_requiring_approval_defers_and_creates_pending` |
| `AutomationRule.approval_threshold` | `apps.automation.tests.ApprovalGatingTests.test_threshold_below_runs_immediately` |
| `AutomationRule.trigger_config.stage` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_conditions_du_declencheur` |
| `AutomationRule.trigger_config.statut` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_conditions_du_declencheur` |
| `AutomationRule.trigger_config.model` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_conditions_du_declencheur` |
| `AutomationRule.trigger_config.field` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_conditions_du_declencheur` |
| `AutomationRule.trigger_config.value` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_conditions_du_declencheur` |
| `AutomationRule.trigger_config.conditions` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_conditions_du_declencheur` |
| `AutomationRule.trigger_config.object_code` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_conditions_du_declencheur` |
| `AutomationRule.trigger_config.champ` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_echeance_de_champ` |
| `AutomationRule.trigger_config.offset_jours` | `apps.parametres.tests_effets_suivi.DeclencheursTests.test_echeance_de_champ` |
| `NotificationPreference.event_type` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_preference_par_canal_et_par_evenement` |
| `NotificationPreference.in_app` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_preference_par_canal_et_par_evenement` |
| `NotificationPreference.email` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_preference_par_canal_et_par_evenement` |
| `NotificationPreference.push` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_preference_par_canal_et_par_evenement` |
| `NotificationRoutingRule.event_type` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_regle_de_routage` |
| `NotificationRoutingRule.target_role` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_regle_de_routage` |
| `NotificationRoutingRule.target_user` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_regle_de_routage` |
| `NotificationRoutingRule.enabled` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_regle_de_routage` |
| `WorkingHoursConfig.working_days` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_jours_ouvres_de_la_societe` |
| `ApprovalReminderConfig.relance_days` | `apps.notifications.tests_yevnt9_approval_reminders.AutomationApprovalReminderTests.test_configurable_thresholds` |
| `ApprovalReminderConfig.escalade_days` | `apps.parametres.tests_effets_suivi.NotificationsTests.test_seuil_d_escalade_des_approbations` |
| `KpiAlerte.kpi` | `apps.parametres.tests_effets_suivi.AlerteKpiTests.test_indicateur_operateur_et_seuil` |
| `KpiAlerte.operateur` | `apps.parametres.tests_effets_suivi.AlerteKpiTests.test_indicateur_operateur_et_seuil` |
| `KpiAlerte.seuil` | `apps.parametres.tests_effets_suivi.AlerteKpiTests.test_indicateur_operateur_et_seuil` |
| `KpiAlerte.destinataire_role` | `apps.parametres.tests_effets_suivi.AlerteKpiTests.test_destinataires` |
| `KpiAlerte.destinataires_utilisateurs` | `apps.parametres.tests_effets_suivi.AlerteKpiTests.test_destinataires` |
| `KpiAlerte.metric_definition` | `apps.parametres.tests_effets_suivi.AlerteKpiTests.test_metrique_choisie` |
| `KpiAlerte.source` | `apps.parametres.tests_effets_suivi.AlerteKpiTests.test_metrique_choisie` |
| `KpiAlerte.mode_detection` | `apps.reporting.tests_ntdata41_variation_anomalie.VariationAnomalieTests.test_chute_de_mrr_superieure_a_20_pct_declenche` |
| `KpiAlerte.actif` | `apps.reporting.tests_kpi_alertes.TestKpiAlerteEvaluationDedup.test_inactive_alerte_not_evaluated_by_batch` |
| `CompanyProfile.escompte_pct_defaut` | `apps.parametres.tests_effets_operations.ProfilEffetsTests.test_escompte_par_defaut_repris_sur_la_facture` |
| `CompanyProfile.escompte_jours_defaut` | `apps.parametres.tests_effets_operations.ProfilEffetsTests.test_escompte_par_defaut_repris_sur_la_facture` |
| `CompanyProfile.credit_hold_retard_jours` | `apps.parametres.tests_effets_operations.ProfilEffetsTests.test_retard_tolere_avant_blocage_credit` |
| `CompanyProfile.overage_seuil_pct` | `apps.parametres.tests_effets_operations.ProfilEffetsTests.test_seuil_de_depassement_materiel` |
| `CompanyProfile.tolerance_ecart_reglement` | `apps.ventes.tests.test_xfac13_abandon_creance.XFAC13AbandonCreanceTests.test_auto_writeoff_under_tolerance_on_payment` |
| `CompanyProfile.revue_factures_active` | `apps.ventes.tests.test_xfac18_revue_facture.XFAC18RevueFactureTests.test_flag_on_commercial_cannot_emit_own_facture` |
| `CompanyProfile.factures_immuables` | `apps.ventes.tests.test_zfac1_remettre_brouillon.TestRemettreBrouillon.test_remettre_brouillon_immutabilite_active_refuse` |
| `CompanyProfile.credit_hold_actif` | `apps.ventes.tests.test_facturer_complet.FacturerVenteEndpointVNT31.test_override_credit_passe_le_blocage_credit` |
| `CompanyProfile.arrondi_caisse` | `apps.ventes.tests.test_zfac11_arrondi_caisse.ArrondiCaisseEncaissementTests.test_cash_payment_rounds_and_traces_ecart` |
| `CompanyProfile.dgi_export_actif` | `apps.ventes.tests.test_dgi.TestToggleOffInvisible.test_endpoints_work_when_on` |
| `CompanyProfile.dgi_transmission_actif` | `apps.ventes.tests.test_xfac29_dgi_transmission.TestMockProviderTransmission.test_mock_transmission_succeeds_via_service` |
| `CompanyProfile.dgi_transmission_provider` | `apps.ventes.tests.test_xfac29_dgi_transmission.TestMockProviderTransmission.test_mock_transmission_succeeds_via_service` |
| `CompanyProfile.taux_horaire_sav` | `apps.ventes.tests.test_settings.LecturesMoteurSansCreationTests.test_main_d_oeuvre_du_ticket_sav` |
| `CompanyProfile.exiger_acompte_avant_planification` | `apps.installations.tests_acht_machine_etats.MachineEtatsChantierTests.test_acht1500_saut_arrete_par_l_acompte_rien_ecrit` |
| `CompanyProfile.methode_reservation_stock` | `apps.installations.tests_zstk11_methode_reservation_stock.TestMethodeReservationManuelle.test_creation_chantier_ne_seme_pas_automatiquement` |
| `CompanyProfile.jours_alerte_peremption` | `apps.stock.test_zstk2_expiration_alerts_task.TestFenetreConfigurable.test_fenetre_elargie_inclut_un_lot` |
| `CompanyProfile.reserver_stock_bc` | `apps.facturation.tests.test_afac_bc_machine_etats.BcMachineEtatsTests.test_toggle_on_reservation` |
| `CompanyProfile.stock_lots_series_actif` | `frontend/src/pages/stock/PilotageStock.test.jsx::masque la colonne Lot du registre quand la société l'a désactivée` |
| `CompanyProfile.signature_client_obligatoire` | `apps.installations.tests_ez7_signature_obligatoire.TestSignatureObligatoire.test_reglage_on_sans_signature_bloque` |
| `CompanyProfile.securite_obligatoire_avant_demarrage` | `apps.installations.tests_field_sync.CheckinStatutSurSiteTests.test_refus_de_garde_garde_l_arrivee` |
| `CompanyProfile.default_installer` | `apps.installations.tests.TestDefaultInstaller.test_default_installer_used_when_configured` |
| `CompanyProfile.heure_depart_depot` | `apps.installations.tests_journee_terrain.JourneeTerrainTests.test_demain_chantier_et_a_charger` |
| `AchatsParametres.bloquer_paiement_conformite_expiree` | `apps.stock.test_xpur1_conformite_fournisseur.TestPaiementGate.test_gate_on_blocks_payment_when_expired` |
| `AchatsParametres.ras_tva_actif` | `apps.stock.test_wir26_achats_parametres_ecran.TestRasTvaBoutEnBoutViaEcran.test_toggle_via_api_applique_la_retenue_au_paiement_suivant` |
| `AchatsParametres.tolerance_prix_pct` | `apps.stock.test_ntp2p9_tolerance_categorie.TestDefautSocieteSansOverride.test_sans_ligne_categorie_retombe_sur_defaut_societe` |
| `AchatsParametres.seuil_deviation_prix_pct` | `apps.stock.test_xpur13_prix_bcf.TestCheckPrixLigneBcfDeviation.test_ecart_au_dessus_du_seuil_leve_warning` |
| `AchatsParametres.einvoicing_entrant_actif` | `apps.stock.test_xpur26_einvoicing_entrant.TestDepuisUblEndpoint.test_endpoint_cree_brouillon_quand_flag_actif` |
| `AchatsParametres.bloquer_stock_perime` | `apps.stock.test_xstk6_lot_entrepot.TestGardePerime.test_sortie_lot_perime_autorisee_si_flag_off` |
| `AchatsParametres.stock_negatif_autorise` | `apps.stock.test_xstk8_stock_negatif.TestGuardHelper.test_resultat_negatif_autorise_si_flag_actif` |
| `AchatsParametres.relance_bcf_actif` | `apps.stock.test_wir26_achats_parametres_ecran.TestAchatsParametresApi.test_relance_bcf_activee_par_l_ecran_propose_une_relance` |
| `AchatsParametres.budget_departement_actif` | `apps.stock.test_ntp2p4_budget_departement.BudgetActifTests.test_soumission_hors_budget_refusee_400` |
| `AchatsParametres.onboarding_fournisseur_obligatoire` | `apps.stock.test_ntp2p7_onboarding_fournisseur.OnboardingObligatoireTests.test_sans_dossier_le_bcf_est_refuse` |
| `AchatsParametres.heure_coupure_vagues` | `apps.stock.test_ntwms12_liberation_vagues.TestLiberationAutoHeure.test_creee_apres_la_coupure_attend_le_lendemain` |
| `AchatsParametres.seuil_approbation_transfert` | `apps.stock.test_gestes_camionnette.ChargerTests.test_le_seuil_d_approbation_refuse_encore` |
| `AchatsParametres.purge_brouillon_jours` | `apps.stock.test_ntp2p35_purge_brouillon_jours.PurgeBrouillonJoursTests.test_une_valeur_configuree_est_respectee` |
| `AchatsParametres.sod_stricte` | `apps.installations.tests_fg312_approbation_bcf.TestApprobation.test_sod_createur_ne_peut_approuver_son_bcf` |
| `AchatsParametres.tolerance_prix_absolu_mad` | `apps.parametres.tests_effets_operations.StockEffetsTests.test_tolerance_absolue_du_rapprochement` |
| `ParametresNegoce.consignation_activee` | `apps.stock.test_ntdst30_parametres_negoce.Ntdst31ActivationModulaireTests.test_consignation_desactivee_renvoie_403_meme_a_un_admin` |
| `ParametresNegoce.atp_horizon_jours` | `apps.parametres.tests_effets_operations.StockEffetsTests.test_horizon_de_disponibilite` |
| `RegleCodeBarres.priorite` | `apps.stock.test_zstk12_nomenclature_code_barres.TestPrioriteRegles.test_regle_priorite_plus_basse_gagne` |
| `RegleCodeBarres.motif` | `apps.stock.test_zstk12_nomenclature_code_barres.TestPrioriteRegles.test_regle_priorite_plus_basse_gagne` |
| `RegleCodeBarres.encode` | `apps.stock.test_zstk12_nomenclature_code_barres.TestPrioriteRegles.test_regle_priorite_plus_basse_gagne` |
| `RegleCodeBarres.est_regex` | `apps.parametres.tests_effets_operations.StockEffetsTests.test_regle_code_barres_en_expression_reguliere` |
| `KitProduit.composants` | `apps.parametres.tests_effets_operations.StockEffetsTests.test_composition_du_kit` |
| `RegleApprobationAchat.priorite` | `apps.installations.tests_ntp2p2_approbation_achat.ArbitrageRegleApprobationAchatTests.test_regle_la_plus_prioritaire_gagne` |
| `RegleApprobationAchat.chantier` | `apps.installations.tests_ntp2p2_approbation_achat.ArbitrageRegleApprobationAchatTests.test_regle_ciblee_chantier_bat_la_generique` |
| `RegleApprobationAchat.actif` | `apps.installations.tests_ntp2p2_approbation_achat.ArbitrageRegleApprobationAchatTests.test_regle_inactive_ignoree` |
| `RegleApprobationAchat.nombre_approbateurs` | `apps.installations.tests_ntp2p2_approbation_achat.ApprobationAchatSequentielleTests.test_les_deux_etapes_validees_approuvent_la_demande` |
| `RegleApprobationAchat.niveau_approbation` | `apps.installations.tests_ntp2p2_approbation_achat.ApprobationAchatSequentielleTests.test_palier_et_approbateurs_distincts` |
| `RegleApprobationAchat.montant_min` | `apps.installations.tests_ntp2p2_approbation_achat.ApprobationAchatSequentielleTests.test_demande_sous_le_seuil_nest_pas_soumise_a_approbation` |
| `RegleApprobationAchat.autorise_depassement_budget` | `apps.stock.test_ntp2p4_budget_departement.BudgetActifTests.test_derogation_par_regle_approbation_laisse_passer` |
| `RegleApprobationAchat.montant_max` | `apps.parametres.tests_effets_operations.ApprobationAchatEffetsTests.test_montant_maximum` |
| `RegleApprobationAchat.programme` | `apps.parametres.tests_effets_operations.ApprobationAchatEffetsTests.test_programme_cible` |
| `EtapeApprobationAchat.niveau_approbation` | `apps.installations.tests_ntp2p2_approbation_achat.ApprobationAchatSequentielleTests.test_palier_et_approbateurs_distincts` |
| `ChecklistTemplate.type_installation` | `apps.installations.tests.TestChecklistTemplates.test_template_auto_selected_by_type` |
| `ChecklistTemplate.niveau_tension` | `apps.installations.tests_ciq611_template_ci.TemplateCITest.test_template_par_niveau_choisi_en_premier` |
| `ChecklistTemplate.actif` | `apps.installations.tests.TestChecklistTemplates.test_inactive_typed_template_falls_back_to_default` |
| `ChecklistTemplate.ordre` | `apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_ordre_des_modeles` |
| `ChecklistEtapeModele.photo_obligatoire` | `apps.installations.tests_cht23_gates_configurables.TestGatePhotosMinimumConfigurable.test_checklist_photo_obligatoire_manquante_bloque_avant_le_comptage` |
| `ChecklistEtapeModele.cle` | `apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele` |
| `ChecklistEtapeModele.libelle` | `apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele` |
| `ChecklistEtapeModele.ordre` | `apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele` |
| `ChecklistEtapeModele.capture_serie` | `apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele` |
| `ChecklistEtapeModele.actif` | `apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele` |
| `ChecklistEtapeModele.template` | `apps.parametres.tests_effets_operations.ChecklistEffetsTests.test_etapes_copiees_du_modele` |
| `StageModele.bloquant` | `apps.installations.tests_ch2_gates.GateApiTests.test_avancer_etape_bloque_puis_passe` |
| `StageModele.exige_tests` | `apps.installations.tests_ch2_gates.GateApiTests.test_avancer_etape_bloque_puis_passe` |
| `StageModele.statut_legacy` | `apps.installations.tests_ch2_gates.GateApiTests.test_avancer_etape_bloque_puis_passe` |
| `StageModele.checklist_pct_min` | `apps.installations.tests_cht23_gates_configurables.TestGateChecklistPourcentageConfigurable.test_pct_80_passe_a_4_sur_5` |
| `StageModele.exige_checklist` | `apps.installations.tests_cht23_gates_configurables.TestGateChecklistPourcentageConfigurable.test_defaut_100_bloque_a_4_sur_5` |
| `StageModele.photos_min` | `apps.installations.tests_cht23_gates_configurables.TestGatePhotosMinimumConfigurable.test_photos_min_3_bloque_a_2_photos` |
| `StageModele.exige_photos` | `apps.installations.tests_cht23_gates_configurables.TestGatePhotosMinimumConfigurable.test_checklist_photo_obligatoire_manquante_bloque_avant_le_comptage` |
| `StageModele.exige_dossier` | `apps.installations.tests_ch2_gates.GateBlockingServiceTests.test_gate_dossier_bloque_puis_autorise` |
| `StageModele.exige_hse` | `apps.installations.tests_ciq623_hse.HseMinimalTest.test_societe_amorcee_etape_exige_hse` |
| `StageModele.actif` | `apps.installations.tests_ch1_stages.SeedStagesTests.test_stages_actifs_filtre_les_inactives` |
| `StageModele.exige_pack` | `apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_exigence_pack_de_remise` |
| `StageModele.exige_series` | `apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_exigence_numeros_de_serie` |
| `StageModele.exige_materiel` | `apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_exigence_materiel` |
| `StageModele.cle` | `apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_cle_libelle_et_ordre_de_l_etape` |
| `StageModele.libelle` | `apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_cle_libelle_et_ordre_de_l_etape` |
| `StageModele.ordre` | `apps.parametres.tests_effets_operations.EtapesChantierEffetsTests.test_cle_libelle_et_ordre_de_l_etape` |
| `SafetyChecklistSlot.niveau_tension` | `apps.installations.tests_ciq624_consignes_ci.ConsignesCITest.test_consigne_mt_seulement_sur_chantier_mt` |
| `SafetyChecklistSlot.actif` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_consignes_de_securite_copiees` |
| `SafetyChecklistSlot.cle` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_consignes_de_securite_copiees` |
| `SafetyChecklistSlot.libelle` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_consignes_de_securite_copiees` |
| `SafetyChecklistSlot.ordre` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_consignes_de_securite_copiees` |
| `ShotListSlot.obligatoire` | `apps.installations.tests_aud324_n1_dispatch.DispatchN1Tests.test_pas_de_carte_photos_sans_creneau_obligatoire` |
| `ShotListSlot.cle` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos` |
| `ShotListSlot.libelle` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos` |
| `ShotListSlot.phase` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos` |
| `ShotListSlot.ordre` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos` |
| `ShotListSlot.actif` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_liste_des_photos` |
| `FicheInterventionTemplate.type_intervention` | `apps.installations.tests_zfsm1_fiche_template.TestFicheReleveMaterialisation.test_fiche_endpoint_none_without_matching_template` |
| `FicheInterventionTemplate.actif` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_gabarit_de_fiche_actif` |
| `TypeInterventionPlan.libelle_contexte` | `apps.installations.tests_agr605_checklist_pompage.PlanInterventionsPompageTests.test_creer_interventions_standard_agricole` |
| `TypeInterventionPlan.type_intervention_cle` | `apps.installations.tests_agr605_checklist_pompage.PlanInterventionsPompageTests.test_creer_interventions_standard_agricole` |
| `TypeInterventionPlan.type_installation` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_plan_d_interventions_par_type_et_ordre` |
| `TypeInterventionPlan.ordre` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_plan_d_interventions_par_type_et_ordre` |
| `KitOutillage.actif` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_kit_outillage_preselectionne` |
| `KitOutillage.type_intervention` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_kit_outillage_preselectionne` |
| `KitOutillage.ordre` | `apps.parametres.tests_effets_operations.TerrainEffetsTests.test_kit_outillage_preselectionne` |
| `SavSlaSettings.sla_resolution_days` | `apps.sav.tests_fg81_fg90.TestSavSlaSettings.test_sla_due_at_computed_at_ticket_creation` |
| `SavSlaSettings.sla_par_priorite` | `apps.sav.tests_fg81_fg90.TestSavSlaSettings.test_days_for_uses_par_priorite` |
| `SavSlaSettings.sla_jours_ouvres` | `apps.sav.tests_xsav5.XSAV5WorkingDaysSlaTest.test_on_saute_le_weekend` |
| `SavSlaSettings.sla_heures_ouvrees_actif` | `apps.sav.tests_ntsrv11.NTSRV11ReglagesTest.test_compute_sla_due_at_en_heures_ouvrees` |
| `SavSlaSettings.sla_warning_days` | `apps.sav.tests_xsav6.XSAV6PreAlertEscalationTest.test_pre_alerte_j_moins_x_au_technicien` |
| `SavSlaSettings.escalade_activee` | `apps.sav.tests_xsav6.XSAV6PreAlertEscalationTest.test_escalade_au_tier_responsable_apres_violation` |
| `SavSlaSettings.sla_breach_enabled` | `apps.sav.tests_asav57_sla_interrupteur.SlaInterrupteurTests.test_echeance_sans_notification` |
| `SavSlaSettings.affectation_auto_sav` | `apps.sav.tests_xsav9.XSAV9AffectationAutoTest.test_on_affecte_le_technicien_le_moins_charge` |
| `SavSlaSettings.auto_cloture_jours` | `apps.sav.tests_xsav24.XSAV24AutoClotureTest.test_sous_le_delai_pas_de_cloture` |
| `SavSlaSettings.recidive_fenetre_jours` | `apps.sav.tests_xfsm15.XFSM15RecidiveTest.test_fenetre_configurable_a_zero_desactive` |
| `SavSlaSettings.notifications_client_sav` | `apps.sav.tests_xsav4.XSAV4NotificationsClientTest.test_off_par_defaut_aucune_notification` |
| `SavSlaSettings.horaires_ouvres` | `apps.parametres.tests_effets_operations.SavEffetsTests.test_heures_ouvrees` |
| `SavSlaSettings.sla_response_days` | `apps.parametres.tests_effets_operations.SavEffetsTests.test_delai_de_premiere_reponse` |
| `SavSlaSettings.generation_auto_visites` | `apps.parametres.tests_effets_operations.SavEffetsTests.test_generation_automatique_des_visites` |
| `SavSlaSettings.visites_avance_jours` | `apps.parametres.tests_effets_operations.SavEffetsTests.test_generation_automatique_des_visites` |
| `SavSlaSettings.suivre_tous_tickets_sav` | `apps.parametres.tests_effets_operations.SavEffetsTests.test_suiveurs_de_tous_les_tickets` |
| `SavSlaSettings.worksheets_maintenance_actifs` | `apps.parametres.tests_effets_operations.SavEffetsTests.test_feuilles_de_maintenance` |
| `SavSlaSettings.csat_detaille_actif` | `apps.parametres.tests_effets_operations.SavEffetsTests.test_enquete_de_satisfaction_detaillee` |
| `MonitoringSettings.auto_create_ticket` | `apps.monitoring.tests.TestUnderperformance.test_underperf_flag_without_auto_ticket` |
| `MonitoringSettings.underperf_threshold_pct` | `apps.parametres.tests_effets_operations.MonitoringEffetsTests.test_seuil_de_sous_performance` |
| `MonitoringConfig.provider` | `apps.monitoring.tests.TestSwappableProvider.test_sync_imports_then_idempotent` |
| `MonitoringConfig.expected_annual_kwh` | `apps.monitoring.test_ciq643_sans_attendu_invente.TestSansAttenduInvente.test_expected_recent_none_sans_reference` |
| `MonitoringConfig.enabled` | `apps.parametres.tests_effets_operations.MonitoringEffetsTests.test_connecteur_active_avec_identifiants` |
| `MonitoringConfig.credentials` | `apps.parametres.tests_effets_operations.MonitoringEffetsTests.test_connecteur_active_avec_identifiants` |
| `CompanyProfile.nom` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.adresse` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.email` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.telephone` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.siret` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.tva_intra` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.ice` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.identifiant_fiscal` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.rc` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.patente` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.cnss` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.rib` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.banque` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.capital_social` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.forme_juridique` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.instructions_paiement` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.conditions_generales` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.couleur_principale` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.logo_key` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.signature_key` | `apps.parametres.tests_effets_societe.IdentiteTests.test_identite_imprimee_sur_la_facture` |
| `CompanyProfile.site_web` | `apps.parametres.tests_effets_societe.IdentiteTests.test_site_web_sur_le_devis` |
| `CompanyProfile.password_min_length` | `authentication.tests_fg22_password_policy.FG22PolicyHelperTest.test_min_length_enforced` |
| `CompanyProfile.password_require_complexity` | `authentication.tests_fg22_password_policy.FG22PolicyHelperTest.test_complexity_enforced` |
| `CompanyProfile.lockout_max_attempts` | `authentication.tests_fg22_password_policy.FG22LockoutTest.test_lockout_after_n_failures` |
| `CompanyProfile.lockout_duration_minutes` | `apps.parametres.tests_effets_societe.SecuriteTests.test_duree_du_verrou` |
| `CompanyProfile.password_expiry_days` | `apps.parametres.tests_effets_societe.SecuriteTests.test_expiration_du_mot_de_passe` |
| `CompanyProfile.session_absolute_hours` | `authentication.tests_ntsec10_session_policy.SessionPolicyTests.test_absolute_expiry_blocks_and_revokes` |
| `CompanyProfile.session_idle_minutes` | `authentication.tests_ntsec10_session_policy.SessionPolicyTests.test_idle_expiry_blocks_and_revokes` |
| `CompanyProfile.max_concurrent_sessions` | `authentication.tests_ntsec10_session_policy.SessionPolicyTests.test_concurrent_limit_evicts_oldest` |
| `CompanyProfile.allow_device_trust` | `apps.identity.tests.test_trusted_device.TrustedDeviceLoginSkipTests.test_trusted_device_skips_mfa` |
| `CompanyProfile.login_banner_text` | `apps.identity.tests.test_login_banner.LoginBannerTests.test_get_returns_configured_banner` |
| `CompanyProfile.audit_retention_days` | `apps.parametres.tests_fg26_retention.FG26RetentionTest.test_purge_removes_only_beyond_window` |
| `CompanyProfile.dormant_days` | `authentication.tests_ntsec25_dormant.DormantAccountsTests.test_command_deactivates_and_revokes` |
| `CompanyProfile.devise_tenant` | `frontend/src/pages/Dashboard.kpi.test.jsx::société XOF -> totaux en XOF` |
| `CompanyProfile.langue_repli` | `apps.parametres.tests_nti18n34_langue_repli.ResolveLangueSortieAvecLangueRepliTests.test_company_langue_repli_en_used_when_no_client` |
| `CompanyProfile.rto_annonce_heures` | `core.tests.test_ntobs5_mes_sauvegardes.ResumeSauvegardesTest.test_reads_rto_from_company_profile` |
| `CompanyProfile.plan` | `apps.parametres.tests_ntadm7_feature_flags.HasFeatureTests.test_plan_starter_restreint_aux_modules_inclus` |
| `CompanyProfile.nb_sieges_max` | `apps.adminops.tests.test_ntadm8_sieges.LicenceStatutEndpointTests.test_quota_atteint` |
| `CompanyProfile.essai_expire_le` | `authentication.tests.test_ntdmo20_trial_banner.TrialBannerNTDMO20Test.test_past_date_flags_expired` |
| `ModuleToggle.actif` | `core.tests.test_disabled_module_enforcement.MiddlewareEnforcementTests.test_disabled_module_returns_404` |
| `BrandedTemplate.corps` | `core.tests.test_email_signature.ResolveEmailSignatureTests.test_branded_template_overrides_fallback` |
| `BrandedTemplate.actif` | `core.tests.test_email_signature.ResolveEmailSignatureTests.test_inactive_template_ignored` |
| `ScheduledExport.actif` | `core.tests.test_ntdata26_exports_planifies.ExportsDusTests.test_extrait_inactif_jamais_du` |
| `ScheduledExport.cron` | `core.tests.test_ntdata26_exports_planifies.CronDuTests.test_jour_de_semaine_respecte` |
| `ScheduledExport.mode` | `core.tests.test_ntdata30_export_incremental.ExportIncrementalTests.test_second_passage_extrait_seulement_le_delta` |
| `ScheduledExport.champ_curseur` | `core.tests.test_ntdata30_export_incremental.ExportIncrementalTests.test_second_passage_extrait_seulement_le_delta` |
| `ScheduledExport.titre` | `apps.parametres.tests_effets_societe.ExportPlanifieTests.test_contenu_et_destination` |
| `ScheduledExport.dataset` | `apps.parametres.tests_effets_societe.ExportPlanifieTests.test_contenu_et_destination` |
| `ScheduledExport.spec` | `apps.parametres.tests_effets_societe.ExportPlanifieTests.test_contenu_et_destination` |
| `ScheduledExport.format` | `apps.parametres.tests_effets_societe.ExportPlanifieTests.test_contenu_et_destination` |
| `ScheduledExport.destination` | `apps.parametres.tests_effets_societe.ExportPlanifieTests.test_contenu_et_destination` |
| `SlaCreditPolicy.paliers` | `apps.parametres.tests_effets_societe.FiabiliteTests.test_paliers_de_la_societe` |
| `AdminOpsSettings.sandbox_autorise` | `apps.adminops.tests.test_adminops.SandboxTests.test_sandbox_non_autorise` |
| `AdminOpsSettings.sandbox_duree_defaut_jours` | `apps.parametres.tests_effets_societe.AdminOpsTests.test_duree_du_bac_a_sable` |
| `AdminOpsSettings.sandbox_grace_purge_jours` | `apps.parametres.tests_effets_societe.AdminOpsTests.test_delai_de_grace_avant_purge` |
| `AdminOpsSettings.retention_evenements_usage_jours` | `apps.parametres.tests_effets_societe.AdminOpsTests.test_retention_des_evenements` |
| `CustomFieldDef.actif` | `apps.parametres.tests_effets_societe.ChampPersonnaliseTests.test_actif_obligatoire_module` |
| `CustomFieldDef.obligatoire` | `apps.parametres.tests_effets_societe.ChampPersonnaliseTests.test_actif_obligatoire_module` |
| `CustomFieldDef.module` | `apps.parametres.tests_effets_societe.ChampPersonnaliseTests.test_actif_obligatoire_module` |
| `CustomFieldDef.type` | `apps.customfields.tests.test_definitions.TestCustomDataValidation.test_choice_validation` |
| `CustomFieldDef.options` | `apps.customfields.tests.test_definitions.TestCustomDataValidation.test_choice_validation` |
| `CustomFieldDef.visible_liste` | `apps.customfields.tests.test_ntext2_vue_liste.TestVueListeSchema.test_hidden_field_excluded_from_columns` |
| `CustomFieldDef.ordre` | `apps.customfields.tests.test_ntext3_vue_formulaire.TestVueFormulaireSchema.test_fields_ordered_with_metadata` |
| `CustomFieldDef.relation_module` | `apps.customfields.tests.test_ntext3_vue_formulaire.TestVueFormulaireSchema.test_relation_field_exposes_module_cible` |
| `CustomFieldDef.conditions` | `apps.customfields.tests.test_ntext3_vue_formulaire.TestRequisSiServerReEnforcedOnCustomRecord.test_unsatisfied_requis_si_blocks_creation` |
| `CustomFieldDef.ia_prompt` | `apps.customfields.tests.test_xplt17_champ_ia.TestGenerateIAValueWithProvider.test_generates_with_configured_provider` |
| `CustomFieldDef.verrouille` | `apps.customfields.tests.test_ntext38_verrou.VerrouChampTests.test_supprimer_un_champ_verrouille_renvoie_403_francais` |
| `CustomFieldDef.formule` | `apps.customfields.tests.test_ntext1_champ_formule.EvaluerChampFormuleTests.test_total_ht_calcule_sans_ecrire_en_base` |
| `CustomFieldDef.rollup_config` | `apps.customfields.tests.test_ntext28_champ_rollup.EvaluerChampRollupTests.test_agregat_count` |
| `UxParametres.permettre_vues_partagees_equipe` | `apps.uxviews.tests.UxParametresApiTests.test_partage_desactive_refuse_une_nouvelle_vue_equipe` |
| `UxParametres.roles_autorises_definir_defaut` | `apps.uxviews.tests.UxParametresApiTests.test_roles_autorises_restreint_qui_pose_le_defaut` |
| `UxParametres.max_vues_par_utilisateur` | `apps.uxviews.tests.NTUX28LimitesAntiAbusTests.test_51e_vue_personnelle_est_refusee` |
| `UxParametres.max_favoris_par_utilisateur` | `apps.uxviews.tests.NTUX28LimitesAntiAbusTests.test_favori_de_trop_est_refuse` |
| `ReliabilitySettings.notifier_maintenance_email` | `core.tests.test_ntobs21_reliability_settings.ReliabilitySettingsMaintenanceTests.test_desactiver_coupe_seulement_cette_societe` |
| `ReliabilitySettings.notifier_incident_region` | `core.tests.test_ntobs21_reliability_settings.ReliabilitySettingsMaintenanceTests.test_region_suivie_ecarte_une_autre_region` |
| `ReliabilitySettings.notifier_quota_email` | `apps.parametres.tests_effets_societe.FiabiliteTests.test_alerte_de_quota_coupee` |
| `ReliabilitySettings.afficher_badge_sla_dashboard` | `frontend/src/features/reporting/SlaBadgeCard.test.jsx::NTOBS21 — masque si la societe a coupe le badge` |
| `MaintenanceWindow.debute_le` | `core.tests.test_ntobs9_maintenance_window.FenetresActivesEndpointTest.test_window_beyond_72h_is_not_active` |
| `MaintenanceWindow.termine_le` | `apps.parametres.tests_effets_societe.FiabiliteTests.test_fenetre_terminee_disparait` |
| `MaintenanceWindow.region` | `core.tests.test_ntobs21_reliability_settings.ReliabilitySettingsMaintenanceTests.test_region_suivie_ecarte_une_autre_region` |
| `MaintenanceWindow.impact` | `frontend/src/ui/MaintenanceBanner.test.jsx::affiche la description et l'impact saisis, sans impact si « aucun »` |
| `MaintenanceWindow.description` | `frontend/src/ui/MaintenanceBanner.test.jsx::affiche la description et l'impact saisis, sans impact si « aucun »` |
| `MessageAccueil.destinataire` | `apps.parametres.tests_effets_societe.MessageAccueilTests.test_destinataire_date_et_corps` |
| `MessageAccueil.visible_a_partir_de` | `apps.parametres.tests_effets_societe.MessageAccueilTests.test_destinataire_date_et_corps` |
| `MessageAccueil.corps` | `apps.parametres.tests_effets_societe.MessageAccueilTests.test_destinataire_date_et_corps` |
