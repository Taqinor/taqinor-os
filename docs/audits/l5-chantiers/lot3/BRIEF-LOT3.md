# Chantiers L5, lot 3 — brief commun des sessions cloud de construction (23/12/2026)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

Tu es une session de CONSTRUCTION. L'orchestrateur (poste fixe de Reda) plie ta branche, pousse la CI, rebâtit la pile
de revue et fait rejuger tes écrans par des relecteurs neufs. Tu ne vois pas la pile : seul ce qui est VU à l'écran par
un relecteur compte comme fait.

## Cadre
- Branche d'intégration : `dev-l5-chantiers-lot3`. Ta branche : `lane/l5ch3-<lot>` (le nom exact est dans ton brief).
  `git fetch origin dev-l5-chantiers-lot3 && git checkout -B lane/l5ch3-<lot> FETCH_HEAD`.
- Un commit par écart ou par tâche, message en français qui nomme la tâche (`ACHT1407 écart 1 : …`), poussé après
  CHAQUE commit (`git push -u origin lane/l5ch3-<lot>`). L'orchestrateur ne lit que tes branches : un travail non poussé
  n'existe pas.
- Tu n'ouvres AUCUNE PR, tu ne fusionnes rien, tu ne déploies rien, tu ne coches rien dans un plan, tu ne prends aucun
  claim de plan (refusés depuis le cloud). Jamais de rebase ni de push forcé.
- Tu ne lances ni Docker ni base de test ni navigateur sur un serveur. Contrôles permis : `npx vitest run <ton test>`,
  `npx eslint <tes fichiers>`, `flake8` + `python -m py_compile` sur tes fichiers Python, `lint-imports` (dans
  `backend/django_core`), les `scripts/check_*.py` des gardes que tu touches,
  `python scripts/check_forme_code.py --base origin/main` (un fichier de plus de 2 000 lignes ne grossit pas),
  `python scripts/check_ownership.py`.
