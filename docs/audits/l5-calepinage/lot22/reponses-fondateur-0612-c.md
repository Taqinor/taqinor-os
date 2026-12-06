# Réponses du fondateur — 06/12/2026, troisième séance (question interactive)

Source : session « go L5 — calepinage, suite » du 06/12/2026, après le rapport `niveau15-deux-controles.md` et l'établissement
des causes dans `niveau15-causes-deux-ecarts.md`. À porter dans `docs/audits/decisions.yml` à la suite des décisions de la
seconde séance, et dans `docs/claude-memory/calepinage-decisions-fondateur.md`.

| n° | Question | Réponse retenue | Options écartées | Tâches |
|---|---|---|---|---|
| 1 | PDF du devis, bloc des garanties : un devis propose deux onduleurs dont les garanties diffèrent (ex. 10 ans sans batterie, 5 ans avec batterie) ; le PDF n'affiche aujourd'hui AUCUNE garantie d'onduleur. Que doit-il afficher ? | **Une ligne par option**, chacune avec la vraie durée lue sur la fiche de son onduleur. Rien d'inventé, rien de caché. Touche aussi les devis déjà envoyés à leur prochaine régénération (D-ACAL-181). | ne rien afficher (état actuel, règle CE2E4 « ou l'omission ») | tâche à écrire (moteur du PDF, `quote_engine/residential/theme.py::_lignes_onduleur`) |
| 2 | PDF du devis, en-tête : « Validité : jusqu'au … · prix révisable au-delà » s'imprime aussi sur un devis déjà ACCEPTÉ. Que doit lire le client sur un devis accepté ? | **La date, sans « prix révisable au-delà »** : sur un devis accepté le prix est convenu. Un devis seulement envoyé garde la mention complète. Vaut pour le résidentiel et le C&I, devis neufs et anciens. | aucune mention de validité ; garder la mention complète | tâche à écrire (`residential/cover.py::pastille_validite`, `ci/couverture.py`) |
| 3 | Organisation transmise par la session « Calepinage L5 lot 11 » : une session « Preuves » sur ce poste (pile de revue, rejeux, coches) et une session « Corrections » dans le cloud (code, PR, tests avec une vraie base). Quand basculer ? | **À la fusion du lot 22** : le lot 22 se finit comme aujourd'hui ; ensuite cette session devient « Preuves » et la session « Corrections » démarre dans le cloud, APRÈS un essai de dix minutes qui vérifie que le cloud sait lancer les tests avec une base. | maintenant ; pas de bascule | doctrine à porter dans `.claude/skills/go-deep/L4.md` « Token economy » et `docs/claude-memory/agents-legers-economie-tokens.md` |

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
