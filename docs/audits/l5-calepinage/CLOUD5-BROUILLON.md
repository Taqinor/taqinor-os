# Lot 69 — session cloud 5 : le travail en cours (brouillon, sorties, Annuler)

Branche `lot69/cloud5-brouillon`, partie de `origin/lot69/base-73b`. Un commit par constat.
Chaque défaut a été relu dans le code à cette tête avant d'être touché, et chaque correction a
d'abord eu son test rouge.

## Constats et corrections

| Constat | Ce qui n'allait pas (vérifié à la tête de départ) | Correction | Commit |
|---|---|---|---|
| R105-2 (majeur) | À l'ouverture, `brouillon.js::purgerBrouillonsOrphelins` retirait sans un mot tout brouillon rangé sous une autre version du dossier ; le serveur, lui, ne rendait plus un brouillon dont la base avait bougé. Un enregistrement fait ailleurs effaçait donc le travail en cours. | La purge silencieuse est retirée. Un brouillon d'une version antérieure est proposé avec « le dossier a été modifié depuis » et deux gestes : « Reprendre mon brouillon sur la nouvelle version » ou « Effacer ». Le serveur rend le brouillon même périmé (marqué comme tel par l'écran). Un onglet n'efface plus le brouillon écrit par un autre onglet. | `d6ccb16032` |
| R105-3 | « ‹ Calepinages » faisait un Retour du navigateur (où qu'il mène) ; « Quitter » ne quittait pas quand l'historique était vide ou pointait dans l'atelier. | Chaque sortie mène à la destination qu'elle nomme (liste des calepinages, ou le devis quand on vient d'un devis), avec l'avertissement existant si le travail n'est pas enregistré. | `1e37a70e66` |
| R105-5 | Le bandeau du brouillon ne disait pas ce qu'il contenait, sa phrase était coupée hors téléphone, « Effacer » partait sans confirmation. | Résumé (date, nombre de panneaux posés, étape), phrase lisible en entier, confirmation avant d'effacer (« Garder le brouillon » par défaut). L'étape est rangée avec le brouillon (local et serveur). | `b91fb651a7` |
| R105-6 | « Recharger » demandait deux fois (la confirmation de l'écran, puis celle du navigateur). | Une seule confirmation : après le « oui », le rechargement part sans la garde du navigateur. | `c3c192e04a` |
| R105-9 | « ce téléphone » affiché sur un ordinateur. | Le mot suit l'appareil : « ce téléphone », « cette tablette », « cet ordinateur ». | `d03b0baece` |
| R105-12 | La photo d'Annuler (`layoutHistory.ts::WorkshopSnapshot`) portait le tracé, les obstacles, les zones et l'occupation, jamais les réglages : le test neuf donnait 19 échecs sur 25 avant correction (exemple : après Annuler, la marge restait « Pleine rive »). | La photo porte les réglages de pose (famille, inclinaison, sens, azimut, marge « Garder la rive / Pleine rive », retraits, débord, entraxes, écarts est-ouest, priorité de remplissage, besoin et cible saisis) et la pose qu'ils ont donnée. Une photo par geste, aucune pour un geste sans effet. Ctrl+Z dans un champ n'annule que la frappe, y compris sur l'écran de disposition. | `c2e2db58a6` |

R105-13 (deux paires de boutons Annuler) appartient à une autre lane : non touché.

## Fichiers neufs (logique sortie de `ToitureDesign.jsx`, qui perd des lignes)

- `frontend/src/features/calepinage/brouillonPerime.js` — proposer, re-baser, effacer un brouillon d'une version antérieure.
- `frontend/src/features/calepinage/brouillonResume.js` — résumé d'un brouillon.
- `frontend/src/features/calepinage/commun/appareil.js` — nom de l'appareil.
- `apps/web/src/scripts/roofPro11/reglagesPose.ts` et `gesteReglage.ts` — ce qu'est un réglage de pose, sa photo, sa remise à l'écran (R105-12).
- `frontend/src/features/calepinage/atelier/BandeauBrouillon.jsx` — le bandeau, avec ses sept repères `cal-brouillon-*` inscrits dans `e2eHooks.test.mjs` et `E2E_HOOKS.md`.

Aucun fichier de test neuf : les tests sont dans `brouillon.test.mjs`, `ToitureDesign.test.jsx`,
`ToitureDesign.calepinage.test.jsx` et `apps/calepinage/tests/test_api_layout.py`.

## Preuves exécutées

Toutes ces commandes ont été lancées dans cette session, sur la branche.

| Contrôle | Résultat |
|---|---|
| Rouge avant correction | R105-2 et R105-5 : `brouillon.test.mjs` rouge (module absent), test de page « brouillon trouvé » rouge sans la correction de l'ouverture ; R105-3 : 5 tests rouges ; R105-6 : rouge (rechargement sans garde appelé 0 fois) ; R105-12 : 19 échecs sur 25. |
| `npx vitest run` (frontend, complet, après R105-9) | 1 150 fichiers, 14 614 tests, 0 échec |
| `npx eslint .` (frontend, complet) | 0 erreur |
| `node --test frontend/src/features/calepinage/brouillon.test.mjs` | 63 réussis, 0 échec |
| `node --test frontend/src/features/calepinage/e2eHooks.test.mjs` | 3 réussis |
| `npm run check` (apps/web, sur le commit R105-12) | OK |
| `npx vitest run tests/layoutHistoryCAL100.test.ts` (apps/web) | 14 réussis (test de propriété : N gestes mêlés, N annulations, N rétablissements, état comparé octet pour octet, trois régimes de pose, boutons et clavier) |
| `npx vitest run` (apps/web, complet) | 364 fichiers verts sur 366 ; les 2 rouges sont `seo-dist` et `seo-pages`, qui lisent le dossier `dist` construit du site (voir Restes) |
| `python scripts/check_frontend_errors.py` | OK |
| `python scripts/check_api_shapes.py` | OK |
| `python scripts/check_forme_code.py --base origin/main` | OK (tête finale) |
| `python scripts/check_test_placement.py --base origin/main` | OK (tête finale, 0 fichier de test neuf) |
| flake8 (120) sur les fichiers Python touchés | 0 remarque |
| Tests Django sur une vraie base (`BrouillonServeurTest`, `test_cal223_contrats`) | 46 tests, 0 échec, sur un Postgres 16 local dont les tables sont créées depuis les modèles (le rejeu des 2 424 migrations n'a pas fini dans la session : il n'a donc pas été joué) |

Fichiers longs : `ToitureDesign.jsx` passe de 1 929 à 1 885 lignes ; `roof-tool-pro11.ts` −11,
`layoutEditor.ts` −12, `optimizer.ts` −1 ; `ToitureDesign.calepinage.test.jsx` sans ligne nette.

**Rejeu à l'écran : non fait.** R105-2 et R105-12 sont prouvés par des tests, pas vus dans un
navigateur : la base locale complète (migrations rejouées) n'a pas été prête dans la session, et
aucune pile locale n'a donc été montée. R105-12 est joué sur l'outil réel dans
jsdom (seul le rendu 3D est remplacé), R105-2 sur la page montée dans jsdom.

## Ce qui n'a pas été cassé (tests existants gardés verts)

Brouillon daté avec Reprendre / Effacer ; refus « modifié ailleurs » sur la pose ; pose renvoyée
seule au retour du réseau ; double clic = une seule version ; reconnexion sur place sans perte ;
navigation entre étapes par Retour / Avance / adresse ; Ctrl+Z dans un champ de texte.

## Restes

0. **Migrations** : les tests Django n'ont pas tourné sur une base aux migrations rejouées ; la branche n'ajoute aucune migration (le champ `etape` vit dans le JSON existant du brouillon). À confirmer par la CI.
1. **À voir à l'écran** : R105-2, R105-12 et la phrase du bandeau qui n'est plus coupée (règle CSS raisonnée, pas vue).
2. **Serveur** : à l'enregistrement, la copie serveur du brouillon de la personne est toujours effacée sans condition. Un autre appareil de la même personne garde sa copie locale, qui lui est proposée ; seule sa copie serveur disparaît.
3. **Deux onglets du même navigateur** partagent une seule clé de brouillon : tant que les deux écrivent, le dernier gagne. Aucun n'efface plus l'autre à l'enregistrement.
4. **Étape du résumé** : connue seulement pour les brouillons écrits depuis ce changement ; un brouillon plus ancien dit la date et le nombre de panneaux, sans étape.
5. **« Reprendre » un brouillon périmé** : l'envoi au serveur part juste avant le rechargement et peut être coupé ; la copie locale re-basée fait foi et repart au prochain passage.
6. **R105-12, comportements déjà présents et laissés** : entrer dans « Personnaliser » sur une pose non hydratée vide l'historique ; entrer ou sortir du placement libre ne prend pas de photo ; changer la facture n'est pas un geste de pose ; l'affinage du rendement, asynchrone, peut re-résoudre la pose après une annulation, comme après tout geste.
7. **`seo-dist` et `seo-pages` (apps/web)** : rouges ici parce qu'ils lisent un `dist` construit sur cette machine ; aucun fichier de ces pages n'est touché par la branche. Non comparé à un build de la base : à confirmer par la CI.
8. **R105-13** : non touché (autre lane). `annulerAtelier.ts` reçoit une seule garde (une frappe déjà traitée n'est pas rejouée) ; nombre et place des boutons inchangés.

## Suite du 23-24/12 (consigne « maximum de lanes en parallèle »)

La base `lot69/base-73b` (tête `ffbd2de254`) est fusionnée dans la branche (`b183f02016`, un conflit
d'une ligne dans `layoutEditor.ts`, les deux côtés gardés).

| Sujet | Ce qui change | Commit | Preuve |
|---|---|---|---|
| Téléphone : date sur le bouton « Reprendre » | La date se lit dans le titre du bandeau, plus sur le bouton. | `9a3893e8a6` | test de page rouge puis vert |
| Session expirée : phrase qui reste | La phrase part dès la reconnexion sur place (évènement émis par la fenêtre de reconnexion), toute autre erreur reste. | `9d298f9940` | test de page rouge puis vert |
| Test « Enregistré à 09:02 » dépendant du fuseau | Le test fabrique son heure en UTC ; ce qu'il prouve est inchangé. | `6264277e2e` | vert sous UTC, Casablanca, Tokyo, Paris, Los Angeles (rouge avant sous Tokyo et Paris) |
| Téléphone : « Annuler » grisé après « Retirer un panneau » | Le geste valide sa saisie (« change ») : il a son propre pas d'Annuler ; un historique vidé clôt la saisie ouverte. | `89f3d873af` | tests rouges puis verts ; la séquence exacte du relecteur n'a pas été reproduite en jsdom |
| Dossier archivé rouvert sans avis | Le contexte de conception sert « non modifiable » et le motif de la porte d'écriture dès l'ouverture ; le passe-outre du Directeur ne rouvre pas un archivé. La coque et l'outil (lecture seule qui laisse changer la pose) sont à la lane `lot69/cycle-108`. | `4b38a3c985` | test Django rouge puis vert ; 3 modules voisins verts ; 5 erreurs de `test_acal_design_context_devis` présentes aussi sans ce commit (base locale sans migrations rejouées) |
| `ToitureDesign.jsx` trop long | 1 885 → 1 557 lignes : résolution du devis lié, bandeaux d'état, note « calepinage automatique » sortis dans `features/calepinage/atelier/`, chacun testé. | `767aaf965b`, `ab058df00d`, `834d25f71b` (+ `ce344a4520`, `cc1667e464` : fins de ligne) | 55 fichiers / 1 760 tests verts, gardes vertes |

Les constats déjà faits (R105-5, R105-6, R105-9, R105-12, « ce téléphone », double confirmation de
« Recharger ») étaient corrigés avant cette consigne : voir le premier tableau.

Appels au service d'ensoleillement : des tests existants de la suite tentent une connexion vers ce
service ; le réseau de la session les refuse toutes, aucune n'est passée. À corriger hors de cette branche.

### Relecture adverse de ce que `ToitureDesign.jsx` orchestre

Dix constats prouvés par un relecteur (écran réel monté, API simulée), en cours de correction dans deux lanes :
écrasement du travail d'un collègue après une relecture de contexte ; reprise mémorisée qui ramène un
ancien dessin ; brouillon proposé écrasé par le premier geste, puis effacé avec le travail courant ;
brouillon proposé détruit par un enregistrement « inchangé » ; sortie par le Retour du navigateur sans
question et dernières secondes perdues ; renvoi réseau d'une variante envoyé au calepinage principal ;
renvoi réseau périmé ; tous les brouillons périmés retirés d'un coup ; brouillon local qui cache un
brouillon serveur plus récent. L'état de chacun est tenu ci-dessous.

| Constat de la relecture | Ce qui change | Commit | Preuve |
|---|---|---|---|
| Travail d'un collègue écrasé après une relecture de contexte | Le jeton d'écriture est celui du document à l'écran (ouverture, puis réponse de la dernière écriture de cet écran) ; une relecture n'y touche plus : le refus « modifié ailleurs » tombe. | `f10387b8dd` | test de page rouge puis vert |
| Brouillon proposé détruit par un enregistrement « inchangé » | « Inchangé » ne touche plus au brouillon proposé. | `57954d456a` | rouge puis vert |
| Renvoi réseau d'une variante envoyé au calepinage principal | Le renvoi rejoue la même écriture que celle qui a échoué. | `3cc46ac8bc` | rouge puis vert |
| Renvoi réseau périmé (faux « modifié ailleurs ») | Toute écriture réussie annule le renvoi en attente. | `b58700b427` | rouge puis vert (3 cas) |
| Retour du navigateur ou lien interne sans question | Une question par sortie ; étapes, lecture seule et sortie après enregistrement restent libres. Le crochet partagé `hooks/useNavigationGuard.js` est modifié (plusieurs gardes montées) : les 10 écrans qui l'utilisent ont leurs tests verts (198). | `ec24367827` | rouge puis vert |
| Brouillon proposé écrasé par le premier geste, puis effacé avec le travail courant | Un brouillon proposé non choisi est copié à part avant toute écriture ; « Effacer » ne retire que celui dont la date est affichée. | `8b6b9aec55` | rouge puis vert |
| Reprise mémorisée qui ramène un ancien dessin | La reprise porte le jeton vivant du document ; écartée seulement si un enregistrement a eu lieu depuis, et l'écran le dit, le travail reste proposé. | `5044a2a288`, `e17e60a505` | rouge puis vert |
| Dernières secondes perdues en quittant | Le départ écrit une dernière fois si un geste a eu lieu. | `2868397fbc` | rouge puis vert |
| Tous les brouillons périmés retirés d'un coup | Seul celui proposé part. | `0d8b09c35b` | rouge puis vert |
| Brouillon local qui cache un brouillon serveur plus récent | Les deux sont lus, le plus récent est proposé, l'autre gardé à part. | `9a6e0245a9` | rouge puis vert |

Une contre-relecture de ces corrections a trouvé deux régressions et un défaut aggravé, corrigés aussitôt :
un état ancien d'un travail repris puis enregistré revenait comme brouillon (`425547d83f`) ; une reprise
écartée sans message après l'écriture d'une section (`e17e60a505`) ; le brouillon d'un travail enregistré
restait au serveur si l'on quittait pendant la capture de la vue 3D (`acfe6cef0b`). Les copies mises de côté
sont plafonnées à trois par calepinage et par compte (`f6fe95d7f3`) ; au-delà la plus ancienne part sans message.

Suite combinée après toutes ces corrections : page, atelier, fournisseurs de session et crochets,
166 fichiers / 4 671 tests verts ; `brouillon.test.mjs` 72 ; `e2eHooks.test.mjs` 3 ; gardes de forme,
de placement des tests et d'erreurs d'écran vertes. `ToitureDesign.jsx` : 1 552 lignes.

### Rejeux dans un navigateur automatisé (pile locale jetable, jamais la production)

Pile : frontend construit depuis la branche, serveur Django local sur une base de démonstration, sans
fond de carte (clé factice). Deux comptes différents n'ont pas été essayés : « collègue » = deux
navigateurs séparés du même compte. Téléphone et tablette en émulation seulement.

Premier rejeu (code de `89f3d873af`) : R105-2, R105-5, R105-3, R105-6, R105-9, R105-12 et
« Retirer un panneau » puis Annuler sont VUS à l'écran, textes lus ; l'archivé s'ouvrait en lecture seule
mais son motif était caché en mode Guidé (corrigé depuis, `5e11111e6a`, non revu à l'écran).

Second rejeu (code de `6228c8f225`) : VUS — brouillon périmé avec ses deux gestes ; Annuler sur quatre
réglages ; « Recharger » une seule confirmation ; Précédent du navigateur = une question, étapes libres,
rien après enregistrement ; collègue non écrasé après une relecture de contexte (refus 409, son travail
intact) ; renvoi réseau sans version en double ni faux refus ; brouillon proposé non choisi gardé ;
quitter pendant la capture 3D sans brouillon résiduel ; reprise écartée dite en clair ; reconnexion sur
place. Non jouable tel qu'écrit : « Enregistrer » sans modification (le bouton n'existe pas alors).

Ce second rejeu a trouvé un brouillon fantôme en quittant pendant l'envoi (corrigé : `83ff9d0b11`), un
bandeau qui accusait « une autre session » (`d0509673ed`) et des questions qui annonçaient un travail
« perdu » alors qu'il est gardé en brouillon (`d1068878ab`). Ces trois corrections ne sont pas encore
revues à l'écran.

### Vus à l'écran, hors de ce périmètre (coque et outil, lane `lot69/cycle-108`)

1. Fiche d'un calepinage archivé, après rechargement : « Archiver | Dupliquer | Marquer comme modèle »,
   pas « Restaurer » ; conseil « Réviser (nouvelle version) » sans devis. Restauration par Paramètres > Corbeille seulement.
2. Archivé : « Lancer la simulation » reste actif (refus propre) ; juste après l'archivage, l'en-tête garde « Générer le devis ».
3. Téléphone 390 × 844, feuille dépliée, réseau coupé : le message « Pas de réseau… » passe derrière
   « Guidé / Expert / Générer le devis ». Tablette 820 : il déborde sur « Position approximative ».
4. Téléphone, lead sans facture : résumé de la feuille coupé des deux côtés. Fenêtre de 820 : « Panneaux » et « Puissance » superposés.
5. À l'étape Panneaux, le motif de lecture seule se lit dans la bande et dans la fiche (deux fois).

### Restes connus

- « Garder le calepinage » (arbitrage d'une batterie portée par le devis seul) change l'empreinte du
  document sans la rendre : l'enregistrement suivant reçoit un faux « modifié ailleurs ». Antérieur au lot, côté serveur.
- Une écriture de variante ne porte pas de jeton : deux personnes sur la même variante s'écrasent (choix antérieur).
- Deux onglets du même compte sur le même calepinage partagent la même clé de brouillon.
- Tests rouges sans cette branche : `DevisGeneratorEditEnvoye.test.jsx` (toujours, sur la base),
  `CockpitHome.test.jsx` (par intermittence), 5 cas de `test_acal_design_context_devis` sur une base locale
  montée sans rejouer les migrations, et les tests `seo-*` de `apps/web` qui parcourent un site construit.
- Les migrations n'ont pas été rejouées en entier (trop longues ici) : les tests Django ont tourné sur des tables créées depuis les modèles.

### Seconde contre-relecture (enregistrement et sortie) et troisième rejeu

Quatre régressions des corrections d'enregistrement, prouvées par tests puis corrigées :

| Constat | Ce qui change | Commit |
|---|---|---|
| Écriture reçue par le serveur, réponse perdue : l'atelier se bloquait sur son propre travail | L'atelier relit le document servi ; il n'adopte son empreinte que si ce document est parti de cet écran. Celui d'un collègue garde le refus. | `6da27f5b0c` |
| « Envoi automatique au retour du réseau » promis mais non parti | Un retour du réseau reçu pendant un envoi est retenu et rejoué si cet envoi échoue. | `0c009831f2` |
| « Réviser » créait la nouvelle version du devis avant la question de sortie | La question vient avant toute création, dans l'atelier, l'étape Résultats et l'étape Documents. | `7921c996ff` |
| Onglet fermé pendant la capture 3D : devis lié non mis à jour, sans un mot | L'onglet reste gardé jusqu'à la fin de la file d'enregistrement. | `60ce08f7e8` |

Troisième rejeu à l'écran (code de `60ce08f7e8`) : neuf parcours VUS — quitter pendant l'envoi sans
brouillon résiduel ; phrases de sortie et de rechargement vraies ; bandeau périmé sans « autre session » ;
réponse perdue sans faux refus et une seule version ; refus maintenu quand un collègue a écrit ; renvoi
promis parti seul ; archivé lisible d'emblée en Guidé (ordinateur et 390 × 844) ; « Réviser » : « Rester »
ne crée aucune version ; Annuler et double clic.

Deux défauts vus à ce rejeu, corrigés et NON revus à l'écran : le bandeau de brouillon caché en mode
Guidé sur un devis envoyé ou accepté (`0bbf4d5b33`) ; « Recharger » sans la question de l'atelier après
une reprise de brouillon (`9b587ebfab`).

Contrôles sur `60ce08f7e8` : suite frontend entière 1 150 fichiers, 14 772 tests verts, 1 rouge
(`DevisGeneratorEditEnvoye.test.jsx`, rouge aussi sur la base seule) ; lint entier propre ;
`apps/web` : `npm run check` propre, test de propriété d'Annuler 16/16 ; gardes de forme, de placement
des tests, d'erreurs d'écran et de contrats d'API vertes. Sur la tête `9b587ebfab` : page et atelier
55 fichiers / 1 815 tests verts, gardes vertes. `ToitureDesign.jsx` : 1 550 lignes (1 929 au départ).

Restes de ces passes :
- une écriture de section annule le renvoi de pose en attente (le brouillon et « non enregistré » restent) ;
- un renvoi réussi au retour du réseau ne met pas à jour le devis lié ;
- la question de sortie dit « gardées en brouillon » seulement si le brouillon rangé est identique à la
  scène, sinon « pourraient être perdues » ; pendant un envoi en cours elle annonce un brouillon qui ne sera pas reproposé ;
- calepinage archivé sans devis, étape Électrique : la consigne parle de « Réviser » alors qu'il n'y a pas de devis ;
- bandeau du devis accepté : « Réviser (nouvelle version) » et « Passer outre » collés ;
- au-delà de trois copies mises de côté, la plus ancienne part sans message.

Attribution : les commits repris de lanes portent soit la ligne de la session, soit celle de la lane
qui les a écrits ; les premiers ont été réécrits à la reprise, les derniers laissés tels quels.
