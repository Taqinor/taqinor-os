# Chantiers L5, lot 2 — brief commun des agents (21/12/2026, poste fixe)

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

Lis aussi `docs/audits/l5-chantiers/lot1/BRIEF-COMMUN.md`, sections « Règles de la campagne » (les 9 règles tiennent
toutes) et « Vague 2 — règles de couture » (composants de la fiche, coque, jetons `--ch-*`, routes serveur). Les sections
« Cadre » et la ligne `Claude-Session` de ce fichier-là sont PÉRIMÉES : ce qui suit les remplace.

## Cadre du lot 2
- But : rapprocher les dix écrans de la maquette (`docs/audits/l5-chantiers/maquettes/`, fait foi, Reda 19/12) et servir
  les données qui leur manquent. On ne refait ni la recherche, ni l'inventaire, ni les écrans.
- Branche d'intégration : `dev-l5-chantiers-lot2`. Une lane à worktree part d'elle
  (`git fetch origin dev-l5-chantiers-lot2 && git checkout -B lane/l5ch2-<id> FETCH_HEAD`), commite UNE tâche par commit,
  pousse après chaque commit (`git push -u origin lane/l5ch2-<id>`), ne fusionne rien, ne coche rien dans un plan.
- Chaque commit finit par la ligne exacte : `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Aucun nom de
  modèle ailleurs.
- Texte complet d'une tâche : grep `<ID> —` dans le plan nommé par ta mission ; à lire EN ENTIER. Le tri du 21/12
  (`docs/audits/l5-chantiers/lot2/TRI.md`) dit, par tâche, ce qui est déjà là et quels fichiers toucher.
- Contrôles permis dans une lane : `flake8` + `python -m py_compile` sur tes fichiers Python ; `npx eslint <tes
  fichiers>` et LE test vitest que tu écris (node_modules : jonction vers
  `C:\dev\taqinor-os\.claude\worktrees\vdab-revue\frontend\node_modules`, n'y installe rien) ; les `scripts/check_*.py`
  des gardes que tu touches ; `python scripts/check_forme_code.py --base origin/main` (un fichier de plus de 2 000
  lignes ne grossit pas). PAS de Docker, pas de base de test, pas de build, pas de navigateur : la CI et la pile de
  revue de l'orchestrateur jugent le reste.
- Test : dans le module de test EXISTANT du fichier touché ; un test par défaut corrigé ; prouvé rouge avant, vert après
  quand tu peux le lancer (vitest), sinon dis « non lancé ».

## Décisions de Reda à ne pas défaire (19/12)
- D-CHL5-19 : le Technicien remplit les cases, ne modifie ni n'annule (garde `FicheReserveeAuBureau`).
- D-CHL5-20 : Commercial et Commercial responsable lisent l'état seulement ; Admin Ventes garde tout.
- D-CHL5-18 : bon de livraison et PV en version sans montant pour le technicien ; contrat et quitus fermés.
- Aucun prix de vente pour un profil sans le droit (figé n° 13) ; aucun prix d'achat nulle part ; le Directeur n'est
  jamais bloqué (`core/passe_outre.py`).
- Ne construis rien de GATED (ACHT1428, ACHT1900-1908).

## Pièges du lot 1
- Une garde d'accès posée dans `get_permissions` casse le garde AUD421 : la poser dans `check_permissions`.
- Un champ nommé `*montant*` entre au registre mono-devise (`python scripts/check_money_monodevise.py --write`).
- Une clé servie en plus : mets à jour le `contract_samples/*.json` correspondant et son test de forme ; n'édite pas
  `docs/openapi-schema.yml` à la main.
- Ne modifie jamais `backend/django_core/apps/installations/test_gel_l5_chantiers.py`. Si ta correction le fait
  échouer, ARRÊTE et dis-le : c'est une décision, pas un test à recaler.
- Pas de requête par ligne dans une liste (N+1) : une lecture en lot.
- Un nouveau fichier doit avoir un propriétaire dans `docs/ownership.yml`.

## Rapport
Message final de 12 à 25 lignes : par tâche, le sha du commit, la commande de contrôle lancée et sa sortie résumée ; ce
qui n'est pas fait et pourquoi ; ce qui n'est pas vérifié ; les fichiers partagés touchés.
