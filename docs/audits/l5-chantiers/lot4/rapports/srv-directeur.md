# Chantiers L5, lot 4 — rapport du lot `srv-directeur` (24/12/2026)

Branche `lane/l5ch4-srv-directeur`, partie de `dev-l5-chantiers-lot4` (df898270e). Aucune PR, aucune fusion, aucun
déploiement, aucune migration, aucune case cochée. AUCUN test à base n'a été lancé (ni Docker ni base ici, Django non
installé) : tous les tests ci-dessous sont ÉCRITS, NON LANCÉS. Contrôles lancés avant chaque poussée, tous verts :
`flake8 --max-line-length=120` sur chaque fichier touché (aucune sortie), `python -m py_compile`, `lint-imports`
(« Contracts: 22 kept, 0 broken »), `python scripts/check_forme_code.py --base origin/main` (« OK — forme du code
conforme (C20) »), `python scripts/check_api_shapes.py` (« OK : 395 endpoint(s)… 0 dette(s) »), `check_ownership.py` (OK).

| Tâche | État | Commit | Test écrit (non lancé) |
|---|---|---|---|
| APOD10 | FAIT pour la délégation ; clause « fini quand » NON prouvable avant APOD1 | 31ee9edd5 (`views_contrats.py`, poussé en premier), 829f94b46 | `tests_ch5_stage_config.py::StageConfigRoleGateTests::test_la_regle_directeur_est_celle_de_passe_outre` |
| APOD13 (serveur) | FAIT | 3c2bcf25a | `tests_aud304_suppression_chantier.py::SuppressionChantierGardeeTests::test_liste_serveur_des_etapes_sans_gel_egale_le_contrat` |
| APOD15 | FAIT | 6d2edd75b | `…::SuppressionChantierPasseOutreTests::test_abonnement_actif_resilie_et_annonce`, `::test_sans_abonnement_actif_effet_et_geste_inchanges`, `::test_abonnement_actif_resilie_aussi_en_deca_de_planifie` |
| APOD14 | FAIT | ba3761e21 | `tests_aud326_cloture_gelee.py::ChampsGelesPasseOutreTests::test_client_change_l_effet_nomme_les_documents_remis`, `::test_client_change_sans_document_partage_phrase_absente` |
| APOD16 | FAIT (annulation 0b412259a ; réouverture après D-CHL5-30, voir « Suite du 24/12 ») | 0b412259a + commit de réouverture | annulation : `…::AnnulationChantierClotureTests::test_annulation_directeur_sans_entete_409_marque`, `::test_annulation_equipe_refusee_meme_avec_l_entete`, `::test_annulation_directeur_motivee_passe_et_est_journalisee` ; réouverture : `…::ClotureGeleeTests::test_recul_directeur_sans_entete_409_marque`, `::test_recul_equipe_refuse_meme_avec_l_entete`, `::test_recul_directeur_motive_passe_et_est_journalise_distinctement` (réécrit avec l'en-tête) |

- **APOD10** : `services.est_directeur` est maintenant l'import de `core.passe_outre.est_directeur` (nom gardé) ;
  `stage_config.IsDirecteur` et `views_contrats.EstDirecteur` rendent `passe_outre.est_directeur(request.user)`.
  APOD1 (droit dédié `passe_outre_directeur`, plan sécurité, avec migration) n'est PAS sur la branche : aujourd'hui un
  Administrateur qui porte « Voir le journal » est encore Directeur pour la règle unique. Le test écrit prouve la
  délégation (la règle unique dit non ⇒ 403, rien écrit) et restera vert après APOD1 ; le cas « Administrateur refusé »
  de la clause est à ajouter avec APOD1.
- **APOD13** : contrat `contract_samples/chantier_suppression_etapes.json` (`etapes_sans_gel` : signe,
  materiel_commande, planifie). Le lot `ecran-directeur` exporte `ETAPES_SANS_GEL` et la compare à ce contrat.
- **APOD15** : deux fonctions ajoutées à `apps/monitoring/services.py` (`abonnements_actifs_installation`,
  `resilier_abonnements_installation`) plutôt qu'un import du modèle monitoring dans `suppression_chantier.py`.
  Résiliation dans la transaction de la suppression, à toute étape ; effet : « Enfin, l'abonnement de supervision
  actif sera résilié. »
- **APOD14** : `serializers_gel_cloture.documents_remis_au_client` (PV, BL, PV définitif, actes fr/ar déposés en GED
  ET partagés à l'ancien client). Lecteurs de `passe_outre_effet` : le dialogue commun seulement.
- **APOD16 — ARRÊT sur la réouverture** : `test_gel_l5_chantiers.py` (interdit de modification) fige que le Directeur
  rouvre un chantier clôturé par le seul motif, SANS en-tête, en 200 (`test_directeur_avec_motif_200_note_et_verrou_leve`,
  `test_reouverture_vers_n_importe_quel_rang`). La tâche demande un 409 marqué à la place : c'est une décision
  (contrat-de-sortie §4), pas un test à recaler. Le correctif complet est prêt, non appliqué :
  `docs/audits/l5-chantiers/lot4/rapports/srv-directeur-apod16-reouverture.patch` (`git apply` vérifié sur 0b412259a ;
  il faudra réécrire avec l'en-tête ces deux tests du gel et
  `tests_aud326…::test_recul_directeur_motive_passe_et_est_journalise_distinctement`). L'annulation, elle, n'est figée
  par aucun test du gel : faite (`serializers_gel_cloture.garder_annulation`, 403/400 de l'équipe inchangés).
  Conséquence à connaître : tant que la réouverture attend, les deux gestes n'ont pas le même chemin.
- `views/installation.py` : 2 000 → 1 996 lignes (mur respecté). `services.py` : net négatif.
- Non vérifié : tout test à base ; la preuve en direct sur la pile ; le dialogue à l'écran pour l'annulation
  (l'appel `installationsApi.annuler` passe par l'intercepteur commun, non rejoué ici).
- Sous-agents : aucun lancé. Les tâches partagent deux modules de test (aud304, aud326) et font moins de 30 lignes
  chacune : faites en direct, un commit par tâche.

## Suite du 24/12 — D-CHL5-30 : la réouverture passe par le dialogue commun
- Branche d'intégration fusionnée (`git merge --no-ff origin/dev-l5-chantiers-lot4`, ce7fe0116), puis le correctif
  `srv-directeur-apod16-reouverture.patch` appliqué tel quel : `serializers_gel_cloture.garder_reouverture`, appelée par
  `InstallationViewSet.perform_update` dans sa transaction (un 409 n'écrit aucun champ du PATCH). Équipe avec motif :
  403 ; sans motif, Directeur compris : 409 NON marqué du service ; Directeur avec motif : 409 marqué, puis fait avec
  l'en-tête, ligne « Passe-outre du directeur » au journal. `services.py` inchangé. `views/installation.py` : 1 993 l.
- Contrôles lancés : flake8 (aucune sortie), `py_compile`, `lint-imports` (22 kept, 0 broken), `check_forme_code` (OK),
  `check_api_shapes` (OK). Tests à base : ÉCRITS, NON LANCÉS.
- `test_gel_l5_chantiers.py` NON touché. Il est ROUGE sur cette branche tant que l'orchestrateur n'a pas recalé ses
  deux attentes. Le `_patch` de cette classe (l.223-225) n'accepte pas d'en-tête ; le plus court est de lui en donner :
  - l.223 : `    def _patch(self, user, corps):` → `    def _patch(self, user, corps, **entete):`
  - l.224-225 : `…patch(f'{BASE}/chantiers/{self.inst.id}/', corps,` / `format='json')` → même appel avec
    `format='json', **entete)`
  - `test_directeur_avec_motif_200_note_et_verrou_leve`, l.247-248 :
    `r = self._patch(self.dir, {'statut': 'en_cours',` / `'motif_reouverture': 'Réserve client'})` → ajouter
    `, HTTP_X_TAQINOR_PASSE_OUTRE='directeur')` après le dictionnaire. Le reste (200, statut, verrou levé, note
    « Chantier CLÔTURÉ rouvert par un Directeur — motif : Réserve client ») ne change pas : la note vient du service.
  - `test_reouverture_vers_n_importe_quel_rang`, l.256-257 :
    `r = self._patch(self.dir, {'statut': 'signe',` / `'motif_reouverture': 'Erreur de saisie'})` → ajouter
    `, HTTP_X_TAQINOR_PASSE_OUTRE='directeur')` après le dictionnaire. Attentes inchangées (200, statut `signe`).
  - `test_sans_motif_409_texte_exact_pour_tous` et `test_non_directeur_avec_motif_403` restent verts sans retouche
    (non vérifié par exécution).
- Écran : `InstallationDetail.jsx` envoie `motif_reouverture` par `updateInstallation` ; le rejeu avec l'en-tête est
  celui de l'intercepteur commun, non rejoué ici (à juger à l'écran).

## Suite 2 — critique serveur du lot 4, tour 1 (après fusion de `dev-l5-chantiers-lot4` à 2c4f857ed5)
Tests à base toujours ÉCRITS, NON LANCÉS. Contrôles lancés, verts : flake8 (aucune sortie), `py_compile`,
`lint-imports` (22 kept, 0 broken), `check_forme_code`, `check_api_shapes`, `check_ownership`. Aucun sous-agent :
deux écarts de moins de 40 lignes sur les mêmes fichiers.
- **M1 (APOD14) — FAIT.** `documents_remis_au_client` ne part plus du plus ancien dépôt de chaque source
  (`find_document_by_source`, corbeille comprise) mais des documents VIVANTS partagés à l'ancien client : nouveau
  sélecteur `apps/ged/selectors.py::noms_documents_partages_par_sources`. Test :
  `tests_aud326_cloture_gelee.py::ChampsGelesPasseOutreTests::test_document_redepose_apres_corbeille_est_nomme`.
  Par profil, par la route : Responsable refusé en 400 avec « Chantier clôturé — champ gelé » et client inchangé
  (ajouté à `::test_client_change_l_effet_nomme_les_documents_remis`) ; Directeur qui écrit avec sa ligne au journal :
  déjà tenu par `::test_directeur_avec_entete_modifie_et_journalise` (existant, non modifié).
- **Même fonction, même trace (point 2) — FAIT.** Réouverture et annulation passent par `core.passe_outre.franchir`,
  la fonction que lit le lot 3 ; `franchir` reçoit maintenant `motif=` et le remet à `tracer` : la ligne s'écrit
  « Passe-outre du directeur : Réouverture du chantier clôturé <réf> — motif : <motif> », comme le saut du lot 3.
  Tests : `— motif : …` vérifié dans les deux tests « passe et est journalisé ». Le recul de plusieurs rangs du
  lot 3 exclut le chantier clôturé (`regles_etape.etapes_du_recul`) : la réouverture n'a qu'un chemin.
- **Portée « MES chantiers » :** aucun calcul de portée dans les fichiers de ce lot (rien à changer).
- **APOD10 :** non touchée.
- **CHOIX :** le passe-outre des CHAMPS gelés (puissance, client) reste tracé SANS motif exigé. Le gel K10
  (`PasseOutreChampsGelesTests`) fige « en-tête seul ⇒ 200 », et le dialogue n'envoie son motif que si le serveur le
  demande (`motif_requis`). Exiger un motif ici changerait le gel : décision à prendre, non prise.
- **CHOIX :** les points OPTIONNELS de la critique (annulation non atomique, abonnement SUSPENDU non résilié, PATCH qui
  mêle champ gelé et statut) ne sont pas traités : hors des tâches, aucun n'est un défaut de la clause.
- Noms vérifiés par grep avant de pousser : `Document.supprime_le`, `AuditLog.user/detail/changes`,
  `deposit_document(versionner_si_modifie=)`, `partager_document_avec_client_portail`, `MESSAGE` du gel,
  `Installation.notes`, `AbonnementMonitoring.motif_resiliation/resilie_par`, `ActeContractuel.Type/Statut`.
- Attention : le commit M1 appelle `franchir(motif=)` que seul le commit suivant ajoute ; les deux se plient ensemble.
