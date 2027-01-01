# Rapport de la session écran — lot « finir la liste des leads »

Branche `l5-crm-fiche/liste-fin`, partie de `origin/main` (47fd109476). Écrit le 01/01/2027 (UTC).
Tête au moment d'écrire : `e728924c12` (ce fichier vient par-dessus). La PR taqinor/taqinor-os#1817 a été ouverte par l'orchestrateur ; je n'en ouvre pas d'autre et ne demande pas la fusion automatique.

## En bref

- Les 15 points de « Session écran » sont poussés, sauf ce qui est nommé dans « Pas fait » et « Pas vérifié ».
- Quatre mesures de densité de la maquette ne sont pas atteintes (L5F-167, 171, 178, 179) : rien n'a été retiré,
  aucun seuil du produit n'a été changé ; l'orchestrateur amende ces tâches (décision 5 du 31/12).
- Les quatre images de référence périmées sont retirées dans un commit à part (`e728924c12`) ; la passe
  « Release verify » `53060235879` tourne sur la branche pour les refaire. **Tant que les nouvelles images ne sont
  pas commitées, le contrôle visuel de cette branche est rouge.** Voir « Images de référence ».
- **Deux tests rouges hors du lot, rouges aussi sur `main` depuis le 01/01/2027** : voir « Rouge qui n'est pas du lot ».

