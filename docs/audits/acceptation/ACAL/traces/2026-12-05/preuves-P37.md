# Preuves P37 — calepinage L5, étape Toit

Pile de revue 127.0.0.1:5251 / 8041, compte `anon_admin`, 1440 x 900. Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P37/` (noms ci-dessous relatifs à ce dossier).

## Montage commun
Les calepinages 1, 9, 12 et les ids de la mission n'existent pas sur la pile (ids <= ~369). Montage : lead « Preuve-P37 montage » (1639) + calepinage 367 = copie du 366 (pan « Toit plat », 10 x 7 m, 22° de départ sans source) ; lead B (1640) + calepinage 368 = copie du 287 (2 pans inclinés 22° sans source, 1 cheminée) ; lead C (1641) + calepinage 369 = copie du 307 (pan plat, 1 cheminée). Un lead = un calepinage ouvert (le serveur refuse un second). Aucune écriture au catalogue ni aux réglages société.

## Sections par tâche
### ACAL1341 — PROUVEE
Montage : calepinage 367 (pan plat, avant : `roofType flat`, `pitchDeg 22`, pas de `pitchSource`, lu par l'API avant le geste). Étape Toit, clic réel sur « Confirmer ».
- (1) Aucun `pitchDeg` > 0 écrit, `roofType: flat` conservé : après le clic et rechargement du document enregistré, l'API `layout/` rend `roofType flat`, `pitchDeg 0`, `pitchSource {mode: plat}` (`1341.json`). « Modifier la pente » : aucun bouton de ce nom sur la carte d'un pan plat (capture `1341_apres_confirmer.png`, carte « Toit plat · confirmé » sans bouton). Clause « Modifier la pente n'écrit rien » prouvée par absence du bouton (rien à cliquer), pas par un clic.
- (2) L'étape Toit lit « Toit plat · confirmé » : capture `1341_apres_confirmer.png` (« Toit plat confirmé sur le pan « Zone 1 » ») et, après rechargement de la page, `1341_rouvert.png` / texte DOM « Toit plat · confirmé ».

### ACAL1290 — PROUVEE
Montage : calepinage 368 (2 pans inclinés, pan actif : 22°, face sud, `pitchSource` absent avant, lu par l'API). Scripts `t1290.mjs`.
- (1) Carte « 22° · face sud » avec pastille « À confirmer » et « Valeur de départ, pas une mesure : confirmez-la ou mesurez-la » : capture `1290_d_confirme.png` (prise avant tout enregistrement ; le bouton Confirmer y est grisé en cours de clic) et `1290_b_jeneconnaispas.png`.
- (3) « Je ne la connais pas » : capture `1290_b_jeneconnaispas.png`, texte « Valeur de départ gardée, toujours à confirmer : elle sera vérifiée à la visite. Rien n’est enregistré. », « À confirmer » conservé ; l'API `layout/` avant / juste après / 3 s après : inchangée (`pitchSource` absent, `1290.json` d1, d1b) ; rechargé : « À confirmer » est toujours là (`1290_c_rouvert_jnc.png`).
- (2) « Confirmer » : après le clic, API `layout/` : `pitchSource {mode: degres, degres: 22}` posé (d3) ; page rechargée : la carte lit « 22° · face sud » sans « À confirmer » (`1290_e_rouvert_confirme.png`).
Réserves : (a) 3 s après le clic, la carte lisait encore « À confirmer » avec Confirmer grisé (`1290_d_confirme.png`) ; la disparition du mot n'est vue qu'après rechargement. (b) `pitchSource` a été posé sur les DEUX pans (area-2 et area-3), pas seulement sur le pan actif.

### ACAL1291 — PROUVEE
Montage : calepinage 368 (1 cheminée) ; calepinage 367 pour le cas sans obstacle.
- (1) En-tête « Obstacles · 1 » + « + Ajouter » + ligne « Cheminée 0,8 × 0,8 m · 1,5 m » (nom, dimensions, hauteur) : `1290_e_rouvert_confirme.png`. Sans obstacle (367) : seuls l'en-tête « Obstacles » et « + Ajouter » : `1341_apres_confirmer.png`. La hauteur lue est 1,5 m (la tâche citait 1,2 m : autre cheminée, même forme de ligne).
- (2) « + Ajouter » : outil obstacle actif (bouton de la barre d'outils en surbrillance, bulle « Glissez sur le toit pour dessiner un obstacle (cheminée, climatiseur, lanterneau…) ») : `1291_b_ajouter.png`. Clic sur la ligne : ligne surlignée et carte « OBSTACLE SÉLECTIONNÉ » (type, dimensions, hauteur) : `1291_d_ligne_clic_direct.png`, `1291_e_selectionne.png`.
Réserve : la ligne cliquée alors que l'outil « Obstacle » était encore actif (après « + Ajouter » puis Échap) n'a rien sélectionné (`1291_c_ligne_clic.png`) ; Échap ne quitte pas l'outil. Non rédhibitoire (l'outil flèche rend la main), à noter.

### ACAL1328 — PROUVEE
Montage : calepinage 367, forme « Plat », Longueur 12,4 / Largeur 8,1 saisis dans les champs de l'étape Toit (pan de quatre arêtes), Plan. Scripts `t1328.mjs`, `t1328b.mjs`.
- (1) Quatre cotes « 12,4 m » (haut), « 8,1 m » (droite), « 12,4 m » (bas), « 8,1 m » (gauche), une décimale, virgule, au milieu des arêtes : `1328_a_plan.png`. En 3D, aucune cote (toit en volume sans étiquette) : `1328_b_3d.png`.
- (2) Sommet haut-droit glissé à la souris : les deux arêtes qui le touchent se recotent (« 16,4 m » en haut, « 10,9 m » à droite), les deux autres restent « 8,1 m » et « 12,4 m » : `1328_c_sommet_deplace.png`.
- (3) Écritures : les requêtes non-GET comptées par Playwright pendant « déplacer puis Annuler (bouton Annuler de la barre) » : 0 (`1328b.json`) ; après Annuler les cotes reviennent à 12,4 / 8,1 / 12,4 / 8,1 (`1328_d_annule.png`, « Action annulée. »).
Réserve : comparaison à `Main.dc.html` non faite (jugement de relecteur neuf demandé par la tâche ; le rendu — pastille blanche, texte gras — est lisible et cohérent avec les autres étiquettes de la carte).
Observation : après la saisie des dimensions, la bannière « BROUILLON D'UN AUTRE POSTE — Un brouillon non enregistré du 06:50 a été trouvé » apparaît alors qu'il s'agit du même compte et du même poste (`1328_c_sommet_deplace.png`).
