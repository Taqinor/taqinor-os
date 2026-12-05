# Vérification des preuves P19 et P23 (lot 12, relecteur z) — 2026-12-05

Base : traces `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P19.md` et `preuves-P23.md` ; captures et JSON
sous `C:/dev/taqinor-pile-revue/tmp/preuves/P19/` et `/P23/` (pile servie : 2a28c75b2). Code relu à la tête de
`dev-lot13` (1dd575942, 197 commits après 2a28c75b2). Lectures supplémentaires sur la pile, en GET seulement (scripts
dans le bloc-notes de session) : `GET raccordement/` et `GET entree-electrique/` du calepinage 294. Aucun fichier
produit modifié. Aucun montant ni nom de client.

## 1. Items PROUVEE : clause par clause

| id | verdict | clauses tenues | clauses non tenues ou non vues | geste à rejouer |
|---|---|---|---|---|
| ACAL1410 | NON COCHABLE (sur 2a28c75b2) | champ visible en Guidé sans contour, avec « Localiser » (a.json : conteneur `#rp9-search` 832 × 64) ; champ disparu après fermeture (0 × 0) ; Expert inchangé (f1_expert) | 1) « 44 px de haut » : a.json mesure le champ à **50 px**. Corrigé depuis par 55dcc5b92 (ACAL1904, `51-etape-toit.css` : `#rp9-address { height: 44px }`), donc à rejouer à la tête. 2) Preuve en direct : « Agadir » + Localiser ne centre pas la carte (« Recherche indisponible », b1_agadir). Pas de géocodeur sur la pile. | Pile ≥ 55dcc5b92 **avec une clé de géocodeur**. Calepinage neuf, Guidé, étape Toit. Mesurer `#rp9-address` (44 px), taper « Agadir », cliquer Localiser, capturer la carte centrée. Fermer un contour, puis capturer en Expert. |
| ACAL1422 | NON COCHABLE | reste en Plan ; « Toit créé : 12,4 × 8,6 m. » avec virgules (j1) ; « Terminer le tracé » cadre le toit à ≈ 41 % (e_btn_2_ferme : toit sur 530 à 908 px) | 1) « Même geste par double-clic » : e_dbl_2_ferme montre le toit sur ≈ 600 à 672 px, ≈ 8 % de la carte, donc **non cadré**. La trace a remplacé la mesure par le texte « Toit plat · confirmé, 62 m² ». 2) « Créer le toit » : j1 montre le toit sur 409 à 722 px, ≈ 34 %, **< 40 %**. 3) Coins saisissables : poignées visibles, mais aucun glissé de coin joué. | Calepinage neuf. Tracer 9 × 7 zoomé (≈ 450 px), double-cliquer, capturer et mesurer la boîte du toit sur la largeur de `#rp9-map`. Même chose avec le bouton, puis avec « Créer le toit » 12,4 × 8,6. Glisser un coin. |
| ACAL1428 | COCHABLE | Confirmer sans « Enregistrez d'abord » (j2) ; `pitchSource {mode:'degres',degres:22}` écrit après Enregistrer (j.json) ; relu confirmé après rechargement (j3) | — | — |
| ACAL1420 | RÉSERVE | ligne du pan et total identiques (62 m² pour un tracé de 8,96 × 6,97 m, cohérent) ; aucun « non tracé » (m2, l_expert.txt) | « un pan réellement sans contour garde ce motif » : non joué | Expert, « Ajouter un pan » sans le tracer. Lire le tableau Site : la ligne du pan vide doit dire « contour du pan non tracé ». |
| ACAL1512 | RÉSERVE | Côté serveur, prouvé par ma lecture : `GET calepinages/294/raccordement/` renvoie 200, `regime_phases` statut « bloquant », « onduleur triphasé sur un branchement saisi à 1 phase… », source « saisie — phases (Saisies électriques) » ; `GET entree-electrique/` renvoie `phases: 1`, onduleur 1057 | À l'écran : h_294_rac montre la section Raccordement ouverte sans la ligne « Régime… » (le texte vient du `innerText` de h.mjs, imprimé en console seulement). La comparaison avec `POST evaluer-electrique` (i.mjs) n'a été imprimée qu'en console. Le JSON d_294_raccordement (« omis ») date d'avant le montage (02:42 contre 02:46), donc il ne contredit pas. | Cal 294 : Électrique > Réglages avancés > Raccordement. Faire défiler jusqu'à « Régime de l'onduleur face au branchement » et capturer. Enregistrer la réponse `POST evaluer-electrique/` dans un fichier. |
| ACAL1542 | COCHABLE | « Ligne 4 … corrigez le fichier », « Ligne 6 : module « area-1#99 » absent du document — corrigez le fichier » (j_294_1) | — | — |
| ACAL1550 | RÉSERVE | Clé : prouvée par ma lecture, `GET entree-electrique/` renvoie `protections.exigences = {"arret_rapide":"oui"}`. Phrase : l'étiquette lue « Coupure d'urgence DC / arrêt rapide exigé ? » n'est pas le texte de repli de l'écran (`DecisionsElectriques.jsx` l.184 : `questionArret \|\| 'Arrêt rapide'`). Elle vient donc du serveur (`protections.py::LIBELLE_ARRET_RAPIDE`). | Relecture : k_294_relu montre un bandeau de brouillon, pas la liste. La valeur relue « oui » vient d'un `inputValue` imprimé en console. La route API de k.mjs (`electrique/decisions/`) répond 404 (je l'ai rejouée), donc la clé n'avait pas été lue par le relecteur. | Recharger 294, ouvrir Décisions, capturer la liste avec « Oui » sélectionné. Joindre la réponse `GET entree-electrique/`. |

