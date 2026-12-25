# Chantiers L5, lot 4 — rapport du lot `srv-directeur-2` (25/12/2026)

Branche `lane/l5ch4-srv-directeur-2`, tirée de `origin/dev-l5-chantiers-lot3` (e6b4595e47), dans laquelle sont
fusionnées (fusion, ni rebase ni force) : `origin/lane/l5ch4-srv-directeur` (5b5950178d),
`origin/lane/l5ch4-ecran-directeur` (ec4fae3ed3), `origin/lane/l5ch4-fiche-restes` (8adf9e4970, déjà contenue),
`origin/lane/l5ch4-reserve-conflit` (6210b42208, déjà contenue). Seul conflit des fusions : l'empreinte de
`docs/CODEMAP.md`, recalculée par `scripts/codemap_fingerprint.py --write`.

Aucune PR, aucune fusion dans le lot, aucun déploiement, ni Docker ni base de test, aucune migration, aucune case
cochée. **Rien n'a été vu à l'écran.** Les tests qui demandent une base sont ÉCRITS, NON LANCÉS.

Décision de Reda du 25/12/2026 : le motif du passe-outre est FACULTATIF — tracé s'il est écrit, jamais exigé.

## Par point

| N° | Point | État | Commit |
|---|---|---|---|
| 1 | Plus aucune exigence de motif pour le Directeur (serveur) | FAIT | `1bb6c2037d` (code), `2ee206c207` (tests, contrat, `motif_exige` retiré) |
| 2 | `est_directeur` lit un droit dédié (APOD10/17) | NON FAIT — question 1 | — |
| 3 | Le détail de la fiche sert les étapes offertes au compte | FAIT côté serveur ; l'écran ne les lit pas encore | `907593eb3a` |
| 4 | APOD serveur du plan des chantiers | déjà construits sur la branche, tests retrouvés par grep ; rien à faire | — |
| 5 | Le motif écrit part toujours avec le geste (écran) | FAIT | `3730daffa2` |
| 6 | Relevé des écrans de la fenêtre partagée | FAIT (liste plus bas) | — |
| 7 | Réserve close : « Modifier » au Directeur seul | FAIT | `0459036b7a` |
| 8 | APOD d'écran du plan des chantiers | APOD11, 12, 13 déjà construits ; APOD17 et APOD2 : question 1 | — |

