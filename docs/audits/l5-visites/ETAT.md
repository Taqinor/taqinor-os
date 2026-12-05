# L5 visites — état du chantier (à lire EN PREMIER pour reprendre)

Dernière écriture : 05/12/2026 ~01:00 UTC, session du poste fixe, branche `claude/quizzical-brattain-d981a2`.
**Reprise tentée le 05/12 ~01:40 UTC (session `claude/mystifying-hertz-ae6e53`) — ARRÊTÉE, rien construit** :
quota « Weekly · all models » relu = 74 % (remise à zéro 05/12 10:59 UTC, pas encore rouverte), Fable 97 % ;
k = ⌊(90 − 74 − 10) / 21⌋ = 0 → aucune vague. Disque C: 21 Go libres (≥ 18 : OK). Claims NON prises (bail de 6 h,
elles expireraient avant la réouverture) : à prendre à la reprise (`file:docs/plans/PLAN_AUDIT_LEAD.md app:visites`
+ plans `analyse` (reporting/calendar.py, geo.py) et `chantiers` (InstallationDetail.jsx) qui recevront des tâches ;
`ClientDetailPanel.jsx` n'a AUCUN propriétaire dans `docs/ownership.yml` → `PLAN_AUDIT_TRANSVERSE.md` ou entrée
d'ownership à ajouter). Format du plan propriétaire : tâches v3 complètes (14 clauses, `@model` obligatoire,
`check_taches_cablage.py` bloquant).
**05/12 ~02:10 UTC — Reda : « Lancer maintenant », « arrête-toi pile à 100 % », « lance les autres lanes en parallèle »,
Fable autorisé.** Claims prises (LEAD, TRANSVERSE, ANALYSE, CHANTIERS ; apps visites, crm, reporting, installations).
Groupe AVIS posé dans les 4 plans (commit sur `dev-visites-l5`). Brief commun : dossier de notes partagé
`brief-commun-vague1.md`. Lanes lancées à 75 % de quota, toutes en parallèle (L0 non attendue, contrat donné par écrit) :
L0 `lane/avis-l0` AVIS1-4 sonnet · L1 `lane/avis-l1` AVIS5-9 opus · L2 `lane/avis-l2` AVIS10-13 sonnet ·
L3 `lane/avis-l3` AVIS14-17 sonnet · L4 `lane/avis-l4` AVIS18-19 sonnet · L5 `lane/avis-l5` AVIS20-24 opus ·
L6 `lane/avis-l6` AVIS25-28 sonnet. Reste pour la vague 2 : D-VIS-4 (signature + compte rendu PDF sans prix),
annotation photo, tableau de bord des délais. Fable (97 %) réservé à la critique finale du diff serveur.
Suite : fold `--no-ff` sur `dev-visites-l5`, PR brouillon + Auto-fix, CI, merge par la file ; arrêt dur à 100 %.
**05/12 ~03:20 UTC — point d'étape (quota 78 %, contexte orchestrateur 68 %).** PR brouillon #1601 (`dev-visites-l5`,
Auto-fix allumé). Pliées : L0 (AVIS1-4), L1 (AVIS5-9), L2 (AVIS10-13), L3 (AVIS14-17, plan transverse), L4 (AVIS18-19,
tâches écrites après coup au plan transverse), L5 (AVIS20-24), D4 (AVIS29-31 signature + compte rendu PDF sans prix,
migration 0013). Couture faite par l'orchestrateur : résumé lu par `resume/`, schéma OpenAPI `many=True` (CI rouge
« not callable »), carte visite du lead lit le résumé (check_api_shapes), K10 nommé (CLES_CONTEXTE + completude + signature).
En cours : L6 (AVIS25-28 bureau ; a attendu une autorisation Bash de Reda), L7 (AVIS32-34 : rejeu hors ligne serveur des
4 actions, `conflits` sur planifier-visite du lead, double ligne chatter). Contrôles locaux verts sur la tête 9b4adbacbf :
eslint de tout le front modifié, makemigrations --check (stub weasyprint dans le scratchpad), check_api_shapes, plans.
Reste avant merge : CI verte, critique adverse du diff serveur (Fable, cas a), passer la PR en prête + file.
Points ouverts : darija des messages non relue par un natif ; « détail du devis » en texte libre imprimé tel quel au
compte rendu (un montant tapé y apparaîtrait) ; AVIS24 sans photo de la visite précédente (calque = dernière photo).
**05/12 ~04:00 UTC — REPRENDRE ICI (quota 79 %, contexte orchestrateur 81 %).** Branche `dev-visites-l5`, PR #1601
(brouillon, Auto-fix). Pliés en plus : crit-a (AVIS35-38, critique Fable : 0 bloquant, 7 à corriger), ci-f2 (gardes
front ACRM50/ADOC38/ENF D1), origin/main intégré, D-VIS-1..4 dans decisions.yml (tags `=clé`), « Nouveau fichier car : »
VisiteTab.test.jsx, 28 tâches à preuve en direct passées en `[BLOCKED: code livré … ; preuve en direct due au tour 1]`
(AMET88), CODEMAP §4 + empreinte. Lanes encore en vol, à plier : `lane/avis-crit-b` (AVIS39-42 : updated_at du retour
terrain, savepoint synchroniser_rdv, migration 0014 reprise de l'heure des RDV, YDATA16 select_for_update),
`lane/avis-ci-f1` (vitest MaJournee/Qualification/Wizard/visitesOffline, ADEV73, ADOC38 MaJourneePage, EZ16),
`lane/avis-ci-b` (openapi régénéré + warnings, paramètres de `resume/` déclarés, api-fuzz duree_minutes / visite_prevue_le /
type_message), L6 `lane/avis-l6` (AVIS25-28, peut-être bloquée sur une autorisation Bash). Après chaque pli : tâches
à preuve en direct → même `[BLOCKED…]` ; `codemap_fingerprint.py --write` ; `python scripts/ci_guards.py stage-names`
puis `backend-lint-fast` VERTS AVANT de pousser (leçon : la 1re CI a pris 10 rouges de gardes jamais lancées en local).
Puis push, CI verte, PR prête, `gh pr merge --auto --merge`. Ne pas déployer.
**Prochaine action unique** : après la réouverture de la fenêtre hebdomadaire (05/12 11:00 UTC) ET de l'espace disque,
lancer la vague 1 (figeage fait) (« Lanes prévues » ci-dessous), D1-D4 répondues le 05/12 (`docs/claude-memory/visites-decisions-l5.md`).

## Demande et cadre
- Demande mot pour mot : voir `contrat.md`. Niveau L5 · régime MIXTE lu sur `origin/main@1a7cf659e` (F = 93,
  TT = 46, e2e dédiés acvi/acvi2/acvi3 + ci-visite-chantier-reception, propriétaire unité `lead` →
  `docs/plans/PLAN_AUDIT_LEAD.md`, promesses servies 7 + 3 partielles sur 10 → P = 85 %, mais la demande ajoute des
  capacités neuves → MIXTE).
- Coût annoncé : quota « Weekly · all models » 73 % au départ → k = 0 dans cette fenêtre (tour 0 seulement) ;
  L5 = coût mesuré une fois ≈ 4 600 $ au tarif API pour le calepinage ; Fable à 97 % de sa fenêtre → aucun passage Fable
  avant la réouverture.
- Poste mesuré : 8 cœurs ; **disque C: 2,7 Go libres (99 %)** ; 81 worktrees sous `.claude/worktrees` ; pile
  `acc-*` d'une autre session en marche + `erp-agentique-*`. → AUCUNE lane à worktree possible tant que la place n'est
  pas libérée (doctrine : lanes × 1 Go + 10 Go).
- Types d'agents légers (`lane-legere`, `relecteur-leger`, `verificateur-leger`) : NON offerts à cette session (chargés
  depuis la copie principale qui ne les a pas) → repli `Explore` pour la lecture, `general-purpose` sinon.

