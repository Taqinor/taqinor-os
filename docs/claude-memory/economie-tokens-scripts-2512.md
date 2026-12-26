# Des scripts plutôt que des tokens (25/12/2026)

Reda, 25/12/2026 : « i dont mind runing scripts that might take more time but not take tokens ».

**Pourquoi.** Mesuré du 22 au 25/12 sur le calepinage L5 : 27 à 42 % de la dépense, selon le découpage, partait à
lancer, attendre et relire des tests et des gardes ; 113 vérificateurs ont coûté 22 % du total, souvent pour refaire le même contrôle.

**La CI d'abord, toujours.** Reda, 25/12/2026, après un contrôle local de plus de 3 h sur une seule branche : « you have
made this error a 100 times ». Dès qu'une branche existe : pousser et ouvrir la PR, la CI répond en 40 minutes environ. Le
contrôle local tourne ensuite, en parallèle, et n'est jamais une condition pour pousser, assembler ou fusionner.

**Comment.** Depuis n'importe quel poste, à la racine du dépôt :

- `python scripts/controle_branche.py <branche>` : examine une branche, résumé de 10 lignes, un seul à la fois par poste ;
  arrêt au bout de 15 minutes, sans tests Django (`--avec-django` et `--minutes` pour changer cela).
- `python scripts/assembler_branches.py --cible <nom> <branches>` : fusionne une par une, s'arrête au premier conflit ;
  pas de contrôle local ensuite, sauf `--controle`.
- `python scripts/suivre_rapports.py --attendre 120` : ne rend la main que si une session cloud se dit prête.
- `python scripts/sonde.py TIRAGE/C-TIRAGE-001 --local` : rejoue un tirage de dossiers sans Docker.

Une lane lance seulement le test qu'elle corrige, pousse, rend son rapport et s'arrête. La CI garde le dernier mot : e2e, build,
PostgreSQL et PDF réels ne sont pas joués sur le poste.

**Gain : première mesure, à confirmer.** Journaux locaux, tarif de l'API (`.claude/skills/go-deep/outils/cout_session.py`) :
du 22 au 25/12, 18 tâches cochées, environ 86 $ chacune ; lots 84 à 86, 7 tâches, environ 8 $ chacune. Sept tâches, c'est peu,
et le contrôle local n'y est presque pour rien : la session a surtout lancé 22 agents au lieu de plus de 400.
