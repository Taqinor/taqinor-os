# Lane « deja-fait » — L5 CRM partie 1 (fiche du lead + liste des leads)

Relevé le 2026-12-27 sur origin/main 11dee73e6c. Lecture de documents, de git et de GitHub ; aucun code produit relu, aucun test lancé.

## 0. Inventaire des documents

| Document | Rôle |
|---|---|
| docs/plans/PLAN_AUDIT_LEAD.md | plan « audit lead » (unité J1a) : 485 cochées, 8 non cochées |
| docs/plans/PLAN_AUDIT_CRM.md | plan CRM (unité D1) : 23 lignes, une seule tâche (ACRM60, cochée 30/10) |
| docs/plans/PLAN_AUDIT_TRANSVERSE.md | tâches à plusieurs propriétaires : 555 cochées, 17 non cochées |
| docs/plans/PLAN_CRM_VENTES.md | parcage CPQ / marketing (NTCPQ*, NTMKT*) : rien sur la fiche ni la liste |
| docs/audits/2026-10-07-lead.md + vérifications 11-02 et 11-03 | registre C-ALEA |
| docs/audits/2026-10-08-crm.md | registre C-ACRM |
| docs/audits/decisions.yml, unites.yml, docs/ownership.yml | décisions, unités, propriétaires |

## (a) Tâches par groupe, et ouvertes qui touchent fiche / liste

