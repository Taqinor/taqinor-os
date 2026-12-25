# Des scripts plutôt que des tokens (25/12/2026)

Reda, 25/12/2026 : « i dont mind runing scripts that might take more time but not take tokens ».

**Pourquoi.** Mesuré du 22 au 25/12 sur le calepinage L5 : 27 à 42 % de la dépense, selon le découpage, partait à
lancer, attendre et relire des tests et des gardes ; 113 vérificateurs ont coûté 22 % du total, souvent pour refaire le même contrôle.

**Comment.** Depuis n'importe quel poste, à la racine du dépôt :

- `python scripts/controle_branche.py <branche>` : juge une branche, résumé de 10 lignes, un seul à la fois par poste.
- `python scripts/assembler_branches.py --cible <nom> <branches>` : fusionne une par une, s'arrête au premier conflit.
- `python scripts/suivre_rapports.py --attendre 120` : ne rend la main que si une session cloud se dit prête.
- `python scripts/sonde.py TIRAGE/C-TIRAGE-001 --local` : rejoue un tirage de dossiers sans Docker.

Une lane lance seulement le test qu'elle corrige, pousse, rend son rapport et s'arrête. La CI garde le dernier mot : e2e, build,
PostgreSQL et PDF réels ne sont pas joués sur le poste.

**Gain réel : pas encore mesuré.** Le premier lot fait ainsi est à comparer aux lots 79 à 83 avec
`.claude/skills/go-deep/outils/cout_session.py`. Repère du 22 au 25/12 : 18 tâches cochées, environ 86 $ chacune.
