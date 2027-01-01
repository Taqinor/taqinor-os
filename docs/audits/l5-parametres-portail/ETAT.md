# L5 Paramètres, Portail client, Documents, Notifications, Tâches, Rôles et connexion — état de la campagne (à lire EN PREMIER pour reprendre)

Dernière écriture : 01/01/2027, session de cadrage (poste de bureau), branche de notes `l5-pp/notes`.

## Reprendre ici
- **Prochaine action unique** : lire `recherche/<module>-SYNTHESE.md` sur les branches `origin/l5-pp/recherche-parametres`,
  `origin/l5-pp/recherche-portail` et `origin/l5-pp/recherche-documents`, les plier dans `l5-pp/notes`, puis ouvrir UNE
  session neuve par module pour l'étape 0 à l'écran (ERP d'essai, un compte par rôle) et les maquettes.
- Aucune maquette, aucun code d'écran avant que les trois synthèses soient écrites et recontrôlées (`L5.md` § 3 bis).
- Les décisions de Reda se posent UNE fois, après la recherche, avec les maquettes.

## Demande et cadre
- Demande de Reda, mot pour mot (01/01/2027) : « i want you to an L5 on the modules parameters portal client and parameters,
  i want you to double search on the net on forums how to make it the best features and ease of use and beaty wise. look
  careffully and make my ventes modules the best. use as much cloud session as it will help you speed up while spending
  tokens efficiently. » Puis : « sorry i made a miistake when i said make my vente module the best i was talking about the
  other modules ». Puis : « really spend a lot of time and many rounds looking on the net and on forums to get the best tasks and the best maquette for each module before you start implementing tasks », et : « not only parameters and portail client, i also want you to work on docuemnts ». Périmètre : **Paramètres**, **Portail client** et **Documents** (`apps/ged`, `apps/documents`, `pages/ged`). Puis, par un texte collé le 01/01/2027 : trois modules de plus, un lot chacun,
  même méthode — **Notifications** (`apps/notifications`), **Tâches et agenda** (`apps/taches`, `features/taches`,
  `pages/taches` ; L4 de novembre 2026, PR #1481 ; décisions : `docs/claude-memory/taches-decisions-fondateur.md`),
  **Rôles et connexion** (`apps/roles`, `apps/authentication` ; surface de sécurité : lanes opus avec `MODEL-REASON:`,
  jamais de merge sans la critique finale). Pris ailleurs, ne pas toucher : ventes, SAV, Reporting, page d'accueil et
  approbations. Ventes est HORS périmètre (une autre session du
  poste mène un L5 Ventes).
- Niveau L5 · régime EXISTANT en mode refonte (les deux modules sont construits ; la demande change le fond) lu sur
  `origin/main@6376250dd` : `PLAN_AUDIT_PARAMETRES.md` 183 cochées / 0 ouverte ; le portail appartient au plan
  `PLAN_AUDIT_DOCUMENTS.md` (229 / 1). Aucune tâche écrite à finir : la campagne commence par la recherche.
- Quota au départ : 30 % (« Weekly · all models », remise à zéro le 02/01/2027 à 11:00 UTC).
- Sessions cloud (règle de Reda, 01/01/2027 : « you always keep using those same cloud sessions, you dont start new one
  and let those die ») : la recherche est confiée à trois sessions cloud qui EXISTAIENT déjà, jamais à des neuves ; les
  tours suivants leur sont envoyés à elles. Paramètres → « Parallel web scraping agents: local vs cloud » ; Portail client →
  « Research (Fable, open web) » ; Documents → « Employee onboarding design L5 ». Leurs lanes tournent sur sonnet. Le
  message du 01/01 est parti ; sa lecture n'est pas confirmée : la preuve est la branche `l5-pp/recherche-<module>` sur
  origin (ou un fichier `recherche/<module>-BLOQUE.md` si la session ne peut pas ouvrir de pages).

- La session des Paramètres ne peut pousser que sur sa propre branche : sa recherche est sur
  `origin/claude/brave-goldberg-bgiwb2` (partie de `l5-pp/notes`), pas sur `l5-pp/recherche-parametres`. Une autre session
  peut faire de même : chercher le dossier `recherche/` sur les branches `claude/*` récentes.
- Recherche des trois modules ajoutés : Tâches → « Tâches task manager continuation » ; Notifications → « Stock module L5
  redesign » ; Rôles et connexion → « Stock item creation permissions issue ».

## Où sont les choses
- Notes : `docs/audits/l5-parametres-portail/` sur `l5-pp/notes` (poussée, sans PR).
- Brief des sessions de recherche : `brief-recherche.md`. Inventaires tirés du code : `inventaire-parametres.md`,
  `inventaire-portail.md`, `inventaire-documents.md`. Usage réel lu en production : `usage-prod.md`.
- Claims : `app:parametres`, `app:portail`, `app:ged`, `app:documents`, `app:notifications`, `app:taches`, `app:roles`, `app:authentication` (bail 6 h, à renouveler à chaque reprise ; relâcher après le dernier merge).
- Préfixe des branches : `l5-pp/`. Une seule PR ouverte à la fois pour la campagne.

## Lots prévus (à confirmer après la recherche)
1. Recherche (cette session + trois sessions cloud existantes) — sans code.
2. Paramètres : étape 0 à l'écran, maquette de la coque (rangement, recherche, enregistrement), décisions de Reda.
3. Portail client : étape 0 à l'écran et au téléphone, maquette du parcours client, décisions de Reda.
4. Documents, puis Notifications, Tâches et agenda, Rôles et connexion (un lot chacun) : étape 0 à l'écran et au téléphone, maquette, décisions de Reda.
5. Construction, un écran ou deux ou trois petits par session, preuve à l'écran, coche stricte.

## Pas encore fait
- Lecture des trois modules à l'écran avec chaque rôle ; coût d'interaction des trois tâches principales.
- Contrat de sortie, registre, gel des chiffres servis (avant le premier lot de code).
