# L5 ventes — lot 2 : 16 défauts confirmés — ÉTAT

Branche `l5-ventes/lot2-defauts` (partie de `origin/main` 6376250d). Rien n'est coché dans les plans. Rien n'est fusionné : le poste joue d'abord le PDF rendu (lanes 1 et 2).

## Reprendre ici

Méthode : par lane, un rédacteur pose les tests rouges, puis une lane corrige (un commit par correction). Tests joués en local sur une base Postgres SANS migrations (rapide) : la CI juge sur le schéma migré.

| Tâche | Lane | État | Commit | Test | Geste à jouer par le poste |
|---|---|---|---|---|---|
| ADNV5 | 4a | corrigé | 29712402 | `test_devis_auto.py::CompositionImposeeTest::test_onduleur_par_puissance_suit_la_phase_monophasee_du_lead`, `::test_onduleur_par_puissance_sans_mono_le_dit` | API : lead monophasé, un 10 kW mono et un tri tarifés, `POST ventes/devis/auto/ {lead, nb_panneaux: 14, onduleur_kw: 10}` → 201 avec le mono ; sans mono de 10 kW → 409 qui dit « monophasé » |
| ADNV6 | 4a | corrigé | a61a6618 (+ test rectifié 8b7e32ad) | `::CompositionImposeeTest::test_marqueur_ignore_quand_l_onduleur_impose_a_ete_remplace` | Devis auto avec hybride + 10 kWh imposés ; remplacer l'hybride par un réseau, supprimer la batterie, resynchroniser une pose avec batterie → hybride et batterie du catalogue, sans la phrase « imposé » |
| ADNV33 | 4b | corrigé | 5d7465a9 | `test_apdf_options_relayees.py::DevisFinalSansVisiteTests` (`test_replace_lines_refuse`, `test_atomic_refuse`, `test_auto_refuse`) | API : `replace-lines {devis_final: true}` sur un lead MT sans visite faite → 409 (même refus que le PATCH `etude-params`) ; idem `/atomic` et `devis/auto/` |
| ADNV40 | 4b | corrigé | fca238c7 | `frontend/src/pages/ventes/DevisGeneratorEditEnvoye.test.jsx` (-t ADNV40) | Directeur, devis accepté, Édition complète, historique, « Revenir à cette version », « Passer outre » → 200 |
| ATCH60 | 4b | corrigé | 68f63c19 | `test_qx32_devis_events_selector.py::Qx32DevisEventsTests::test_devis_ids_des_sujets` | aucun écran (sélecteur ; fichier à ventes d'après `check_ownership.py`) |
| ADNV1, ADNV2, ADNV31 | 1 | en cours | | | |
| ADNV30, ADNV32, ADNV39 | 2 | en cours | | | |
| ADNV3, ADNV34, ADNV35, ADNV36, ADNV37 | 3 | en cours | | | |

## Notes hors périmètre (non touchées)
- ATCH60 : l'appel du sélecteur depuis `taches` (`effacer_cibles`, ATCH62) reste à faire chez le propriétaire de `taches`.
- ADNV40 : `ControleBatteriesDepart.jsx` n'ouvre pas encore le geste au Directeur (hors du texte de la tâche).
- ADNV6, voisins vus : `domain/variantes_taille.py::_porter_les_onduleurs` lit le même marqueur sans vérifier que l'onduleur est encore là ; `domain/resynchronisation.py::_permuter_onduleur` change le produit sans mettre `role_devis` à jour. À trier après la critique.
