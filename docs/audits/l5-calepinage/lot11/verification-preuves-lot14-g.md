# Vérification lot14-g — preuves P38 (coque de l'atelier)

Date : 2026-12-05. Vérificateur adverse, lecture seule sur le produit.

Ce que j'ai lu :
- la trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P38.md` ;
- les lignes de tâche de `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (l.1441-1445, 1451, 1550, 1555) ;
- toutes les captures citées dans `C:/dev/taqinor-pile-revue/tmp/preuves/P38/` (PNG et JSON s2, s3, s4, s5, s7, s9, s11, s12), `planche_toit.png` comprise ;
- les maquettes v1 (`maquettes/`) et v2 (`maquettes-v2/` : Main, Resultats, ResultatsIncomplet, Documents) ;
- le code à HEAD (`6aeecb3e6`).

Ce que je n'ai pas fait : aucun rejeu en direct de ma part, aucun test lancé, et la spec `calepinage-parcours.spec.js` n'a pas été jouée. Une clause qui n'a pas été jouée compte comme non prouvée.

## 1. Tâches annoncées PROUVÉES

### ACAL1284 — rail d'étapes : PAS COCHABLE

| Clause | Constat | Preuve |
|---|---|---|
| Rail d'environ 100 px, 5 étapes empilées, Avancé en bas | Prouvé. Le rail mesure 76 px, ce qui est la mesure de la maquette v2 (`nav … width 76px`). Clause périmée par la maquette v2. | s5.json `rail [16,88,76,796]` ; s1_ouverture.png ; s7_a_depart.png |
| Tuile active « pâle à bord doré » | Périmée par la maquette v2 : la tuile active y est sombre (`#0c1335`) avec une icône dorée, et c'est ce que montre le produit. La tuile pâle à bord doré vient de la v1. | maquettes-v2/Main.dc.html ; s7_c_annule.png (tuile Toit sombre) |
| Un clic change le panneau et le bouton de pied sans recharger la carte | Prouvé | s2.json : un bouton d'or par étape, marqueur `carte-non-rechargee` présent et `canvasCount 1` à chaque étape |
| Avancé ou Expert ramène la bande `cal-onglet-*` | Prouvé | s12.json : en Expert les rects ne sont pas nuls ; en guidé ils sont à 0 ; en Avancé `cal-rail-onglets` est rendu |
| « l'étape Toit affiche « 1 à régler » quand le contrôle l'exige » | **Non jouée.** Sur les captures, seuls Électrique (2) et Résultats (1) portent un compteur. Le code générique existe (`parcoursGuide.js::aReglerDeLEtape`), mais rien ne montre le cas Toit. | s7_c_annule.png |

Geste manquant : ouvrir un calepinage dont `parcours.manque` contient un point `etape: 'toit'` de gravité autre que `info` (par exemple pente non confirmée si le contrôle la classe en alerte, ou pan sans azimut), puis lire « 1 à régler » sous la tuile Toit. Ajouter ACAL1284 à D-ACAL-179 pour la tuile sombre et la largeur de 76 px.

### ACAL1283 — barre de projet : COCHABLE, sous réserve de D-ACAL-179

| Clause | Constat | Preuve |
|---|---|---|
| « ‹ Calepinages », nom en gras 16 px, ligne 12 px | Prouvé (nom en 16 px / 600, ligne en 12 px) | s5.json `nom 16px/600`, `ligne 12px` |
| Ligne « du lead » | La ligne affiche la pose (panneaux, puissance, onduleur) et non le lead. Ce remplacement est une décision postérieure (commits `21a8e331e`, `3ae675ca0`, `projet.js::sousTitrePose`). C'est une réserve, pas un défaut. | s7_c_annule.png |
| « ✓ Enregistré à HH:MM » | Prouvé | s5.json `avant` « Enregistré à 06:56 » |
| Bascule Guidé / Expert | Prouvé | s1_ouverture.png, s5_e_expert.png |
| « Générer le devis » **doré** | Périmée par la maquette v2 : le bouton y est bleu nuit (`#0c1335`), et c'est ce que montre le produit | maquettes-v2/Main.dc.html ; captures |
| Bandeau de 52 px | Périmée : v1 et v2 dessinent toutes deux 56 px, et le produit mesure 56 px | s5.json `bar [16,16,1408,56]` |
| « Modifications non enregistrées » et « Enregistrer le calepinage » après une modification | Prouvé | s5.json `apres` ; s7_b_coin_glisse.png |
| La réouverture affiche l'heure du dernier enregistrement | Prouvé | s5.json `save` « 06:57 » ; s5_d_rouvert.png « Enregistré à 06:57 » ; s10_b_rouvert.png |

