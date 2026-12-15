# Relecture adverse — origin/lot25/defauts-serveur
Tête relue : 8d5d0dc6ec · base : origin/dev-lot25 bdcd40f2b9 (merge-base 7f39dd5ae7) · 2026-12-15
Tâches visées : R95 n°1/2/3/5 (4 commits déjà relus dans relecture-lot25-defauts-r95.md), ACAL1713, ACAL1734, reprise R95 n°2,
reprise ACAL1634, R95 B1 (PDF), reprises-o B2 et B3, refactor C20 (8d5d0dc6ec). Branche repliée dans lot25/pli-2 (ancêtre : vérifié).

## Exécuté
- Tests sans base (run_nodb.py : unittest.TestCase + SimpleTestCase, classes à base sautées) sur test_acal_consommation_proposee,
  test_calx189_courbe_charge, test_calx178_vieillissement, test_calx154_bloc_meteo, test_pvgis_serie, test_pret_a_envoyer,
  test_conso_couv_auto, core test_electrique_schema → « Ran 393 tests … OK ». Sautées (Postgres) : FactureDuLeadDansLaSimulationTest,
  LireFactureTest, PretAEnvoyerRouteTest, ProfilsTypesPutEnBaseTest, ProposerTest.
- flake8 --max-line-length=120 + py_compile sur les 23 .py du diff → 0 erreur (le refactor C20 n'a laissé ni nom indéfini ni import mort).
- Mutants back, tous ROUGES puis arbre restauré : M1 la_cascade_atteint_la_facture_du_lead toujours False ; M2 phrase_du_motif_duree
  rend le motif brut ; M3 horizon retiré du chemin sans dégradation ; M4 schema.lignes_tableau sans lignes d'équipement ;
  M5 kwh_declares ignoré ; M6 ancien geste « Remplir le pan » ; M7 note « autre version » supprimée (chacun : 1 échec ciblé).
- Front : vitest PanneauProduction.test.jsx 121/121 ; eslint des 5 fichiers touchés : 0 ; mutants phraseSansDegradation(horizon→null)
  et libelleOrigine(sans détection « déclarée ») : ROUGES. apps/web vitest zones.test.ts 141/141.
- D-ACAL-242 : aucun golden, contract_sample, liste d'exceptions ni migration dans le diff (grep sur --stat : vide).
- Diff à deux points : CoqueAtelier.jsx et ToitureDesign.calepinage.test.jsx y paraissent « revenus en arrière » ; c'est la dérive de la
  base (bdcd40f2b9 postérieur au merge-base) — absents du diff à trois points : pas une régression de la branche.
- Imports entre apps : consommation.py → apps.ventes.selectors_calepinage (sélecteur, déjà là) ; selectors.py → records.models.Attachment
  (déplacé tel quel depuis simulation.py). Aucun nouvel import de models/views d'une autre app.

## Verdicts des bloquants anciens
- reprises-o B2 (empreinte + facture du lead) : corrigé — consommation.py::facture_du_lead_lue, courbe_charge::_PRESENCES_AVANT_LA_FACTURE
  suit les mêmes conditions que _base_layout/_base_import/_base_mensuelle/_base_profil_type ; M1 rouge. Effet voulu : résultats rangés
  à conso imposée sans source deviennent « périmés ». Test en base non exécuté.
- reprises-o B3 (libellé « facture du lead ») : partiel — écran corrigé (ChargesAjoutees.jsx::libelleOrigine, suppositions), PDF non (B1).
- defauts-r95 B1 (motif pluriannuel dans le PDF) : corrigé — rapport/production.py::_table_pluriannuelle → phrase_du_motif_duree ; M2 rouge.
- defauts-r95 B2 (phrase ACAL1634) : corrigé — « Production dans N ans : la fiche du module ne porte pas sa dégradation. » avec l'horizon
  servi ; « sur la durée » sans horizon (résultat rangé avant : VERSION_SIMULATION non montée) ; M3 rouge.
- documents-schema B1 (EtapeSchema.jsx::Cables sans norme) : non — fichier hors diff, l.78 « Sections et longueurs de câble : non
  calculées… » inchangée. Non revendiqué par la branche.
- contre-verif-38 (troncons sans cablage) : non — electrique.py:1835/1864 et sld.py:839 appellent toujours troncons_de_la_conception
  sans cablage, seul troncons.py:1073 le passe. Non revendiqué par la branche.
- Commits : ok 10, partiel 1 (2ae10ef031), à trancher 1 (0fda54946f, voir Facultatif). Régression 0. Devis envoyé : aucun chiffre ne
  bouge ; les PDF régénérés changent seulement de phrase (motif durée).

## Bloquant
- B1 (mineur, texte client) — reprises-o B3 jumeau oublié : quand les kWh déclarés de la fiche servent (courbe_origine 'facture_lead'),
  le PDF dit toujours « Origine de la courbe : profil de la facture » — rapport/consommation.py::_origine ← libelles_document.py:376
  ('cons_origine_facture_lead') et ORIGINES_COURBE l.36 ; fichiers hors diff. L'écran dit « consommation déclarée sur la fiche du lead ».

## Facultatif
- ACAL1713 : la nomenclature sans norme liste panneaux, onduleur, coffret DC (quantité du coffret vide) mais pas de protection —
  conforme à CALX237 (protections retirées sans norme), en écart avec le « Then » de la clause : à trancher par le fondateur.
- rendre_schema est aussi appelé par ventes/electrical_service.py (schéma du devis, promesse « byte-identique ») : n'en change que si les
  protections du devis sont vides ; cas non reproduit.
- Résultats rangés avant 2ae10ef031 : avertissement ancien (« facture du lead ») mais supposition relue « déclarée » jusqu'au recalcul.
- kwh_declares vrai même quand _depuis_lead prend la courbe de la conception (jumeau préexistant de champ_facture_du_lead).
- « kWh mensuels répartis également » alors que la forme horaire résidentielle est remodelée (_forme_du_devis) : phrase à préciser.
- apps/web affichageErp.ts::SANS_DEGRADATION garde « Dans la durée : non estimée — … », autre phrase que l'écran et le PDF.

## Non vérifié
- Tests à base (5 classes ci-dessus), rendu PDF réel, navigateur, DXF ; parties bandeau/cartouche d'ACAL1713 (hors de ce commit).

Suite 8d5d0dc6ec..dd54d6f0ef (repliée) : B1 du PDF corrigé (14fb704950, mutant rouge) ; section preuve corrigée (ca221c93d7, mutant rouge).
A REPRENDRE:
- dd54d6f0ef affaiblit `test_ecriture_avalee_comptee_rendu_incomplet` : le correctif cdc891d216 (rendu incomplet dans la LISTE) n'est plus gardé (détail : relecture-dev-lot25.md).
