# Vérification lot14-e — preuves P37 (calepinage L5, étape Toit)

Vérificateur neuf, lecture seule. Trace : `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P37.md`. Captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P37/`. Code servi : c5ea98c4e. Code lu à HEAD : 6aeecb3e6.

Entre c5ea98c4e et HEAD, `git diff c5ea98c4e HEAD` sur les fichiers cités ci-dessous ne touche que deux points :
- `pret_a_envoyer.py::controle_taille_sans_facture` (arrondi du kWc), sans rapport avec ces tâches ;
- `brouillonServeur.js::empreinteSansVue` (arrondi à 1e-6), qui ne couvre pas le défaut D1.

Toutes les captures citées ont été ouvertes. Elles sont toutes en 1440 x 900, dans Chromium (Playwright). Pour les captures et les comptes du relecteur, la trace est la preuve. Les mesures notées « re-mesuré » viennent des scripts `C:\Users\kasri\AppData\Local\Temp\claude\s\764214623776\scratchpad\exp\*.mjs`, joués contre la pile avec toute requête non-GET bloquée (aucune écriture sur la pile).

Ce fichier ne contient aucun montant ni nom de client.

D-ACAL-179 (`docs/audits/decisions.yml`, l. 6692) ne vise que ACAL1727, 1958, 1803 et 1986. Elle ne couvre aucune des tâches ci-dessous.

## ACAL1341 — COCHABLE

| Clause (plan l. 1507) | Preuve | Verdict |
|---|---|---|
| « Confirmer » sur un pan plat écrit la source `plat` et `pitchDeg` 0, et `roofType` reste `flat` | `1341.json` : avant `flat` / 22 sans source ; après `flat` / 0 / `{mode: plat}`. Le relu de `layout/` est exactement ce que demande la Preuve. | prouvé |
| « Modifier la pente » n'est offert que pour un toit incliné | `1341_apres_confirmer.png` : aucun bouton sur la carte du toit plat. `1290_a_depart.png` : « Modifier la pente » présent sur un toit à 2 pans. | prouvé |
| Rouvrir ⇒ même pan | `1341_rouvert.png` ; `1341.json` après réouverture identique | prouvé |
| L'étape Toit lit « Toit plat · confirmé » | `1341_apres_confirmer.png`, `1341_rouvert.png` | prouvé |

Remarque : il n'y a pas de capture avant le clic, mais l'état d'avant est relu par l'API, ce qui suffit pour une Preuve qui ne demande aucune maquette. Le bandeau « Brouillon d'un autre poste » visible sur `1341_apres_confirmer.png` relève du défaut D1.

## ACAL1328 — PAS COCHABLE

| Clause (plan l. 1498) | Preuve | Verdict |
|---|---|---|
| Quatre cotes 12,4 / 8,1 au milieu des arêtes, une décimale, virgule | `1328_a_plan.png` | prouvé |
| Les cotes suivent le glissé d'un sommet | `1328_c_sommet_deplace.png` (16,4 / 10,9) | prouvé |
| Aucune cote en 3D | `1328_b_3d.png` | prouvé |
| Aucune cote en présentation (vue client) | aucune capture de « Montrer au client » | NON PROUVÉ |
| Aucune cote sur un pan sans arête | non joué | NON PROUVÉ |
| 0 écriture pendant glisser puis Annuler | `1328b.json` : writes `[]` ; `1328_d_annule.png` | prouvé |
| Capture à 1440 x 900 à côté de `Main.dc.html`, plus le verdict d'un relecteur neuf | absent : la trace le dit elle-même (l. 32) | NON PROUVÉ |

Geste manquant : sur le même pan en Plan, cliquer « Montrer au client » et capturer. Puis rendre `docs/audits/l5-calepinage/maquettes/Main.dc.html` en `file://` à 1440 x 900, poser la paire côte à côte et faire rendre son verdict par un relecteur neuf.

