# Verdicts — paquet P7 (n = 11) et reprises ACAL1827 / ACAL1801 / ACAL1804

Vérificateur neuf, lecture seule. Code lu dans `/home/user/pile` sur `2909ce1b8 (origin/dev-lot25)`. Maquettes v2 (`docs/audits/l5-calepinage/maquettes-v2/`, D-ACAL-233). Chromium seul ; faux PVGIS (aucun chiffre de production jugé) ; carte sur son fond de repli ; 3D en rendu logiciel ; base montée sans migrations. Les comptes de 144/148/150/152 panneaux dans l'en-tête ou la pilule sont un artefact du montage : les toits sont écrits par l'API avec les `poseSurfaces` de l'exemple, et le compte est lu par `builder.py::_compte_du_layout` → `lire_layout(...).compte`. Ce n'est pas un défaut produit.

| ID | Verdict | Une phrase |
|---|---|---|
| ACAL815 | DÉFAUT | Le motif « Non calculé », le champ d'heures à 44 px et l'empilement sur téléphone sont tenus. Mais au bureau (1440 × 900), les deux cartes sont empilées au lieu d'être côte à côte. |
| ACAL821 | NON COCHABLE | Clause d'écran montrée (contrôles à 44 px, ligne de verdict conforme / trop petit, kW vide jamais envoyé). Reste : le test « un kW vide n'est jamais envoyé » à écrire. |
| ACAL865 | NON COCHABLE | Clause d'écran montrée (un seul compte « 5 points à régler », « Régler » et « ? » à 44 px). Reste : le texte à corriger (réussis dépliés, compte limité à l'étape). |
| ACAL1408 | DÉFAUT | Carte d'accès active : le panneau voisin de la cheminée de 3 m est plus PÂLE que ses voisins, et non plus sombre. La rampe `RAMPE_ATELIER` va du bleu nuit vers l'or. |
| ACAL1820 | NON COCHABLE | Les ombres de 12 h et de 16 h diffèrent bien, mais les deux captures sont au 20 juin et non au 20 décembre du Given. `prefers-reduced-motion` n'est pas joué. |
| ACAL1921 | SANS RÉSERVE | 98 saisi, « Enregistrer le calepinage », F5 : le champ relit 98 (« valeur de ce dossier : 98 % »). Sans enregistrement, le champ est vide, ce qui explique le constat. |
| ACAL1944 | NON COCHABLE | L'onduleur n'est pas placé, donc la pastille « Onduleur » est absente. L'étiquette « Chaîne 1 » est vue en Plan, mais coupée sous la carte du haut en 3D. |
| ACAL1984 | AVEC TEST NOMMÉ | Les panneaux sont teintés (or à Panneaux, bleu de chaîne à Électrique), pas noirs. Ils ne sont que 6 au lieu de 11, sur le cal 50. Test : `scene3d.test.ts` « …n'est pas noire ». |
| ACAL2042 | AVEC TEST NOMMÉ | Contour or plein et 4 poignées rondes (fond de surface, filet or) en clair et en sombre ; cotes 12,4 / 8,1 inchangées. Test : `zones.test.ts` « contour du toit en or plein… ». |
| ACAL2069 | NON COCHABLE | Clause d'écran montrée en clair et en sombre, en Plan et en 3D : plus de bande sombre sous le contour or. Reste : le test du jumeau « zone nue » à écrire. |
| ACAL2081 | NON COCHABLE | Montré sur un pan nu (tuile « Plat » allumée, carte « Toit plat »). Le cas ERP D8 (678) n'est pas expliqué. Un pan qui porte un obstacle refuse « Plat ». Le test du clic est à écrire. |
| ACAL1827 (reprise) | NON COCHABLE | Reste NON COCHABLE. Les cotes du toit entier 12,4 / 8,6 sont désormais montrées (D-ACAL-226), mais les lignes d'obstacles sont sous le pied et non typées (« Cheminée » attendue). |
| ACAL1801 (reprise) | NON COCHABLE | Reste NON COCHABLE. La capture de reprise n'a aucun toit tracé (cal 83, bandeau brouillon), donc « le toit se cadre dans la zone libre » n'est pas montré. Planche v1 \| v2 \| réel absente. |
| ACAL1804 (reprise) | NON COCHABLE | Reste NON COCHABLE. Barre Électrique mesurée (boutons de 44). Manquent : le thème sombre, la pilule à Panneaux et Électrique, et la planche jugée par un relecteur neuf. |

