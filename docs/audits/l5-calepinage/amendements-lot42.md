# Amendements proposés à trois lignes du plan — lot 42

Trois lignes de tâches déjà construites portent une clause que le code ne tient plus, parce qu'une décision du fondateur est venue après la rédaction de la ligne. Le code est juste ; c'est la ligne qui est à corriger avant de cocher. Ce fichier donne, pour chacune, la clause caduque mot pour mot, le texte de remplacement et la décision qui le fonde. Les lignes de `docs/plans/` ne sont pas modifiées ici : l'orchestrateur applique le remplacement. Preuves clause par clause : `docs/audits/l5-calepinage/couverture-lot42.md`.

## ACAL1227 (`docs/plans/PLAN_AUDIT_DEVIS.md`)

Décision : D-CIQ-28 (fondateur, 15/12/2026, « prendre_ete ») — l'étude prend la facture d'été sur les mois d'été pour les nouveaux devis ; construit par ACAL1230.

- Clause caduque (titre) : « fini quand l'hôtel 117 affiche la ligne et qu'aucun chiffre ne change »
- Remplacement : « fini quand un devis ENVOYÉ dont l'étude a été rangée avant D-CIQ-28 affiche la ligne sans qu'aucun de ses chiffres ne change, et qu'un aperçu ou un brouillon lit la facture d'été déclarée (D-CIQ-28, ACAL1230) sans afficher la ligne »
- Clause caduque (Then) : « `alertes_pour_la_commerciale` sert « Facture d'été non prise en compte : la consommation répète la facture d'hiver sur 12 mois » avec `champ_lead = facture_ete` ; aucun montant ne change »
- Remplacement : « sur un devis envoyé dont l'étude rangée n'a pas lu l'été, `alertes_pour_la_commerciale` sert « Facture d'été non prise en compte : la consommation répète la facture d'hiver sur 12 mois » avec `champ_lead = facture_ete` et aucun montant ne change ; sur un aperçu ou un brouillon, l'été déclaré est appliqué aux mois d'été et l'alerte n'est pas servie (D-CIQ-28) »
- Tests qui portent l'état voulu : `backend/django_core/apps/ventes/tests/test_ciq118_etude_ci_preview.py::EteDeLaFicheDciq28::test_ete_declare_applique_aux_mois_d_ete_de_la_table_residentielle` ; `backend/django_core/apps/ventes/tests/test_ciq307_gabarits_synthese_ci.py::…::test_acal1227_alerte_facture_ete_jamais_imprimee_au_pdf`.

## ACAL2054 (`docs/plans/PLAN_AUDIT_DEVIS.md`)

Décisions : D-ACAL-262 (fondateur, 15/12/2026, « vert_si_rien_ne_change ») et ACAL1709 (les études repartent du niveau relevé).

- Clause caduque (Then) : « sur `inchange`, un brouillon est quand même relevé au niveau courant (seule écriture, `update_fields`) et la ligne passe au vert »
- Remplacement : « sur `inchange`, un brouillon est quand même relevé au niveau courant (écriture ciblée du niveau, `update_fields`), ses études sont rafraîchies à ce niveau et le relevé est tracé dans l'historique du devis (ACAL1709) ; la ligne passe au vert (D-ACAL-262) »
- Tests qui portent l'état voulu : `backend/django_core/apps/ventes/tests/test_acal_resync_parite.py::ResyncParite::test_acal1709_brouillon_inchange_passe_au_niveau_courant` ; `…::test_acal2054_un_seul_chiffre_passe_au_vert_apres_le_releve`.

## ACAL1217 (`docs/plans/PLAN_AUDIT_MOTEUR.md`)

Décision : D-ACAL-181 (fondateur, « partout_des_maintenant ») — plus de date de coupure, une correction s'applique aussi aux devis envoyés à leur prochain rendu.

- Clause caduque (Then) : « un devis ENVOYÉ (drapeau de rendu posé par migration sur les non-brouillons, patron `etude_params.regles_source_conso_historique` du correcteur C4A) garde le texte reçu, à l'octet »
- Remplacement : « un devis sorti du brouillon AVANT la migration 0164 et dont l'étude n'est pas vide (drapeau `regles_pdf_historique_lot10` posé par cette migration) garde le texte reçu ; tout autre devis envoyé — étude vide, ou envoyé après la migration — imprime l'adresse sans ville répétée et le téléphone formaté à son prochain rendu (D-ACAL-181) »
- Clause caduque (Persistance) : « envoyé : identique à avant la tâche »
- Remplacement : « envoyé marqué par la migration 0164 : identique à avant la tâche »
- Tests qui portent l'état voulu : `backend/django_core/apps/ventes/tests/test_quote_engine_amot20_onepage_dernier_bloc.py::OnepageAdresseTelephoneAcal1217Tests::test_envoye_flagge_garde_le_texte_recu`, `…::test_drapeau_pdf_lot10_sans_coupure_datee`, `…::test_migration_0164_ne_marque_que_les_non_brouillons`.

## ACAL1260 : pas d'amendement, une décision ouverte

La clause « Plaque : puissance (kW) vaut 5,5 » n'est fondée ni tenue : question posée au fondateur dans `docs/audits/decisions.yml` (D-ACAL-292, ouverte).

## ACAL2062 — clauses à poser sur la ligne au moment de la cocher

Mesuré le 18/12/2026 sur cette branche (`check_forme_code.py --base origin/main`, `check_test_placement.py`) : les deux gardes ne lisent une exception que sur une tâche COCHÉE par la PR.

- Clauses posées sur la ligne NON cochée : `check_forme_code : ÉCHEC — 2 constat(s) C20` (« [GARDE_NEUVE] … aucune tâche cochée par la PR ne la cite », « [BASELINE_GROSSIT] … +17 entrée(s) gelée(s) ») et `check_test_placement : ÉCHEC — 1 fichier(s) de test mal placé(s)` (« … ou citer ce chemin sur une tâche cochée avec « Nouveau fichier car : » »).
- Mêmes clauses, ligne cochée : `check_forme_code : OK — forme du code conforme (C20).` (« exception C20 de ACAL2062 : 1 constat(s) exempté(s) — BASELINE_GROSSIT », « exception C20 sans effet : ACAL2062 : GARDE_NEUVE » : citer le chemin de la garde sur la tâche cochée suffit) et `check_test_placement : OK — placement des tests conforme (AMET84).`

Texte à ajouter en fin de ligne d'ACAL2062 (la clause GARDE_NEUVE est sans effet, la laisser ou non) :

> Exception C20 : BASELINE_GROSSIT `scripts/refus_calepinage_allow.txt` car : amorçage UNIQUE de la liste des 17 messages lus par un développeur ou un intégrateur (jamais servis à un écran), chacun avec sa raison ; ensuite elle ne fait que rétrécir. Garde de la classe : `scripts/check_calepinage_refus_clairs.py`. Nouveau fichier car : `scripts/tests/test_check_calepinage_refus_clairs.py` est le module de test de la garde neuve `scripts/check_calepinage_refus_clairs.py`, qui n'a aucun module de test existant.
