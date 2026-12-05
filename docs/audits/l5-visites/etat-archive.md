# L5 visites — archive des points de reprise

## Tour 0 et vague 1 (05/12/2026, jusqu'à 04:00 UTC)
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