Totaux P7 (11 tâches) : SANS RÉSERVE 1 · AVEC TEST NOMMÉ 2 · NON COCHABLE 6 · DÉFAUT 2 · POSTE 0.
Reprises : ACAL1827, ACAL1801 et ACAL1804 restent NON COCHABLE.

---

## ACAL815 — DÉFAUT
- Clause « Non calculé » montrée. Sans heures saisies, la carte « direct » dit « Non calculé : fenêtre de demande non saisie — à remplir : Heures par jour où l'on tire l'eau » (`ACAL815-1`, `p7b.json`).
- Avec 2 h saisies, les deux cartes sont chiffrées (direct 15,0, réservoir 4,6). La courbe de démonstration est inventée et les chiffres ne sont pas jugés. L'exemple 6,0 / 2,4 est porté par le test selon la ligne du verdict des tests.
- Téléphone 390 : les cartes sont l'une sous l'autre, comme demandé (`ACAL815-3`).
- Le champ d'heures mesure 240×44 et 250×44 (`p7c.json`).
- **Écart vu** : au bureau (1440 × 900), les deux cartes sont aussi l'une sous l'autre (x 1112, y 358 et y 492, 240×122 chacune, `p7c.json`).
  - Cause : `frontend/src/features/calepinage/pompage/PompagePanel.jsx::ComparaisonReservoir` l.376 utilise `grid grid-cols-1 gap-3 @lg:grid-cols-2`, sous un `@container` (l.598).
  - L'onglet ne se monte que dans le panneau latéral de 384 px (`atelier/onglets.js` l.56), donc `@lg` (512 px) n'est jamais atteint au bureau.
- DÉFAUT : voir la section des défauts.

## ACAL821 — NON COCHABLE
- Clause d'écran montrée (`ACAL821-1..4`, `p7b.json`).
  - Hauteurs des contrôles, toutes à 44 px : « Ajouter une pompe » 146×44, « Retirer » 240×44, « Ensemble » 87×44, « À tour de rôle » 112×44, champs kW 240×44.
  - « 1,1 kW demandés sur 5,5 kW : conforme (réserve 4,4 kW) » en tour de rôle.
  - « 4,4 kW … conforme (réserve 1,1 kW) ».
  - « 6,6 kW … le variateur est trop petit » en rouge.
  - « À vérifier : mode de marche non saisi… ».
  - « À vérifier : kW de plaque non saisi : P6 ».
  - Le corps du POST envoie P6 sans clé `kw`.
- Formule : « clause d'écran montrée (captures ACAL821-1..4, p7b.json) ; reste : test « un kW vide n'est jamais envoyé » à écrire (mutant vert) ; libellé « À vérifier » = motif servi, pas la phrase de la clause ».

## ACAL865 — NON COCHABLE
- Clause d'écran montrée (`ACAL865-1-electrique.png`, `ACAL865.json`).
  - Un seul compte : « 5 points à régler », que le rail reprend (« 5 à régler »).
  - « Contrôles · 4 bons sur 10 » est déplié, dans l'ordre de la maquette (`ACAL865-3`) : Prêt à envoyer → Onduleur → Contrôles.
  - « Régler » 68×44 ×5, « ? » 44×44 ×10, lignes du panneau de 52 à 212 px.
- Correction de la trace : `ACAL865-2` montre bien l'onglet Verdict qui s'ouvre sous Réglages avancés. Le joueur disait « rien ne change ».
- Formule : « clause d'écran montrée (capture ACAL865-1-electrique.png, ACAL865.json) ; reste : texte à corriger (réussis dépliés et compte limité à l'étape, maquette v2 D-ACAL-233) ».

