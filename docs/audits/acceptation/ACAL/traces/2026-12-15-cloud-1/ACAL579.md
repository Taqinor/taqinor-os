# ACAL579 - trace joueur (pile 1)

Clause jouée (ÉCRAN) : rendu 3D des triangles de pied du toit plat, sans puis avec une portée saisie (champ « Portée entre pieds (m) » sous Avancé — pieds du châssis). Le comptage 7 vs 13 à la portée 2,4 m n'est PAS prouvé (voir plus bas). D-ACAL-253 : portée 2,7 m (même k = 2).
Calepinage 49-54 (montage : toit plat 20 x 10 m, 12 panneaux en pose libre au pas de 1,15 m, écrits par l'API).

Gestes : ouvrir ?mode=expert, étape Toit, « Vue 3D », vue « Face aux panneaux » + molette ; étape Panneaux, bloc « Avancé — pieds du châssis » : Portée 2,7 (ou 2,4), Source « Note de calcul », sortie du champ ; retour étape Toit, Vue 3D, même vue.

Vu :
- WebGL logiciel : la 3D se dessine (pas de POSTE de rendu).
- ACAL579-1-3d-sans-portee.png : rangée contiguë de 12 panneaux bleus, 13 socles/pieds alignés sous le bord avant (un par jointure + 2 bouts) = 13 comptés à l'œil. Conforme à « sans portée : 13 ».
- ACAL579-1b-panneaux.png : le champ « Portée entre pieds (m) » et « Source » existent sous « Avancé — pieds du châssis » (étape Panneaux, panneau « Structure et pose »).
- ACAL579-2-3d-portee-2-7.png et ACAL579-3-3d-portee-2-4.png (identiques) : après la saisie, la scène est redessinée autrement : panneaux sombres, tables inclinées séparées, groupées en paires/rangées décalées, plus de rangée contiguë ; le bandeau passe à « Modifications non enregistrées » ; le panneau indique toujours 12 posés. Les pieds ne se comptent donc pas en 7 sur une rangée comparable.

À vérifier (non prouvé à l'écran) : si ce redessin vient de la saisie (le recalcul réécrit la pose, l'utilisateur perdrait sa rangée contiguë) ou de mon montage (pose libre écrite par l'API qui n'est pas reconnue comme pose manuelle au recalcul). Aucune comparaison 7/13 sur une même rangée n'a pu être faite. Les autres états (rouvrir le dossier = 7, vider = 13, viewer client = 13) non joués.
Observation sans lien : en-tête « 156 panneaux · 112,20 kWc » alors que 12 panneaux posés (déjà vu en 891, probable artefact du montage).

Avis : NON PROUVÉ (champ présent, 13 sans portée vus ; 7 avec portée non vus) -> POSTE / à rejouer sur un dossier réel de toit plat.
Spec : scripts/zze1-ACAL579.spec.js ; mesures ACAL579-mesures.json.