## ACAL1291 — PAS COCHABLE

| Clause (plan l. 1450) | Preuve | Verdict |
|---|---|---|
| Ligne « Cheminée … 0,8 × 0,8 m · h m » sous « Obstacles » | `1290_e_rouvert_confirme.png` : la hauteur lue est 1,5 m sur l'objet de substitution, ce qui est acceptable puisque c'est la même forme de ligne | prouvé |
| « + Ajouter » active l'outil obstacle | `1291_b_ajouter.png` | prouvé |
| Clic sur la ligne ⇒ l'obstacle est sélectionné | `1291_d_ligne_clic_direct.png`, `1291_e_selectionne.png` | prouvé |
| Sans obstacle, seuls l'en-tête et « + Ajouter » | `1341_apres_confirmer.png` | prouvé |
| Rouvrir ⇒ mêmes lignes | `1290_e_rouvert_confirme.png` (après rechargement) | prouvé |
| Capture à côté de `Main.dc.html` en `file://`, verdict FIDÈLE | absent | NON PROUVÉ |

Note : `1291_b` et `1291_c` sont identiques à l'octet (md5 75a90b16…). La capture `1291_c` ne montre donc pas un état distinct, ce que la trace admet (Échap, voir O3).

Geste manquant : la paire réel / `Main.dc.html` à 1440 x 900, avec le verdict FIDÈLE d'un relecteur neuf.

## ACAL1290 — PAS COCHABLE

| Clause (plan l. 1449) | Preuve | Verdict |
|---|---|---|
| Carte « 22° · face sud » avec « À confirmer » | `1290_a_depart.png` | prouvé |
| « Confirmer » pose `pitchSource` | `1290.json` d3 `{mode: degres, degres: 22}` | prouvé (relu par l'API, ce qu'exige la clause de persistance) |
| … et le mot « À confirmer » disparaît | `1290_d_confirme.png` : le mot est encore là 3 s après le clic, avec Confirmer grisé (écriture en vol). On ne le voit disparaître qu'après rechargement (`1290_e`). | NON PROUVÉ à l'écran |
| « Je ne la connais pas » ferme la carte et n'écrit rien | `1290_b_jeneconnaispas.png` ; `1290.json` d1 / d1b inchangés | prouvé |
| Rouvrir : confirmée ⇒ sans « À confirmer », inconnue ⇒ « À confirmer » | `1290_e`, `1290_c_rouvert_jnc.png` | prouvé |
| Paire avec `Main.dc.html` (cadre doré pâle, 20 px, Confirmer bleu nuit, bouton en contour) et verdict FIDÈLE | absent | NON PROUVÉ |

Geste manquant :
- refaire Confirmer sur un pan non confirmé et capturer APRÈS le message de fin (bouton à nouveau actif) ;
- prendre la paire avec `Main.dc.html` et obtenir le verdict FIDÈLE.

Sur la latence de 3 s : `EtapeToit.jsx::CartePente.confirmer` attend `enregistrerPentePan` (état `envoi`). Cette fonction (`EtapeToit.helpers.js::enregistrerPentePan`) écrit le pan PUIS chaque pan frère de la même découpe, en série. La capture a été prise pendant l'envoi. Ce n'est pas un défaut établi.

`pitchSource` posé sur les deux pans : ce n'est pas un défaut. Le comportement est voulu par ACAL1735 (`enregistrerPentePan`, `freresDeDecoupe`, commentaire « la confirmation vaut pour CHAQUE pan de la même découpe »). Le montage est un toit « 2 pans » (`1290_a_depart.png`).

## ACAL1032 — PAS COCHABLE

