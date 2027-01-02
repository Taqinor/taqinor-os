# L5 Reporting — tri des tâches ouvertes (01/01/2027)

Lecture seule. Aucune case cochée, aucun plan modifié, **aucune suite de tests lancée** : « A » = un test nommé
existe et ses assertions ont été lues (ou, pour la délégation, le corps du test), pas qu'il est vert aujourd'hui.
Un A reste une proposition : la coche passe par la règle de `L5.md` §5.

## Méthode et commandes

Fichiers balayés : `docs/plans/*.md`, `docs/PLAN.md`, `docs/ERROR_PLAN.md`, `docs/FRONTEND_GAP_PLAN.md`
(plus `docs/PLAN2.md`, `docs/WEB_ERROR_PLAN.md`).

1. Chemins : `grep -cE "^\s*- \[ \].*(apps/reporting|pages/reporting|features/reporting|reportingApi|pages/Rapports|pages/Reporting)"`
   → `PLAN_AUDIT_DEVIS.md` 1, `PLAN_AUDIT_TRANSVERSE.md` 1, `PLAN_CRM_VENTES.md` 2, autres 0.
2. Mots : `grep -ciE "^\s*- \[ \].*(rapport|tableaux? de bord|dashboard|export|report[- ]?builder|classeur|alertes? KPI|envois? programm|reporting)"`
   → ANALYSE 1, CALEPINAGE 6, DEPLOY 1, DEVIS 2, DOCUMENTS 1, STOCK 1, TRANSVERSE 1, CRM_VENTES 4, TACHES 5, VEILLE 2,
   YANBOW_WEB 1, `PLAN.md` 7, `ERROR_PLAN.md` 0, `FRONTEND_GAP_PLAN.md` 0.
3. Noms propres au module : `grep -nE "^\s*- \[ \].*(reporting|Reporting|KpiAlert|SavedReport|ScheduledReport|ReportBuilder|Rapports|problemes/|insights|quote.to.cash|dashboard_view)"`
   → ADCG99, ADEV116, ADEV46, NTMKT46, NTMKT47, CAL51 (faux positif : « buildingInsights »).

