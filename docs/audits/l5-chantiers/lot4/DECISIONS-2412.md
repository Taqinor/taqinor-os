# Chantiers L5, lot 4 — décisions de Reda (24/12/2026)

## D-CHL5-22 — la réouverture d'un chantier clôturé passe par le dialogue commun (APOD16)
Question posée le 24/12/2026 : le Directeur rouvre aujourd'hui un chantier clôturé par le seul motif, d'un geste ;
la tâche APOD16 demande le refus 409 marqué puis le dialogue « Passer outre » et une ligne au journal central.
Réponse de Reda : « Oui, dialogue commun ».

Conséquences :
- le correctif préparé par le lot `srv-directeur`
  (`docs/audits/l5-chantiers/lot4/rapports/srv-directeur-apod16-reouverture.patch`) s'applique ;
- attentes du gel K10 recalées par l'ORCHESTRATEUR seul, et nommées au contrat de sortie du lot 4 :
  `test_gel_l5_chantiers.py::test_directeur_avec_motif_200_note_et_verrou_leve` et
  `::test_reouverture_vers_n_importe_quel_rang` (le Directeur passe désormais AVEC l'en-tête de passe-outre) ;
- hors gel : `tests_aud326_cloture_gelee.py::test_recul_directeur_motive_passe_et_est_journalise_distinctement`.
- l'équipe garde ses refus 403/400, inchangés.