Action : ajouter ACAL1283 à D-ACAL-179 (couleur du bouton et hauteur de 56 px).

### ACAL1282 — coque plein écran : PAS COCHABLE

Ce qui est prouvé, clause 1 : il n'y a pas de chrome ERP. La carte occupe x 108 → 1024 et le panneau mesure 384 px (s5.json `scene [108,88,916,796]`, `insp [1040,88,384,796]`, `menu false`). Ces mesures sont celles de la maquette v2 (panneau `width 384px`, carte 108 → 1024) et non celles de la tâche (environ 100–970, environ 325 px, 52 px). Clause périmée par la maquette v2 : ajouter ACAL1282 à D-ACAL-179.

Ce qui n'a pas été joué :
- **le mode lead `/crm/leads/<id>` identique « à l'octet près »**. Geste : ouvrir la conception d'un lead et constater qu'il n'y a pas de `.cal-coque` et que le rendu est celui d'avant ; à défaut, faire tourner le golden `ToitureDesign.golden.test.jsx` ;
- **la route devis `/ventes/devis/:id/design` dans la même coque**. Geste : ouvrir cette route et constater `.cal-coque` avec le rail et le panneau ;
- **l'ouverture depuis la liste `/calepinage` par le lien « Ouvrir »** (Preuve en direct). La trace ouvre l'URL directement. Geste : aller sur `/calepinage`, cliquer « Ouvrir » sur une ligne et arriver dans la coque.

### ACAL1281 — un seul montage, les identifiants `rp9-*` sont gardés : PAS COCHABLE

| Clause | Constat | Preuve |
|---|---|---|
| Identifiants `rp9-*` inchangés, mêmes nœuds | Prouvé | s11.json : les 10 identifiants sont présents et ce sont les mêmes nœuds |
| Groupes montés pour toute la session, masqués par `hidden` | Prouvé | `CoqueAtelier.jsx::AtelierCoque` l.408-414 : `data-groupe="toit"` et `"pose"` sont masqués par `hidden=`, sans rendu conditionnel |
| `ToitureDesign.jsx` net ≤ −90 | Prouvé | `git show --numstat 9f5ff22c3` → `138 364 …/ToitureDesign.jsx`, soit −226 net |
| Preuve en direct : tracer un pan, poser les panneaux, rien ne change | **Partiel.** La pose est jouée (s11_poser_panneaux.png). « Tracer un pan » ne l'est pas : seul un coin est glissé. | s7_b_coin_glisse.png |
| `calepinage-parcours.spec.js` verte sur la pile | **Non jouée**, parce que la spec crée un devis | trace P38, section montage |

Gestes : (1) Toit → « Tracé libre » ou « Ajouter un pan », tracer un contour, Terminer, puis vérifier que les identifiants de s11 sont toujours présents ; (2) l'orchestrateur décide si la spec peut tourner sur la pile (une copie jetable suffit pour le devis), puis la lance et consigne qu'elle est verte.

### ACAL1403 — Annuler / Rétablir : PAS COCHABLE

Ce qui est prouvé, tout le volet coin :
- au départ, les deux boutons sont gris (s7.json `true/true`, s7_a_depart.png) ;
- après le coin glissé, la surface passe à 120 m² et Annuler devient actif (s7_b_coin_glisse.png) ;
- un clic sur Annuler revient à 107 m², Rétablir devient actif et Annuler redevient gris (s7_c_annule.png, toast « Action annulée. ») ;
- Rétablir revient à 120 m² (s7_d_retabli.png).

Ce qui n'a pas été joué :
- **le clic Annuler après un obstacle**. s7_e et s7_f montrent Annuler actif puis « Obstacles · 2 », mais le script s'arrête avant le clic ;
- **la variante « trame de quatre → un clic ramène la trame à un obstacle »**.

