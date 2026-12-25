# Chantiers L5, lot 4 — rapport du lot `srv-directeur` (24/12/2026)

## EN TÊTE — état au 24/12/2026, après la contre-vérification de l'orchestrateur (commit 66765fb432)
- **Plus aucun recalage du gel K10 demandé.** Le 409 `motif_requis` posé par dd7f002537 est RETIRÉ : le motif du
  passe-outre est TRACÉ s'il est écrit, JAMAIS exigé. `test_gel_l5_chantiers.py` et `test_regime.py` sont identiques à
  `origin/dev-l5-chantiers-lot4` (`git diff --stat` vide). Relu, non lancé : ses trois attentes « en-tête seul ⇒ 200 »
  (l.255-259, l.266-270, l.447-454) tiennent, et la ligne des champs gelés commence toujours par « Passe-outre du
  directeur : Modification des champs gelés du chantier clôturé <réf> ».
- **Ce que la branche avait durci, et qui ne l'est plus :** champs gelés d'un chantier clôturé, suppression d'un
  chantier, réouverture, annulation. Aucun de ces quatre gestes n'exigeait le motif du dialogue sur `main`.
  **Ce qui exigeait déjà un motif sur `main` et le garde :** `motif_reouverture` (réouverture) et `motif` (annulation
  d'un chantier clôturé), exigés par `services.verifier_reouverture_cloture` / `verifier_annulation_cloture`.
- **Mécanisme commun :** `core.passe_outre.franchir` inscrit `motif=` ou, à défaut, `motif_ecrit(request)` (corps,
  `motif_passe_outre`) ; `exiger_motif`, `franchir_motive`, `CLE_MOTIF_REQUIS` supprimés (grep : plus aucun appelant).
- **LIMITE À CONNAÎTRE (G1 n'est fermé que côté serveur) :** l'intercepteur `frontend/src/api/axios.js` n'envoie le
  motif du dialogue que sur un 409 `motif_requis` (`rejeuAvecMotif`). Ces quatre gardes ne le demandant plus, le motif
  écrit à l'écran n'arrive PAS au serveur tant que l'écran ne le pose pas dans le corps dès le premier rejeu
  (`motif_passe_outre`). Fichier hors de ce lot : non modifié.
- **APOD10 / APOD17 (« Voir le journal » fait un Directeur) : ARRÊT. Réponse de Reda du 24/12/2026 (question
  interactive) : « Attendre APOD1 » — `est_directeur` n'est PAS modifiée dans ce lot.** Le critère voulu par
  les deux tâches est le droit dédié `passe_outre_directeur` (D-APOD-1 = marque_dediee), que pose APOD1 : code au
  registre des rôles, migration de données `roles 0017` sur le rôle système Directeur, garde d'octroi dans
  `RoleSerializer` et dans l'import de configuration, `useEstDirecteur` côté écran (APOD2). Rien de cela n'est sur la
  branche (`grep passe_outre_directeur` hors tests : 0). Changer `est_directeur` sans la migration retirerait le
  passe-outre à tout Directeur réel ; c'est un changement de droits avec migration, hors des fichiers du lot.
- Tests à base : ÉCRITS, NON LANCÉS (ni Docker ni base ici). Lancés et verts : flake8, `py_compile`, `lint-imports`
  (22 kept, 0 broken), `check_forme_code`, `check_api_shapes`.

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

## Suite 3 — critique adverse du lot 4 : G1 (motif perdu) et M3 (une trace pour deux gardes)
Branche à jour de `origin/dev-l5-chantiers-lot4` (2c4f857ed5, vérifié par `git merge-base --is-ancestor`). Les commits
6a38d1b5a4 (M1) et 15c236f1e4 (`franchir(motif=)`) sont TOUS DEUX sur `origin/lane/l5ch4-srv-directeur`
(`git branch -r --contains`) : à plier ensemble. Contrôles lancés, verts : flake8, `py_compile`, `lint-imports`
(22 kept, 0 broken), `check_forme_code`, `check_api_shapes`. Aucun sous-agent (un seul écart, fichiers communs).
- **G1 — FAIT, commit dd7f002537.** Une seule source, `core/passe_outre.py` : `CHAMP_MOTIF`, `CLE_MOTIF_REQUIS`,
  `motif_ecrit(request)`, `exiger_motif(...)` (409 marqué + `motif_requis: "motif_passe_outre"`, même forme que le
  saut d'étapes du lot 3) et `franchir_motive(...)`. Lue par les quatre gardes : champs gelés
  (`serializers_gel_cloture.verifier_gel_cloture` exige le motif, `tracer_champs_geles` l'inscrit), suppression
  (`suppression_chantier.supprimer_chantier`), réouverture et annulation (`garder_reouverture`, `garder_annulation`).
  Réouverture et annulation gardent leur propre motif (exigé par le service) ET exigent celui du dialogue : les deux
  sont dans la ligne (« … (motif de réouverture : X) — motif : Y »). L'écran n'a rien à changer : sur `motif_requis`
  l'intercepteur commun renvoie le motif déjà écrit, sans seconde question.
- **M3 — FAIT, même commit.** Un PATCH qui change un champ gelé ET rouvre : le premier 409 annonce les deux effets,
  le oui motivé écrit UNE ligne (« Réouverture… ; Modification des champs gelés… », `changes` = client + statut).
- **Tests écrits (non lancés)** — `tests_aud326_cloture_gelee.py` :
  `ClotureGeleeTests::test_recul_directeur_entete_sans_motif_409_motif_requis`,
  `AnnulationChantierClotureTests::test_annulation_entete_sans_motif_409_motif_requis`,
  `ChampsGelesPasseOutreTests::test_directeur_entete_sans_motif_409_motif_requis`,
  `::test_client_et_reouverture_un_seul_passe_outre_une_seule_ligne` ; les trois « passe et est journalisé » relisent
  le motif au journal ; refus du Responsable inchangés (403 / 400, vérifiés avec l'en-tête ET un motif).
  `tests_aud304_suppression_chantier.py` : `SuppressionChantierPasseOutreTests::test_entete_sans_motif_409_motif_requis`,
  les huit suppressions avec en-tête envoient maintenant le motif, le motif est relu dans la ligne.
- Noms vérifiés par grep : `r.data['motif_requis']` (même lecture que `tests_critique_tour3.py:241`),
  `Installation.annule/notes`, `StockReservation.active`, `AuditLog.detail/changes/user`.
- **Non vérifié :** tout test à base ; les tests d'écran et e2e qui envoient l'en-tête d'emblée sur ces quatre gestes
  (hors de mes fichiers) ; un DELETE dont le corps porte le motif, côté navigateur (axios envoie bien `data` sur un
  DELETE, non rejoué ici).
- **CHOIX :** `franchir` (sans motif) reste tel quel pour les autres modules (factures, actes) ; seule
  `franchir_motive` exige le motif. Les étendre est hors de ce lot.
- **CHOIX :** `regles_etape.py` et `intervention_liens.py` (lot 3) gardent leurs constantes `CHAMP_MOTIF_SAUT` /
  `CLE_MOTIF_REQUIS` de même valeur ; les faire lire `core.passe_outre` est à faire par leur lot.
- **Tests ACTR31, 32, 90 :** hors de mes fichiers (lot `contrats-onglet`), NON relus par moi.

## Suite 4 — motif non exigé (remplace la partie « 409 motif_requis » de la Suite 3)
- Tests réécrits (non lancés) : `tests_aud304…::test_entete_sans_motif_passe_et_la_ligne_n_en_porte_pas`,
  `tests_aud326…::ClotureGeleeTests::test_recul_directeur_entete_sans_motif_de_dialogue_passe`,
  `::AnnulationChantierClotureTests::test_annulation_entete_sans_motif_de_dialogue_passe`,
  `::ChampsGelesPasseOutreTests::test_directeur_entete_sans_motif_passe_ligne_sans_motif`. Les tests « avec motif ⇒ le
  motif est relu dans la ligne » et le test M3 (une seule ligne pour client + réouverture) sont gardés.
- `franchir` lit maintenant le motif du corps pour TOUS ses appelants (factures, actes…) : ajout seul, rien d'exigé.

## Suite 5 — arrêt de la session (25/12/2026), reprise par une autre

- **Fait et poussé.** Fusion de `origin/dev-l5-chantiers-lot3` (e6b4595e47) : commit 268682fcea (seul conflit : la ligne d'empreinte de `docs/CODEMAP.md`, recalculée par `codemap_fingerprint.py --write`). Point 1 : commit 0be6c18eb1 — plus aucun 409 `motif_requis` dans `apps/installations` ni `apps/documents` (saut et recul `regles_etape.motif_ou_refus`, suppression d'intervention `garder_suppression`, PV avant « Installé » `_emission_pv_gardee`) ; le motif écrit est tracé, absent la ligne n'en porte pas. Contrôles passés : flake8, py_compile, lint-imports (22 gardés, 0 cassé), check_api_shapes, check_ownership. **Aucun test avec base exécuté.** `check_forme_code` signale `apps/documents/tests/test_contrats_api.py` (2001 lignes) : fichier venu de la fusion du lot 3, non touché ici.
- **À faire par l'écran (sinon vitest rouge au pli).** Le contrat `chantier_changer_statut.json` n'a plus `saut_motive.exemple_409_sans_motif` ni `pv_reception_avant_installe.exemple_409_sans_motif` ; le lisent encore `frontend/src/providers/ConfirmProvider.alternative.test.jsx:61` et `frontend/src/pages/installations/InstallationsPage.cht28.test.jsx:861,871` (branche `lane/l5ch4-fiche-restes`).
- **Reste, non commencé.** Motifs encore exigés et laissés tels quels : `motif_reouverture` et `motif_override_acompte` (figés par le gel K10, `test_gel_l5_chantiers.py` l.240 et l.326 : décision à prendre), motif d'annulation d'un chantier clôturé (déjà sur main, laissé pareil). Point 2 (`est_directeur`) : NON fait, Reda a répondu « Attendre APOD1 ». Point 3 (étapes offertes servies par la fiche) : non commencé — `etapesOffertes` de l'écran calcule en local et n'attend aucun champ ; nom proposé `etapes_offertes` (`{statut, libelle, passe_outre}`). Point 4 (APOD suivantes) : non commencé.
