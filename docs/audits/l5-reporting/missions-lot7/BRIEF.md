# Brief commun des lanes — L5 Reporting, lot 7 : ce que les réponses du fondateur débloquent

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

Régime : EXISTANT. Ne suppose jamais qu'une chose manque : cherche-la d'abord (`docs/CODEMAP.md` § 3 et 4, puis grep ciblé).

## 0. Ton dossier
- Worktree ISOLÉ à toi seul. PREMIER geste : `git fetch -q origin l5-reporting/campagne && git checkout -B <ta branche> origin/l5-reporting/campagne`.
- Chemins absolus SOUS ton worktree. À la fin : `git push -u origin <ta branche>`. Pas de PR, pas de merge, pas de coche dans un plan.
- Front : `ln -s /home/user/taqinor-os/frontend/node_modules <ton worktree>/frontend/node_modules` si absent (ne committe jamais ce lien).

## 1. Les décisions (fondateur, 01/01/2027) : `docs/claude-memory/reporting-decisions-l5.md`. LIS-LES. Elles priment sur une maquette.
Mots : Encaissé = argent reçu, date du PAIEMENT, TTC. CA = factures moins avoirs, HT. Signé = devis signé en vigueur, HT, à sa
`date_acceptation`. Taux de signature = signés parmi les devis envoyés sur la période (sélecteur Ventes `taux_acceptation_periode`).
Créances = balance âgée ; un retard compte dès le 1er jour. « MAD », milliers à l'espace.

## 2. Périmètre
- Serveur : `backend/django_core/apps/reporting/**`. Écrans : `frontend/src/pages/reporting/**`, `frontend/src/features/reporting/**`,
  `frontend/src/pages/Reporting.jsx`, `Rapports.jsx`, `frontend/src/api/reportingApi.js`, et les SEULS fichiers que ta mission nomme en plus.
- JAMAIS `apps/ventes`, `apps/facturation`, `apps/crm`, `apps/installations`, `apps/parametres`, un plan, `docs/`. Un besoin
  ailleurs = une ligne dans ton rapport (fichier::symbole, ce qui manque).
- Une définition partagée se LIT chez son propriétaire (`selectors.py`, `selectors_facturation.py`, `facturation/selectors.py`,
  `facturation/recouvrement.py`) ; ne la recalcule pas dans Reporting. Si un total vient d'un sélecteur et sa liste d'une requête
  locale, un test prouve l'égalité au centime, cas limites compris (paiement rejeté, avance sans facture, escompte, avoir).
- Toute lecture est bornée société ET portée du rôle (`services.borner_portee`, `portee_du_role`). Jamais `prix_achat` ni marge
  hors des vues déjà réservées. Jamais de classement de personnes, jamais la commission affichée à la commerciale.
- Aucune migration sauf si ta mission le dit. Étapes du funnel : `STAGES.py`.

## 3. Méthode
1. Test d'abord (rouge, puis vert), dans un fichier de tests existant du module quand il y en a un ; un module NEUF a UN fichier de
   test neuf, nommé d'après le module (jamais un identifiant de tâche dans le nom). Aucun fichier au-delà de 2 000 lignes, aucune fonction
   au-delà de ~60 lignes.
2. Un endpoint a : `@extend_schema` avec une réponse TYPÉE (`inline_serializer`), ses paramètres déclarés, un refus 400 nommé en français pour
   une date illisible (jamais un 500, jamais ignoré), ses permissions explicites. Patron : `reports_chantier.py`, `query_params.py`.
3. Un écran : composants de `frontend/src/ui` et socle `frontend/src/features/reporting/socle` (usePeriode, SelecteurPeriode, BoutonExport,
   VoirEnTableau, formats) et `pages/reporting/KpiCard.jsx`, `Table.jsx`. Aucune couleur en dur, clair ET sombre, 3 tailles de texte au plus,
   390 px sans défilement de côté, cibles ≥ 24 px. Quatre états : chargement, vide expliqué, erreur « Réessayer », rempli ; jamais 0 pour un échec.
   Textes en français simple, accents compris ; aucun code brut ; pas de tiret cadratin dans un texte d'écran.
4. Commits courts en français : « <exigence> — <ce que ça change pour l'utilisateur> », terminés par :
   `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` puis `Claude-Session: https://claude.ai/code/session_01XrNECFkSs2SUs18VMGFwEW`.

## 4. Contrôles
- Python : `/tmp/claude-0/s/091843035762/scratchpad/venv/bin/flake8 --max-line-length=120 <fichiers>`.
- Tests serveur : `/tmp/claude-0/s/091843035762/scratchpad/tl.sh <TA base> apps.reporting.<module>` depuis ton worktree (ta base est donnée
  dans ta mission, n'en prends pas une autre ; `--keepdb` ; journal dans scratchpad/<base>.log).
- Tests écran : `npx vitest run <tes fichiers>` et `npx eslint <tes fichiers>` depuis `frontend`.
- Ne régénère PAS `docs/api-contracts.md`, le schéma OpenAPI ni CODEMAP : l'orchestrateur le fait à l'assemblage.
- Machine partagée (4 cœurs, 15 Go) : un seul test à la fois, jamais la suite entière, jamais Docker.

## 5. Rapport : 15 lignes au plus (branche, SHA de tête, par exigence fait / contesté / impossible avec le test et sa sortie, ce qui n'est
PAS vérifié, demandes pour d'autres propriétaires).