| Clause (plan l. 920) | Preuve | Verdict |
|---|---|---|
| « Dupliquer » ajoute une copie posée à l'est et sélectionnée | `1032_b_avant.png` (1), `1032_c_apres_dupliquer.png` (2) ; `1032_state.json` apresDup 2 | prouvé |
| Série pas 3 / 3 colonnes / 2 lignes ⇒ 6 en tout | `1032_e_serie_saisie.png`, `1032_f_apres_serie.png` ; `1032_c.json` apresSerie 6 | prouvé |
| Un seul Annuler rend l'état d'avant | `1032_g_apres_annuler.png` ; `1032_c.json` apresUnAnnuler 1 | prouvé |
| Pas vide ou ≤ 0, ou colonnes / lignes < 1 ⇒ rien posé, `aria-invalid` et focus sur le champ fautif | non joué (trace l. 40) | NON PROUVÉ |
| Enregistrer puis rouvrir ⇒ les 6 sont relus | non joué (trace l. 40) | NON PROUVÉ |
| Preuve sur « une halle avec un lanterneau » | substitution par un pan plat de 10 x 7 m avec un lanterneau : acceptable | prouvé |

Geste manquant :
1. Vider « Pas », cliquer « Poser en série », puis capturer le champ en `aria-invalid` avec le focus, et constater « Obstacles · 1 ».
2. Faire de même avec Colonnes 0.
3. Poser la trame 3 x 2, cliquer « Enregistrer le calepinage », recharger, puis capturer « Obstacles · 6 ».

## ACAL863 — PAS COCHABLE

| Clause (plan l. 1016) | Preuve | Verdict |
|---|---|---|
| Contrôle orange « <type> dépasse du pan <nom> » (type et pan lus au document) | `863_g_documents.png` : « Chien-assis / lucarne dépasse du pan Zone 1 », triangle orange | prouvé |
| Aucune distance | `863_g_documents.png` | prouvé |
| Geste « Déplacer l'obstacle » | L'écran dit « Sélectionnez l'obstacle « Chien-assis / lucarne » et ramenez-le dans le pan Zone 1 » (`pret_a_envoyer.py::controle_obstacle_hors_pan`, l. 877, commentaire ACAL1971). Or ACAL1971 est `[BLOCKED: … preuve en direct due]` (plan l. 1877) et n'est PAS cochée. Le libellé diffère du texte de la tâche, et ce n'est pas couvert par une tâche cochée. | NON PROUVÉ |
| Tous les points dedans ⇒ `ok` ; contour absent ⇒ `info` | non joué à l'écran | NON PROUVÉ |
| Preuve PA2.5 : tracer une lucarne à cheval sur la rive, le panneau la nomme | `863_b_lucarne.png` puis `863_g` | prouvé |

Geste manquant :
- soit cocher d'abord ACAL1971 (sa preuve en direct), qui remplace le libellé du geste ;
- soit faire acter l'écart de libellé par une décision.

Puis :
- ramener la lucarne dans le pan, enregistrer, et capturer la ligne « Tous dans leur pan » dans Documents ;
- sur un pan sans contour, capturer l'état `info` « Non vérifiable ».

## ACAL981 — PAS COCHABLE

| Clause (plan l. 1370) | Preuve | Verdict |
|---|---|---|
| Tableau d'un toit TOUT JUSTE FERMÉ sans « Bâtiment sans id » ni « contour du pan non tracé » | `981_d_trace_libre.png` et `981_e_ferme.png` sont identiques à l'octet (md5 c2f10db7…) : aucun pan n'a été fermé. `981_f_tableau.png` montre un pan déjà enregistré (« Zone 1 … Bâtiment 1 »). | NON PROUVÉ (c'est la condition « fini quand » elle-même) |
| Pan fermé d'aire nulle ⇒ « aire nulle : vérifiez le contour » | non joué | NON PROUVÉ |
| Preuve PA2.5 : tracer et fermer un toit ; le tableau dit « Bâtiment 1 » | non fait sur un toit neuf | NON PROUVÉ |

