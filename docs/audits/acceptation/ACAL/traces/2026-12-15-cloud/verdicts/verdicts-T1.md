# Verdicts T1 (lot 24, HEAD cloud/preuves-demo), vérificateur neuf, lecture seule

Le code produit joué est HEAD. `git diff --stat d537ab5c..HEAD` ne touche que des docs et des specs e2e.
Aucun test n'a été exécuté. Chaque test cité est « lu, non exécuté ».

| tâche | verdict | preuve (capture ouverte, valeur, code) | reste (clause manquante, geste, où) |
|---|---|---|---|
| ACAL1945 | **sans réserve** | Captures 1, 2, 3 et 5 ouvertes. À l'étape Panneaux, 5 panneaux dorés. À l'étape Toit, aucun panneau, y compris après rechargement. Code : `layoutEditor.ts` (poseMasquee lit `.cal-coque[data-pose-masquee]`, l.1225-1265) et `EtapeToit.jsx` l.517-521 (`coque.dataset.poseMasquee='1'`). L'objet 2045 est recréé (id 39). | Rien. L'en-tête « 149 panneaux » est un artefact (voir d). |
| ACAL1735 | **sans réserve** | Captures 1, 2, 5 et 6 ouvertes. Le toit a « 2 pans ». Une seule carte affiche « 22° face sud À confirmer » ; après Confirmer, elle affiche « Pente confirmée ». Après Enregistrer puis rechargement : « Enregistré à 16:29 », documents construits sur la version 16:29, « 5 points à régler », tous Électrique/Résultats, aucun point Toit. Le JSON donne « Pentes et faces confirmées — Confirmées ». Cette valeur est calculée côté serveur : `pret_a_envoyer.py::controle_pentes_confirmees` l.1381-1394, qui appelle `hypotheses_toit::avertissements_hypotheses` (alerte si `pitchSource` est absent). | Le contrôle Documents fait AVANT l'enregistrement ne prouvait rien, car le document serveur n'était pas encore à jour. Le contrôle fait après l'enregistrement suffit. |
| ACAL1293 | **non** | Capture 1 ouverte. L'ordre attendu est vu : « Étape 1 sur 5 », Le toit, 6 tuiles en 3×2, Dimensions en m, carte Pente « 22° · face sud » sans « À confirmer », Obstacles + Ajouter, « Poser les panneaux → ». Le JSON donne `controles: 36` (la liste `boutons` en contient 35). | La clause « ≤ 33 commandes » n'est pas tenue sur le périmètre de la spec (écran entier, voir a). Restent à jouer : rouvrir en Expert le formulaire de pente et l'adresse ; verdict FIDÈLE contre Main.dc.html (relecteur, poste). Le geste : réduire les commandes visibles du premier écran guidé à ≤ 33 à 1280×720, puis relancer `calepinage-mesures-ecran.spec.js`. |
| ACAL2068 | **non** | Captures 2_4points et 3_ferme ouvertes. Sur 3_ferme, le toit occupe environ x 473→658 (≈ 185 px) sur une carte de x 108→1024 (916 px), soit ≈ 20 %. L'attendu est ≥ 40 %. La mesure est faite en Expert. Code : `vueFermetureToit.ts` `ZOOM_MAX_FERMETURE_ATELIER = 22` et `PART_FERMETURE_ATELIER = 0.8` ; pas de `maxZoom` à la création de la carte (`roof-tool-pro11.ts` l.1310). `git log --grep=ACAL2068` ne renvoie que 560eb991 (ancres) : la tâche n'est pas implémentée. | Implémenter, puis rejouer en Guidé à 1440×900 sur Marrakech : tracer un toit de 9×7 et mesurer sa largeur contre la carte de 1440 px (ici ou sur le poste). Le JSON de la trace est écrit à la main (`{ratio, roofPx, canvasPx}`), alors que le script écrit `{id, err, depart, apres, surface}`. |
| ACAL1966 | **non** | Capture 2b ouverte. La note affiche : « le retrait de rive (0,80 m de chaque côté) ne laisse que 0,00 m sur 1,50 m de large ». Ce texte vient de la branche `!m.anneauVide` (`motifPanVide.ts` l.93-101). L'état « anneau vide » n'a donc pas été atteint, et cette trace ne distingue pas le code avant correction du code après. | Formule attendue non vue (voir c). Geste rejouable ici : en Expert, sur un pan de 3×1,5, saisir des retraits par arête (par exemple 1,60 m sur 2 arêtes), ou tout réglage qui vide l'anneau, puis lire la note. Le test `motifPanVide.test.ts` « anneau vide sans contour » (l.47-63) existe, mais il ne remplace pas une clause rejouable (D-ACAL-183). **Défaut bloquant D1** ci-dessous. |
| ACAL1552 | **non** | Captures A1, A3, B1_retrait36cm et B1_retrait036 ouvertes. Vu : Remplir donne 40 panneaux, 28,80 kWc. Après enregistrement et rechargement : 40 panneaux, « Enregistré à 16:22 » inchangé, aucun bouton Enregistrer. La branche « rejouer » tient. | La clause D-ACAL-251 (42 panneaux avec 0,36 m sur un toit plat de 20×12, 56 avec 0,30) n'est pas vue : l'écran affiche 28 (B1_retrait036 : « 28 panneaux 20,16 kWc »). B1_retrait36cm, en placement libre, affiche 0 avec Remplir grisé. La justification de la trace (« module différent ») est fausse : le module démo fait 2,38×1,30, comme celui du test (2,384×1,303). Ce qui diffère est l'inclinaison : 30° à l'écran (« Inclinaison fine 30° »), 5° dans le test de f4d51134. Geste rejouable ici : Expert, toit plat 20×12, inclinaison fine 5°, retraits 0,36 puis 0,30, Remplir ; on attend 42 puis 56. Le chiffre 60 dépend de l'objet de production 1970 : clause non vue, à jouer sur le poste. |
| ACAL1707 | **non** | Captures 0, 1 et 2 ouvertes. « 4 panneaux 2,88 kWc » reste affiché avant le découpage, après « 2 pans » et après réouverture. Les 4 panneaux sont tous sur le pan sud. | Non vus : « ≈ 65 % » et la carte « Couvrir la facture », qui affiche « calcul en cours » ; le bandeau « Calcul de la conception du lead en cours » figure sur toutes les captures (artefact d'environnement). La condition « cible tirée de la facture » n'est pas jouée : `rect` force `neededAuto:false`. Aucun test ne couvre le % : `zones.test.ts` l.2084-2126 n'asserte que le compte de 4. Geste sur le poste : calepinage 1899 avec conception calculée, « 2 pans », Enregistrer, rouvrir Panneaux, lire le % et la carte. |

Décompte : 2 sans réserve, 0 avec test nommé, 5 non.

## Points à trancher

**(a) ACAL1293, périmètre des 33 commandes : écran entier.**
- La spec `frontend/e2e/calepinage-mesures-ecran.spec.js::mesurerPremierEcran` (l.37-49) compte tous les `button, a[href], input, select, textarea, [role=tab]` du document présents dans le viewport.
- Le plafond `PLAFOND_MAQUETTE.controles = 33` (l.19) s'applique à `controles_visibles` et à `mode_guide.controles_premier_ecran` (l.701-705), qui sont des mesures sur l'écran entier.
- La mesure par étape (`par_etape`, panneau seul, l.65-87) n'a pas de plafond à 33.
- La tâche elle-même compare l'écran entier : « 61 commandes contre 33 ».
- La trace en a compté 36. La lecture « 33 tient si seul le panneau compte » ne tient pas.
- Un autre rejeu (`traces/specs/causes-rouges.md` l.54-65, que je n'ai pas observé moi-même) mesure 38 sans toit, avec l'adresse et « Localiser » visibles en mode guidé.

**(b) ACAL2068, toit créé par « Créer le toit » : la clause est jouée, le chemin est le même.**
- Dans `roof-tool-pro11.ts` l.1177-1181, `creer: (anneau) => { …; vertices = anneau; close(); }`.
- `close()` appelle `go3DView()` (l.2460).
- `go3DView` (l.2470-2477) appelle `camera?.cadrerALaFermeture()`, exactement comme la fermeture par double-clic.
- Le verdict reste **non** pour une autre raison : la tâche n'est pas implémentée et la mesure donne ≈ 20 %.

**(c) ACAL1966, la formule exacte n'est pas à l'écran.**
- Ni « aucun anneau posable » (texte de la tâche), ni son équivalent dans le code, « ne laisse aucune surface posable sur ce pan » (le test ACAL1504 interdit le mot « anneau »), n'apparaît sur une capture.
- L'écran montre la branche « ne laisse que 0,00 m ». Cette branche suppose `!anneauVide`.

**(d) « 148/149 panneaux » : artefact du document composé, pas un défaut produit. L'attribution de la trace à `scene` est fausse.**
- L'en-tête additionne les panneaux du pan et `poseSurfaces[].engine.modules` (`apps/web/src/scripts/roofPro11/panStats.ts` l.323-347).
- L'exemple de contrat porte sol-1 (96 modules) et omb-1 (48 modules), soit 144.
- 5 + 144 = 149, et 149 × 0,72 = 107,28 kWc. 4 + 144 = 148, soit 106,56 kWc.
- `scene` ne contient que `{sunDay, sunHour}`.
- Les traces qui suppriment ces clés (1293, 1707) affichent bien 4. ACAL1735 passe `extra:{scene:undefined}` sur la zone, ce qui ne change rien.

## Défauts

| # | geste | attendu | vu | réel ? | tâche, nature |
|---|---|---|---|---|---|
| D1 | Expert, pan de 3×1,5, retraits de rive à 0,80 | la bulle reprend les retraits saisis (0,80) | bulle « retrait de rive (0,50 m de chaque côté) ne laisse que 0,50 m sur 1,50 m de large. Élargissez le tracé. », alors que les champs et la note disent 0,80 (capture ACAL1966_2b) | **RÉEL, chiffre faux visible par le client.** Dans `roof-tool-pro11.ts` l.2358, `statutPanVide.ts::statutSurfaceTropPetite` reçoit `setbackOf()`. Or l.565 `setbackOf = () => (sel.margin === 'remove' ? 0 : PERIMETER_SETBACK_M)`, et `PERIMETER_SETBACK_M = 0.5` (`apps/web/src/lib/roofPro2.ts` l.94). La fonction n'utilise donc pas les `setbacks` saisis (l.569-570). C'est un jumeau de motifPanVide resté sans correction. | ACAL1966, défaut d'écran, bloquant |
| D2 | en-tête atelier avec un doc démo qui garde `poseSurfaces` | nombre de panneaux du pan | 148 / 149 | non, artefact (voir d) | 1945 / 1735 / 1707, artefact pile démo |
| D3 | ACAL1966, plusieurs bulles affichées | bulles lisibles | bulles qui se chevauchent (2b) | réel, cosmétique | 1966, FACULTATIF |
| D4 | ACAL1966, toit en pente (2_leplus) | — | « Aucun panneau ne tient sur ce toit avec les réglages actuels. » | invérifiable : le script « essai-40 » n'est pas conservé ; c'est la carte guidée, pas la note | 1966, hors clause |
| D5 | ACAL1552, Expert après Remplir | note cohérente avec 40 posés | « 5 posés / 5 cible — il reste de la place » alors que 40 panneaux sont posés (JSON posesExpert) | probable, la note ne lit pas le remplissage ; capture non ouverte pour ce point | 1552, à confirmer |
| D6 | ACAL2068, la fermeture cadre trop large | ≥ 40 % de la carte | ≈ 20 % | réel (tâche non implémentée) | 2068, écran |

## Intégrité des traces
- ACAL1552 : le md (ids 45/46, 16:16, lecture « en base ») et le JSON (ids 56/57, 16:22) viennent de deux exécutions différentes. La lecture en base n'est pas dans le JSON.
- Le script de l'insensibilité au retrait (28 panneaux de 0,5 à 0,2) n'est pas conservé.
- ACAL2068 : le JSON est écrit à la main (voir le tableau).
- ACAL1966 : la capture 3_guide_panneaux est encore en Expert, car le clic sur Guidé a échoué.
- Je n'ai pas pu prouver par git le texte de `motifPanVide.ts` avant ACAL1966 : `git show 73aa0fe0^:…` n'a rien rendu d'exploitable. L'affirmation « l'ancien code donnait le même message » repose sur la lecture du code, pas sur un diff.
- Calcul personnel, non mesuré (ACAL2068) : à zoom 22 et 31,63°, 9 m font ≈ 566 px ; 185 px correspond donc à un zoom ≈ 20,4. En Expert, la limite vient du cadrage, pas du plafond de zoom.

## Captures OUVERTES (21)
ACAL1945_1, _2, _3, _5 ; ACAL1293_1 ; ACAL2068_2_4points, _3_ferme ; ACAL1966_2b, _2_leplus, _3_guide_panneaux ; ACAL1552_A1, _A3, _B1_retrait36cm, _B1_retrait036 ; ACAL1735_1, _2, _5, _6 ; ACAL1707_0, _1, _2.

## Captures NON ouvertes (14)
ACAL1945_4_toit_2e (même taille que _2, 164047 octets) ; ACAL1966_0_ouverture, _1_expert_depart, _1_panneaux, _2_expert_retrait08, _3_expert ; ACAL1552_A2 ; ACAL1735_0_toit, _3_Documents, _3_Électrique, _4_devis ; ACAL2068_0_depart, _1_avant, _1_zoomé.

## FACULTATIF
- ACAL1707 : « Générer le devis » reste actif pendant que des modifications ne sont pas enregistrées (`devisActif: true`).
- ACAL1707 : « répartis sur les deux pans » (parenthèse du Then) : les 4 panneaux sont sur un seul pan.
- ACAL1293 : le JSON est incohérent avec lui-même (36 au compteur, 35 dans la liste).
- D3 : bulles qui se chevauchent.