Geste : poser un obstacle, le sélectionner, « Poser en série » × 4, puis un seul clic sur Annuler, et lire « Obstacles · 1 ».

### ACAL1409 — liste des obstacles : PAS COCHABLE (rejeu peu coûteux)

Ce qui est prouvé :
- deux lignes avant et après le rechargement (s10_b_rouvert.png) ;
- un clic sur une ligne sélectionne l'obstacle (s9.json, s9_ligne_clic.png « OBSTACLE SÉLECTIONNÉ ») ;
- la première ligne porte le type et la hauteur : « Cheminée 2,5 × 3,5 m · 1,2 m » (s10_a_hauteur.png, s10_b_rouvert.png).

Ce qui manque : le scénario « cheminée **et lanterneau** ». La seconde ligne reste « Obstacle 2,5 × 3,5 m », sans type ni hauteur (s10_b_rouvert.png). Le format « nom · dimensions · hauteur » n'est donc prouvé que pour une ligne sur deux.

Geste : sélectionner le second obstacle, Type « Lanterneau », saisir une hauteur, enregistrer, recharger, puis lire deux lignes « nom · dimensions · hauteur ».

## 2. Tâches annoncées DÉFAUT

### ACAL1292 — commandes sous la carte : DÉFAUT PRODUIT, sur une seule clause

Clauses conformes à la v2 et prouvées :
- la pastille montre 3 valeurs lues (s6_ajouter.png) ;
- la pile de zoom est en haut à droite ;
- la barre flottante porte 4 outils, annuler/rétablir et Plan/3D (s7_*.png) ;
- les rangées aimantation, grille et nord vrai ne sont pas visibles en guidé (s3.json, rects 0).

Clause en défaut : « les boutons d'angle, d'aimantation et de grille quittent le dessous de la carte pour « Avancé » ». En guidé, avec la feuille Avancé ouverte, ces commandes restent introuvables : s3.json les donne masquées aussi en Avancé (rects 0) et s4.json les place dans `DIV#rp9-trace-chips`, sous la scène. Elles ne réapparaissent qu'en Expert (s5_e_expert.png).

Cause :
- `CoqueAtelier.jsx::AtelierCoque`, racine `data-avance={expert ? '1' : '0'}`, depuis le commit `421e1fcab` ; avant, la valeur était `avance` = `expert || avanceOuvert` ;
- s'y ajoute la règle `50-coque-atelier.css` l.609-611 `.cal-coque[data-avance='0'] .cal-coque-scene > :not(#rp9-search)… { display:none }`, dont le commentaire l.606-608 dit pourtant « « Avancé » / Expert les rendent » ;
- les puces sont créées dans la scène par `apps/web/src/scripts/roofPro11/mapDraw.ts::ensureTraceChips` et non dans la feuille.

La maquette v2 ne dessine pas le contenu de la feuille Avancé, elle ne tranche donc pas.