Geste manquant : en Expert, « Tracé libre », poser 4 coins puis cliquer sur le premier coin (ou Ctrl + Entrée). Vérifier que le tableau compte une ligne de plus, puis capturer `#rp9-areas-stats` (« Bâtiment 1 »).

## ACAL1249 — NON-JOUÉE

Déclarée non jouée. Il n'y a pas de verdict de preuve : PAS COCHABLE. La raison donnée (un devis antérieur à X4 ou une commande dans un conteneur sont exigés) n'a pas été recontrôlée.

## Tri des observations (code à HEAD)

### O1 — bandeau « BROUILLON D'UN AUTRE POSTE » sur un calepinage juste dupliqué : DÉFAUT PRODUIT (D1)

Re-mesuré avec `exp/diff4.mjs` sur le calepinage 369, avec un seul clic sur l'étape Toit et aucun geste de conception. À 20,6 s, un `PUT api/calepinage/calepinages/369/brouillon/` part (bloqué par le script).

Le diff profond entre le brouillon et `GET layout/` montre deux écarts :

| Clé | Brouillon | Document servi |
|---|---|---|
| `zones.0.geometry.poseManuelle` | `true` | `false` |
| `zones.0.geometry.solarAccess.computedAt` | `2026-12-05T06:21:45.681Z` | `2026-12-05T05:57:05.949Z` |

Cause :
- `ToitureDesign.jsx` (l. 479–494) compare avec `hacher: empreinteSansVue`, contre `referenceInitiale` (le document enregistré).
- `brouillonServeur.js::empreinteSansVue` n'ôte que `scene`, `activeAreaId`, `outline` et `pin`.
- Le moteur re-sérialise des champs DÉRIVÉS :
  - `bandesAcces.ts::enveloppeAccesSolaire` (l. 62) prend `new Date().toISOString()` dès que la clé change ;
  - `prefill.ts` (l. 1017) recalcule `poseManuelle` par `hasManualEdits(ctx.layoutState, g.count)`.
- Le sondeur (`brouillon.js`, 4 s) voit donc un document « modifié » et écrit un brouillon serveur. Le navigateur suivant le reçoit par `lireBrouillonServeur`, puis `memeDocument`, qui compare aussi ces clés, et le propose sous l'intitulé « Brouillon d'un autre poste ».

Le déclenchement est intermittent : plusieurs runs à 30 s n'ont rien écrit, alors que les runs 1, diff2 à 75 s et diff4 l'ont reproduit.

Plus petite correction : dans `empreinteSansVue` ET `memeDocument`, ignorer `zones[].geometry.solarAccess.computedAt` (horodatage de calcul). Il faut aussi rendre `poseManuelle` stable au chargement, ou l'ignorer à la comparaison s'il est bien dérivé. Pourquoi il bascule à `true` sans geste n'est pas élucidé : c'est à creuser dans `hasManualEdits` et l'état `layoutState` restauré.

Le titre « Calepinage (copie) (copie)… » qui s'allonge a été observé mais n'a pas été analysé.

### O2 — copies de la pose en série hors du pan, sans avertissement : pas un défaut au regard d'ACAL1032

`lib/obstacles.ts::gridPositions` centre la trame sur l'obstacle, et c'est documenté. `obstaclesUi.ts` (gestionnaire `obsGridPlaceBtn`, l. 1836–1888) ne confronte pas les copies au contour, et la tâche ne le demande pas. Après enregistrement, `controle_obstacle_hors_pan` (ACAL863) signale chaque copie qui dépasse.

Amélioration possible (OPTIONNEL) : compter les copies hors du pan dans le statut « N obstacles posés en trame ».

### O3 — Échap ne quitte pas l'outil obstacle : DÉFAUT PRODUIT (D2, S3)

