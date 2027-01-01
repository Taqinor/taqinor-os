# Tri L5 — module ventes (lecture seule, 01/01/2027)

Rien n'a été coché ni modifié. Aucun test exécuté : un A est une proposition à confirmer par un `verificateur-leger`.
Chemins relatifs à `backend/django_core/apps/ventes/` sauf mention. Lettres : A prouvé par un test nommé, B à voir en direct, C test serveur à écrire, D défaut réel (dont correctif non construit), E texte périmé, F donnée manquante, G parapluie, H décision fondateur, I personne réelle ou production, J service en panne.

Périmètre : 42 tâches. 40 annoncées par les fichiers (35 des quatre plans + CADM3, CADM9, CIQ220, CIQ221, AGRM37) + AGRM21 et AGRM26, qui citent des fichiers du moteur de devis sans le préfixe `apps/ventes`. CIQM18 est ouverte mais ne cite aucun fichier ventes : hors périmètre.
Registre des verdicts (`scripts/registre_verdicts.py`) : aucun registre ventes trouvé et aucun chemin fourni ; rien n'y a été écrit, les 42 tâches ont été jugées.

| Tâche | Plan | Lettre | Raison et preuve |
|---|---|---|---|
| ADEV116 | `docs/plans/PLAN_AUDIT_DEVIS.md` | A | `apps/ventes/tests/test_adev9_devis_en_jeu.py::DevisEnJeuTests::test_v1_acceptee_revisee_compte_une_fois` (acceptés 1, kWc, envoyés/pipeline/total, conversion 100 %, V2) ; `dashboard_view.py::dashboard_quote_to_cash` et `reports.py::kpi_ventes` lisent `devis_signes_en_vigueur`. Test lu, non exécuté. |
| ATCH60 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | Non construit : `devis_ids_des_sujets` introuvable dans `apps/` (ni fonction ni test), donc l'effacement d'un sujet ne peut pas viser ses devis. |
| ADNV30 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `capacite_nominale_kwh` absent de `contract_samples/devis_depart_une_batterie.json` et `etude_ci_preview.json` (contrat seul). |
| ADNV1 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `domain/recomposition_batteries_ci.py::_ecrire` réécrit toutes les lignes depuis `lignes_du_scenario` ; ni lignes manuelles ni P.U. retouché gardés ; `RecompositionGardeOptionSansTests` absente. |
| ADNV2 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `domain/etude_ci_batterie_ht.py::essayer_haute_tension` n'émet qu'une alerte pour rack/boîtier absent (commentaire « SOUS-chiffrée »). |
| ADNV3 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `views/assistant.py::CatalogueAssistantView.get` ne sert ni `nombre` ni `prix_ttc_total`. |
| ADNV4 | `docs/plans/PLAN_AUDIT_DEVIS.md` | A | `apps/ventes/tests/test_qjr_bascule_auto.py::LeDevisAutoDitSesSuppositions::test_kwh_declare_facture_ete_differente_dite` (message exact, lignes = témoin, relecture, deux cas muets) ; `domain/creation_auto_residentiel.py::_alerter_suppositions`. Test lu, non exécuté. |
| ADNV5 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `domain/composition_imposee.py::_onduleur` passe seulement `onduleur_phase` à `resoudre_onduleur`, jamais la phase mono du lead. |
| ADNV6 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `domain/composition_imposee.py::abstention_onduleur` et `::batterie_de_resynchro` ne lisent que le marqueur, sans vérifier que l'onduleur imposé est encore sur le devis. |
| ADNV31 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `domain/lignes_assistant.py::variantes_a_poser` rend les deux options sans lire le rôle ; seules les exclusions Huawei existent (`::appliquer_operation`) : batterie comptée « sans batterie ». |
| ADNV32 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | Nominal jamais rangé : `domain/etude_ci_batterie.py::_batterie`, `moteur_ci/batterie.py::evaluer_option_avec`, `domain/depart_une_batterie_ci.py` n'écrivent que `capacite_utile_kwh`. Après ADNV30. |
| ADNV33 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `views/devis_edition.py` ne mentionne pas `devis_final` ; `refus_devis_final` n'est appelé que par `views/devis_pdf.py` et `views/devis_etudes.py`. |
| ADNV34 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `selectors_assistant.py::devis_cherches` filtre le statut rangé et garde les versions inactives. |
| ADNV35 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `domain/lignes_assistant.py::supprimer` rend l'id de la copie créée par `_visees_separees`, absente d'`avant` : `_lignes_rendues` donne quantité 0. Après ADNV31. |
| ADNV36 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `isdigit()` puis `int()` sans capture : `views/assistant.py` (`_limite`, `_lire_liste`, `_entier_borne`, `_lire_liste_devis`), `views/devis.py::_auteurs_requete`, `views/liste_prix.py` l.236. Après ADNV35. |
| ADNV37 | `docs/plans/PLAN_AUDIT_DEVIS.md` | D | `selectors_assistant.py::_factures_de_la_portee` applique société + `created_by`, aucun `scope_entite_queryset`. Après ADNV34. |
| ADNV40 | `docs/plans/PLAN_AUDIT_GENERATEUR.md` | D | `frontend/src/pages/ventes/generator/BlocsEditionComplete.jsx` l.51 : `peutEditerDevis(editDevis)` sans `{ estDirecteur }` (l.67-68 le passent) ; pas de test du composant. |
| APDF117 | `docs/plans/PLAN_AUDIT_MOTEUR.md` | B | Acceptation en direct (2e société, étapes P9.1-P9.6) : aucun `couvre:` APDF ne porte APDF101/102/105/107/108/109 ; `frontend/e2e/acceptation/apdf.spec.js` n'a pas ces étapes (journal du plan, 04/11). Étapes à écrire puis jouer. |
| ADNV39 | `docs/plans/PLAN_AUDIT_MOTEUR.md` | D | `quote_engine/ci/mentions.py` et `industriel/finance_deux.py` ne lisent que `capacite_utile_kwh` : le client lit moins que la batterie achetée. Après ADNV30 et ADNV32. |
| NTCPQ12 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTCPQ15 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTCPQ23 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTCPQ27 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTCPQ35 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). Dépend aussi de NTCPQ15. |
| NTCPQ38 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTCPQ39 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTCPQ40 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTCPQ43 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTCPQ44 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `cpq` parqué (`apps/cpq` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTMKT36 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `marketing` parqué (`apps/marketing` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTMKT37 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `marketing` parqué (`apps/marketing` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTMKT38 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `marketing` parqué (`apps/marketing` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTMKT43 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `marketing` parqué (`apps/marketing` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). PARTIEL : aucune page publique `preferences/<token>` trouvée (routeur, e2e, apps/web). |
| NTMKT46 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `marketing` parqué (`apps/marketing` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). |
| NTMKT47 | `docs/plans/PLAN_CRM_VENTES.md` | H | Module `marketing` parqué (`apps/marketing` = coquille models/migrations, `backend/parked/`) ; restauration = décision fondateur (H1/H2). Dépend aussi de NTMKT46. |
| CADM3 | `docs/PLAN.md` | I | Avis d'un juriste marocain (loi 31-08, art. 10, 45, 47) ; aucun code ne le remplace. Le texte cite un état antérieur à CAD122 (migration `0118_cad122_signature_domicile`). |
| CADM9 | `docs/PLAN.md` | F | Neuf affirmations de marché sans source datée lue ; recherche documentaire à faire, aucune source vérifiée par ce tri. |
| CIQ220 | `docs/PLAN.md` | F | Critères écrits de l'opérateur SR500 manquants (D-SR500). Texte partiellement périmé : SR500 n'est plus absent (`economie_ci.py::_sr500`, `parcours_aide`, statut `non_evalue`) ; `sr500_pre_eligibilite` et la garde sr500 + revente n'existent pas. |
| CIQ221 | `docs/PLAN.md` | F | Phrase et accord écrits de l'opérateur manquants ; `sr500_phrase_operateur` introuvable. Après CIQ220. |
| AGRM37 | `docs/PLAN.md` | H | Refus sans motif encore accepté : `views/devis_cycle.py::refuser` (commentaire l.949-950). Pointeur périmé (`views/devis.py:2341-2367`). |
| AGRM21 | `docs/PLAN.md` | H | Partiellement périmé : le repli imprime désormais `contact@taqinor.ma` (`quote_engine/generate_devis_premium.py::ENT_CONTACT_LINE`). Restent la confirmation du domaine et la fiche société en production (non lue). |
| AGRM26 | `docs/PLAN.md` | H | 30/60/10 en place : `quote_engine/conditions_commerciales.py::PAYMENT_TERMS_BY_MODE` l.72 (le texte cite `builder.py:44-55`, périmé). |

## Comptes par lettre

| A | B | C | D | E | F | G | H | I | J |
|---|---|---|---|---|---|---|---|---|---|
|2|1|0|16|0|3|0|19|1|0|

Ordre imposé entre les D : ADNV30 puis ADNV32 puis ADNV39 ; ADNV31 puis ADNV35 puis ADNV36 ; ADNV34 puis ADNV37.

## Décisions H à poser au fondateur

1. **H1 — Restaurer le module CPQ ?** (NTCPQ12, 15, 23, 27, 35, 38, 39, 40, 43, 44). (a) Non, le garder parqué et sortir ces 10 tâches de la file active (recommandé) ; (b) restaurer tout le module ; (c) restaurer seulement les clauses CGV et l'alerte de marge (NTCPQ12, 23).
2. **H2 — Restaurer le module Marketing ?** (NTMKT36, 37, 38, 43, 46, 47). (a) Non, parqué, tâches sorties de la file active (recommandé) ; (b) restaurer tout ; (c) seulement le centre de préférences public (NTMKT43).
3. **H3 — Motif de refus obligatoire ?** (AGRM37). (a) Obligatoire pour tous les segments ; (b) facultatif, comme aujourd'hui ; (c) obligatoire en agricole seulement. Pas de recommandation écrite dans la tâche.
4. **H4 — Domaine de contact canonique ?** (AGRM21). (a) `.ma`, déjà imprimé par le repli (recommandé) ; (b) `.com`. Puis renseigner e-mail et téléphone dans Paramètres.
5. **H5 — Échéancier agricole 30/60/10 ?** (AGRM26). (a) Garder et mesurer les refus liés à l'acompte (recommandé) ; (b) changer la répartition maintenant.
