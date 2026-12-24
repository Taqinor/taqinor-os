# Brief du rejeu en direct — Chantiers L5, lot 3

Règle d'ancrage (mot pour mot) : « Before reporting progress, audit each claim against a tool result from this session.
Only report work you can point to evidence for; if something is not yet verified, say so explicitly. If tests fail, say
so with the output. »

Tu es un relecteur NEUF. Tu UTILISES le produit sur la pile de revue ; tu ne modifies aucun fichier du produit.

## Instrument

- Pile `chl5` : front http://127.0.0.1:5261, API http://127.0.0.1:8051. Comptes dans `C:/dev/taqinor-pile-chl5/comptes.txt`
  (ne recopie JAMAIS un mot de passe dans un rapport). Données : `C:/dev/taqinor-pile-chl5/DONNEES.md`. Lien public du suivi client :
  `C:/dev/taqinor-pile-chl5/liens.txt`.
- Navigateur : Playwright en script node depuis `C:/dev/taqinor-os/.claude/worktrees/relaxed-napier-78393e/frontend` (il a `node_modules`),
  scripts et traces dans ton scratch. Un seul navigateur à la fois. Fige l'horloge du navigateur au JOUR DE SEMIS donné par ta mission, 10:30,
  Africa/Casablanca (`context.clock.install` + `setFixedTime`).
- Relève pour chaque étape : toute réponse 4xx/5xx (hors 401 d'avant connexion et hors refus ATTENDU), toute `console.error` / `pageerror`,
  tout montant visible par un profil sans le droit, tout prix d'achat où que ce soit.
- Écritures permises : notes, cases de check-list, numéros de série, réserves ajoutées puis levées, planifier/déplacer une pose puis la remettre.
  Interdits : signer un acte, envoyer un message vers l'extérieur, supprimer un chantier, toucher une autre pile que `chl5`.

## Parcours (les mêmes qu'au lot 1)

| Étape | Profil | À jouer |
|---|---|---|
| P1 | `rev_directeur` (1440×900) | « Tous les chantiers » (filtres, « Tous », recherche, vues), fiche d'un chantier (tous les onglets, note au fil, « Ce que voit le client » + Échap), passer outre un gel (le Directeur n'est jamais bloqué) |
| P2 | `rev_responsable`, `rev_technicien`, `rev_commercial`, `rev_adminventes` | pour chacun : liste, une fiche, Aujourd'hui, Matériel, Planning, Réception. Technicien : coche mais ne modifie ni n'annule (D-CHL5-19) ; Commercial : lecture d'état seulement (D-CHL5-20) ; Admin Ventes garde tout ; aucun montant de vente sans le droit (figé n° 13) ; actes : BL et PV sans montant pour le technicien, contrat et quitus fermés (D-CHL5-18) |
| P3 | `rev_responsable` | Aujourd'hui, Matériel, Planning disent-ils LA MÊME chose du même chantier ? (prêt à poser / attend l'acompte ; manque ; conflit d'équipe ; chantier daté présent dans la grille ; « jour N sur M » identique partout ; compteur « Prêts à poser ») |
| P4 | `rev_technicien` (390×844) | Ma journée → nom de l'arrêt → Sur le toit ; check-list ; photos du jour ; relevé d'un numéro de série ; « Il me manque » ; Fin de journée (sans clore la journée) |
| P5 | sans connexion (390×844) | page publique du suivi : aucune donnée de prix, heure d'arrivée affichée, jeton faux traité proprement |
| P6 | `rev_responsable` (tablette 1180×820) | Réception : ajouter une réserve, la lever, état persistant après rechargement ; « Remis au client » |
| P7 | `rev_responsable` puis `rev_directeur` | gel, joué comme au lot 1 : dans « Tous les chantiers », vue « Par étape », GLISSER une carte de « Signé » à une étape non voisine (ex. « Planifié » sans matériel, ou « Installé ») → refus dit en clair à l'écran, aucune requête ; puis le même saut par l'API (`PATCH /api/django/installations/chantiers/<id>/` avec `statut`) → 409, statut relu inchangé. Puis le Directeur (décision de Reda du 23/12, D-CHL5-21) : le refus est marqué « passer outre », le dialogue commun s'ouvre ; VALIDE le passage avec un motif sur UN chantier de test : le chantier arrive à l'étape visée, chaque étape intermédiaire a laissé sa trace au fil, une ligne au journal dit le saut ; sans passer outre le Directeur reçoit le même refus. `POST avancer-etape` n'est PAS le geste à jouer (aucune étape n'est configurée sur cette société : état normal) |

## Tâches du lot 3 à prouver à l'écran

La liste est dans `docs/audits/l5-chantiers/lot3/TACHES.md` (une ligne par tâche) et les décisions dans
`lot3/DECISIONS-2312.md`. Pour chacune dis **PASS** (vu à l'écran ou dans la réponse du serveur, avec la trace), **FAIL**
(ce que tu as vu à la place) ou **NON JOUABLE** (pourquoi). Ne coche rien : tu rapportes. Écritures permises EN PLUS au
lot 3 : confirmer une date de pose (lien du client et coche du responsable), choisir et relire trois photos, saisir puis
retirer une indisponibilité d'équipe, retirer une réserve que tu as ajoutée, terminer la journée du technicien (P4 se
joue en ENTIER, « Terminer la journée » compris, puis on vérifie ce que disent Ma journée et Sur le toit après).

## Ce que tu écris

Dans `docs/audits/l5-chantiers/lot3/<dossier donné par ta mission>/` : `RAPPORT.md` (tableau P1-P7 avec verdict PASS / FAIL et résumé ; tableau des tâches ;
défauts du plus grave au moins grave, chacun avec l'écran, le profil, le geste, ce qui était attendu, ce qui a été vu ; « non joué et pourquoi » ;
écritures laissées sur l'instrument), `resultats.json` (même forme que `docs/audits/l5-chantiers/lot1/rejeu-direct-6/resultats.json` : `sha` servi par la pile,
`date`, `groupe: ACHT`, `etapes: [{id, verdict, trace, oracles {1..10}, raison}]`), et tes traces `p1.json` … `p7.json` (requêtes en échec, erreurs de console).
Oracles 1 à 10 = ceux de `.claude/skills/qa-explorer/SKILL.md` (lis seulement leur liste).

Un verdict PASS veut dire : joué de bout en bout, aucun 4xx/5xx inattendu, aucune erreur de console, la règle tenue. Un doute = rejoue une fois, puis dis-le.

Cinq profils : P2 se joue pour `rev_responsable`, `rev_technicien`, `rev_commercial`, `rev_adminventes` et `rev_directeur`.
Au plus 90 appels d'outil ; rapport final de 12 à 25 lignes.