Correction minimale : dans `contenuAvance` (feuille `.cal-coque-avance`), ajouter une rangée « Tracé » dont les boutons pilotent `#rp9-snap-angle`, `#rp9-snap-zones`, la grille et le nord vrai (un clic délégué sur l'élément d'origine, sans dupliquer l'état). Il ne faut pas remettre `data-avance={avance}` : cela ramènerait toutes les rangées sous la carte en guidé, ce que la feuille a voulu éviter (commentaire l.713-715).

Test : `frontend/src/features/calepinage/ToitureDesign.calepinage.test.jsx`, cas « guidé et feuille Avancé ouverte ⇒ les commandes angle, aimantation, grille et nord sont atteignables ».

Si le fondateur préfère réserver ces commandes à Expert, il faut amender le texte d'ACAL1292 (« quittent le dessous de la carte pour Expert ») au lieu de corriger le produit.

### ACAL1285 — cadre d'étape et bouton de pied : PÉRIMÉE PAR LA MAQUETTE (étapes 4 et 5)

Ce qui est prouvé :
- les étapes 1 à 3 rendent « Étape N sur 5 » et un titre de 20 px (s7_c_annule.png « Étape 1 sur 5 / Le toit ») ;
- le bouton d'or correspond à `ETAPES[].action` : Poser les panneaux, Raccorder les panneaux, Voir les résultats, Préparer les documents (s2.json, couleur rgb(226,181,74)) ;
- il est absent à l'étape 5 (s2.json `Documents []`), comme la tâche le demande ;
- Avancé montre les anciens blocs de cartes (s4_avance_*.png).

Ce que la trace a jugé en défaut, l'en-tête « Étape 4/5 sur 5 » invisible aux étapes 4 et 5, est voulu par la maquette v2 :
- `maquettes-v2/Resultats.dc.html` et `Documents.dc.html` n'ont aucune tête « Étape N sur 5 » ; la v2 n'en dessine que pour les étapes 1 à 3 ;
- le produit garde cette tête pour les lecteurs d'écran (`CoqueAtelier.jsx::AtelierCoque` l.387-395, `sr-only` `cal-plein-etape-tete`, commentaire « Maquettes v2 Resultats et Documents : AUCUNE tête visible ») ;
- s4.json mesure cette tête à 1 px (`rect [107,155,1,21]`).

Ce n'est pas un défaut produit. Action : ajouter ACAL1285 à D-ACAL-179, la clause « même cadre sur les quatre autres étapes » étant périmée pour Résultats et Documents. Une fois cet ajout fait, la tâche est cochable.

## 3. Triage des trois observations

**Feuille « Avancé » : titre et Fermer sous le bandeau du brouillon → DÉFAUT PRODUIT.**
- Constat : s4_avance_0/1/2.png et s2_avance.png montrent le haut de la feuille masqué par la bande des alertes, avec seulement le bord de Fermer visible.
- Cause 1 : `50-coque-atelier.css` l.717-723 et la règle de feuille de `56-coque-responsive.css` placent la feuille à `top: var(--cal-haut-barre)`, soit 88 px à partir de 640 px. Cette position ignore `--cal-alertes-h`, que `BandeauxCoque.jsx` l.30 pose pourtant, et que `--cal-libre-haut` (ACAL1907) additionne déjà.
- Cause 2 : la feuille vit dans `.cal-panneau-etape`, qui reçoit `position: relative; z-index: base+15` (`56-coque-responsive.css` l.44). Ce contexte d'empilement fait peindre la feuille (base+45, mais à l'intérieur de ce contexte) sous `.cal-coque-alertes` (base+19).
- Effet : on ne voit ni le titre ni le bouton Fermer. Échap et un clic sur une étape ferment encore la feuille.
- Correction : `top: var(--cal-libre-haut)`, c'est-à-dire `calc(var(--cal-haut-barre) + var(--cal-alertes-h, 0px))`, sur les deux règles de feuille.
- Test : `themeAtelier.test.mjs` (le `top` de la règle de feuille contient `--cal-alertes-h` ou `--cal-libre-haut`).

**Bannière « Reprendre le brouillon » : décalage de la carte de 68 px → ATTENDU.**
- C'est la bande d'alertes dans le flux (ACAL1907, `--cal-libre-haut`) : le rail passe de y 88 à y 156 (s10_a_hauteur.png).
- La bannière est légitime : il existe un brouillon serveur du même compte.
- Ce n'est pas un défaut.

**Une erreur 403 dans la console à chaque ouverture → ATTENDU SUR LA PILE.**
- La pile utilise la clé factice `PUBLIC_MAPTILER_KEY=factice-l5t` (`C:/dev/taqinor-pile-revue/LISEZ-MOI.md` l.40 et l.73-77 : « 403 … NON bloquant »).
- Le produit affiche son repli (`roofConfig.ts::STATUT_IMAGERIE_INDISPONIBLE`, visible sur s9_ligne_clic.png).
- Ce n'est pas un défaut.

## 4. Récapitulatif

