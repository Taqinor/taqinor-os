# Agents légers : dépenser moins de tokens pour le même travail (26/11 → 04/12/2026)

**Demande de Reda (26/11/2026)** : la campagne L5 du calepinage tournait depuis des jours et coûtait trop de tokens ;
obtenir les mêmes résultats avec beaucoup moins. Réponse du 04/12 à « faut-il le mettre en mémoire pour que l'autre
compte s'en serve ? » : oui.

## Ce qui existe (sur `main` depuis la PR Taqinor/taqinor-os#1565)

- Trois types d'agents dans `.claude/agents/` : `lane-legere` (construire ou corriger, sonnet par défaut),
  `relecteur-leger` (utiliser le produit réel sur la pile de revue, opus), `verificateur-leger` (relire un diff, vérifier
  un constat, lire les journaux de la CI, critique finale, opus). Ils démarrent SANS `CLAUDE.md` ni les index de mémoire
  (les règles de la maison dont ils ont besoin sont dans leur propre texte), plafonnent leur contexte et leur nombre de
  tours, et écrivent leur cache pour 5 minutes.
- Les règles : `.claude/skills/go-deep/L4.md`, section « Token economy », à lire avant de lancer un agent.
- L'outil de mesure : `python .claude/skills/go-deep/outils/cout_session.py <dossier de transcripts de la session>`.

## Ce qui a été mesuré

Coût au tarif de l'API, pris comme étalon de comparaison (pas une facture).

| Par agent | Avant (deux sessions L5, 619 agents) | Après (session des lots 9 et 10, 142 agents) |
|---|---|---|
| Coût | ≈ 6,44 $ | 1,95 $ |
| Coût par pas | ≈ 0,072 $ | 0,035 $ |
| Pas (médiane) | 76 | 46 |
| Contexte au départ (médiane) | 101 000 tokens | 16 000 |
| Pic de contexte (médiane) | 271 000 | 123 000 |
| Part du coût au-dessus de 200 000 tokens de contexte | 71 % | 0 % |

Ce que ces chiffres ne disent pas : le coût d'un LOT entier n'est pas comparé (les lanes sont bornées à environ cinq
tâches, il en faut donc davantage, et les sessions d'avant n'avaient pas été mesurées lot par lot). L'orchestrateur est
devenu le poste lourd : 33 % du coût de la session (13 % avant), parce qu'une seule conversation a duré une semaine avec
un contexte moyen de 590 000 tokens.

## Comment l'appliquer — toute session, tout compte, y compris « work on the plan »

- Une lane qui construit ou corrige part en `lane-legere` ; un rejeu en direct en `relecteur-leger` ; un relecteur, un
  vérificateur ou un éclaireur de CI en `verificateur-leger`. Jamais `general-purpose` pour ces rôles : il démarre à
  101 000 tokens.
- Chaque appel porte son `model` et son `effort` ; le bloc d'ancrage (« Before reporting progress… ») reste recopié mot
  pour mot dans chaque brief ; au plus cinq tâches ou corrections par lane ; deux lanes au plus par relecteur.
- Le brief commun vit dans un FICHIER que la lane lit (une lecture), pas recopié dans chaque appel.
- Un nouveau lot = une nouvelle session, ouverte sur un court fichier de passation : c'est le levier qui reste, côté
  orchestrateur.
- Mesurer à chaque fusion avec `cout_session.py` et noter le résultat à côté de la référence ci-dessus.

## Pièges rencontrés

- Les définitions d'agents se chargent AU DÉBUT de la session : un fichier écrit en cours de session n'est pas vu, et
  une copie du dépôt en retard sur `main` ne les contient pas — `git pull` d'abord. La copie principale
  `C:\dev\taqinor-os` du portable avait 12 971 commits de retard le 04/12 et ne les contenait pas.
- Le 03/12, la session a été coupée deux fois au moment où cinq agents à worktree étaient lancés dans le même message
  (erreurs « Failed to create worktree », cause non établie) : depuis, un agent à worktree par message.
- Une lane coupée par la limite d'usage garde son travail dans son worktree : la reprendre par message plutôt que d'en
  lancer une neuve ; ce qui n'était pas commité n'est pas poussé.
- La limite hebdomadaire a quand même été atteinte le 27/11, avec huit lanes en continu, dans une semaine qui
  contenait aussi les sessions lourdes d'avant le changement.