## ACAL1408 — DÉFAUT
- Captures `ACAL1408-1/2/4/5/6`. Les panneaux sont teintés en or et orange, et la légende va du bleu foncé vers l'or.
- **Écart vu** : avec une cheminée de 3 m, le panneau voisin, le plus ombragé, est plus PÂLE (jaune clair) que ses voisins, et non « nettement plus sombre ».
- Cause lue dans le code. Ce n'est pas un effet du rendu logiciel, donc pas POSTE.
  - `apps/web/src/lib/shadingEngine.ts::RAMPE_ATELIER` : paliers 0 #1f3b73, 0.3 #2f8fa8, 0.5 #5ec4b6, 0.72 #f3d36a, 1 #f59e0b.
  - `couleurAccesActive` est linéaire sur l'accès 0..1.
  - `scene3d.ts::ecrireTeintesPanneaux` multiplie par `GAIN_TEINTE_PANNEAU = 14`, sans assombrir.
  - Conséquence : un panneau à environ 94 % tombe entre #f3d36a et #f59e0b, plus clair que l'orange plein de ses voisins à 100 %.
- Extinction (« la case se désactive en remettant la teinte d'origine ») : pas jouée à l'écran (le joueur l'a confondue avec les tuiles). Elle est portée par le test (extinction à 1,1,1).
- La KPI « 152 » est un artefact du montage.

## ACAL1820 — NON COCHABLE
- `ACAL1820-12h-3d-panneaux` et `-16h-3d-panneaux` : ombre courte à 12 h, ombre longue vers l'est sur le toit à 16 h. Les deux états sont visiblement différents.
- Manque l'état du Given : les deux captures sont au **20 juin (Été)**, alors que le Given dit **20 décembre**.
- Manque aussi `prefers-reduced-motion`, non joué. Il s'émule en Chromium (`page.emulateMedia({ reducedMotion: 'reduce' })`), donc ce n'est pas POSTE.

## ACAL1921 — SANS RÉSERVE
- Clause de fin : « un seuil de 98 % saisi puis enregistré se relit dans le champ après rechargement ». Montrée en direct :
  - 98 saisi → « Enregistrer le calepinage » → F5 ;
  - le champ lit 98, avec la note « valeur de ce dossier : 98 % » et « Enregistré à 20:14 » (`ACAL1921-1`, `-1b`, `-2`).
- Champ vide de 2051 : sans « Enregistrer », le champ est vide après F5, ce qui explique le champ vide du constat.
- Test de garde présent : `apps/web/src/scripts/roofPro11/shadingUi.test.ts` l.1042, « ACAL1921 — garde : le boot d'un document relit le seuil d'accès solaire » (grep). Son commentaire dit « pas une preuve de correctif ». C'est le direct qui coche.
- Le cal 2051 lui-même n'existe pas sur la pile de démonstration.

## ACAL1944 — NON COCHABLE
- En Plan (`ACAL865-1`), l'étiquette « Chaîne 1 » est posée au-dessus de la rangée.
- Pas de pastille « Onduleur » : l'onduleur n'est pas placé (« aucun cheminement tracé »). L'état demandé n'est donc pas atteint.
- En 3D (`ACAL1984-2`), l'étiquette « Chaîne 1 » est coupée sous la carte du haut. C'est à rejuger quand l'état sera atteint.
- Geste : « Placer l'onduleur », puis une capture Plan en 1440 × 900 à côté de `Electrique.dc.html`. Une carte graphique n'est pas un motif POSTE.

## ACAL1984 — AVEC TEST NOMMÉ
- Panneaux 3D (`ACAL1984-1`) : teinte or, pas noire. Électrique 3D (`ACAL1984-2`) : chaîne bleue, légende « Chaîne 1 · entrée 1 ».
- Le rendu est logiciel, mais c'est justement là que le noir d'origine avait été vu sans tête. La cause (verre sans vernis en ERP) est donc levée à l'écran.
- Test retrouvé : `apps/web/src/scripts/roofPro11/scene3d.test.ts` l.636 « la couleur rendue d'un panneau non ombré n'est pas noire (verre de l'atelier ERP, vue rasante de la caméra identité) » (grep).
- Réserve : 6 panneaux au lieu de 11, sur le cal 50 au lieu du 2030. La teinte par panneau est montrée ; le nombre est un état du montage.

## ACAL2042 — AVEC TEST NOMMÉ
- `ACAL2042-clair-plan` et `-sombre-plan`, à côté des maquettes claire et sombre, toutes à 1440 × 900.
  - Contour or plein.
  - 4 poignées de coin rondes : fond blanc et filet or en clair, fond sombre et filet or en sombre.
  - Cotes 12,4 / 8,1 inchangées, donc aucun sommet n'a bougé.
- Les poignées de milieu d'arête de la maquette sont absentes, ce que la tâche met hors périmètre.
- Test retrouvé : `apps/web/src/scripts/roofPro11/zones.test.ts` l.1958 « contour du toit en or plein au-dessus de la 3D, poignées de coin aux jetons du thème » (grep).
- L'en-tête « 148 panneaux » est un artefact du montage.

## ACAL2069 — NON COCHABLE
- Clause d'écran montrée : en Plan, clair et sombre zoomés, aucune bande sombre sous le contour or. En 3D, clair et sombre, les faces restent ombrées.
- Correction de la trace : `ACAL2069-sombre-3d` existe bel et bien (le joueur le disait absent).
- Toit plat équivalent : les cals 254 et 671 n'existent pas sur la pile.
- Formule : « clause d'écran montrée (captures ACAL2069-clair-zoom-plan, -sombre-zoom-plan, -clair-3d, -sombre-3d) ; reste : test du jumeau zone nue (scene3d.ts:2311) à écrire ».

## ACAL2081 — NON COCHABLE
- Pan nu (`ACAL2081-3/4`) :
  - la tuile Forme « Plat » est enfoncée ;
  - la carte passe à « Toit plat — À confirmer » ;
  - la pilule dit « Toit découpé en 1 pan. ».
- Pan portant une cheminée (`ACAL2081-1/2`) : rien ne change, avec ce motif dans la pilule en bas à droite : « Forme du toit : ce pan porte des obstacles — retirez-les avant de le découper. ».
  - C'est un refus voulu : `apps/web/src/scripts/roofPro11/formesToit.ts::monterFormesToit`, `cliquer`, refuse dès que `deps.obstacles() > 0`.
  - C'est un refus expliqué, pas un silence. À trancher par le PO : le texte dit « un pan fermé » sans exception.
- Non joué :
  - la puce TYPE DE TOIT « Toit plat » du mode expert (`roof-tool-pro11.ts` l.3669 `setRoofType(b.dataset.rooftype)`) ;
  - c'est elle que vise D8 (`lot24/verdicts-R93.md` l.52 : « change le type, la puce active et la note, et Ctrl+Z le rétablit ») ;
  - `setRoofType` passe par `panVerrouille.ts::gesteTypeDeToit` → `refuserGestePente`, une cause possible du « ne répond pas » de 678.
- Formule : « clause d'écran montrée sur un pan nu, tuile Forme (captures ACAL2081-3/4) ; reste : test du clic à écrire ; cas ERP D8 (678, puce expert « Toit plat ») non expliqué ».

## ACAL1827 (reprise) — NON COCHABLE (inchangé)
- Le toit est créé par « Créer le toit » (2 pans de 12,4 × 8,6) sur le cal 83 (`ACAL1827-r1-toit-cree.png`, `ACAL1827-reprise.json`).
- D-ACAL-226 désormais montré : les cotes du toit entier, 12,4 / 8,6, restent dans `#cal-toit-longueur` et `#cal-toit-largeur`, au-dessus de « Longueur du pan 12,4 / Largeur du pan 4,3 ».
- Écart restant, à côté de `ACAL1827-r5-maquette.png` :
  - Après la pose des deux obstacles (`ACAL1827-r4-final.png`), « Obstacles · 2 » apparaît à y≈772, mais ses deux lignes sont sous le pied « Poser les panneaux ». La maquette les montre (y 680–760).
  - Les obstacles ne sont pas typés (« 2,0 × 2,0 m ») ; la maquette attend « Cheminée 0,6 × 0,6 m · 1,2 m ».
  - Avant la pose, la carte de pente est coupée au pied (`r1`).
- Ce qui reste : un relecteur neuf qui juge la planche v1 | v2 | réel avec les deux lignes d'obstacles visibles et typées, ou la liste chiffrée des écarts (bloc obstacles poussé d'environ 120 px par « Pan sélectionné » et ses deux champs).

## ACAL1801 (reprise) — NON COCHABLE (inchangé)
- `ACAL1801-r1-toit-clair.png` et `ACAL1801-reprise.json` : pièces flottantes, aucune erreur serveur, outils de la barre à 44×44.
- Mais aucun toit n'est tracé (cal 83, bandeau « Brouillon d'un autre poste », « Localisez le toit… »). La clause de fin « le toit se cadre dans la zone libre entre les pièces » n'est donc pas montrée.
- Restent aussi, depuis P2 : l'état B2 rejoué aux étapes Toit, Panneaux et Électrique, et la planche v1 | v2 | réel jugée par un relecteur neuf.

## ACAL1804 (reprise) — NON COCHABLE (inchangé)
- `ACAL1804-r1-electrique-clair.png` : la barre Électrique est mesurée (« Raccorder automatiquement » 224×44, « Modifier une chaîne » 143×44, « Placer l'onduleur » 127×44, « Annuler » 74×44). L'écart 2 de P2 est donc levé.
- Restent :
  - le thème sombre aux trois étapes ;
  - la pilule de chiffres à Panneaux et à Électrique (absente ici : aucun toit) ;
  - la planche jugée par un relecteur neuf.

---

## Défauts (entrée, attendu cité, vu)
1. **ACAL815**
   - Entrée : cal 50, 1440 × 900, mode expert, onglet Pompage, avec 2 h de demande.
   - Attendu cité : « deux cartes côte à côte (une sous l'autre sur téléphone) ».
   - Vu : les deux cartes empilées au bureau (240×122 à y 358 puis y 492).
   - Cause : `PompagePanel.jsx::ComparaisonReservoir` l.376 `@lg:grid-cols-2` dans un conteneur de 384 px.
2. **ACAL1408**
   - Entrée : cheminée de 3 m posée, étape Panneaux, vue Plan, carte d'accès solaire active.
   - Attendu cité : « le plus ombragé nettement plus sombre que ses voisins ».
   - Vu : le panneau voisin de la cheminée est plus pâle (jaune clair) que ses voisins orangés.
   - Cause : `shadingEngine.ts::RAMPE_ATELIER` (l'accès élevé est clair, l'accès plein est orange) avec `scene3d.ts::ecrireTeintesPanneaux`.

## OPTIONNEL (hors verdict)
- ACAL821 : la ligne de verdict du variateur est sous « Modules en série et variateur », loin de la liste des pompes.
- ACAL865 : les liens « Comparer » et « Réglages avancés » mesurent 32 px de haut.
- ACAL1408 : légende 60 % / 100 %, bulle et carte « Retirer / Garder » de la maquette absentes.
- ACAL1921 : après enregistrement et F5, l'en-tête passe de « 1 onduleur 100 kW » à « 5 kW », et Électrique de 4 à 6 points à régler. Non expliqué.
- ACAL1801 / ACAL1804 : le segment Plan / 3D mesure 53×38 et 44×38 (sous 44). À comparer à `Main.dc.html` avant d'en faire un écart.
- ACAL1827 : en `r1`, les valeurs 12,4 / 8,6 du toit entier sont en gris clair, comme un texte indicatif. La maquette les donne en encre pleine.
