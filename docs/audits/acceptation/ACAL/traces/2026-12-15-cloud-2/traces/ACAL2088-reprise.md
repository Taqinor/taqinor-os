> Simulation sur faux PVGIS : chiffres sans valeur

# ACAL2088 reprise (pile 2) - six gestes joués, captures ACAL2088r_*

Site public : non servi sur cette pile (non joué). Calepinages de jeu créés par l'API (demo) : 44 (plat 3x1,5), 45 (3 pans), 46 (pan existant), 47 (plat 12x8 + 2 arbres). Cartes fermées. Les en-têtes « 144 / 156 / 162 panneaux » viennent du document-exemple de mes toits fabriqués : à vérifier sur un vrai calepinage, non retenu.

## ACAL549 (cal 44, 1440) - VU
Geste : Toit, retrait latéral/extrémité/acrotère = 0,8. VU (ACAL2088r_549_apres, JSON ACAL2088r_549) : « Aucun module : le retrait de rive (0,80 m de chaque côté) ne laisse que 0,00 m sur 1,50 m de large » sur la ligne « 0 posés / 2 cible » ; ne parle pas d'obstacles. Écart : sous « Comparer les poses » les lignes « Densité maximale » / « Est-Ouest dos à dos : 0 panneaux » ne disent pas le motif (le retrait n'est nommé que sur la ligne de pose courante). Aussi : un message « retrait 0,50 m » resté en bulle pendant que le champ affichait 0,8.

## ACAL1408/1515 (cal 47) - VU, partiel
Geste : arbres au sud, « Carte d'accès solaire ». VU (ACAL2088r_1408_carte) : panneaux teintés du bleu-vert (ombre) à l'orange (plein soleil), même dégradé que la légende « à l'ombre (0 %) ... plein soleil (100 %) » ; texte « moyenne 72,6 %, du plus ombragé 33,8 % au plus dégagé 92,2 % ». Non mesuré : la couleur exacte de deux panneaux à 72,5 / 80,3 % (jugé à l'oeil seulement). Sans obstruction : « 99,9 % » (cal 47 avant arbres 99,4-100 %).

## ACAL554 (cal 45) - VU
Geste : « Appliquer ces réglages à… » sur Zone 1 (plat), cocher Zone 2 (pente 22°) et Zone 3, Appliquer -> confirmation « Déjà réglés à la main, ils seront écrasés : Zone 2, Zone 3. 2 pans seront re-pavés. » -> Confirmer : « Réglages de Zone 1 appliqués à 2 pans, re-pavés. » Zone 2 passe de 22° à « — » (plat). ↶ : « Action annulée. », Zone 2 revient à 180° / 22°. OK. Écarts : (a) la liste nomme « Zone 2 / Zone 3 » alors que les pans s'appellent « Pan B pente / Pan C existant » ailleurs ; (b) Zone 3 est un pan EXISTANT (4,32 kWc, 180°/22°) et il a été écrasé (4,26 kWc, « — ») par l'application, alors que ACAL574 le déclare intouchable ; la confirmation ne dit pas qu'il est existant.

## ACAL574 (cal 46) - VU
Pan existant unique. Clic « Toit en pente / tuiles » : le bouton reste sur « Toit plat », statut « Zone 1 : pan existant (déjà posé) — ses modules ne se modifient pas ; décochez « Pan existant » pour le modifier » (ACAL2088r_574_apres). Refus nomme le pan. OK. Écart : le pan s'appelle « Pan Sud » à l'écran de choix mais « Zone 1 » dans le refus.

## ACAL1422 (cal 47, 390 x 844) - VU, partiel
Le tiroir n'existe qu'à <= 639 (390 et 639 : « Agrandir ou réduire le panneau du bas » ; 768 : absent, JSON ACAL2088r_i). Dépli : aria-expanded true, le panneau couvre toute la carte (ACAL2088r_1422_trio). Repli : même cadrage que le départ (canevas identique 0,479,390,300). Écart : à 390 le toit n'occupe qu'environ 90 px de 390 (environ 23 %, sous les 40 % d'ACAL1422), et ni le dépli ni le repli ne le recadrent visiblement. Dépli du tiroir : plan entièrement masqué.

## ACAL1828 (cal 47, 1440, thème par localStorage taqinor-theme) - VU
Clair/sombre (ACAL2088r_1828_clair / _sombre) : la carte, la dalle (gris moyen), les arbres et le panneau suivent le thème sombre ; le contour or et les cotes restent lisibles. Le sélecteur de thème n'est pas dans l'atelier. Écart minime : la dalle reste un gris moyen nettement plus clair que la carte sombre.