## Fait au tour 0
- Recherche : 4 lanes (solaire, terrain, conception, avis réels) → `recherche.md`, `recherche-sources.md`.
- État des lieux : `inventaire.md` (10 promesses, 10 liens manquants).
- Contrat : `contrat.md` (K1-K14, décisions D1-D4).

## Figeage (fait le 05/12, commit 98a7a8f8c5)
- `apps/visites/tests/test_l5_gel.py` + `tests/golden/*.json` (8) : gabarits toiture / point_eau / ci (6 variantes), constantes, TRANSITIONS, droits d'écriture, `gabarit_pour_lead`, qualification, manquants d'une visite vide, relevés purs — 3 tests statiques verts en local ; `GelSelecteursTests` (manquants, `releve_pour_calepinage`, `visite_feu_vert`, `releve_ci_pour_lead`, `contexte_visite_terrain`, `ma_journee`) écrits à la lecture du code, JAMAIS exécutés : leur premier passage est la CI de la vague 1 — un rouge là = corriger l'attendu d'après le code de `1a7cf659e`, jamais le code.
- Aucune lane ne modifie ces fichiers (seule régénération : `L5_GEL_REGENERER=1`, correction voulue nommée au contrat K10).

## Lanes prévues pour la vague 1 (file-disjointes ; à confirmer par `plan_lanes.py` une fois les tâches écrites)
- L0 contrat d'abord (seul sur main) : `contract_samples` visite enrichie (créneau, liens, complétude), lecture
  « visites d'un client / d'un chantier », entrée calendrier.
- L1 visites-serveur : heure + durée (D1), source unique (D2), file hors ligne complète (terminer, qualification,
  jalons, retour), complétude chiffrée, signature + compte rendu (D4), GPS à l'arrivée, surfaces plateforme.
- L2 couture CRM : lead (planification en ≤ 4 gestes avec créneau, carte visite riche), cadence, messages D3.
- L3 couture chantier + fiche client + devis : blocs « Visite technique » (photos, mesures, feu vert) en lecture via
  `visites.selectors`.
- L4 calendrier + carte (`reporting`).
- L5 écrans terrain : Ma journée (carte, semaine, « en route »), visite guidée (sections + « Vérifier »,
  barre d'actions par statut, état de synchro par élément, photos avant / après, annotation).
- L6 écrans bureau : revue à deux volets + clavier + « Demander un complément », planning (semaine × technicien,
  glisser + alternative sans glisser, conflits), tableau de bord (délais lead → visite → devis).

## Valeurs de départ / mesurées
| Valeur | Départ | Mesuré |
|---|---|---|
| c (points par tour) | 21 | — |
| quota au tour 0 | — | 73 % |