`raccourcisAtelier.ts::TABLE_RACCOURCIS` (l. 40) promet « Échap — Sortir du mode en cours » pour les portées `['trace','mesure','obstacle','zone']`, et l'aide l'affiche. Mais `roof-tool-pro11.ts` (l. 1546–1549) n'enregistre de gestes clavier que pour `mesure`, et son commentaire le dit : « obstacles et zones n'ont PAS de jeu de gestes ». En mode obstacle, `mapDraw.ts::createClavier.gestes` rend donc `{}`, et Échap annonce `clavier.ts::motifGesteIndisponible` (« … n'est pas disponible en mode Obstacles »). Aucun autre écouteur Échap ne coupe `obstacleMode` : la recherche de `Escape` dans `obstaclesUi.ts` ne trouve rien, et celui d'`EtapeToit.jsx` ne vise que « Ajouter un pan ».

Effet mesuré par le relecteur : après « + Ajouter » puis Échap, un clic sur la ligne d'obstacle ne sélectionne rien (`1291_c` identique à `1291_b`).

Plus petite correction : `mapDraw.enregistrerGestesClavier('obstacle', { sortir: () => { setObstacleMode(false); return { ok: true, texte: … } } })`, et de même pour `zone`.

### O4 — contrôle d'ACAL863 visible dans Documents mais absent de la carte Électrique : pas un défaut

`EtapeElectrique.jsx` (l. 322) rend `<PretAEnvoyer filtre="electrique" court …>`. `PretAEnvoyer.jsx` (l. 161) filtre par `groupeDuControle`, et `PretAEnvoyer.helpers.js::ETAPE_DU_CODE` range `obstacle_hors_pan` dans `'toit'` (rangement ACAL1193).

### O5 — erreurs console 403 : pas un défaut produit

Re-mesuré avec `exp/ouvrir.mjs` sur 369. Les deux seuls 403 sont :
- `GET https://api.maptiler.com/maps/hybrid/style.json?key=factice-l5t` ;
- `GET https://api.maptiler.com/fonts/…/0-255.pbf?key=factice-l5t`.

La pile utilise une clé factice, et le produit se replie sur « Imagerie satellite indisponible — fond neutre » (visible sur `1290_a_depart.png`). Les 403 de la trace ne sont conservés dans aucun fichier P37 : les scripts n'écrivaient `errs` que sur stdout.

## Tableau récapitulatif

| Tâche | Verdict | Clause manquante ou défaut |
|---|---|---|
| ACAL1341 | COCHABLE | — |
| ACAL1328 | PAS COCHABLE | vue client, pan sans arête, paire `Main.dc.html` et verdict neuf |
| ACAL1291 | PAS COCHABLE | paire `Main.dc.html` et verdict FIDÈLE |
| ACAL1290 | PAS COCHABLE | disparition d'« À confirmer » à l'écran après Confirmer (sans rechargement) ; paire `Main.dc.html` et FIDÈLE |
| ACAL1032 | PAS COCHABLE | pas invalide (`aria-invalid` et focus) ; enregistrer puis rouvrir ⇒ 6 |
| ACAL863 | PAS COCHABLE | geste « Déplacer l'obstacle » ≠ écran (ACAL1971 non cochée) ; cas `ok` et `info` |
| ACAL981 | PAS COCHABLE | toit tout juste fermé non produit (`981_d` = `981_e`) ; aire nulle |
| ACAL1249 | PAS COCHABLE (non jouée) | — |

| Défaut confirmé | Où | Gravité |
|---|---|---|
| D1 — brouillon serveur écrit sans geste ⇒ faux « Brouillon d'un autre poste » | `brouillonServeur.js::empreinteSansVue` / `memeDocument` ; champs dérivés `bandesAcces.ts::enveloppeAccesSolaire`, `prefill.ts` l. 1017 | S2 (perte de confiance, risque d'écrasement d'un vrai brouillon) |
| D2 — Échap promis en mode obstacle et zone, sans effet | `roof-tool-pro11.ts` l. 1546–1549 ; `raccourcisAtelier.ts::TABLE_RACCOURCIS` | S3 |
