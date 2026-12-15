# Brief commun — lot 24 du calepinage (campagne L5), 15/12/2026

Dépôt : Taqinor/taqinor-os. Branche d'intégration : `dev-lot24` (partie de `origin/main`). Tu n'y pousses JAMAIS.

## Ancrage (obligatoire)
Before reporting progress, audit each claim against a tool result from this session. Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say so with the output.

## Règles pour une LANE (qui modifie du code)
1. Départ : dans ton worktree, `git fetch -q origin`, puis `git checkout -B <ta branche lot24/...> origin/<branche de départ donnée>`, puis `git merge --no-edit origin/main` (la branche de départ date du lot 23 ; s'il y a un conflit de plus de quelques lignes, arrête et rends compte).
2. Un commit par tâche, message en français, terminé par la ligne `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`. Pousse ta branche (`git push -u origin <branche>`) après CHAQUE commit.
3. Teste le chemin que l'ÉCRAN emprunte : l'appelant de production. Une fonction corrigée que personne n'appelle n'est pas une correction (deux lanes du lot 23 l'ont fait : ACAL1422, ACAL1330). Cite l'appelant (`fichier:ligne`) dans ton rapport.
4. Vérifications sur l'hôte seulement, sur TES fichiers : `eslint` (frontend/), `vitest run <ton fichier de test>` (frontend/ ou apps/web/), `flake8` (E501 ne compte pas) + `python -m py_compile` (Python). Django n'est PAS installé sur l'hôte : aucun test Django ne tourne ici, ne l'annonce jamais vert ; écris le test, la CI tranche. Pas de Docker. `node_modules` : jonction `cmd /c mklink /J <worktree>\frontend\node_modules C:\dev\taqinor-os\frontend\node_modules` (idem `apps\web`), jamais commitée, à retirer par `cmd /c rmdir` avant de finir.
5. Interdits : modifier un golden, une liste d'exceptions, un `contract_samples` (D-ACAL-242) ; affaiblir un test pour le rendre vert ; créer un fichier `test_<id>_*.py` par tâche (le test va dans le module de test existant) ; toucher un fichier hors de la liste donnée sans le dire.
6. D-ACAL-228 : un refus à l'écran dit en clair ce qui ne va pas et dans quel champ — jamais un numéro d'erreur ni un nom technique. D-ACAL-244 : aucune taille (fichier, fonction, poids de page) n'est un critère.
7. Aucune donnée de la production ni de la pile de revue (montant, nom de client) dans un commit ou un rapport.
8. Sorties possibles par tâche : **corrigé** (sha, test, appelant) / **contesté** (le constat est faux — preuve) / **impossible** (pourquoi). Rapport final ≤ 15 lignes : par tâche, sha + commande de vérification jouée + son résultat ; puis « NON VÉRIFIÉ : … ».

## Règles pour un VÉRIFICATEUR / CRITIQUE (lecture seule)
1. Tu ne modifies aucun fichier du produit. Tu écris UNIQUEMENT le fichier de sortie nommé dans ta mission.
2. Tu juges contre le code réel et une sortie exécutée, jamais contre le résumé de la lane. Teste le chemin que l'écran emprunte (l'appelant de production). Conteste tout test rendu vert en changeant ce qu'il lit.
3. Seuls comptent : justesse et conformité au texte de la tâche. Style et durcissements hypothétiques = section « FACULTATIF » à part. Un chiffre montré au client faux ou inventé = toujours justesse.
4. Dernière ligne d'une critique de branche : `A REPRENDRE: AUCUN` ou `A REPRENDRE: <liste numérotée, fichier:ligne, quoi faire>`.
5. Rapport rendu à l'orchestrateur ≤ 15 lignes ; le détail va dans le fichier.

## Où lire
- Note de reprise : `git show origin/lot23/suite-preuves:docs/audits/l5-calepinage/lot22/REPRENDRE-ICI.md` (sections 15 puis 14).
- Critiques déjà rendues : même branche, `docs/audits/l5-calepinage/lot22/critique-lot23-*.md`.
- Plan : `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (cherche l'identifiant `ACALnnnn`). Décisions : `docs/audits/decisions.yml` (`D-ACAL-nnn`).
- Brief du vérificateur de preuves : `docs/audits/l5-calepinage/lot22/brief-verificateur.md`.

## AJOUT du 15/12 (incident) — modules du frontend
- `C:\dev\taqinor-os\frontend\node_modules` est ENDOMMAGÉ (une lane a lancé `git worktree remove --force` alors que sa jonction existait encore : git a supprimé À TRAVERS la jonction). N'y fais plus de jonction.
- Copie propre : `C:\dev\taqinor-nm-lot24\frontend\node_modules` (installée selon le verrou de `origin/main`). Jonction : `cmd /c mklink /J <ton worktree>\frontend\node_modules C:\dev\taqinor-nm-lot24\frontend\node_modules`. Si `C:\dev\taqinor-nm-lot24\npm-ci.log` ne se termine pas par un succès ou si `.bin\vitest` manque, l'installation n'est pas finie : continue sans tests du frontend et écris « NON VÉRIFIÉ : vitest / eslint ».
- INTERDIT : `git worktree remove`, `rm -rf`, `Remove-Item -Recurse` sur un dossier qui contient une jonction. On retire une jonction UNIQUEMENT par `cmd /c rmdir <chemin de la jonction>`. Ne crée aucun worktree temporaire ; pour une base de comparaison, utilise `git archive <ref> | tar -x -C <dossier du scratchpad>`.
- N'écris jamais dans `suspicious-pasteur-9b857a` (un garde le refuse) : sorties dans `C:\dev\taqinor-os\.claude\worktrees\fervent-shirley-2390e9\docs\audits\l5-calepinage\lot24\`.
