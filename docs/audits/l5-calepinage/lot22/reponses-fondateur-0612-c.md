# Réponses du fondateur — 06/12/2026, troisième séance (question interactive)

Source : session « go L5 — calepinage, suite » du 06/12/2026, après le rapport `niveau15-deux-controles.md` et l'établissement
des causes dans `niveau15-causes-deux-ecarts.md`. À porter dans `docs/audits/decisions.yml` à la suite des décisions de la
seconde séance, et dans `docs/claude-memory/calepinage-decisions-fondateur.md`.

| n° | Question | Réponse retenue | Options écartées | Tâches |
|---|---|---|---|---|
| 1 | PDF du devis, bloc des garanties : un devis propose deux onduleurs dont les garanties diffèrent (ex. 10 ans sans batterie, 5 ans avec batterie) ; le PDF n'affiche aujourd'hui AUCUNE garantie d'onduleur. Que doit-il afficher ? | **Une ligne par option**, chacune avec la vraie durée lue sur la fiche de son onduleur. Rien d'inventé, rien de caché. Touche aussi les devis déjà envoyés à leur prochaine régénération (D-ACAL-181). | ne rien afficher (état actuel, règle CE2E4 « ou l'omission ») | tâche à écrire (moteur du PDF, `quote_engine/residential/theme.py::_lignes_onduleur`) |
| 2 | PDF du devis, en-tête : « Validité : jusqu'au … · prix révisable au-delà » s'imprime aussi sur un devis déjà ACCEPTÉ. Que doit lire le client sur un devis accepté ? | **La date, sans « prix révisable au-delà »** : sur un devis accepté le prix est convenu. Un devis seulement envoyé garde la mention complète. Vaut pour le résidentiel et le C&I, devis neufs et anciens. | aucune mention de validité ; garder la mention complète | tâche à écrire (`residential/cover.py::pastille_validite`, `ci/couverture.py`) |
| 3 | Organisation transmise par la session « Calepinage L5 lot 11 » : une session « Preuves » sur ce poste (pile de revue, rejeux, coches) et une session « Corrections » dans le cloud (code, PR, tests avec une vraie base). Quand basculer ? | **À la fusion du lot 22** : le lot 22 se finit comme aujourd'hui ; ensuite cette session devient « Preuves » et la session « Corrections » démarre dans le cloud, APRÈS un essai de dix minutes qui vérifie que le cloud sait lancer les tests avec une base. | maintenant ; pas de bascule | doctrine à porter dans `.claude/skills/go-deep/L4.md` « Token economy » et `docs/claude-memory/agents-legers-economie-tokens.md` |
| 4 | Qui déploie les lots du calepinage à partir de maintenant ? (La session « Calepinage L5 lot 11 » rapportait les mots du fondateur : « tell the L5 session to do it that way and to deploy itself » ; question reposée directement, la règle du dépôt disant l'inverse.) | **« Toi, Claude, sans attendre »** : après la fusion d'un lot du calepinage L5, la session L5 lance elle-même `scripts/deploy-prod.ps1` (script d'`origin/main` à jour, un seul déploiement par lot, jamais deux à la fois, jamais la minuterie), sans attendre que le fondateur ait lu la liste des changements — elle la lui écrit quand même. Puis un tour court sur l'ERP réel, en LECTURE SEULE (ou sur un dossier d'essai clairement nommé) : carte avec la vraie clé, un PDF `/proposal`, une simulation, la vitesse. Jamais de rejeu qui écrit sur un dossier réel. | Claude après lecture de la liste par le fondateur ; le fondateur comme avant | règle « Deploys » de `CLAUDE.md` et `docs/claude-memory/deploy-manuel-1711.md` à amender : EXCEPTION limitée aux lots du calepinage L5 ; toute autre session s'arrête toujours à la fusion |

## Faits lus en production le 06/12/2026 (lecture seule)
- Le serveur sert `540c7c4e75` (fusion de la PR #1628, déployée le 05/12 à 23:24 UTC) : les lots 12 à 20 et le niveau de
  règles 15 (migration ventes 0165) SONT en production. « Rien n'est déployé depuis le lot 11 » était faux.
- Dernière signature électronique d'un devis : 24/11/2026. Aucune depuis le 05/12 20:00 UTC : la fenêtre entre
  `RETRAIT_COUPURES_LE` (05/12 23:00 UTC) et le déploiement réel (23:24 UTC) ne contient aucun devis signé. Point clos ;
  la constante n'est pas modifiée (lane `lot22/coupures-instant-reel`, travail ii).
- Minuterie de déploiement automatique : désactivée (inchangé). 12 conteneurs debout.

## Défaut établi par le même rapport (pas une décision)
- Un devis qui n'imprime QU'UNE option lit aujourd'hui l'onduleur de l'option non imprimée pour sa garantie
  (`quote_engine/builder.py`, rétrécissement « QF6 », l.1120-1138) : la ligne « Onduleur » disparaît alors que l'option rendue
  a un seul onduleur. L'autre version du même calcul (`legacy_etude.py::garanties_onduleur_document`) ne lit que l'option
  rendue. À corriger : ne lire que l'option rendue.

## Conséquence pour le niveau 15 (D-ACAL-210)
Les deux contrôles sont faits. La bascule recommandée est la montée du NIVEAU SEUL (comme la migration 0165), sans recalcul
d'étude ; un recalcul relit la fiche du prospect d'aujourd'hui et change des chiffres sans rapport avec le niveau 15. Les deux
écarts vus au PDF (garantie de l'onduleur, mention de validité) ne viennent pas du niveau 15 (niveaux 3 et 11) : ils sont
corrigés d'abord par les deux tâches ci-dessus, puis la migration part À PART.