Retenues : 5 tâches du module + 3 tâches copilote de `PLAN_AUDIT_ANALYSE.md` demandées (hors module Reporting).
Les autres résultats par mots (rapports de calepinage, rapport d'acceptation, « tableau de bord » Cloudflare ou
portail, exports WhatsApp/DXF/CSV d'autres modules, CPQ et marketing parqués) sont écartés sur leur titre et le
passage qui contient le mot, sans lecture de la ligne entière.

## Tableau

| id | plan propriétaire | lettre | clause par clause | pour la fermer | périmètre des fichiers |
|---|---|---|---|---|---|
| ADEV46 | `PLAN_AUDIT_TRANSVERSE.md` | **A** | (1) sélecteur `ventes/selectors.py::devis_signes_en_vigueur` : `reporting/tests_aana_devis_revises.py::TestDevisSignesEnVigueurVNT22` (V1 pendant la révision, V2 acceptée, refusée/expirée, dés-acceptée, chaîne). (2) `reporting/pipeline.py::_devis_signes` délègue : `::_en_vigueur` du même test. (3) commissions, vélocité, tableau de bord, classement comptent une fois : `ventes/tests/test_adev9_devis_en_jeu.py::SignesEnVigueurParcoursTests` (V1, révision, V2 acceptée, refusée, expirée). Fait sous l'étiquette VNT22 ; le fichier `test_adev46_signes_en_vigueur.py` nommé par la ligne n'existe pas. | Vérification de coche (tests verts) ; preuve en direct P6.4 citée par la ligne, non établie. | reporting (`pipeline.py`) + ventes (bureau) |
| ADEV116 | `PLAN_AUDIT_DEVIS.md` | **A** | « Acceptés » reste 1 après « Réviser », tuile kWc signés = V1, V2 acceptée → 1 (V2), `total`/`envoyes`/pipeline inchangés, taux accepté→facturé 100 % : `ventes/tests/test_adev9_devis_en_jeu.py::DevisEnJeuTests::test_v1_acceptee_revisee_compte_une_fois`. Code : `ventes/dashboard_view.py::dashboard_quote_to_cash` (`signes`), `ventes/reports.py::kpi_ventes`. Non testé à part : bornage par `periode` des acceptés et `accepted_with_pmt` (présents dans le code, hors du « fini quand »). | Vérification de coche ; preuve en direct (pile locale) non établie, écran `QuoteToCashPage.jsx`. | ventes (bureau) ; lecteur `pages/reporting/QuoteToCashPage.jsx` |
| NTMKT46 | `PLAN_CRM_VENTES.md` | **H** | Les 4 KPI marketing : absents de `reporting/models.py::KpiAlerte.Kpi`. `apps/marketing` ne contient que modèles et migrations (pas de `selectors.py`) ; ligne `[BLOCKED: module parqué]`. | Décision du fondateur : restaurer le marketing (`docs/parked-modules.md`). | reporting + marketing parqué |
| NTMKT47 | `PLAN_CRM_VENTES.md` | **H** | Widget `marketing_funnel` : aucune occurrence dans `apps/reporting`, `core`, `features/reporting`. Attend NTMKT46. | Même décision, puis NTMKT46. | core, marketing, `features/reporting` |
| ADCG99 | `PLAN_AUDIT_DEPLOY.md` | **I** | Poser `SENTRY_DSN` et `PROBLEMES_RESUME_TOKEN`, routine du matin : gestes en production. Côté serveur, 200 avec jeton / 403 sans et battement `erp:dernier_tri_problemes` : `reporting/tests_vitals.py` (tests sur `RESUME_URL`). Recette : `docs/problemes-prod.md`. Sonde `monitoring` et état de la production : non établis. | Geste de Reda puis lecture de `health/ready` et `core/status`. | hors dépôt |
| AIC88 (hors module Reporting) | `PLAN_AUDIT_ANALYSE.md` | **I** | Rejeu avec la vraie clé du fournisseur, sur la pile locale, par l'orchestrateur : rien de jouable ici. | Clé réelle + pile locale. | `docs/audits/acceptation/AIC/`, `fastapi_ia` |
| AIC89 (hors module Reporting) | `PLAN_AUDIT_ANALYSE.md` | **I** | Défauts encore `admins` (`settings/base.py::ASSISTANT_COPILOTE`) et `langchain` (`fastapi_ia/app/core/config.py::ASSISTANT_MOTEUR`) ; la ligne exige AIC88 PASS. Décision D-COP-4 déjà prise. | AIC88 PASS, puis deux défauts et deux tests. | agent, `fastapi_ia` |
| ADNV38 (hors module Reporting) | `PLAN_AUDIT_ANALYSE.md` | **D** | `agent/registry.py::ACTIONS_DIRECTES` contient encore `ventes.devis.accepter` (et `convertir_bc`, qui doit rester) ; `fastapi_ia/tests/eval/cases_vague2.py::DIRECTES_REGISTRE` aussi. Décision D-ADNV-3 = `carte_accepter` citée par la ligne. | Retirer la clé, réaligner les tests, régénérer `carte_erp.md`. | agent, `fastapi_ia` (pas Reporting) |

## Décompte

| A | B | C | D | E | F | G | H | I | J | Total |
|---|---|---|---|---|---|---|---|---|---|---|
| 2 | 0 | 0 | 1 | 0 | 0 | 0 | 2 | 3 | 0 | 8 |

Registre `verdicts.jsonl` (même dossier) : ADEV46 A, ADEV116 A, ADNV38 D. Rien pour H et I.

## C et D constructibles dans le périmètre Reporting

**Aucune.** La seule D (ADNV38) est dans `apps/agent` et `fastapi_ia`, hors périmètre. Les constructions de cette
campagne viendront des exigences de la recherche, pas des plans existants.
