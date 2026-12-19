# GEL K10 — Chantiers (lane gel)

Fichier nouveau : `backend/django_core/apps/installations/test_gel_l5_chantiers.py`
(26 tests, 0 code produit modifié). Ramassé par CI : `scripts/ci_shard.py`
découvre `test*.py` ; aucun mécanisme de verrouillage de fichiers
(verrou/gel/goldens) n'existe dans `scripts/` : le verrou est l'en-tête du
fichier + le journal `contrat-de-sortie.md` §4.
Statut d'exécution : NON exécutés ici (voir TESTS-CLOUD.md absent : pas de
pgvector, migrations ged 0007 `VectorExtension`). Relecture + flake8 (F) +
py_compile seulement ; CI tranche.

| Ce qui est figé | Test (fichier::classe::méthode) | Par ce lot / déjà existant |
|---|---|---|
| 7 pas, ordre, libellés, 5 statuts hérités et leur rabattement | test_gel_l5_chantiers::SeptPasFigesTests | ce lot |
| Matrice 7x7, texte « un pas à la fois », annulé, hérité | test_gel_l5_chantiers::MatriceTransitionsTests | ce lot (partiel existant : tests_acht_machine_etats::MachineEtatsChantierTests) |
| 409 saut / recul de 2 rangs / annulé, `r.data['statut']` | test_gel_l5_chantiers::RefusHttpTests | ce lot (+ tests_acht_machine_etats) |
| Réouverture du clôturé : 409 sans motif, 403 non-Directeur, 200 Directeur + note, verrou | test_gel_l5_chantiers::ReouvertureClotureTests | ce lot (+ tests_aud326_cloture_gelee::ClotureGeleeTests) |
| Garde acompte : 409 PATCH, override + note, planifier-pose 409 `date_prevue`/`acompte_non_encaisse`, 400 sur motif, `date_passee` | test_gel_l5_chantiers::GardeAcompteTests | ce lot (+ tests_yserv1_gate_acompte) |
| « Matériel commandé » : BCF brouillon ne sécurise pas, envoi oui | tests_revue_chantier_appro::CommanderBesoinTests::test_brouillon_ne_securise_pas_le_gate, ::test_etapes_amorcees_materiel_commande_a_l_envoi ; ici : GardeMaterielCommandeTests (sans BCF, pas d'avance) | existant + ce lot |
| Passe-outre : constantes, 409 marqué, en-tête, ligne de journal | test_gel_l5_chantiers::PasseOutreConstantesTests, ::PasseOutreChampsGelesTests | ce lot (+ tests_aud326_cloture_gelee::ChampsGelesPasseOutreTests) |
| Effets : réservation, SORTIE à Installé, idempotence, dates, libération à Clôturé | test_gel_l5_chantiers::EffetsDesPasTests | ce lot (+ tests_acht_machine_etats::test_temoin_pas_a_pas) |
| Jalons publiés (appro/pose/réception) | tests_adoc172_jalons_statut | existant |
| Parc / remise à la réception, cascade | tests_parite_cascade, tests_acht_machine_etats | existant |
| Événement `chantier_receptionne` ; rappel solde à la réception | tests_yserv4_event ; tests_yserv7_jalon_facturation | existant |
| Contrat `chantier_approvisionnement.json` | tests_revue_chantier_appro::ApprovisionnementEndpointTests::test_cles_exactes_du_contrat | existant |
| Contrat `calepinage_retenu.json` | tests_cal245_bloc_calepinage (test_acal903_le_bloc_servi_suit_l_echantillon_du_contrat) | existant |
| Contrat `chantier_planifier_pose.json` | tests_acht_replanifier::PlanifierPoseAssistantTests::test_deplace_la_pose_ouverte_statut_inchange | existant |
| Contrat `etapes_chantier.json` | test_gel_l5_chantiers::ContratEtapesChantierTests | ce lot (aucun test avant) |
| Contrat `acte_public.json` | documents/tests/test_contrats_api.py (charger_echantillon) | existant |
| sha256 des 5 fichiers de contrat | test_gel_l5_chantiers::EmpreintesContratsTests | ce lot |

## Comportements surprenants figés tels quels

1. Le 409 d'acompte de `planifier-pose` (texte réel : raison + « Encaissez-le,
   ou un responsable passe outre depuis la fiche du chantier. ») diffère de
   `exemple_409_acompte` dans `chantier_planifier_pose.json` (« facture
   FAC-… », autre formulation).
2. Sur le PATCH de statut, le Directeur n'a pas de 409 marqué `passe_outre` :
   réouverture = `motif_reouverture` + rôle ; acompte = `motif_override_acompte`.
   Le 409 marqué + en-tête `X-Taqinor-Passe-Outre` n'existe que pour les champs
   gelés d'un chantier clôturé (et la suppression).
3. `planifier-pose` refuse `motif_override_acompte` (400) : le passe-outre ne s'y
   fait pas.
4. Réouverture : 403 pour un non-Directeur AVEC motif, 409 SANS motif.

## Non figé, et pourquoi

- Exécution réelle des tests : impossible ici (pgvector absent, Docker interdit).
- Parc installé (`sweep_bom_to_parc`), notes de remise de garantie, jalons
  `appro`/`pose`, rappel de solde : seulement par les tests existants cités ;
  non dupliqués faute de pouvoir exécuter et mesurer les valeurs.
- Gates CH2 par étapes configurées : tests_ch2_gates (existant), non redoublés.
- Corps complet du 409 (enveloppe `ConflitEtat`) : seul `statut` (liste) est
  figé, comme les tests existants.
- §2 de I3 (« ne pas changer ») cité globalement, non rejoué point par point.
- Stock : seule la quantité sortie du panneau est figée (10) ; la quantité en
  stock après mouvement n'est pas mesurée.
