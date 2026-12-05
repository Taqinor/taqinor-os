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

### ACAL1032 — PROUVEE
Montage : calepinage 367 (pas de halle sur la pile : pan plat 10 x 7 m ; lanterneau dessiné avec l'outil obstacle puis « Type d'obstacle : Lanterneau »). Scripts `t1032b.mjs`, `t1032c.mjs` ; compteur « Obstacles · N » du panneau.
- (1) « Dupliquer » : 1 lanterneau avant (`1032_b_avant.png`, « Obstacles · 1 »), 2 après, copie posée à l'est et sélectionnée, bulle « Obstacle dupliqué — ajustez sa position, ou posez une trame régulière » (`1032_c_apres_dupliquer.png`, deux lanterneaux sur la carte).
- (2) « Poser en série » (bloc replié ouvert ; Pas 3, Colonnes 3, Lignes 2 saisis : `1032_e_serie_saisie.png`) puis le bouton : « Obstacles · 6 » (de 1 à 6), bulle « 6 obstacles posés en trame (3 × 2, pas 3,0 m). », six lanterneaux sur la carte : `1032_f_apres_serie.png`.
- (3) Un seul clic sur « Annuler » : retour à « Obstacles · 1 », un seul lanterneau à sa place d'origine, bulle « Action annulée. » : `1032_g_apres_annuler.png`. Même chose après « Dupliquer » : un Annuler ramène à 1 (`1032_state.json`, apresAnnulDup 1).
Observation : la trame (pas 3 m) est centrée autour de l'obstacle d'origine : deux des six copies tombent hors du contour du pan (colonne de gauche, bord à bord du pan, `1032_f_apres_serie.png`) ; l'obstacle d'origine, lui, se retrouve déplacé au premier point (retour à l'origine par Annuler). Pas testé : pas vide / <= 0 (aria-invalid), enregistrer-rouvrir des 6 copies.

### ACAL863 — PROUVEE
Montage : calepinage 369 (pan plat 10 x 7 m, 1 cheminée existante) ; lucarne tracée à la souris à cheval sur la rive est du pan (outil obstacle), type « Chien-assis / lucarne » (`863_b_lucarne.png`), puis « Enregistrer le calepinage » (« Conception enregistrée »). Document relu : obstacle `chien_assis` dont le centre tombe sur le bord est du pan. Scripts `t863b.mjs`, `t863h.mjs`.
- (1) Étape Documents, bloc « Prêt à envoyer ? », section « Toit » : contrôle orange (triangle d'avertissement) « Obstacles dans leur pan — Chien-assis / lucarne dépasse du pan Zone 1 — Sélectionnez l'obstacle « Chien-assis / lucarne » et ramenez-le dans le pan Zone 1 », bouton « Régler dans Toit » ; aucune distance affichée : `863_g_documents.png`. (Le même contrôle est servi par l'API `pret-a-envoyer/` : `obstacle_hors_pan`, `a_regler`.) Il n'apparaît PAS dans la carte « Prêt à envoyer ? » de l'étape Électrique (3 points, tous électriques : `863_d_electrique_recharge.png`).
Réserves : le libellé dit « Chien-assis / lucarne … pan Zone 1 » (type + nom du pan) et non « la lucarne dépasse du pan A ». La cheminée et la lucarne de T1-F1-021 n'existent pas sur la pile : cas remonté avec ma propre lucarne.

## ACAL981 — tableau « Site — pans de toit et surfaces de pose » — PROUVEE (avec réserve)
Montage : calepinage 367 (lead 1639), mode Expert, tableau `#rp9-areas-stats` amené au centre avant capture.
- Clause « libellé de pan lisible, pas de « Bâtiment sans id » ni « contour du pan non tracé » » : capture `981_f_tableau.png` lit « Zone 1 — Pan de toit · Bâtiment 1 — 20 modules — 14,2 kWc — 70 m² » puis « Total Bâtiment 1 ». Vu.
- Réserve : le cas « toit tout juste fermé » n'a pas été reproduit. Mon tracé libre (4 clics + double-clic, `981_d_trace_libre.png`, `981_e_ferme.png`) n'a pas ajouté de pan (le tableau est resté à Zone 1). Cela peut venir de mes gestes ; non conclu.

## ACAL1249 — NON-JOUEE
Le cas exige un devis antérieur à X4 (sélection partielle / badge « à resynchroniser ») ou la commande de simulation à blanc dans le conteneur (docker interdit). Aucun montage possible sans écrire hors de mes objets.

## Tableau final
| id | verdict | capture |
|---|---|---|
| 1341 | PROUVEE (réserves) | 1341_*.png |
| 1328 | PROUVEE (réserves) | 1328_a..d.png |
| 1249 | NON-JOUEE | — |
| 1291 | PROUVEE (réserves) | 1291_b..e.png |
| 1290 | PROUVEE (réserves) | 1290_a..e.png |
| 981 | PROUVEE (réserve : toit fraîchement fermé non reproduit) | 981_f_tableau.png |
| 863 | PROUVEE (réserves) | 863_b,d,e,g.png |
| 1032 | PROUVEE (réserves) | 1032_b..g.png |

## Autres observations
- Bandeau « BROUILLON D'UN AUTRE POSTE » présent à l'ouverture de plusieurs calepinages dupliqués ; titre « Calepinage (copie) (copie)… » qui s'allonge.
- Copies de la pose en série posées hors du pan, sans avertissement immédiat.
- pitchSource écrit sur les deux pans ; ~3 s de latence après Confirmer.
- Échap ne quitte pas l'outil obstacle.
- Contrôle 863 : situé dans l'étape Documents, absent de la carte Électrique ; libellé à relire.
- Erreurs console 403 observées pendant les parcours.

## Objets créés
Leads 1639, 1640, 1641 (« Preuve-P37 ») ; calepinages 367, 368, 369 (367 : toit plat confirmé ; 368 : pitchSource confirmé ; 369 : lucarne ajoutée et enregistrée). Aucun devis envoyé.
