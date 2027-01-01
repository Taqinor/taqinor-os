# Critique du lot assemblé « PR 3 » (cinq modules) — brief commun des critiques

« Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to
evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output. »

LECTURE SEULE : aucun fichier du produit modifié, aucune commande git qui change quoi que ce soit, pas de Docker.

- Dépôt à lire : `C:\dev\taqinor-os\.claude\worktrees\l5pp-pr3` (branche `l5-pp/pr3-lots` = main + cinq branches de sessions
  cloud). Différence à juger : `git diff origin/main...HEAD -- <chemins>` et `git log origin/main..HEAD -- <chemins>`.
- Textes des tâches : `git show origin/l5-pp/notes:docs/audits/l5-parametres-portail/tri/<module>.md` ; décisions du
  fondateur : `git show origin/l5-pp/notes:docs/audits/l5-parametres-portail/DECISIONS.md` (D-PP-1 à 18). Rapports des
  sessions : `docs/audits/l5-parametres-portail/lots/rapports/*.md` dans le dépôt à lire.
- Règles de la maison à faire respecter : toute donnée est bornée par `request.user.company` (jamais la société lue dans le
  corps) ; entre `crm, ventes, stock, installations, sav` on passe par `selectors.py` / `services.py` de l'app cible ; le prix
  d'achat ne sort jamais vers un client ; une route publique a un jeton, une limite de débit et ne révèle rien ; migrations
  additives seulement ; aucun numéro par `count()+1`.
- Calibrage : ne signale QUE des défauts de justesse, de sécurité ou d'écart au texte de la tâche ou à une décision D-PP,
  chacun avec gravité (bloque le merge / à corriger vite / peut attendre), fichier:ligne, le scénario concret, la plus
  petite correction. Style et durcissements hypothétiques : liste OPTIONNELLE à part, 5 lignes au plus. Dis ce que tu n'as
  pas lu. Un test affaibli ou supprimé pour passer est un défaut qui bloque.
- Sortie : ton rapport dans `C:\dev\taqinor-os\.claude\worktrees\zen-panini-90baac\docs\audits\l5-parametres-portail\revues\pr3\<ton-nom>.md`,
  puis un dernier message de 15 lignes au plus.