- **Des clauses « Fini quand » n'ont pas de test** : elles sont marquées « PAS TROUVÉ » dans « Preuve par clause »,
  sans être maquillées (surtout L5F-162 tailles et graisses, L5F-164 « Tri » au pied, L5F-163 « Autres listes »,
  L5F-167 et L5F-171 détails d'aspect, L5F-299 compteurs des vues, L5F-165, L5F-256).

## Contrôles lancés sur la tête `9b6433c46f` (résultats lus)

| Commande | Résultat |
|---|---|
| `npx vitest run src/pages/crm src/features/crm` | 178 fichiers ; 3 334 verts, **2 rouges hors du lot** (ci-dessous). Le 31/12 à 23 h 50 UTC, même code d'écran : 3 336 verts sur 3 336. |
| `node --test "src/**/*.test.mjs"` | 4 579 tests, 4 578 verts, 0 rouge (le dernier : sauté ou à faire, non regardé) |
| `npx eslint` sur les fichiers touchés | rien |
| `npm run build` | vert |
| `python scripts/check_test_placement.py --base origin/main` | OK |
| `python scripts/check_forme_code.py` | OK |
| `python scripts/check_routes_appelees.py` | OK, 199 routes |
| `git diff origin/main --check` | rien |
| Playwright `chromium` : `leads-board`, `leads`, `ux-bulk-edit-undo`, `leads-density`, `ux-saved-views` | 25 verts (pile d'essai locale servant le serveur de la branche, tête `099f864129`) |
| Playwright `mobile` : `mobile.spec.js` | 12 verts (même pile) |

La pile d'essai locale est un vrai Django de la branche avec Postgres, des données `seed_demo` inventées ; jamais la
production. Les tests du serveur (Django) ne sont pas lancés par cette session : la CI de la PR les lancera.

## Rouge qui n'est pas du lot

`src/features/crm/relances/RelanceEtapeRow.cockpit_controle.test.jsx`, deux tests (« Reportée 2× » et « l'échéance
d'origine se lit à l'heure de Casablanca ») : ils attendent « Prévue à l'origine le 03/09 » et reçoivent
« … le 03/09/2026 ». La date d'essai est en 2026 et l'écran ajoute l'année quand elle n'est pas l'année en cours : le
test est devenu rouge au passage à 2027, sur `main` comme ici (fichier identique à `main`, dossier `relances` interdit
à ce lot). **À corriger ailleurs avant la PR, sinon le contrôle `frontend` de toute PR sera rouge.**

## Point 15 — les tests rouges de la passe nocturne

Avant (rejoué sur `main` 47fd109476, pile locale) puis après (branche) :

| Test | Avant | Cause | Après |
|---|---|---|---|
| `leads.spec.js` E6 | rouge, `helpers.js:262` appelé de `leads.spec.js:84` : contraste 3,55 pour 4,5 sur le rond à initiales du fil | défaut du produit | vert ; `7a7e4eb9be` (une paire de couleurs par thème) |
| `leads-board.spec.js` LB34 | vert chez moi sur base propre ; rouge dès que des doublons existent : `label-content-name-mismatch` sur « ⋯ » | défaut du produit | vert ; `1e2a1dc9c0` (le nombre affiché entre dans le nom du bouton) |
| `leads-density` « au moins 3 cartes par étape » 1440×900 | « Expected <= 318, Received 355 » | défaut du produit (chrome trop haut) | vert, 315 ; `bc55db0434`, `fd61bcabc5` |
| `leads-density` carte tactile 390×844 et 1024×768 | « Expected <= 112, Received 138 » et « 160 » | attente périmée : 112 n'avait pas de source, une cible de 44 px ne tient pas dans cette carte | vert, 150 et 172 pour un plafond de 188 = 160 − 16 + 44, source écrite dans la spec (`leads-density.spec.js:81-90`) |
| `visual.spec.js` `leads-kanban` clair/sombre, `apx-leads-board` light/dark | 38 360, 44 378, 36 821, 42 380 pixels d'écart | écran changé exprès | images retirées, à refaire par la CI |

Une mesure de `leads-density` était instable (320 au lieu de 315) tant que la mention « Lecture des leads en cours »
restait à l'écran : la mesure attend maintenant sa disparition (`5a88825edb`). Aucun seuil touché par ce commit.

## Images de référence

Non refaites ici : des images faites sur ce poste (autre Chromium, base sans les migrations de données) ne doivent pas
servir. Procédure suivie :

1. Commit à part `e728924c12` : `git rm` des quatre images `{leads-kanban-light, leads-kanban-dark,
   apx-leads-board-light, apx-leads-board-dark}-chromium-linux.png` de `frontend/e2e/visual.spec.js-snapshots/`
   (la passe n'écrase jamais une image qui existe et diffère — ENF12).
2. Passe « Release verify » lancée sur la branche (`53060235879`) : son étape visuelle échoue comme prévu et dépose
   les captures dans l'artefact `visual-baselines`.
3. Relire les quatre images, ne commiter qu'elles.

L'état des étapes 2 et 3 est dit à la fin de ce fichier (« Suite des images »).

## Décisions de l'orchestrateur appliquées (message du 31/12)

1. L5F-310 : 20 cartes puis les suivantes montées toutes seules, sans bouton — gardé.
2. L5F-304 : plafond 188 avec sa source ; plancher « 4 cartes au doigt » retiré, mesure notée (2 cartes).
3. L5F-274 : test renommé « recul confirmé, ou sortie de « Signé » : pas d'« Annuler » » (`3f375f707e`).
4. L5F-312 : trois calculs laissés sur la date du poste, **non changés** : `features/crm/CallLogPopover.jsx:53`,
   `SigneDialog.jsx:86`, `views/ForecastView.jsx:83`.
5. Densité : rien retiré, aucun seuil du produit changé. Dans `leads-density.spec.js`, le seul seuil de ces tâches est
   le chrome de « Par étape », déjà « maquette + 53 » ; le commentaire demandé y est (`9b6433c46f`). La liste ne passe
   pas sous le bouton flottant.
6. Gardes de la branche serveur : `check_routes_appelees` vert depuis le câblage de `leads/compteurs`
   (`65dad153b9`) ; ligne du cahier pour `check_raisons_froid.py` et son test dans `FILE-SERVEUR-FAIT.md` (`a368172416`).
7. Tri « Dernier contact » fait dans le navigateur sur `dernier_contact_le` (`6f19df8160`).
8. **L5F-311, `?ordering=urgence` : NON câblé à l'écran.** La lecture de la liste alimente un magasin partagé avec le
   cockpit et le tableau de bord, qui suppose « le plus récent d'abord » (insertion d'un nouveau lead, départage des
   égalités dans les tris) : changer l'ordre servi peut changer l'ordre final affiché. Plus d'une demi-heure pour le
   prouver sans risque ; laissé, comme convenu.
9. Branche serveur refusionnée jusqu'à `f94e9f797b`. Son rapport était encore « version 1, provisoire » à 00 h 05 UTC
   le 01/01 ; état final dit dans « Suite des images ».

## Densité — mesures (pile d'essai, à côté de la maquette mesurée par script)

La maquette n'a pas l'en-tête de l'ERP (53 px), gardé par la décision du 28/12.

| Mesure | Maquette | Maquette + 53 | Avant | Maintenant |
|---|---|---|---|---|
| Par étape 1440×900, haut de la première carte | 213 | 266 | 283 | 267 |
| Par étape 1366×768, haut de la première carte | 205 | 258 | 275 | 259 |
| Liste 1440×900, haut de la première ligne | 222 | 275 | 276 | 276 |
| Liste 1366×768, haut de la première ligne | 214 | 267 | 268 | 268 |
| Liste 1440×900, lignes entières | 16 | — | 14 | 15 |
| Liste 1366×768, lignes entières | 13 | — | 10 | 11 |
| Par étape 1440×900, cartes entières par colonne | 5 | — | non relevé | 4 |
| Téléphone 390×844, leads entiers | 8 | — | 5 | 5 |

Non atteint, sans rien retirer : L5F-167 « 225 px » (267, soit maquette + 53 + 1) ; L5F-171 16 et 13 lignes (15 et
11) ; L5F-178 cinq cartes entières (4) ; L5F-179 huit leads (5 : l'en-tête 53 px, la barre du bas 56 px et la réserve
du bouton flottant 78 px prennent 187 px ; question du bouton flottant posée à Reda par l'orchestrateur).

## Repris des brouillons

De `liste-fin-brouillon` : `696e50c7` et `8eb4667a` (L5F-274), tests rejoués ; `1649ecc5` (L5F-307) comme point de
départ, fini et corrigé. Non repris : `a550e650`. `liste-fin`, `liste-finitions`, `liste-finitions-2` : rien d'utile.

## Choix à connaître (faits, mais qui changent quelque chose de visible)

- **Colonne « Dernier contact »** : montrée d'emblée aux comptes neufs. Un compte qui a déjà ouvert la liste garde
  ses colonnes enregistrées, donc la colonne y reste cachée tant qu'il ne la coche pas. À décider : forcer une fois ?
- Après une modification d'une ligne, « Dernier contact » montre « — » jusqu'à la relecture de la liste : la route
  d'un seul lead ne sert pas la clé (voulu côté serveur).
- **« N fiches masquées »** : le nombre servi s'affiche pour « À traiter » et sans filtre inconnu du serveur. Avec un
  filtre que la route ne connaît pas, si la route échoue, ou quand perdus et opposés se recoupent, l'écran écrit
  « Fiches masquées » sans nombre plutôt qu'un nombre faux.
- LB34 : le nom du bouton « ⋯ » devient « Autres actions de la liste — groupes de doublons détectés : N », ce qui
  revient sur le choix de nom du 28/12 (`40ced8d6d3`).
- E6 : le rond à initiales du fil d'un lead n'a plus une couleur par personne (une paire lisible par thème).
- L5F-309 : le montant sans libellé disparaît du panneau de filtres au téléphone (la maquette n'en montre pas).
- L5F-307 : au téléphone, une liste vide offre « Importer ».
- L5F-173 : aucun recouvrement trouvé ; un test de garde est ajouté (vérifié rouge quand on casse la règle).

## Pas fait

- L5F-311 à l'écran (décision 8 ci-dessus).
- Les nouvelles images de référence, tant que la passe n'a pas fini.

## Pas vérifié

- Rien n'a été vu sur l'ERP d'essai de l'orchestrateur ; ma pile est construite sans les migrations de données, avec
  Chromium 1243.
- `visual.spec.js` n'a pas été rejoué sur la branche ; webkit et Safari mobile non plus.
- `e2e/acceptation/{adrg9,acnc2,adrg2}.spec.js`, dont une expression a suivi le nouveau nom du bouton « ⋯ » : non rejoués.
- Le défilement réel au doigt de L5F-310 avec 60 fiches et plus par colonne.
- `mobile.spec.js:421` (MB6), rouge dans la passe nocturne : vert ici, mais il ne passe plus par « Par étape » au
  téléphone depuis L5F-307.
- Un test de feuille a échoué une fois (1 sur 4 577) sous charge, vert aux rejeux ; nom non relevé.

## Preuve par clause

Relevé fait par un agent en lecture seule, sans lancer de test ; « rouge avant » n'y est pas revérifié.

Chemins : sans préfixe = `frontend/src/pages/crm/leads/` ; `F/` = `frontend/src/features/crm/` ; `S/` = `frontend/src/styles/` ; `E/` = `frontend/e2e/`.
Raccourcis : Parcours, Gestes, Etats, ATraiter = `LeadsPage.<nom>.test.jsx` (ATraiter = vueATraiter) ; ListView = `views/ListView.rendu.test.jsx`.

## Écarts à dire dans le rapport
- Cibles non atteintes (mesures reprises telles quelles) : L5F-167, 171, 178, 179.
- L5F-162 : des tailles et une graisse hors règle restent écrites (23-kanban.css : 13px, 700 ; 24-liste.css : 12px deux fois, 13px). Vu par recherche de texte, sans juger si c'est un rond.
- L5F-312 : trois calculs suivent encore la date de l'appareil (F/CallLogPopover.jsx:53, F/SigneDialog.jsx:86, views/ForecastView.jsx:83, selon le rapport de lot).

## L5F-307
| Clause | Preuve | Commit |
|---|---|---|
| Un test fige la vue d'ouverture par taille | Parcours:603 (téléphone Liste, bureau Par étape) ; :620 (adresse, session, vue enregistrée passent devant) | b5b3475c71, b86ae4db05 |
| La décision est écrite « ici » (dans le cahier) | PAS TROUVÉ : TACHES.md:1097 dit encore « à trancher » ; la décision n'est notée que dans un commentaire (Parcours:596) | — |

## L5F-306
| Clause | Preuve | Commit |
|---|---|---|
| Après déplacement en masse, « Annuler » remet l'étape d'avant | Gestes:487 ; refus :505 ; autres cas :522, :533 | 483b5b518c |
| Le Froid suit L5F-274 ; Signé confirme avant | Gestes:487 (Froid) ; :515 (Signé) | 483b5b518c |

## L5F-274
| Clause | Preuve | Commit |
|---|---|---|
| Test rouge avant, vert après | Rouge avant : non vérifié | 79f4ece798, 3f375f707e |
| L'annulation remet l'étape et le motif d'avant | Gestes:886, :896, :905 ; F/workspace/useLeadDraft.changeStage.test.jsx:706, :713, :727 ; views/ListView.confirmMaison.test.jsx:182, :197 | idem |
| Sans relire la liste | Gestes:886 | idem |
| Quitter « Signé » : confirmation avant, pas d'annulation après | Gestes:919, :924 ; changeStage:735 | idem |

## L5F-305
| Clause | Preuve | Commit |
|---|---|---|
| Bouton visible et cliquable, test de rendu | F/CallLogPopover.test.jsx:390 (panneau borné, pied fixe) ; :397 (règles de style) | 49188e64bd |
| À 1440×900 et 1366×768, sans défilement caché, avec capture | À voir à l'écran 1440×900 et 1366×768 (captures citées au rapport de lot, non ouvertes par moi) | idem |

## L5F-309
| Clause | Preuve | Commit |
|---|---|---|
| Le chiffre porte son libellé ou disparaît | Etats:202 (plus aucun montant dans le panneau) | 1a779dd0a3 |
| Capture à 390×844 | À voir à l'écran 390×844 | idem |

## L5F-310
| Clause | Preuve | Commit |
|---|---|---|
| Le téléphone monte un nombre borné de cartes par colonne | views/KanbanView.test.jsx:825 (20 puis 20) ; :847 (souris inchangée) | 1698479e88 |
| Limite | :801 : un navigateur sans détection de défilement monte tout | idem |

## L5F-312 (écran)
| Clause | Preuve | Commit |
|---|---|---|
| La règle de bascule est écrite « ici » avec fichier et ligne | PAS TROUVÉ dans TACHES.md | — |
| Un test la fige à l'heure du Maroc | F/stages.test.mjs:744 ; views/groupesUrgence.test.mjs:105, :118 | 9e344f749d |
| Le cadre vide porte un mot ou un squelette | Etats:291 (squelette) | idem |

## L5F-162
| Clause | Preuve | Commit |
|---|---|---|
| Chaque valeur comparée au fichier commun | S/lead/jetons-crm.test.mjs:47 | adb8350877 |
| Posées sur une classe du CRM, rien sur :root | jetons-crm.test.mjs:35, :41 | idem |
| Aucun autre écran ne bouge | Étoile des Clients seule : LeadsBoardFeuilleStyle.test.mjs:127 ; le reste à voir à l'écran | idem |
| Tailles 12 à 24 px, graisses 400 et 600 (700 dans les ronds) | PAS DE TEST TROUVÉ (voir écarts en tête) | — |
| Aucune couleur ni ombre écrite sur place dans les 4 feuilles | Ombres : LeadsBoardFeuilleStyle:136, :157. Couleurs : PAS DE TEST TROUVÉ pour les feuilles entières (seulement des blocs) | adb8350877 |
| La session « suivi » est prévenue | Message, pas de test : non vérifié | — |

## L5F-164
| Clause | Preuve | Commit |
|---|---|---|
| Compte neuf : « À traiter », la plus urgente d'abord | Parcours:115 ; views/groupesUrgence.test.mjs:217 ; ListView:124 | 6f19df8160 |
| Sans Froid, archivés ni Signé | groupesUrgence.test.mjs:68 | idem |
| Menu « Tri » avec les cinq choix | F/stages.test.mjs:595 ; Parcours:139 | idem |
| Menu au pied de la liste | PAS DE TEST TROUVÉ : à voir à l'écran 1440×900 | — |
| Anciens tris (ancien, priorité, score) gardés, dit dans la PR | stages.test.mjs:595 (toujours proposés) ; PR non vérifiée | 6f19df8160 |
| Un tri enregistré n'est pas écrasé | Parcours:121 à :137 | idem |
| Les deux tests de l'ancien défaut changent, nommés | Non vérifié | — |

## L5F-298 (écran)
| Clause | Preuve | Commit |
|---|---|---|
| La date ou « Jamais » | ListView:242 | ff44d2ff9f |
| Colonne visible par défaut, choix enregistrés intacts | ListView:225, :231 | idem |

## L5F-299 (écran)
| Clause | Preuve | Commit |
|---|---|---|
| « N fiches masquées » affiche un nombre servi | ATraiter:357 ; cas voisins :365, :376, :389, :401 | 65dad153b9 |
| Rouge avant | Non vérifié | — |
| Compteurs de vues selon la route (corps de tâche) | PAS DE TEST TROUVÉ | — |

## L5F-165
| Clause | Preuve | Commit |
|---|---|---|
| N = total moins les leads de la vue | ATraiter:357 ; groupesUrgence.test.mjs:231, :250 | 65dad153b9 |
| En tableau, par étape et à 390 px | Par étape : ATraiter:357. Téléphone : Etats:179 (sans nombre s'il n'est pas exact), :193. Nombre en tableau : PAS DE TEST TROUVÉ | idem |
| Ne cite que ce qui est vraiment masqué | ATraiter:314 à :323, :376 | idem |
| 1 clic montre tout, 1 clic revient | Parcours:153 | idem |
| Contrôle E | À voir à l'écran | — |

## L5F-256
| Clause | Preuve | Commit |
|---|---|---|
| Une seule carte par groupe, une seule ombre | PAS DE TEST TROUVÉ : à voir à l'écran 390×844 | — |
| Titre « En retard · N » avec fiches masquées et « Tout montrer » | Etats:179 | 65dad153b9 |
| Tous les leads atteints en défilant | ListView:355 (200 puis le reste au clic, pas propre au téléphone) ; à voir 390×844 | — |
| Contrôle E | À voir à l'écran | — |

## L5F-163
| Clause | Preuve | Commit |
|---|---|---|
| Chaque vue a son nombre exact, gardé quand une autre est active | groupesUrgence.test.mjs:181, :194 | ed80400a44 |
| La somme des quatre = « À traiter » | groupesUrgence.test.mjs:169 | idem |
| Les vues enregistrées d'avant sont toutes là | Appliquer, ouvrir, enregistrer : Parcours:296, :314, :325. Aucun test avec plusieurs vues anciennes listées toutes ensemble | idem |
| « Rappels », « Chauds », « Touche due », « ≥ 7 tentatives » ont une place | QuickFilterChips.mry16.test.jsx:20 à :76 ; Parcours:943 (Chauds). « Dite dans la PR » : non vérifié | idem |
| Contenu de « Autres listes » (corps de tâche) | Liste écrite dans vuesLeads.js:11 ; test des entrées du menu : PAS DE TEST TROUVÉ | idem |
| Contrôle E | À voir à l'écran | — |

## L5F-173
| Clause | Preuve | Commit |
|---|---|---|
| La barre ne recouvre aucune ligne | E/leads-density.spec.js:601 (390×844 et 1024×768 tactile ; au bureau : à voir) | ee179621a6 |
| Toutes les actions actuelles y sont | Téléphone : Gestes:643 (liste complète). Bureau : Gestes:103 en partie, pas d'inventaire complet | idem |
| Échap désélectionne | Gestes:125 ; leads-density.spec.js:601 | idem |

## L5F-151
| Clause | Preuve | Commit |
|---|---|---|
| Un test pur par règle | views/carteLead.test.js:15, :23, :30, :39, :49, :55, :66, :74 | 23a36db040 |
| Aucun texte de carte changé | Le commit ne touche que ce fichier de test (`git show --stat`) | idem |
| Contrôle R | Relecture, pas un test | — |

## L5F-181
| Clause | Preuve | Commit |
|---|---|---|
| 390 et 1024 px tactile : 0 cible quotidienne sous 44 px, comptée dans la page | E/leads-density.spec.js:580 (Liste et Par étape, deux tailles), :601 (barre) | deea861e5f |

## L5F-167 (aucun commit de la branche ne le livre ; 9b6433c46f ajoute un commentaire)
| Clause | Preuve | Commit |
|---|---|---|
| Première ligne ou carte à 225 px au plus | NON ATTEINT : 267 px (1440×900) et 259 (1366×768) ; maquette + 53 = 266 et 258 | avant ce lot |
| Texte d'aide non coupé | À voir à l'écran 1440×900 et 1366×768 | — |
| Vue active marquée | FilterBar.rendu.test.jsx:182 | avant ce lot |
| « Liste », « Par étape », « Autres vues » (corps de tâche) | FilterBar.rendu.test.jsx:182, :194, :206 | avant ce lot |
| « Colonnes » absent en vue par étape | PAS DE TEST TROUVÉ | — |
| Bascule en 0,75 s au plus | PAS DE TEST TROUVÉ | — |

## L5F-171 (aucun commit de la branche)
| Clause | Preuve | Commit |
|---|---|---|
| 16 lignes entières à 1440×900, 13 à 1366×768 | NON ATTEINT : 15 et 11 ; leads-density.spec.js:272 n'exige que 12, en affichage serré | avant ce lot |
| Ni bande alternée ni ombre par ligne | PAS DE TEST TROUVÉ : à voir à l'écran | — |
| Survol en 120 ms, rien ne bouge | PAS DE TEST TROUVÉ (règle écrite S/lead/24-liste.css:228) | — |
| Case, nom, boutons d'au moins 24×24 px | PAS DE TEST TROUVÉ à la souris ; au doigt, 44 px : leads-density.spec.js:580 | — |
| Contrôle E | À voir à l'écran | — |

## L5F-178 (aucun commit de la branche)
| Clause | Preuve | Commit |
|---|---|---|
| Aucun bouton de suite au doigt | views/KanbanView.test.jsx:825, :801 | avant ce lot |
| N = nombre de la colonne moins les cartes montrées | KanbanView.test.jsx:772, :847 | avant ce lot |
| En tête de colonne, le vrai total | KanbanView.test.jsx:825 | avant ce lot |
| Les retards d'abord | KanbanView.test.jsx:792 | avant ce lot |
| Cinq cartes entières à 1440×900 | NON ATTEINT : 4 (maquette 5) | — |

## L5F-179 (aucun commit de la branche)
| Clause | Preuve | Commit |
|---|---|---|
| 8 leads entiers à 390×844 | NON ATTEINT : 5 (maquette 8) | — |
| Lignes d'environ 75 px | À voir à l'écran 390×844 (73 px au rapport de lot) | — |
| Les deux boutons en 44×44 px | leads-density.spec.js:580 | avant ce lot |
| Toucher la ligne ouvre la fiche | ListView:800 (ligne, au clavier) ; ListView:967 (nom, au téléphone) ; toucher la ligne au téléphone : à voir 390×844 | avant ce lot |
| Contrôle E | À voir à l'écran | — |

## L5F-303
| Clause | Preuve | Commit |
|---|---|---|
| Test d'en-tête « Par étape » avec plafond 318 | E/leads-density.spec.js:204, assertion :233 ; mesure 315 px | bc55db0434, fd61bcabc5 |
| Capture à 1440 à côté de la maquette | À voir à l'écran 1440×900 | — |
| Sans toucher au cadre commun (components/layout) | Pas un test ; non contrôlé ici | — |

## L5F-304
| Clause | Preuve | Commit |
|---|---|---|
| Test vert avec un seuil | leads-density.spec.js:538, assertion :556 (tolérance de 4 px, donc 192 au plus) ; mesures 150 (390×844) et 172 (1024×768) pour 188 | bc55db0434 |
| Source du seuil citée dans la spec | leads-density.spec.js:82 à :92 (160 − 16 + 44) | idem |

## Suite des images

- Workflow : « Release verify (full suite) », `.github/workflows/release-verify.yml`, lancé sur la branche par
  `gh api -X POST repos/taqinor/taqinor-os/actions/workflows/release-verify.yml/dispatches -f ref=l5-crm-fiche/liste-fin`
  (ou le bouton « Run workflow » en choisissant la branche). Passe en cours : `53060235879`, lancée le 01/01/2027 à
  00 h 10 UTC sur `e728924c12`. **Inutile de la relancer.**
- À sa fin : artefact `visual-baselines` → relire les quatre images → les commiter seules dans
  `frontend/e2e/visual.spec.js-snapshots/`. Je le fais à la fin de la passe (rappel posé) ; pas encore fait à
  l'heure de ce fichier.
- Branche serveur : fusionnée jusqu'à `f94e9f797b` ; aucun commit de plus à 00 h 25 UTC, son rapport encore « provisoire ».
