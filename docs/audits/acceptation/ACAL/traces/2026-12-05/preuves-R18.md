# Preuves R18 — 2026-12-05 (pile de revue, compte anon_admin)

Captures et sorties : `C:/dev/taqinor-pile-revue/tmp/preuves/R18/` (fichiers `.out` et `.png` cités). Copie de travail : lead 1751 / calepinage 478 (copie de 475).

| id | verdict | clauses vues (texte lu) | capture / sortie | reproduction si défaut |
|---|---|---|---|---|
| ACAL647 | PROUVEE | Seuil vide : aucune phrase, aucun bouton (43 modules). Seuil saisi : phrase « 6 modules ombrés pourraient recevoir un optimiseur » + bouton « Les équiper » ; après clic, 0 phrase, modules marqués optimiseur (oui/non par module). | ACAL647_01_seuil_vide.png, _02_seuil_saisi.png, _03_equipes.png, ACAL647_a.out | — |
| ACAL678 | PROUVEE | Limite vide : alerte de boucle sans limite ; limite fixée à 3 : alerte « Chaîne 1 : boucle de 9,8 m² … » avec dépassement dite, visible dans l'onglet Verdict (Boucles de câblage) et dans evaluer-electrique. Réserve : l'alerte de boucle est absente de la liste d'alertes juste après « Raccorder » (voir observations). | ACAL678_01..04.png, ACAL678_limite3_Verdict.png, ACAL678_vide_Verdict.png, ACAL678_a.out | — |
| ACAL664 | PROUVEE (partiel) | Fiche onduleur sans début/pente : DECLASSEMENT_THERMIQUE « non_verifiable », libellé « la fiche ne publie ni début ni pente ». Après PATCH (début 30, pente 2) : statut ok, « Puissance AC à 41 °C : 3,9 kW (77 % de la nominale, d'après la fiche) », source « fiche technique de l'onduleur ». Non jouée : début 50 (le site ne monte qu'à ~41 °C). | ACAL664_01_verdict.png, ACAL664_a.out | — |
| ACAL636 | NON-JOUEE | Aucun tronçon : le tracé demande un organe posé sur le pan (« Une extrémité du tracé n'a pas de position sur ce pan : posez l'organe ou choisissez le pan »). Écran « Proposer le tracé » vu mais non exécutable sans poser onduleur/organe ; non fait faute de budget. | ACAL636_00_cheminement.png, _01_propose.png, ACAL636_t.out | — |
| ACAL723 | NON-JOUEE | Aucun produit optimiseur au catalogue ; il aurait fallu en créer un et finir une simulation. | — | — |
| ACAL724 | NON-JOUEE | Simulation (job 574) lancée sur 478 : jamais terminée (« simule false » pendant ~430 s, sim.log). Seule la partie « Les équiper » est vue (ACAL647). | sim.log, ACAL724_01_apres_equiper.png, ACAL724_a.out | — |
| ACAL714 clause 2 | PARTIEL (NON-JOUEE pour la proposition) | Seuil vide : texte lu « Retrait proposé : aucun seuil réglé par votre société (Réglages › simulation) ». Seuil 0,6 saisi par PUT : stocké (200, relu à l'identique). La ligne « Retrait proposé » et le bouton « Retirer ces modules » n'apparaissent pas sans obstacle saisi sur un pan ; obstacle non dessiné. | ACAL714_a.out, ACAL714_b.out, ACAL714_01_seuil06.png, ACAL714_02_seuil06.png | — |
| ACAL562 | PARTIEL (API seule) | PUT degagements.retraits_par_arete [faitage 0,4 m, source saisie] : 200, relu à l'identique. Effet sur le calepinage non vu à l'écran. Test nommé : backend/django_core/apps/calepinage/tests/test_acal_degagements_societe_compte.py::test_retrait_societe_reduit_le_compte_moteur (vérifié par Grep). | ACAL562_495.out | — |
| ACAL495 | NON-JOUEE (validation vue) | PUT zones_types refusé 400 avec message nommé : nature inconnue « obstacle » (admises ENVELOPPE, INTERDITE, RESERVEE, PREFEREE), puis côté « droit » inconnu (admis nord, sud, est, ouest, perimetre). Aucun gabarit valide créé ; gabarit non appliqué à l'atelier. | ACAL562_495.out, RESTAURATION.out | — |

## Autres observations (sans verdict)
- « Les équiper » enregistre tout de suite alors que « Enregistrer l'affectation manuelle » reste grisé avec « aucune proposition manuelle en cours » : deux messages qui se contredisent.
- L'alerte de boucle de câblage manque dans la liste d'alertes après « Raccorder », mais figure dans Verdict > Boucles de câblage et dans evaluer-electrique.
- Console : 4 à 6 erreurs 403 par chargement de l'écran calepinage (non étudiées).
- « dupliquer » sur un lead qui a déjà un calepinage : 409 ; il a fallu créer un lead neuf.

## Objets créés
Lead 1751 et calepinage 478 (copie de 475). Fichier objets.json.

## Écritures faites et remises
- Réglages société : electrique_societe (seuil_acces_optimiseur, boucle_dc_max_m2, facteur_regroupement), simulation.seuil_acces_retrait, degagements.retraits_par_arete. Tout remis : GET final comparé à SAUVEGARDE_parametres.json, les 14 sections identiques (RESTAURATION.out, « diff » vide).
- Fiche 262 (onduleur du produit 1065) : ond_pnom_reduite_debut_c et ond_pnom_pente_pct_c remis à null ; seule différence restante : date_mise_a_jour (RESTAURATION.out « fiche_diff »).
- Aucun devis envoyé, aucun fichier produit modifié, rien committé.
