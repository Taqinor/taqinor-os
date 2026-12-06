# Calepinage L5 — reprendre ici (état au 06/12/2026, 00 h UTC)

Note de passation de la session du 04-05/12 (lots 11 à 21). À lire en premier par la session suivante.

## Ce qui est fusionné sur `main` (rien n'est déployé depuis le lot 11)
- Lots 11 à 20 (PR #1621 = lot 20, fusionnée le 05/12 à 23 h 09 UTC) et le niveau de règles 15 (PR #1606, migration ventes 0165).
- Déploiement = Reda (`scripts/deploy-prod.ps1`). `RETRAIT_COUPURES_LE` vaut le 06/12/2026 00:00 Africa/Casablanca : un devis signé
  électroniquement entre cet instant et le déploiement réel serait classé « signé après ». À redire à Reda tant que ce n'est pas déployé.

## Lot 21 — branche `dev-lot21` (worktree `C:/dev/taqinor-os/.claude/worktrees/lot20-integration`)
Pliées (tête bcbea081c au moment de la note) : `lot21/assemblage`, `lot21/onduleur-copie-2`, `lot21/outil-toit-4`, `dev-lot19` (coches,
traces, rapports), `lot21/resultats-grille-2`, `lot21/ecrans-relecteurs-3`.
- BLOQUANT connu avant d'ouvrir la PR : `test_calx359_bom_fixation.py::LignesDeFixationTest::test_rejoue_exactement_l_exemple_committe`
  rouge (ligne « Vis de rangée » ajoutée à `contract_samples/calepinage_fixation_bom.json`). La lane `lot21/ecrans-relecteurs-4` doit le
  corriger : plier cette branche, puis ouvrir UNE PR `dev-lot21` → `main`, Auto-fix, `gh pr merge <n> --repo Taqinor/taqinor-os --auto`.
- NON pliées, à décider : `lot21/coupures-restantes` + `lot21/coupures-goldens` (coupures n° 4 et 7 ; goldens à vérifier sous Linux ;
  utiliser une constante de date À PART, jamais `RETRAIT_COUPURES_LE`) ; `lot21/simulation-vitesse-2` (ÉCARTÉE : aucun gain de temps
  prouvé et elle sort des appels du compteur de `test_calx389_budget_simulation`).
- Critiques du lot 21 : `docs/audits/l5-calepinage/lot20/critique-lot21-{a,b,c,d,e,f}.md`. Restes « à corriger » non traités :
  `services/rapport/pompage.py::_RESERVES` ne traduit que 5 réserves (PDF anglais) ; `EtapeResultats.jsx::DevisSansEcart` ne nomme pas
  le devis quand la conception est incomplète (le serveur ne le sert pas) ; restes de vocabulaire « désigné » dans les autres messages de
  resynchronisation ; épingles `family/tilt/azimuth/margin` gardées sur toit plat après `clearEditorState`.
- Changement visible client du lot 21 à annoncer à la fusion : modules équipés d'optimiseurs exemptés de l'affinage des diodes
  (production annuelle ≈ +1,4 % sur les devis concernés) ; un devis généré depuis un calepinage copié reprend l'onduleur de l'original
  s'il convient (D-ACAL-205).

## Décisions du fondateur du 05/12 (dans `docs/audits/decisions.yml`)
D-ACAL-201 à 204 (écran Résultats, pastille « De la consommation ») et D-ACAL-205 à 208 (onduleur de la copie s'il convient ; essai à
blanc d'abord pour les niveaux 1-13 ; date gardée pour la coupure n° 13 ; tuile PVGIS qui disparaît).

## Question à poser à Reda (outil de question, recommandation en premier)
Essai à blanc du niveau 15 joué sur un clone de la copie anonymisée : `docs/audits/l5-calepinage/lot20/essai-a-blanc-niveau-15.md`.
173 devis aux niveaux 1 à 13 (56 envoyés, 7 acceptés, 5 refusés, 105 expirés, aucun signé électroniquement) ; 127 verraient un chiffre
bouger (économie avec batterie ≈ 2 %, cumul de trésorerie ≈ 6 %, retour sur investissement, production ≤ 3,6 %) ; puissance, nombre de
panneaux et total TTC ne bougent pour aucun. Réserve : 4 devis sur 180 diffèrent entre deux passages (cause non établie) ; PDF réel non
comparé. → Demander : basculer les niveaux 1-13 (migration à part), ou les laisser. Autres questions encore ouvertes :
`docs/audits/l5-calepinage/lot20/questions-ouvertes.md` (points 5 à 10) et critique e (onduleur désigné à la main puis copié ; onduleur
repris hybride qui fait basculer « avec batterie »).

## Preuves en direct
- Plan : 849 cochées, 418 « code livré, preuve due », 103 à construire (`docs/plans/PLAN_AUDIT_CALEPINAGE.md`).
- Enregistrement du jour : `docs/audits/acceptation/ACAL/2026-12-05-2a28c75b2.{md,results.json}` ; commande de coche : script
  `cocher06.py` (scratchpad de l'ancienne session — le recopier dans le dépôt de travail avant qu'il disparaisse, ou le réécrire).
- Traces à faire vérifier par un `verificateur-leger` opus/high avant toute coche : `preuves-R36.md` (ACAL711, 694, 712, 710),
  `preuves-R38.md` si présente.
- Non cochables, geste connu (rapports `lot11/verification-preuves-lot20-{d,e,f}.md`) : ACAL578 (rejouer une fois le correctif servi par
  la pile), ACAL495 (PUT `zones_types` avec sauvegarde/restauration, D-ACAL-182), ACAL834 (PDF après simulation, `kwc` dans l'appel
  pompage), ACAL569, ACAL562, ACAL811-suite, ACAL712 (section Verdict du mode guidé absente — défaut ou clause à préciser).
- Pile de revue `C:/dev/taqinor-pile-revue` : sert encore le lot 18 (`code-555d628df`, migration 0164). La rebâtir sur `main`
  (`bash rebatir.sh origin/main`) AVANT de rejouer les corrections des lots 19 à 21. Objets d'essai laissés : leads 1776-1792,
  calepinages 502-518, devis 706.

## Règles de travail (inchangées)
Orchestrateur seulement ; `lane-legere` / `relecteur-leger` / `verificateur-leger` avec modèle et effort explicites ; un agent à worktree
par message ; ≤ 5 tâches par lane ; brief commun `docs/audits/l5-calepinage/lot11/brief-commun.md` ; environ 8 agents en permanence ;
la CI est la première barrière, pas de docker local en barrière ; une branche, une PR, Auto-fix, file de fusion ; arrêt à la fusion ;
aucun montant ni nom de client dans les rapports ; jamais la production ; coche seulement sur verdict « sans réserve » (ou « avec test
nommé », D-ACAL-183) d'un vérificateur opus ; budgets, goldens (Linux seulement) et listes d'exceptions jamais relevés ; coût mesuré à
chaque fusion par `cout_session.py` (783 $ à la fusion du lot 20 pour la session du 04-05/12).

## Ajout de fin de session (06/12, après l'ouverture de la PR)
- La PR du lot 21 est OUVERTE : Taqinor/taqinor-os#1629 (`dev-lot21`, tête b0816f77a + ce qui suit), Auto-fix allumé, fusion automatique
  armée. `lot21/ecrans-relecteurs-4` y est pliée (test de contrat fixation corrigé, verdict batterie ↔ onduleur qui nomme la fiche,
  bandeau des écarts de visite). L'ancienne session la suit ; si elle est fermée, reprendre le suivi.
- Cette note et la trace R38 vivent sur la branche `dev-lot19` (poussée sur origin, PAS dans la PR pour ne pas relancer sa CI) : la plier
  dans le lot suivant (`git merge --no-ff origin/dev-lot19`).
- Trace `preuves-R38.md` (ACAL979, 698, 877 annoncées prouvées avec un cas non joué ; ACAL1171, 807 partielles) : à faire vérifier.
  ACAL807 demande une pompe à courbe au catalogue de la pile (D-ACAL-182, sauvegarde/restauration).
- `lot21/coupures-goldens` : la lane n'avait pas rendu son résultat à la fermeture ; regarder si la branche existe sur origin avant de
  relancer.

## Complément pratique (ce que l'ancienne session savait et n'avait pas écrit)
### Mécanique
- Plier une lane : `git fetch -q origin <branche> && git merge --no-ff FETCH_HEAD` — UNE référence à la fois (deux références d'un coup
  ont donné une fusion pieuvre avec conflit). Les lanes poussent par `git push origin HEAD:refs/heads/<branche>`.
- Gardes hôte avant chaque poussée (`PYTHONIOENCODING=utf-8`) : `check_forme_code.py --base origin/main`, `check_tests_source_regex.py`,
  `check_test_placement.py --base origin/main`, `check_decisions.py`, `codemap_fingerprint.py --check`.
- File de fusion : `gh pr merge <n> --repo Taqinor/taqinor-os --auto` (PAS `--merge` : refusé, la stratégie vient de la file).
  Journal d'un job rouge : `gh api repos/Taqinor/taqinor-os/actions/jobs/<id>/logs` puis grep `FAIL:|ERROR:|FAILED \(`.
- Conflit sur `docs/CODEMAP.md` : `git checkout --theirs docs/CODEMAP.md ; python scripts/codemap_fingerprint.py --write ; git add ;
  git commit --no-edit ; --check`. Conflit sur `decisions.yml` / mémoire : ce sont des ajouts des deux côtés, garder les deux.
- Les coches de `dev-lot19` avaient touché `PLAN_AUDIT_DEPLOY.md` et `PLAN_AUDIT_TRANSVERSE.md` (conflit au pliage) : la version de
  `main` a été gardée pour ces deux fichiers ; vérifier que l'outil de coche ne les réécrit pas.
- Coche : `A=$(python -c "import json; d=json.load(open('docs/audits/acceptation/ACAL/2026-12-05-2a28c75b2.results.json',encoding='utf-8'));
  print(' '.join(f\"{t}={e['trace'].split('/')[-1]}\" for e in d['etapes'] for t in e['taches']))")` puis
  `python docs/audits/l5-calepinage/lot21/outils/cocher06.py 2a28c75b2 "preuves en direct lots précédents" "<phrase>" $A ACALxxxx=preuves-Rnn.md …`
  (≈ 5 min, à lancer en arrière-plan), puis `git add -A docs && git commit`. Un nouvel enregistrement daté sera à ouvrir pour le 06/12.
- Sur ce poste : Django n'est pas installé hors d'un venv `.venv_test` (certains worktrees) ; `weasyprint` ne s'importe pas ; les tests à
  base ne tournent pas → la CI tranche. Les agents se bloquent parfois sur une demande de permission : seul Reda peut y répondre.
- Mesure du coût : `python .claude/skills/go-deep/outils/cout_session.py "<dossier des transcripts de la session>"`.

### Règles de la pile de revue
- UN seul relecteur à la fois lance des simulations ; UN seul écrit les réglages société (sauvegarde avant, restauration prouvée après,
  D-ACAL-182). Chaque relecteur n'écrit que dans `tmp/preuves/R<n>/` et que sur ses propres objets. Jamais d'envoi de devis.
- `pompage_dernier` du calepinage 500 a été écrasé par R34 (non restaurable). Objets d'essai jusqu'au lead 1793, calepinage 520, devis 707.

### Signature électronique et dates
- `apps/ventes/domain/regles_calcul.py` : `RETRAIT_COUPURES_LE`, `_signe_electroniquement_avant_retrait`, `_ouvert_hors_signature_anterieure`.
  Un devis au niveau 15 est toujours ouvert (ligne `regles_au_moins`) AVANT le garde de signature : un test qui veut « signé avant »
  doit poser `regles_calcul=14` (la migration 0165 ne monte jamais un devis signé ni envoyé).
- Coupures n° 4 (`schema_electrique_ouvert`) et n° 7 (`schema_ats_srm_ouvert`) : si elles sont retirées, les devis envoyés gagnent le
  schéma électrique, l'annexe par option (+1 page) et ATS / « Compteur SRM » → à annoncer à Reda ; constante de date À PART.
- La lane `lot21/coupures-goldens` était ENCORE VIVANTE à la fermeture (en attente d'un conteneur Linux) : elle peut encore pousser.

### Constats non traités
- R36 : l'écran Résultats arrondit une garantie servie à 84,9 en « 85 % » (PDF et API disent 84,9) ; le « % » passe seul à la ligne ;
  mode guidé › Électrique sans section Verdict (clause d'ACAL712) ; tableau de 25 lignes du PDF sans en-tête répété.
- R38 : « 13 comptés contre 16 lignes marquées » (ACAL698) ; JSON et clés brutes dans le tableau des réglages ; en-tête
  « 6 / 30 panneaux » sur le calepinage 519 ; deux 403 en console à l'ouverture de l'onglet Pompage.
- Plus anciens : texte de verdict peu contrasté (ACAL811) ; cause de la ligne de compatibilité seulement derrière « ? » ; champs
  désactivés non grisés (ACAL572) ; lien du lexique sans ancre ; cotes qui se chevauchent sur une copie rouverte ; `removeCells` en
  mode libre ne met pas à jour la note « Panneau retiré » ; branche `else` morte dans `raccordement.py::_verdict_desequilibre`.
- Essai à blanc du niveau 15 : 4 devis sur 180 diffèrent entre deux passages (cause non établie) ; le devis 61 ne se rend plus du tout.
- Questions du critique e pour Reda : onduleur désigné À LA MAIN sur l'original puis copié = imposé sans contrôle (est-ce voulu ?) ;
  onduleur repris hybride qui fait basculer le devis « avec batterie » sans geste du vendeur.
