# Verdicts P6 — juge neuf (pile origin/dev-lot25, /home/user/pile), 2026-12-15

Méthode : tâche (`in/taches/<ID>.md`), trace `<ID>.md` avec sa Reprise, captures ouvertes une à une, mesures JSON lues, code lu dans /home/user/pile. Aucune relance de la pile. Aucun chiffre de production jugé (faux PVGIS). Fond de carte de repli, 3D logicielle, Chromium seul.

Artefact de montage (vérifié dans le code, ce n'est PAS un défaut) : les toits sont écrits par l'API à partir de `roof_layout_v2.schema.json::exemple`. L'aide `_e1lib.js::creerCal`/`rect` (et `doc()` des specs) remplace `zones` mais garde `poseSurfaces` : sol-1 = 96 et omb-1 = 48, soit 144. L'en-tête lit `layout_nb_panneaux` (`builder.py::_compte_du_layout` → `lire_layout`), qui somme les pans ET les poseSurfaces. D'où les en-têtes 168 (= 144 + 24), 156 (+ 12), 153 (+ 9), 157 (+ 13) et 150 (+ 6). Sur une vraie conception, `poseSurfaces` n'existe que si on l'a posé.

---

## ACAL1270 — NON COCHABLE

Clause manquante : le jumeau `/installations/<id>` à 390 px. Le texte de la tâche (« jumeau … passe aussi à la ligne ») et la ligne de verdict des tests (« jumeau : `/installations/<id>` à 390 px … passe aussi à la ligne ») l'exigent. Il n'a pas été joué.

- Montré, panneau devis du lead à 390 px (capture ACAL1270-1, ACAL1270-mesures.json) :
  - `flexWrap` = wrap, écart horizontal 0 ;
  - « Édition complète » 13–191 et « Envoyer au client » 199–378, chacun de 44 px de haut ;
  - « Télécharger le PDF » 13–378, 44 px, sur la 2e ligne ;
  - `DEV-202612-0001` nowrap sur une ligne (h 23).
- Montré à 1024 px (capture -2) : nowrap, une seule ligne de 44 px.
- Test nommé (déclaration seulement) : `LeadDevisPanelEdition.test.jsx` l.271-274.
- Reste : rejouer `/installations/<id>` à 390 px.
- Note : la tâche dit 390 × 664 au toucher ; la trace est en émulation 390. Acceptable pour la disposition.

## ACAL1276 — DÉFAUT

- Entrée : ERP à 820 × 1180, `taqinor.sidebar.collapsed` vidé, page `/calepinage` (liste). Menu replié par défaut, puis ouvert.
- Attendu (texte) : « aucun libellé de la barre du haut sous une icône (titre abrégé) » ; la barre du haut doit tenir dans l'écran.
- Vu (ACAL1276-mesures, captures -1-820-liste-replie et -2-820-ouvert) :
  - menu replié : bord droit de `.header-right` = 849 px > 820. L'avatar est coupé.
  - menu ouvert (240 px) : bord droit de `.header-right` = 1025 px. Le sélecteur de thème est coupé, l'avatar et le menu utilisateur sont hors écran.
  - écart de défilement 0 : la partie coupée ne s'atteint pas.
- Cause lue : la règle de la tâche elle-même, `frontend/src/styles/deploy/12-progression-mobile.css` dans `@media (min-width:769px) and (max-width:900px)` : `.header-right { flex: 0 0 auto; }`. Le groupe de droite ne rétrécit plus et pousse hors de la barre. Le seul test (`themeAtelier.test.mjs` l.340) lit la déclaration, pas le recouvrement : la ligne de verdict des tests le dit déjà.
- Clauses tenues :
  - menu replié par défaut à 820 (64 px) ; le bouton l'ouvre (240 px, ls « 0 ») ; il reste ouvert après rechargement ;
  - ouvert à 1180 et à 1440 ;
  - `/calepinage/<id>` est une route plein écran sans menu ERP ; carte 0–820.
  - Tests nommés : `Layout.test.jsx` l.175/182/188.
- Constat (hors lettre, « comportement d'aujourd'hui ») : à 1180 (capture ACAL1276-4-1180), des icônes se chevauchent (⌘K sur l'icône assistant, grille/globe/FR, cloche sur le soleil « Clair »). La phrase du joueur « aucun libellé sous une icône » est fausse à 1180.

## ACAL891 — NON COCHABLE

Clause d'écran manquante : le refus VISIBLE au-delà d'une limite basse. Il faudrait le message « Au-delà de N modules, l'atelier n'est plus fluide : réduisez le toit ou posez par parties. » dans `#rp9-layout-fill-refus`, avec zéro pose.

- Montré : limite absente ⇒ aucun refus. Captures 891-1b et -2 : Remplir pose 24, `refus` null, pas de `#rp9-layout-fill-refus`. C'est conforme à `limiteModules.ts` (glob `/e2e/calepinage-perf.limite.json` absent ⇒ null ⇒ aucun refus).
- Non montré : le refus. Il demande une reconstruction avec un JSON de limite basse. Ce n'est pas un motif POSTE.
- Reste (ligne des tests) :
  - DÉFAUT import, « ou un import » non fait, décision à prendre ;
  - limite mesurée non commitée (ACAL890), donc inerte en production.
- En-tête 168 : artefact de montage (voir l'en-tête de ce fichier).

## ACAL533 — NON COCHABLE

Clause d'écran montrée (captures ACAL533-1/-2/-3/-4, ACAL533-mesures.json) ; reste : TEST À ÉCRIRE — le « — » sans hauteur, les libellés de provenance et le câblage des deux filtres restent verts sous mutant.

- Le bloc est placé à côté du panneau d'environnement dans Toit expert (-1).
- 30 lignes, « hauteur — » visible, provenances Deviné / Plan / Relevé sur place / Déclaré par le client, non mesurés d'abord.
- Tailles : lignes de 55–74 px, texte 14 px, libellés 12 px, listes et résumé 44 px.
- Filtres : Deviné ⇒ 6 lignes, + Cheminée ⇒ 1 (-3).
- Un clic sur une ligne de la Zone 2 la passe en ambre et change de pan (-4).
- Observation : « Modifications non enregistrées » apparaît après le clic. Cela vient du geste existant de changement de zone que la tâche réutilise : pas un défaut.

## ACAL551 — DÉFAUT

- Entrée : cal 43, glisser le panneau 1 jusqu'à cx −8,9 (ambre, relâchable). Cal 42 : glisser vers le bord ou l'obstacle (rouge).
- Attendu (texte) : « la note existante garde la cause en toutes lettres (jamais la couleur seule) ».
- Vu, captures ACAL551-3 (bord) et -4 (ambre) : la bulle d'ombrage du survol est imprimée PAR-DESSUS la bulle de cause du glissé (`#rp9-glisse-cause`). La cause est illisible.
  - La note du panneau latéral est sous le pli. Le code le dit lui-même : `layoutEditor.ts` l.2433, `afficherCauseGlisse(...)` avec le commentaire « la note du panneau est sous le pli ».
  - La seule cause lisible pendant le glissé est donc masquée.
- Cause lue : `apps/web/src/scripts/roof-tool-pro11.ts` l.1645-1663, `map.on('mousemove')` → `infoBulleOmbrage`. Il ne teste que `!ctx.layoutMode || ctx.obstacleMode || !ctx.layoutState`. Il n'y a aucune garde pendant un glissé de panneau.
- Tenu :
  - silhouette rouge sur l'obstacle avec la cause (-1) ;
  - silhouette effacée au relâchement (-2). Le panneau rose resté à l'origine est le flash de refus existant `scene3d.ts` `TINT_REFUSED`, remis après délai, pas une silhouette restante ;
  - ambre `#f3cc66`, nature `relachable` (-4, peinture de la couche dans le JSON).
- Écart de trace : la trace dit « features de la couche = [] », mais ACAL551-mesures.json donne `nfeat: null` (non mesuré). L'effacement est jugé sur les captures seulement.
- Reste (ligne des tests) : TEST À ÉCRIRE, l'effacement au relâchement et les couleurs rouge/ambre.

## ACAL579 — NON COCHABLE

Clause d'écran manquante : 7 triangles avec la portée saisie, puis la réouverture (7), la portée vidée (13) et la visionneuse client (13).

- Montré :
  - 13 pieds sans portée (capture -1, cal 55, une barre continue de 12 modules) ;
  - le champ « Portée entre pieds (m) » avec Source, sous « Avancé — pieds du châssis » (-1b).
- Non montré : la capture -2 vient d'un AUTRE calepinage (titre `mxp49dqs2`, pas le `mxp4aoyj2` de -1). La scène y est dessinée en tables séparées et inclinées, pas en une barre unique : on ne peut pas y compter 7 triangles. La réouverture, le vidage et la visionneuse client n'ont pas été joués.
- À vérifier (non prouvé, pas un défaut retenu) : saisir la portée réécrit-il la pose ? Les deux captures ne portent pas sur le même calepinage, ce qui ne permet pas de conclure.
- Reste (ligne des tests) :
  - TEXTE : D-ACAL-253 (2,7 m) n'est pas porté dans le corps de la tâche ;
  - TEST À ÉCRIRE : scène (M2) et écouteur du champ (M4).
- En-tête 156 : artefact de montage.

## ACAL584 — NON COCHABLE

Clause d'écran montrée (captures ACAL584-centre/-justifie/-droite/-gauche, ACAL584-mesures.json) ; reste : TEST À ÉCRIRE — revalidation de la position cible (l.136) et mot « obstacle » de la note.

- Mesures, 9 modules à chaque fois :
  - départ −5,277 / 5,147 ;
  - Centre −5,212 / 5,212 (+0,065 de chaque côté) ;
  - Droite +0,130 ;
  - Justifié : pas de 1,3192 m, extrémités −5,277 / 5,277 ;
  - Gauche : retour à l'origine exact.
- Notes à l'écran : « Rangées alignées (Centre) — 9 modules, compte inchangé. Ctrl+Z restaure. » La liste « Alignement des rangées » est sous « Priorité de pose ».
- Ctrl+Z n'a pas été rejoué à l'écran ; il est testé (ligne des tests).
- En-tête 153 : artefact de montage.

## ACAL729 — NON COCHABLE

Clause d'écran montrée (captures ACAL729-survol-0/-3) ; reste : TEST À ÉCRIRE — 100 % inventé sans source (mutant nommé par la tâche), accès du mauvais module, module hors plan.

- Bulle lisible avec un léger surlignage :
  - module 1 : « Accès solaire 100 % (année entière) · chaîne 1 · Ombrage : 1,1 heure(s)… » ;
  - module 4 : « 99 % … Ombrage : 3,2… ».
- Mineur : le texte de la tâche écrit « ombrage », l'écran écrit « Ombrage ».
- Voir ACAL551 : cette même bulle recouvre la cause pendant un glissé.

---

## Rejugés

### ACAL1028 — AVEC TEST NOMMÉ (avant : NON COCHABLE, P1)

- Croquis : ACAL1028-reprise-incomplete (clair) et ACAL1427-reprise-sombre (même calepinage `E1r1028 mxp4hvs82`, sombre). On y voit :
  - 5 boîtes en pointillés (Modules, Coffret DC, Onduleur, Protections AC, Réseau), sans valeur ni nombre ;
  - la légende exacte « Croquis de principe, sans valeur : votre schéma s'affichera quand les champs ci-dessous seront remplis. » ;
  - puis « Fiche technique incomplète » avec l'item « onduleur : nombre d'entrées MPPT ».
  - Le croquis est AU-DESSUS de la liste, dans le panneau latéral (≈ 256 px).
- Remplacement : ACAL1028-reprise-complete, même calepinage, fiche complète. Le vrai schéma est là avec les exports, aucun croquis.
  - Le sens joué est complet → vidé, l'inverse du geste « compléter ». Le rendu est fonction du seul `svg` servi.
  - Le cas « `svg` présent ⇒ aucun croquis » est nommé : `frontend/src/features/calepinage/SchemaUnifilairePanel.test.jsx::bloquants seuls, schéma réel ou rien à dire : aucun croquis` (l.252, vérifié par grep).
- Tests nommés (vérifiés) : `SchemaUnifilairePanel.test.jsx::fiche incomplète : croquis et légende AU-DESSUS de la liste, sans aucune valeur ni nombre` (l.226 : légende mot pour mot, aucun chiffre, croquis avant la liste, liste servie mot pour mot) et l.252.
- Cadre et tailles de `Schema.dc.html` : texte rendu en 14 px (mesures de la reprise 1427), gris lisible en clair comme en sombre.
  - Le cadre n'est pas celui de la maquette (cartes à icônes). Le croquis est volontairement un dessin de principe en boîtes grises (ACAL1427).
  - « croquis SVG » est devenu des boîtes HTML : écart de texte déjà signalé par la ligne des tests, sans décision.
- Réserve : la transition « compléter puis recharger » n'a pas été filmée dans ce sens. Elle est couverte par le test l.252.

### ACAL1427 — AVEC TEST NOMMÉ (avant : NON COCHABLE, P4)

- « Fini quand » montré : captures ACAL1427-reprise-clair et -sombre, ACAL1427r-mesures (d'après la trace) :
  - 5 libellés à 14 px, opacité 1, en colonne ;
  - boîtes de 38 px, cadre de 256 px de large ;
  - légende en 14 px, conservée ;
  - en clair et en sombre.
  - Le rendu sombre a été regardé : libellés nets.
- Comparaison avec la maquette : ACAL1427-maquette-schema.png (`maquettes-v2/Schema.dc.html`) existe et a été regardée.
  - La maquette est le VRAI schéma, autre composant (la tâche le dit : « un autre composant »). Elle utilise du texte de 12–14 px.
  - Verdict du relecteur neuf : le croquis tient la même échelle de texte et n'est plus une bande de 3 px. Il est lisible.
- Tests nommés (vérifiés) : `SchemaUnifilairePanel.test.jsx::ACAL1427 — croquis : cinq libellés en texte réel (14 px) dans une colonne, jamais un SVG mis à l'échelle` (l.241), avec mutant `text-sm`→`text-[3px]` rouge selon la ligne des tests.
- Réserve : la « liste des 11 champs inchangée » n'a été vue qu'avec 1 champ manquant. La liste est servie mot pour mot (test l.226).

### ACAL792 — AVEC TEST NOMMÉ (avant : NON COCHABLE, P1)

- Montré par la reprise :
  - « Déclaration enregistrée. » (capture ACAL792-reprise-3-enregistre, regardée) ;
  - le corps posté exact `{"batterie":{"strategie":"decalage",…,"fenetres":{"charge":[{"heures":[10,11,12,13],"soc_cible_pct":80}],"decharge":[{"heures":[18,19,20,21],"soc_cible_pct":null}]},"heures_charge":null,"heures_decharge":null}}` ;
  - relu par GET ;
  - après relance avec la Dyness 10 kWh : graphique d'état de charge à plateaux de ~80 % (capture -5, regardée).
  - Aucun refus au premier passage. Désactivé à 3 et recouvrement sous la fenêtre fautive : montrés au premier passage (bureau-2, mobile-2).
  - 390 et 1440 : aucune cible < 44 px, aucun texte < 12 px dans le bloc des fenêtres.
- Non joué à l'écran : part et plafond effaçables renseignés. Couvert par `frontend/src/features/calepinage/atelier/PanneauBatterie.test.jsx::« Effacement de pointe » : part et plafond effaçables postés, vides = rien` (l.821, vérifié par grep). Autres cas nommés : l.776, l.804, l.841.
- Fidélité à la maquette : clause sans objet. `Resultats.dc.html` ne contient aucun bloc fenêtres ou pointe (la trace le dit). C'est un défaut de TEXTE de la tâche, à corriger à la source, pas une preuve manquante.
- Constat hors lettre (déjà en P1) : « Enregistrer » et « Enregistrer et relancer la simulation » font ≈ 32 px de haut (capture -3). Ils appartiennent au formulaire existant, pas au bloc neuf.
- OPTIONNEL : l'état de charge reste à 80 % de 10 h à 19 h malgré la décharge à partir de 18 h. C'est plausible si le PV couvre la charge à 18 h en mars. Non jugé (calcul).

### ACAL423 — AVEC TEST NOMMÉ (avant : NON COCHABLE, P1)

- WebKit : la TÂCHE ENTIÈRE ne l'exige PAS.
  - Le texte met « WebKit (ACAL482) » hors périmètre.
  - Sa preuve en direct est « téléphone ou émulation 390 × 844 ».
  - Seul le cas iPhone/Safari réel relève de POSTE, et il appartient à ACAL482.
- Montré (reprise 390 × 844 au toucher, `/devis-design/69`, ACAL423r.json, capture ACAL423-reprise-apres-plein-ecran, regardée) :
  - 16 contrôles visibles ; 13 touches passées ;
  - 2 désactivés par conception, sans toit tracé (« Terminer », « Ajouter un pan ») ;
  - plein écran en dernier, avec « Quitter le plein écran » visible ;
  - écart 0 après chaque touche ; hauteurs 44–56 px.
- Test nommé : `frontend/e2e/calepinage-atelier-telephone.spec.js::ACAL423 : atelier à 390 px — pas de défilement horizontal, cibles ≥ 44 px` (l.71, vérifié par grep).
- Réserve : « Fermer la conception 3D » n'a pas été touché (sauté). Les deux contrôles désactivés n'ont pas été rejoués avec un toit tracé.

---

## Défauts (entrée / attendu / vu)

1. **ACAL1276**
   - Entrée : 820 × 1180, `/calepinage`, menu replié puis ouvert.
   - Attendu : barre du haut sans libellé sous une icône, tenant dans l'écran.
   - Vu : `.header-right` finit à 849 px (replié) et à 1025 px (ouvert). Avatar coupé, puis thème et menu utilisateur hors écran, impossibles à atteindre (écart 0).
   - Cause : `12-progression-mobile.css` `.header-right { flex: 0 0 auto }`.
2. **ACAL551**
   - Entrée : glisser un panneau vers un obstacle, le bord ou cx −8,9.
   - Attendu : la cause en toutes lettres.
   - Vu : la bulle d'ombrage du survol recouvre `#rp9-glisse-cause`, illisible (captures -3, -4).
   - Cause : `roof-tool-pro11.ts` l.1645-1663, mousemove sans garde de glissé.

## Non couvert

- Je n'ai pas relancé la pile.
- Les JSON de mesures 1427r et 792r ont été lus à travers la trace, sans être rouverts ici.
- Les captures 579-3, 891-1, 1427-reprise-clair et 792-reprise-b-* n'ont pas été rouvertes dans cette passe.