| Tâche | Verdict | Ce qui manque ou ce qu'il faut faire |
|---|---|---|
| ACAL1284 | PAS COCHABLE | « 1 à régler » sous Toit non joué ; tuile sombre et 76 px → D-ACAL-179 |
| ACAL1283 | COCHABLE (sous réserve de D-ACAL-179) | Bouton bleu nuit et 56 px → D-ACAL-179 ; ligne de pose à la place du lead (décision postérieure) |
| ACAL1282 | PAS COCHABLE | Mode lead à l'identique, route devis, lien « Ouvrir » depuis `/calepinage` ; dimensions → D-ACAL-179 |
| ACAL1281 | PAS COCHABLE | Tracer un pan ; `calepinage-parcours.spec.js` verte |
| ACAL1403 | PAS COCHABLE | Un clic Annuler après un obstacle ; variante de la trame de 4 |
| ACAL1409 | PAS COCHABLE | Second obstacle en lanterneau avec hauteur, enregistrer, recharger |
| ACAL1292 | DÉFAUT PRODUIT | Commandes angle, aimantation, grille et nord absentes de la feuille Avancé en guidé |
| ACAL1285 | PÉRIMÉE PAR LA MAQUETTE | Pas de tête visible aux étapes 4 et 5 en v2 → D-ACAL-179 |
| Feuille Avancé sous le bandeau | DÉFAUT PRODUIT | `top` ignore `--cal-alertes-h` ; empilement sous les alertes |
| Décalage de 68 px | ATTENDU | — |
| 403 console | ATTENDU (pile) | — |

## 5. Corrections à faire (prêtes pour une lane)

1. **ACAL1292** — `frontend/src/features/calepinage/atelier/coque/CoqueAtelier.jsx` (`contenuAvance`) : ajouter une rangée « Tracé » dans la feuille Avancé, avec des boutons qui délèguent le clic à `#rp9-snap-angle`, `#rp9-snap-zones`, Grille et Nord vrai, et qui reflètent leur état `aria-pressed`. Ne pas toucher `data-avance`. Test dans `ToitureDesign.calepinage.test.jsx`.
2. **Feuille Avancé** — `frontend/src/styles/calepinage/50-coque-atelier.css` l.717-723 et la règle de feuille de `56-coque-responsive.css` : `top: var(--cal-libre-haut, var(--cal-haut-barre))`. Vérifier que la tête n'est plus peinte sous `.cal-coque-alertes`. Si elle l'est encore, sortir la feuille du contexte z+15, ou monter `.cal-panneau-etape` au-dessus des alertes quand `data-feuille='1'`. Test dans `themeAtelier.test.mjs`.
3. **D-ACAL-179** (fondateur ou orchestrateur, `docs/audits/decisions.yml`) : ajouter ACAL1282 (384 px, carte 108–1024, 56 px), ACAL1283 (bouton bleu nuit, 56 px), ACAL1284 (tuile sombre, 76 px) et ACAL1285 (pas de tête visible aux étapes 4 et 5).
4. **Rejeux sur la pile**, sans modifier le code :
   - 1284 : un point `toit` non-info fait afficher « 1 à régler » sous Toit ;
   - 1282 : ouvrir le lead `/crm/leads/<id>` (pas de `.cal-coque`), ouvrir `/ventes/devis/:id/design` (`.cal-coque`), puis `/calepinage` → « Ouvrir » ;
   - 1281 : tracer un pan puis lancer `calepinage-parcours.spec.js` sur une copie jetable ;
   - 1403 : un obstacle, « Poser en série » × 4, un clic Annuler, puis lire « Obstacles · 1 » ;
   - 1409 : second obstacle en Lanterneau avec une hauteur, enregistrer, recharger, puis lire deux lignes complètes.

## 6. Remarques OPTIONNELLES (hors verdict)

- Le récapitulatif de l'étape Documents (« Le devis portera ») cite un onduleur réseau d'une autre marque que celui choisi à l'étape Électrique (onduleur hybride). C'est une incohérence possible entre étapes, vue sur les captures et non vérifiée dans le code. Elle mérite une tâche à part.
- `roofConfig.ts::styleSansImagerie` charge encore les glyphes MapTiler avec la même clé. Ce serait une seconde 403 possible, non prouvée.
- Juste après un rechargement, la barre affiche brièvement « Lead · facture… » et « Enregistrer le calepinage » avant de se stabiliser (s5.json `rouvert`). C'est un état transitoire, qui touche à D-ACAL-180.
- À l'étape 4 en état incomplet, avec la bannière du brouillon, « Préparer les documents » est sous la ligne de flottaison (s3_resultats_bas.png).
- On voit en même temps « Toit plat — À confirmer » et la coche « Toit fait » dans le rail (trace P38). C'est à rapprocher de la clause « 1 à régler » d'ACAL1284.
