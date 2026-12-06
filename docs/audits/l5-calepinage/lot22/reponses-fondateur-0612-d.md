# Réponses du fondateur — 06/12/2026, quatrième séance (question interactive, avant sa nuit)

Source : session « go L5 — calepinage, suite » du 06/12/2026. Le fondateur : « pose moi toutes tes questions je veux aller
dormir et te laisser travailler ». À porter dans `docs/audits/decisions.yml` et `docs/claude-memory/` à la suite de la
troisième séance (`reponses-fondateur-0612-c.md`).

| n° | Question | Réponse retenue | Options écartées | Tâches |
|---|---|---|---|---|
| 1 | Session « Corrections » dans le cloud : quand la lancer ? (Rien n'était lancé.) | **À la fusion du lot 22** (confirmé une seconde fois) : le lot 22 se finit et se fusionne depuis ce poste ; ensuite essai de dix minutes du cloud, puis session « Corrections » pour le lot 23. | cette nuit tout de suite ; pas de cloud | doctrine (réponse n° 3 de la troisième séance) |
| 2 | Étape Toit, champs « Dimensions » : depuis ACAL1827 (toit entier en haut, pan en ligne secondaire), on ne peut plus changer la cote d'un pan en mode guidé quand le toit a plusieurs pans. | **Ligne du pan MODIFIABLE** : les champs du haut montrent le toit entier ; la ligne secondaire « Pan sélectionné » porte deux champs où l'on corrige la longueur et la largeur de ce pan, comme avant. | lecture seule, correction en mode Avancé | ACAL1827 (amendement), correctif D1 / D2 de `critique-plis-0612.md` |
| 3 | La règle « le bon message, pas de nom technique » touche des phrases de documents figées dans des fichiers de référence (goldens, `contract_samples`). Peut-on les mettre à jour quand SEUL un texte change ? | **Oui, texte seul, chiffres vérifiés** : un fichier de référence n'est mis à jour que si un vérificateur confirme qu'AUCUN chiffre n'y bouge, uniquement des mots ; la liste des phrases changées (avant → après) est remise au fondateur. | attendre le fondateur | lane `lot22/refus-references` |
| 4 | Coupure n° 11 (inclinaison 30° → 20°), retrait de la marque du lot 10, montée au niveau 15 des anciens devis : si la liste à blanc sort VIDE (aucun devis envoyé ne change), peut-on appliquer sans attendre ? | **Oui si la liste est vide.** Liste non vide : rien n'est touché, la liste est montrée au fondateur, sans montant ni nom de client. | toujours montrer | ACAL2059, ACAL2061, tâche de migration du niveau 15 |

## Faits du même moment
- Le fondateur a déployé lui-même le lot 21 : le serveur sert `702c2e3f5e` (PR #1629), « DEPLOY — OK » à 01:37 UTC le
  06/12/2026. Les PR #1630 (Visites) et #1631 (script de déploiement) ont fusionné APRÈS : elles ne sont pas en ligne.
- Critique des trois plis du jour : `critique-plis-0612.md` (D1 à D4).