Comptage des lignes `- [..] ID` sur docs/plans/*.md, docs/*PLAN*.md, docs/done_task.md (script scratchpad `open.py`).

| Groupe | Total | Cochées | Ouvertes |
|---|---|---|---|
| ACRM | 75 | 75 | 0 |
| ALEA | 67 | 65 | 2 (ALEA67, ALEA71) |
| APAR | 92 | 91 | 1 (APAR92, hors fiche/liste) |

Ouvertes touchant la fiche ou la liste (repérage par mots clés et chemins, pas exhaustif à 100 %) :

| Id (plan) | État | Sujet | Fichiers |
|---|---|---|---|
| ALEA67 (LEAD) | BLOCKED, code livré, preuve en réel due (ACAL1975) | « Prêt pour le devis automatique » dit tout ce que le moteur exige | crm/devis_auto.py, contract_samples/devis_auto_pret.json, tests_devis_auto.py |
| ALEA71 (LEAD) | BLOCKED, preuve en réel due (ACAL2029) | carte conception sur la fiche | features/crm/workspace/CarteConception.jsx (+test), LeadWorkspace.jsx, api/crmApi.js |
| ADNV41 (LEAD) | ouverte | le Directeur modifie un devis accepté / refusé / expiré depuis le lead | workspace/DevisTab.jsx, pages/crm/leads/LeadDevisPanel.jsx |
| AVIS343 (LEAD) | ouverte | photo iPhone hors ligne (visite, frontière) | — |
| AVIS4 (LEAD) | BLOCKED preuve en réel | sélecteur du calendrier des visites (frontière) | — |
| CADV116 (LEAD) | BLOCKED preuve en réel | raison de parcage en liste froide | — |
| CADV50, ACVI87 (LEAD) | ouvertes | recettes en réel cadence v4 / PA1 (frontière suivi) | — |
| ADNV4 (DEVIS) | ouverte | devis auto résidentiel : message sur la conso mensuelle | — |
| ADEV149/150/153/158/161, ACAL1242, AGEN11/12/13 | ouvertes | devis / générateur, effet indirect sur les onglets devis de la fiche | — |
| ATCH12, ATCH68 (TACHES) | ouvertes | liens tâche vers lead | — |
| ACAL2019/2024/2028 (CALEPINAGE) | ouvertes, session lot90 vivante | calepinage, effet marginal sur la fiche | — |
| CRXB2, CRXB3, CRXB6 (PLAN2) | GATED « lance CRXB » (D-CRX4) | découper models.py ; fin du `__all__` de LeadSerializer / ClientSerializer ; frontière crm vers ventes.models | crm/models*.py, serializers.py, views.py, selectors.py |
| CRXB7 (PLAN2) | GATED | registres colonnes / tris / filtres / actions en masse de la liste + réécriture de 63 tests qui lisent le source par regex | LeadsPage.jsx, views/ListView.jsx |
| CRXB8 (PLAN2) | GATED, après CRXB3 | regrouper les 28 `@action` de LeadViewSet | crm/views.py |
| CADM3, CIQ425 (GATED), CIQM24, CAL51 (GATED), QXG5, QC2 (GATED) | divers | intake photo / Google Solar / registre société | — |

CRXB2/3/7/8 recouvrent exactement la restructuration que ce L5 envisage : elles sont gated sur un mot du fondateur. À trancher avec lui avant d'écrire des doublons.

## (b) Décisions fondateur qui contraignent la fiche et la liste

decisions.yml :
- D-AGR-9 : le type du lead n'est jamais changé automatiquement (bandeau).
- D-ACI-5 : « prêt » = tout ce que le moteur exige.
- D-AGQ-1/6/10 : champs Pompage (jours d'irrigation, mode pompe) portés par le lead.
- D-AERR-2 : étape par touches 1-4 / ⌘K = toast nommé avec « Annuler » ; confirmation seulement vers Signé.
- D-ADRG-2 : supprimer un élément enfant du lead = droit CRM « Modifier ». D-ADRG-4 : export CSV suit le droit « Exporter ». D-ADRG-6 : règles d'équipe = droit d'écriture CRM.
- D-ADEV-5 : lead perdu dont le client signe = levée de Perdu vers Signé, avec ligne au chatter.
- D-ACVI-5 : jamais de rattachement silencieux à un lead archivé ou perdu. D-ACVI-6 : l'opposition suit la personne. D-ACVI-8 : RDV public via planifier_visite.
- D-AMSG-2 : STOP vaut pour toutes les fiches vivantes aux mêmes coordonnées. D-AMSG-4 : seul responsable/admin décoche « ne plus contacter », motif obligatoire.
- D-CHL5-61 : client opposé = « Appeler » reste, WhatsApp disparaît. D-CHL5-74 (commit abbda44c43) : confirmer avant de remplacer une visite à venir.
- D-ASUP-6 : archiver un lead signé refusé (409) tant que facture / BC / chantier avancé. D-ASUP-2 : compte avec traces = désactivé seulement.
- D-ACAL-48 (l'atelier lit la toiture déclarée sur le lead), 97 (un seul moteur stocke le résultat sur le lead), 153 (chaque « Devis auto » crée un nouveau brouillon), 287 (lead sans type de raccordement), 366 (option batterie non livrable jamais retenue seule).
- D-ATCH-11 (lead archivé lié à une tâche), D-AANA-VER-2 (prévision pondérée = table de probabilités serveur), D-ACVI-1 (commercial terrain par affectation).
- D-CADV-4 (parcage : trois champs, un seul point d'écriture parquer_lead), D-CADV-7 (file « À prendre »), D-CADV-12 (lead Froid parqué qui renvoie le formulaire Meta = rouvert chez son responsable).
- D-CRX1-4 (PLAN2) : Meta crée toujours, webhook Meta fail-closed, Odoo vers ERP en avance seulement, CRXB gated.

En-tête PLAN_AUDIT_CRM / mémoires :
- D-ACRM-1 (hors portée = traité comme absent), 3 (forecast/historique non bornés), 4 (Lead.relance_date dérivée, sans ligne de chatter), 5 (opposés exclus des audiences pub), 6 (retrait ou parcage derrière réglage de routes mortes : kpi-adherence/mes-stats, défis export, salles de vente, apporteurs).
- Sortie de « Signé » par l'utilisateur = désacceptation des devis, 409 si suite réelle (porte unique ventes.services.annuler_acceptation).
- Visite d'abord (12/12) : clé `visite_client`, `signature_ouverte`. Réponses brutes Meta gardées et affichées sur la fiche (`reponses_meta`).
- Aucune décision D-ALEA trouvée dans decisions.yml.

Règles d'écran (mémoire utilisateur `~/.claude/projects/C--dev-taqinor-os/memory/`, pas dans docs/claude-memory) :
- errors_point_at_field_rule : erreur sous le champ + bandeau qui le nomme ; normaliser plutôt que refuser ; une liste affichée ne se vide jamais sur un échec ; un geste ne relit pas toute la liste.
- ui_raccourcis_jamais_destructifs : aucune action qui masque / détruit / envoie sur une touche seule ; `scopeRef` + `dialogueParDessus`.
- no_hardcoded_person_names : aucun prénom en dur ; expéditeur = responsable du lead.

## (c) Déjà trouvé et corrigé — ne pas re-trouver

Liste dérivée des tâches cochées dont les fichiers touchent la fiche ou la liste ; corrections NON revérifiées dans le code.

Volume : AERR 18, QJR 18, ACHT 17, CAD 16, ACAL 13, ALEA 12, AGR 9, ADRG 7, CIQ 7, AGQ 6, CADV 5, EDC 5, VNT 5, ACVI 4, AVIS 4.

- Autosauvegarde et brouillon : ALEA18 (un 400 refusé n'est pas renvoyé en boucle), AERR108/155/166 (brouillon poussé au changement de lead, dialogue de sortie, « Abandonner » respecté).
- Liste périmée ou vidée : ALEA21, ALEA62, AERR100, APRF25 (pages de 200) ; 8efa365027 (liste vide sous StrictMode).
- Messages et dialogues : ALEA22 (plus de window.confirm), AERR103/104/105, AERR112 (404 seulement = introuvable), AERR113 (la confirmation nomme le lead), AERR117, AERR119, AERR120, AERR135, AERR156/176/186/189.
- Devis depuis la fiche : ALEA48-55, ALEA63, QJR534-657 (QJR590 nom/téléphone mis à jour sur le client, QJR635 constructeur unique d'URL WhatsApp), EDC, VNT.
- Droits : ADRG20/121/137/152 (fiche en lecture seule sans crm_modifier, réaffectation aussi en vue liste).
- Kanban / liste : ACVI68/73/74/93, CADV26/62/74/105/134.
- Sections de la fiche : CAD48/51/55/65/150/158/159/174, CIQ418-421/428/666, AGR415-535.
- Opposition : ACHT1969/2002/2026, d82209dfb8.
- Récents : a186ce0604, 215ab79896, 0db302d87e (« Prêt à deviser » / « Devis auto » suivent le refus conception).
- Audit ALEA : 36 constats (docs/audits/2026-10-07-lead.md, l.139-189) : écriture par rôle trop large, actions hors portée, tiers d'une autre société, GPS à 7 décimales, champs absents du chatter, atomicité, `?q` ignoré, listes tronquées à la première page, deux définitions de « en retard ».
- Audit ACRM (fiche/liste) : C-ACRM-001 à 005, 008, 013, 027, 029, 034, 035, 043 ; les 75 tâches ACRM sont cochées.

À garder en tête, pas forcément fermé :
- C-ALEA-032 à 036 : optionnels non promus en tâche (dont `?owner=abc` en 500, messages oracles, crm qui importe ventes.models, merge_clients sans appelant).
- Vérification 11-03 : C-ALEA-VER3-11 reproduit (un Froid réveillé repasse NEW mais garde ses champs parc_*). Je n'ai pas établi quelle tâche l'a fermé.

## (d) Qui possède quoi, et où écrire

`python scripts/check_ownership.py --owner-of <fichier>` :

| Fichier | Lignes (27/12) | Propriétaire |
|---|---|---|
| crm/models.py | 3053 | lead |
| crm/serializers.py | 1964 | lead |
| crm/views.py | — | crm |
| crm/selectors.py | façade | crm (ajout seul) |
| crm/devis_auto.py | — | lead |
| workspace/LeadWorkspace.jsx | 1199 | lead |
| workspace/IdentityRail.jsx | 1075 | lead (repli features/crm/**) |
| pages/crm/leads/LeadsPage.jsx | 1392 | lead |
| views/ListView.jsx | 1156 | lead |
| views/KanbanView.jsx | 562 | lead (repli pages/crm/**) |
| api/crmApi.js | — | lead |

- `lead` = J1a, plan docs/plans/PLAN_AUDIT_LEAD.md (STAGES.py, crmApi*, e2e leads*, styles/lead/**, repli apps/crm/**, features/crm/**, pages/crm/**).
- `crm` = D1, plan docs/plans/PLAN_AUDIT_CRM.md (selectors.py, services.py, views.py).
- Enclaves dans crm : calepinage (roof_*, views_visite.py, workspace/Photo*, trace*, sections/Trace*, tests toiture3d / conception) ; acquisition (webhooks.py, odoo_sync.py, leads_meta.py, pages WebsiteLeadPayloads) ; stock (stock_selectors.py) ; devis (devis_selectors.py, devis_views.py).
- Règles d'ajout : services.py et selectors.py = façades pures (réexports seulement) ; tasks.py une shared_task par fonctionnalité ; premier item CRM du menu = Leads ; index.css = imports seuls ; contract_samples/README une ligne.
- Nouvelles tâches de ce L5 : fichiers lead -> PLAN_AUDIT_LEAD ; selectors/services/views -> PLAN_AUDIT_CRM ; tâche à plusieurs propriétaires -> PLAN_AUDIT_TRANSVERSE, jamais jouée en parallèle des plans propriétaires.

Risques pour une restructuration à comportement figé :
- Fixtures golden/scission_crm* (AST de models.py, modèle Lead, sérialiseur, routes de LeadViewSet, GET leads) : tout découpage les touche.
- 63 tests à regex sur le source de la liste (chiffre tiré de CRXB7, non recompté) : un déplacement de code les casse.
- Gardes CI à respecter : import-linter, check_forme_code, check_test_placement, empreinte CODEMAP (non relues ici).

## (e) Travail en vol (risque de collision)

1. PR #1752 « Prise en main (L5) », branche claude/gallant-mendel-qn8nn0 — LE risque principal. Brouillon, mergeable, mis à jour le 27/12 01:12, 388 commits d'avance.
   - Touche environ 71 à 100 fichiers CRM : models.py, views.py, services.py, urls.py, golden scission_crm*, api/crmApi.js, stages.js, ContextRail, DevisTab, IdentityRail, LeadWorkspace, VisiteTab, SectionPipeline, SectionVisite, LeadDevisPanel, relances.
   - Ajoute la migration crm `0167_fiche_exemple` (main s'arrête à 0166) : toute migration crm de ce L5 entrerait en collision.
   - IdentityRail : drapeau `exemple` (masque doublons et calepinage, fige la réaffectation), `min` sur « Relance le », attributs data-aide.
   - `git merge-tree` avec origin/main : sans conflit à ce jour. Aucun claim posé sur crm.
2. PR #1768 docs/erp-essai-serveur : docs seulement d'après son titre (fichiers non listés), propre, non fusionnée.
3. PR #1764 dev-l5-chantiers-lot6 : aucun fichier crm/lead.
4. Branches non fusionnées vues : lot69/cloud-ville-figee-sur-main (crm/devis_selectors.py), lot69/cloud-taille-sur-main-2 (CarteConception.jsx) ; contenu peut-être déjà repris ailleurs, non vérifié. origin/lane/l5ch6-fiche et origin/lot48/preuves-lead-devis portent un nom proche, contenu non lu.
5. Les branches origin/claude/crm-* lues sont fusionnées (0 commit d'avance).
6. `scripts/plan_claims.py list` : claims vivants sur app:calepinage et PLAN_AUDIT_CALEPINAGE (lot90) ; core, roles, stock, publicapi ; aucun sur crm ni sur le plan lead.
7. Session L5 calepinage : partage l'ERP d'essai et seule à déployer.

## Non couvert

- Branches distantes non fusionnées : 60 des 231 plus récentes examinées.
- Tâches ouvertes repérées par mots clés et chemins : une tâche formulée autrement peut manquer.
- Section (c) : déduite des plans, pas revérifiée dans le code ni à l'écran.
- CODEMAP §3/§4 et gardes CI non relus (lane documentaire) ; unites.yml lu seulement pour J1a et D1.
