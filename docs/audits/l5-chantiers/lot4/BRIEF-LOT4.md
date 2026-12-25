# Chantiers L5, lot 4 — brief commun des sessions cloud de construction (24/12/2026)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

Le lot 4 vide les tâches encore ouvertes du plan Chantiers qui ne sont PAS dans le lot 3 : le passe-outre du Directeur
(APOD10 à APOD17) et le dossier contractuel d'un chantier (ACTR45 à ACTR49, ACTR70 à ACTR77). Le lot 3 (fidélité des dix
écrans) continue en parallèle dans d'autres sessions, sur `dev-l5-chantiers-lot3`.

## Cadre
- Branche d'intégration du lot 4 : `dev-l5-chantiers-lot4` (elle part de la tête du lot 3 et le contient). Ta branche :
  `lane/l5ch4-<lot>` (nom exact dans ton brief) :
  `git fetch origin dev-l5-chantiers-lot4 && git checkout -B lane/l5ch4-<lot> FETCH_HEAD`.
- Tout le « Cadre », « Fichiers : chacun son lot », « Le serveur d'abord, le contrat avant l'écran » et les règles de
  test de `docs/audits/l5-chantiers/lot3/BRIEF-LOT3.md` s'appliquent tels quels (lis-le EN ENTIER), en remplaçant
  `lot3` par `lot4` et `l5ch3` par `l5ch4` : un commit par tâche, poussé après chaque commit ; aucune PR, aucune
  fusion, aucun déploiement, aucune case cochée dans un plan, aucun claim ; jamais de rebase ni de push forcé ; ni
  Docker ni base de test.
- Le texte complet de chaque tâche (clauses « fini quand », fichiers, tests attendus) est dans
  `docs/plans/PLAN_AUDIT_CHANTIERS.md` : `grep -n "<ID> —" docs/plans/PLAN_AUDIT_CHANTIERS.md`. Il fait foi. Une tâche
  n'est faite que si SA clause « fini quand » est prouvée par un test que tu as lancé.
- Vérifie d'abord, pour chaque tâche, qu'elle n'est pas déjà faite sur la branche (le lot 3 a pu la couvrir) : si oui,
  prouve-le par un test existant et dis-le, sans rien réécrire.
- Aucune migration dans ce lot. Si une tâche semble en exiger une, arrête-toi sur cette tâche et dis-le.
- Fichiers que le lot 3 modifie en ce moment (`apps/installations/services.py`, `views/installation.py`,
  `frontend/src/pages/installations/InstallationDetail.jsx`, `InstallationsPage.jsx`) : changement MINIMAL, et refais
  `git fetch origin && git merge --no-ff origin/dev-l5-chantiers-lot4` avant chaque poussée.
- Règles à ne pas défaire : le Directeur n'est jamais bloqué par un gel de statut (seule source `core/passe_outre.py`,
  dialogue commun `frontend/src/lib/passeOutre.js`) ; rien n'est supprimé en base ; aucun montant sans le droit, aucun
  prix d'achat nulle part ; un acte signé ne change plus sauf par le Directeur.
- Sous-agents : lance-en un par morceau à fichiers disjoints, en parallèle, sans plafond ; modèle explicite (sonnet
  pour un écran, opus pour le serveur et les droits) et le bloc d'ancrage mot pour mot ; relis chaque diff.
- Rapport : `docs/audits/l5-chantiers/lot4/rapports/<lot>.md` — par tâche : FAIT (commit, test lancé et sa sortie) /
  DÉJÀ FAIT (preuve) / ARRÊT (pourquoi), puis ce que tu n'as pas vérifié.

## Les quatre lots (fichiers disjoints)
| Lot | Tâches | Fichiers |
|---|---|---|
| `srv-directeur` | APOD10, APOD14, APOD15, APOD16, et la part serveur d'APOD13 | `backend/django_core/core/passe_outre.py`, `apps/installations/{services.py, suppression_chantier.py, serializers_gel_cloture.py, views/installation.py, views/stage_config.py}`, `apps/ged/`, `apps/monitoring/services.py`, contrat `chantier_suppression_etapes.json` ; dans `apps/documents/views_contrats.py` la SEULE délégation d'APOD10, poussée en premier |
| `ecran-directeur` | APOD11, APOD17, et la part écran d'APOD13 | `frontend/src/pages/installations/{InstallationDetail.jsx, ChampClientChantier.jsx, SupprimerChantierDirecteur.jsx}` et leurs tests, `frontend/src/hooks/useHasPermission.js` |
| `contrats-onglet` | APOD12, ACTR45, ACTR46, ACTR47, ACTR70, ACTR71, ACTR72, ACTR73, ACTR74, ACTR75, ACTR76, ACTR77 | `frontend/src/pages/installations/contrats/` (sauf `ActePublicPage.jsx` et `actePublicTextes.js`), `frontend/src/components/ApercuWhatsAppDialog.jsx`, `apps/documents/` (contrat `acte_contractuel.json`, `contrats/`, `views_contrats.py` hors la délégation d'APOD10) — douze tâches sur un même fichier : trois vagues de quatre, jamais deux agents à la fois sur `ContratsChantier.jsx` |
| `acte-public` | ACTR48, ACTR49 | `frontend/src/pages/installations/contrats/{ActePublicPage.jsx, actePublicTextes.js}`, leur part de `SignatureActe.test.jsx`, `frontend/src/router/index.jsx` (ajout seul) |