- Modèle : si tu délègues à des sous-agents, chacun porte un modèle explicite (sonnet pour un écran courant, opus pour
  le serveur, les droits et toute relecture) et ce bloc d'ancrage mot pour mot. Aucun nom de modèle dans le code, les
  commentaires ou les messages, sauf la ligne de fin de commit :
  `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Décisions de Reda du 23/12 : `docs/audits/l5-chantiers/lot3/DECISIONS-2312.md` (à lire en entier). Table des tâches
  et des lots : `docs/audits/l5-chantiers/lot3/TACHES.md`. Le texte complet d'une tâche se lit par `grep "<ID> —"` dans
  `docs/plans/` ; s'il n'y est pas encore, la ligne de `TACHES.md` et ton brief font foi.
- Lis aussi `docs/audits/l5-chantiers/lot1/BRIEF-COMMUN.md`, sections « Règles de la campagne » (les 9 règles tiennent)
  et « Vague 2 — règles de couture » (composants, coque, jetons `--ch-*`). Ses sections « Cadre » et `Claude-Session`
  sont périmées.

## Fichiers : chacun son lot
- Tu ne modifies QUE les fichiers que ton brief te donne (et leurs tests). Les fichiers d'un autre lot sont interdits,
  même pour « une ligne ». Si ton écart exige un fichier d'un autre lot, ÉCRIS-le dans ton rapport et passe au suivant.
- Fichiers partagés en AJOUT SEUL (une addition minimale, en fin de bloc, l'orchestrateur résout les conflits) :
  `frontend/src/api/installationsApi.js`, `docs/ownership.yml`, `backend/django_core/apps/installations/urls.py`,
  `frontend/e2e/helpers.js::ECRANS_PLEIN_ECRAN` (lot transverse seulement).
- Migrations de `apps/installations` : SEUL le lot `srv-terrain` en ajoute. Tout autre lot qui croit en avoir besoin
  s'arrête et le dit.

## Le serveur d'abord, le contrat avant l'écran
- Un lot SERVEUR commence par UN commit « contrat » : pour chaque clé nouvelle, le `contract_samples/*.json` mis à jour
  (ou créé) et son test de forme, poussé AVANT toute implémentation. C'est ce commit que les écrans lisent.
- Un lot ÉCRAN travaille en deux temps. Temps A, tout de suite : les écarts de FORME (type a) qui ne demandent aucune
  clé nouvelle. Temps B : les écarts qui lisent une clé nouvelle ; avant de les commencer, `git fetch origin` et lis le
  contrat sur la branche serveur nommée dans ton brief (`git show origin/lane/l5ch3-srv-…:<chemin>`). Si le contrat
  n'est pas encore poussé à la fin du temps A, n'invente RIEN : dis-le dans ton rapport et arrête-toi ; une autre
  session fera le temps B. Une clé absente ou nulle s'affiche « à renseigner » ou le bloc est omis, jamais un chiffre
  inventé.

## Règles qui tiennent (lots 1 et 2)
- Ne pas défaire : D-CHL5-18 (BL et PV sans montant pour le technicien, contrat et quitus fermés), D-CHL5-19 (le
  Technicien remplit les cases, ne modifie ni n'annule), D-CHL5-20 (Commercial et Commercial responsable : lecture de
  l'état seulement ; Admin Ventes garde tout).
- Aucun prix de vente pour un profil sans le droit ; aucun prix d'achat nulle part ; le Directeur n'est jamais bloqué
  par un gel de statut (`core/passe_outre.py`, dialogue commun, jamais réécrit dans un écran).
- Ne modifie JAMAIS `backend/django_core/apps/installations/test_gel_l5_chantiers.py` ni `test_regime.py`. Si ta
  correction fait échouer le gel, ARRÊTE et dis-le : c'est une décision, pas un test à recaler.
- Rien n'est supprimé (un écran rare passe sous « Plus », sa route reste servie). Un chiffre sans donnée dit
  « à renseigner ». Refus dits en clair, avec le champ.
- Multi-société : queryset filtré par `request.user.company`, `company` forcée au serveur. Frontières d'apps : lecture
  d'une autre app par son `selectors.py`, écriture par son `services.py`.
- Pièges connus : une garde d'accès se pose dans `check_permissions`, pas `get_permissions` (garde AUD421) ; un champ
  nommé `*montant*` entre au registre mono-devise (`python scripts/check_money_monodevise.py --write`) ; n'édite pas
  `docs/openapi-schema.yml` à la main ; pas de requête par ligne dans une liste ; un nouveau fichier a un propriétaire
  dans `docs/ownership.yml` ; CSS par jetons `--ch-*` (aucune couleur ni z-index en dur), `:hover` sous
  `@media (hover: hover)` ; aucun `setTimeout(` / `waitForTimeout(` dans un test ; un faux posé par
  `mock.patch(...).start()` a son `addCleanup`.
- LEÇON DU LOT 2 : avant de corriger une valeur, cherche TOUS ses lecteurs (liste, dialogue, carte, PDF, export). Trois
  défauts ont survécu à deux lanes parce qu'un autre lecteur lisait encore l'ancienne source. Écris dans ton rapport la
  liste des lecteurs trouvés.
- Test : dans le module de test EXISTANT du fichier touché ; un test par écart corrigé ; prouvé rouge avant, vert
  après quand tu peux le lancer, sinon dis « non lancé ». Un écart de géométrie pure (px) se teste par ce que jsdom
  peut lire (classe, structure, texte, règle de la feuille), et se DIT « à juger à l'écran ».

## Fidélité : comment travailler un écran
- La maquette fait foi (Reda, 19/12) : ouvre `docs/audits/l5-chantiers/maquettes/<Écran>.dc.html` (textes exacts,
  structure, styles) ET regarde `maquettes/captures/<Écran>.png`. Taille de jugement : celle de la capture.
- Types d'écart : (a) forme, (b) donnée semée (ne compte pas), (c) clé non servie, (d) élément qui attendait Reda. Lis
  `DECISIONS-2312.md` : plusieurs (d) sont maintenant tranchés et se construisent ; d'autres sont « gardés ».
- Le but est FIDÈLE : aucun écart de forme, aucune clé manquante. Ne t'arrête pas à la liste de ton brief : compare
  toi-même le HTML de la maquette à ton composant et ferme ce que tu vois d'autre dans TES fichiers.

## Fini
Tes écarts sont chacun dans un commit poussé avec son test ; eslint / vitest / flake8 verts sur tes fichiers (sorties
citées) ; ton rapport final (12 à 25 lignes) est AUSSI écrit dans `docs/audits/l5-chantiers/lot3/rapports/<lot>.md`,
commité et poussé sur ta branche : par écart, le sha, la commande de contrôle et sa sortie résumée ; les lecteurs
trouvés ; ce qui n'est pas fait et pourquoi ; ce qui reste « à juger à l'écran » ; les fichiers partagés touchés.