## 2. Items partiels et NON-JOUEE : montage minimal

- **ACAL1920.**
  - Cl.1 (RÉSERVE) : la réouverture n'a été jouée qu'en Expert, alors que le constat couvre Guidé et Expert. La barre d'état `#rp9-status` n'est pas vide : elle porte le message « Imagerie satellite indisponible », propre à la pile. Le relecteur a mesuré `#rp9-layout-toggle-motif` à 0 × 0, ce qui n'est pas la barre d'état.
  - Cl.2 : non jouée.
  - Montage : rouvrir le cal 313 (pan existant 2019 enregistré) en **Guidé**, puis en Expert, sans geste. Capturer `#rp9-status`, en tenant compte du message d'imagerie. Ensuite, pan existant sélectionné, tenter de changer son module ou sa disposition. Attendu : « Zone 1 : pan existant (déjà posé)… » **visible** dans la barre d'état.
- **ACAL865.**
  - Cl.2 : tenue (b_294_1, c_294_regler1).
  - Cl.1 (« 1 point à régler ») : non atteinte.
  - Montage : sur une nouvelle copie du cal 204 (le 294 porte désormais le blocage de phases), Décisions, cocher la justification de continuité de la terre existante. Seule l'orange « Chutes de tension » doit rester. Attendu : « 1 point à régler », puis « Régler » ouvre le champ.
  - Noter aussi : la pastille passe de 2 à 3 pendant le chargement (b_294_1 « 2 points » contre c_294_controles « 3 points »). Le plan veut un seul compte (`nombre_bloquants + nombre_a_regler`) ; à vérifier.
- **ACAL1536.** Le Given demande un calepinage **neuf**, pas une copie.
  - Montage : nouveau lead et nouveau calepinage, « Créer le toit » 12,4 × 8,6 plat, Panneaux avec module choisi, Enregistrer **sans** passer par un brouillon (le cal 308 était bloqué après « Reprendre le brouillon », voir 4.d).
  - Puis Électrique, onduleur Huawei 10 kW triphasé, « Raccorder automatiquement ».
  - Capturer les chaînes ou la phrase en gras, et joindre `GET entree-electrique/` (`module_produit`).
- **ACAL1549.**
  - Il faut un module de catalogue à `noct_c` 45. L'écriture catalogue est interdite au relecteur : elle doit être faite par le propriétaire, sur une copie de module de la pile de revue.
  - Il faut aussi un site localisé. Sans géocodeur, zoomer jusqu'au toit avant de tracer pose `siteLocalise` « trace » (`provenanceEpingle.ts`, l.80-81). Il faut aussi la table TMY du site.
  - Puis Saisies électriques. Attendu : « Proposée — à confirmer … (TMY + NOCT de la fiche) ».
- **ACAL1704.**
  - Il faut une copie de module dont la fiche n'a pas de Vmp, faite par le propriétaire. Les trois modules servis par `modules-disponibles/` (Jinko 710, Canadian 710, Canadian 715) sont tous `selectionnable: true`, `champs_manquants: []`.
  - Puis module et onduleur 5 kW, et l'étape Documents. Attendu : « Fiche incomplète : tension au point de puissance maximale (Vmp) du module » avec le geste.