### 1 — motif facultatif (serveur)
Retirés : le 409 `motif_requis` du saut d'étapes (`regles_etape.motif_ou_refus` rend le motif écrit ou `''`), du PV de
réception avant « Installé » (`documents/views_contrats.py::_emission_pv_gardee`), de la suppression d'une intervention
signée ou validée (`views/intervention_liens.py::garder_suppression`). Le motif lu dans le corps (`motif_passe_outre`)
est inscrit au journal s'il est écrit. `test_gel_l5_chantiers.py` et `test_regime.py` : non modifiés (`git diff --stat` vide), non lancés.
Le `motif_requis` de la facturation (annulation de saisie d'un paiement) est une autre règle : non touché.
Tests sans base, lancés verts : `test_saut_sans_motif_passe_et_motif_ecrit_au_journal`,
`test_recul_de_plusieurs_rangs_marque_puis_passe_motive`, `test_f9_emission_tracee_avec_ou_sans_motif`.
Tests à base, NON LANCÉS : `test_acht1500_saut_sans_motif_passe_sans_motif_au_journal`,
`test_acht1500_saut_avec_motif_le_porte_au_journal`, `test_t4_intervention_signee_supprimee_par_le_directeur_motif_facultatif`,
`test_6_mise_en_service_refus_de_rang_marque_pour_le_directeur`, `test_acht1428_emettre_le_pv_avant_installe_par_la_route`,
`test_acht1428_emettre_le_pv_avant_installe_motif_au_journal`.

### 2 — `est_directeur` : NON FAIT
Aujourd'hui `core/passe_outre.py::est_directeur` dit oui au superuser, puis au rôle qui porte `journal_activite_voir`,
sinon au compte hérité `is_admin_role`. APOD10 (délégation des copies chantier) est fait. Ce que demandent APOD1/APOD17 —
ne lire que le droit dédié `passe_outre_directeur` — exige un nouveau droit et une migration des rôles : changement de
droits, non construit. Le lire avant la migration retirerait le passe-outre aux vrais Directeurs.

### 3 — étapes offertes
`GET /installations/chantiers/<id>/` sert `etapes_offertes: [{statut, passe_outre, motif_reouverture}]` (module neuf
`apps/installations/etapes_offertes.py`, contrat `contract_samples/chantier_etapes_offertes.json`). Vide : chantier
annulé, compte sans droit de modifier, chantier clôturé vu par l'équipe. Une étape offerte peut encore être refusée par
l'acompte, une étape bloquante ou un site professionnel (écrit au contrat). Absente de la liste des chantiers.
**Écart avec la consigne :** `frontend/.../statuses.js::etapesOffertes` ne lit AUCUN champ du serveur (il calcule
localement depuis `statut`, `annule`, `directeur`) ; le nom `etapes_offertes` est donc un choix. Reste à faire :
`fiche/ChampStatut.jsx` doit lire ce champ ; `KanbanView.jsx` part de la liste, où il n'est pas servi.
Tests sans base lancés verts : `EtapesOffertesTests` (8). À base, NON LANCÉS : `EtapesOffertesParLaRouteTests` (2).

### 5 et 7 — écran
`lib/passeOutre.js`, `api/axios.js`, `providers/ConfirmProvider.jsx` : « Motif (facultatif) » toujours, envoyé dans le
corps avec l'en-tête ; lecture de `motif_requis` et seconde fenêtre retirées ; `features/crm/bulk.js` l'envoie aussi.
`reception/ReceptionChantier.jsx` : réserve levée ou retirée, « Modifier » au Directeur seul.
Tests : « E7 · réserve close, compte %s : « Modifier » offert = %s », « rejouerSautsPasseOutre : le motif, facultatif,
suit le rejeu s'il est écrit », « motif laissé vide : le geste repart avec la seule marque, sans seconde question ».
Supprimé (comportement retiré) : « le serveur demande un motif jamais écrit… ».

### 6 — motifs obligatoires par règle métier (non changés ; aucun ne passe par la fenêtre commune)
Relevé par grep dans `frontend/src`, règle serveur non revérifiée sauf mention.
- Chantiers : `InstallationDetail.jsx` (`motif_reouverture`, `motif_override_acompte`, `motif` d'annulation),
  `ReceptionChantier.jsx` (retrait d'une réserve), `AnnulerInterventionDialog.jsx`, `AteliersPage.jsx` (rebut, forçage, annulation).
- Ventes et stock : `PaiementsPage.jsx` (annuler la saisie, rejeter), `FactureList.jsx`, `factureList/DialoguesFacture.jsx`
  (abandon du solde, retour), `DevisList.jsx` / `devisList/DevisRow.jsx` (refus), `BonsCommandeFournisseur.jsx`, `stockApi.js` (rebut).
- CRM : `PerduPopover.jsx`, `RelanceEtapeRow.jsx` (perte), `ArretCadenceChamps.jsx`, `SectionPipeline.jsx` (arrêt de cadence).
- Calepinage : `VerdictElectrique.jsx`, `BoutonDevis.jsx`, `ToitureDesign.jsx` (dérogation), `PanneauPertes.jsx`, `Approbation.jsx`.

## Ce qui n'est pas fait / à connaître
- Le motif écrit n'est PAS tracé par ces gestes hors chantiers (leur `passe_outre.tracer` ne reçoit pas `motif=`), relevé
  d'un sous-agent, non revérifié par moi : `crm/fiche_bulk.py:98`, `ventes/views/bon_commande.py:488,915`,
  `ventes/domain/modifiabilite.py:519`, `ventes/domain/ecretage_onduleur.py:688`, `calepinage/services/devis.py:603`,
  `installations/regles_etape.py:256`, `facturation/views/avoir.py:265`, `facturation/views/facture_cycle.py:194`.
- Annulation d'un chantier clôturé : l'écran dit « (optionnel) », le serveur exige le motif (question 2).
- Le test E7 n'a pas été vu rouge avant le correctif ; aucun test de page ne vérifie le corps envoyé par `LeadsPage`.
- `check_forme_code` rouge sur `apps/documents/tests/test_contrats_api.py` (2001 lignes, hérité d'un autre lot, non touché).

## Vérifications lancées (25/12)
flake8 propre ; `lint-imports` 22 kept / 0 broken ; `check_api_shapes` OK (412 + 447) ; `check_ownership` OK ;
`check_tests_source_regex` vert ; 30 tests serveur sans base OK ; eslint 0 erreur ; vitest 206 tests verts (relancés par
moi : `src/providers`, `reception`, `InstallationsPage.cht28`), 376 selon le sous-agent ; `node --test` 37/37.
NON lancés : tout test à base, la suite d'écran complète, le build, le navigateur.

## Questions fermées pour Reda
1. Créer maintenant le droit dédié `passe_outre_directeur` (APOD1, avec migration sur le seul rôle Directeur), pour qu'un
   Administrateur qui a « Voir le journal » ne soit plus traité comme Directeur — ce qui débloque APOD2 et APOD17 : oui / non ?
2. Annulation d'un chantier clôturé : le champ doit-il dire « Motif (obligatoire) », comme le serveur l'exige : oui / non ?