## 3. Défauts P19 : présence à la tête de dev-lot13 (1dd575942)

Aucun des fichiers en cause n'a changé depuis 2a28c75b2 pour ces défauts, d'après `git diff 2a28c75b2 HEAD` sur :
- `hypotheses.ts`, `objetsSite.ts`, `obstaclesUi.ts`, `EtapeToit.helpers.js` et `EtapeToit.jsx` : aucune modification ;
- `zones.ts` : seuls ACAL1523 et la fenêtre « Annuler le pan » ont changé.

| id | existe encore ? | fichier::symbole | cause (une phrase) | plus petite correction |
|---|---|---|---|---|
| ACAL1429 | **oui** | `apps/web/src/scripts/roofPro11/hypotheses.ts::etatHypotheses` (l.42) lu par `frontend/.../EtapeToit.helpers.js::lirePente` (l.135) | `notePente` vaut `''` dès que `!e.pitched` (toit plat). Or `lirePente` déduit `aConfirmer` du texte de `#rp9-pitch-note`. Un plat jamais confirmé, pas encore dans le document servi (`CartePente` : `!zone` ⇒ `vue = pente`), s'affiche donc « Toit plat · confirmé ». Le correctif de `EtapeToit.jsx::CartePente` l.147 est déjà présent, mais sa source est fausse. | Dans `appliquerHypotheses`, poser `np.dataset.confirmee = String(s.penteConfirmee)`. Dans `lirePente`, lire `aConfirmer: parId(racine,'rp9-pitch-note')?.dataset.confirmee === 'false'`. Vérifier ensuite que « Confirmer » d'un plat non enregistré trouve un `vue.deg` fini (sinon il tombe sur « Enregistrez d'abord »). |
| ACAL1431 | **oui** | `apps/web/src/scripts/roofPro11/zones.ts`, écouteur `change` de `geometryPanelEl` (ACAL510, l.943-955) | Il écrit `pan.existant` et `pan.anneeMiseEnService` sans redessiner. Son jumeau, le cadenas (l.958-964), appelle `renderAreasPanel()`. La liste (`rowHtml` l.650) et le tableau Site (l.700) savent afficher `etiquettePanExistant`, mais ne sont pas re-rendus. | Ajouter `renderAreasPanel();` après l'écriture de la case et après celle de l'année valide (2 lignes). |
| ACAL1423 cl.2 | **faux (prémisse)** | `prefill.ts` l.1095 `pin: epingleDuSite(centroidOf(activeVerts), ctx.documentRelu, …)` ; `provenanceEpingle.ts::emettreProvenanceEpingle` | Le `pin` du document est le point du site, tiré du toit actif ou du document relu, pas l'épingle du lead. `pinSource` n'existe qu'après un déplacement à la main ou s'il est relu. Le relecteur a ajouté « Enregistrer » sur un calepinage dont le document relu était vide : k.json montre que le document après Effacer + Enregistrer a le **même hash** (77ce6d25) que le document vide d'origine, ce qui est conforme. La clause dit « Persistance : aucune écriture » : Effacer seul n'écrit rien. | Pas de correctif. Rejouer correctement : tracer, Enregistrer, **recharger** (le document relu porte alors `pin`), Effacer + confirmer, puis `GET /layout/` sans enregistrer : document inchangé. |
| ACAL1901 cl.2 | **oui** | `apps/web/src/scripts/roofPro11/objetsSite.ts::monterObjetsSite.redessiner` (l.98-101) | Quand il ne reste aucun objet, `redessiner` met `bloc.hidden = true` et sort **sans vider** `bloc.innerHTML`. Les anciens `[data-objet]` restent dans le DOM et `EtapeToit.helpers.js::lireObstacles` (l.116 : `querySelectorAll('#rp9-objets-site [data-objet]')`) compte toujours « Obstacles · 1 ». L'annulation passe pourtant bien par `apres → redrawObstacles → apresRedessin`. Jumeau touché par la même cause : supprimer le **dernier** obstacle, ou « Tout effacer ». | `if (toutes.length === 0) { bloc.innerHTML = ''; return; }`. Pour « OBSTACLE SÉLECTIONNÉ » qui reste affiché, ajouter aussi `syncObsEdit()` au rappel `apres` de `creerAnnulerAtelier` (`roof-tool-pro11.ts` l.3011), ce qui vide une sélection devenue orpheline. |

## 4. Observations

- a. **Bouton fantôme « Terminer le tracé » en Expert : existe encore.**
  - Où : `frontend/src/styles/calepinage/51-etape-toit.css` l.416, `.cal-coque[data-avance='0'] #rp9-finish:disabled { display: none; }`.
  - Cause : la règle ne vise que le Guidé (`CoqueAtelier.jsx` l.367 : `data-avance={expert ? '1' : '0'}`). En Expert, le bouton désactivé reste affiché (`mapDraw.ts` l.742 le désactive seulement).
  - Correctif : retirer `[data-avance='0']` du sélecteur.
- b. **« Annuler le dernier point » tronqué en Guidé, bureau : existe encore.**
  - Où : `50-coque-atelier.css` `.cal-coque .cal-coque-statut { right: 16px; bottom: 88px }` contre `51-etape-toit.css` l.415, rangée de `#rp9-finish` à `bottom: 92px`. Les deux partagent la même bande (d2_4pts : la pastille d'état couvre « Annuler le dernier p… »).
  - Le correctif de lot 13 ec01f890e (ACAL1272) ne vaut que pour la tablette.
  - Correctif : `.cal-coque .cal-coque-scene:has(#rp9-finish:not(:disabled)) .cal-coque-statut { bottom: 148px; }`, ou bien placer la rangée de tracé à gauche.
- c. **Bulle « ? » qui déborde : cosmétique, OPTIONNEL.**
  - Où : `commun/Pourquoi.jsx` → `ui/Popover.jsx` (`align='center'`, aucun `collisionPadding`).
  - Une bulle en portail qui recouvre les lignes voisines est le comportement attendu d'un popover. Le seul écart est qu'elle colle au bord de l'écran (x ≈ 1438 sur 1440, c_294_controles).
  - Correctif : `collisionPadding={16}` sur le `PopoverContent` de `Pourquoi`.
- d. **« Enregistrer le calepinage » grisé après « Reprendre le brouillon » (cal 308) : non couvert par lot 13.**
  - 6de0457ea masque le bouton quand la scène est propre ; 402ce562c compte un brouillon repris comme modifié (`repriseBrouillon`). Aucun des deux ne touche `desactive`.
  - `ToitureDesign.jsx` l.1498 : `desactive: sending || !sceneHydratee || !!loadError`. Un bouton grisé veut donc dire que `onHydrationTerminee` (`useAtelierBoot.js` l.593-595) n'a pas été rappelé pour le layout du brouillon, ou qu'un envoi est resté pendant.
  - Cause **non lue** : à rejouer à la tête avec un brouillon serveur sur un calepinage neuf, en lisant l'attribut `disabled` et en vérifiant si `onHydrationTerminee` est rappelé.
- e. Lot 13 corrige aussi l'observation P19 « la boîte d'adresse grandit après Localiser » (55dcc5b92, ACAL1904 : notes et dates repliées quand le focus reste sur Localiser).
- f. Le marqueur d'épingle qui réapparaît en (994, 655) après Effacer est le **même** marqueur rendu visible (`reafficherEpingleApresEffacement`). Sa position à l'écran dépend de la vue après `appliquerVue` (animation de 600 ms). Non tranché, sans conséquence sur les données.

## 5. Décompte

Items PROUVEE (7) :

| Verdict | Nombre | Items |
|---|---|---|
| COCHABLE | 2 | ACAL1428, ACAL1542 |
| RÉSERVE | 3 | ACAL1420, ACAL1512, ACAL1550 |
| NON COCHABLE | 2 | ACAL1410, ACAL1422 |

Défauts P19 (4) :

| Verdict | Nombre | Items |
|---|---|---|
| Existe encore | 3 | ACAL1429, ACAL1431, ACAL1901 cl.2 |
| Faux | 1 | ACAL1423 cl.2 |

Observations :
- 2 existent encore : bouton fantôme, « Annuler le dernier point » tronqué ;
- 1 cosmétique : bulle « ? » ;
- 1 non couverte par lot 13 : bouton grisé après reprise du brouillon.

Non couvert :
- aucun geste rejoué dans un navigateur, et rien à la tête (la pile sert 2a28c75b2) ;
- `POST evaluer-electrique` non rejoué ;
- cause du bouton grisé non lue.
