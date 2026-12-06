# Preuves R28 — 2026-12-05 (pile de revue, compte anon_admin, front :5251, API :8041)

Captures, scripts et sorties : `C:/dev/taqinor-pile-revue/tmp/preuves/R28/`. Montage : copies de calepinage, Expert, 1440 x 1000. Aucune simulation lancée, aucun devis envoyé, aucun réglage société écrit. Les systèmes de fixation jetables ont été créés par l'API du catalogue (ce que l'écran Réglages de fixation appelle) ; les données du pan viennent de gestes à l'écran quand la clause porte sur le moteur de pose.

| id | verdict | clauses vues / non vues | capture / sortie |
|---|---|---|---|
| ACAL578 | PARTIELLE | Vu : nombre de pieds numéroté à l'écran, Fixation, « Pieds châssis » 36 u (écran et `bom-fixation/` identiques), Zone 3 = 6 rangées x 5 modules ; cas « entraxe non saisi » lu : poteaux quantité vide avec le manquant qui nomme l'entraxe ; pieux 64 = 16 tables x 4. Non rejoué : le cas « 12 modules, pas 1,15 m, portée 2,4 m = 7 pieds » (couvert seulement par le test nommé de R21). | c2_fixation_portee24.png/.txt, c2_bom_portee24.json, c3_fixation_sans_entraxe.png/.txt, c3_chiffres.out |
| ACAL569 | PARTIELLE | Vu : état portrait capturé à l'écran (Zone 3 portrait : paysage 6 / portrait 0 / 12) ; avec Zone 1 en paysage et Zone 3 en portrait, 18 / 36 / 0 (écran) : la quantité passe de 18 à 36. Non obtenu : l'état « deux pans comptés d'orientations différentes » stable ; Zone 3 est repassée en paysage (27 modules, 6 rangées) après réouverture et décochage de « Pan existant » de Zone 1 (f1_B puis f1_C) ; un clic « Portrait » ultérieur n'a pas pris (k0, k1, k2). À reprendre : possible défaut de persistance de l'orientation. | f1_B_zone3_portrait.png, f1_C_zone1_paysage_zone3_portrait.png, f1.out, f1b.out, k1.out |
| ACAL566 | PROUVEE | Deux systèmes actifs (tuiles-a, tuiles-b), lead à toiture tuiles : refus qui ne liste que ces deux systèmes. | g1.out, g1_tuiles.png/.txt |
| ACAL721 | PROUVEE | Avec 3 sous-chaînes (fiche module) : 15 valeurs et 15 bandes de 3 entrées ; sans sous-chaînes : les clés de `solarAccess` n'ont aucune bande. | h1a.out, h1b.out, h1_avec3_resume.json, h1_sans_resume.json, h1_*_ombre.png |
| ACAL959 | PROUVEE | Modèle (module, onduleur, températures -5 / 60 vérifiés à la source, `m1_source_entree.json`) ; copie créée à l'écran depuis /calepinage/nouveau. API de la copie : module et onduleur présents, `temperature_min_c` et `temperature_max_c` null (`m1_copie_entree.json`). À l'écran, sous le titre « Matériel électrique » : module et onduleur « désigné » ; sous « Saisies électriques » : champs Température minimale / maximale du site vides, avec le texte « Température du site non établie : saisissez-la ». Les deux captures sont différentes (md5 distincts). | m1.out, m2_materiel.png, m2_saisies.png, m2.json |

## Autres observations (sans verdict)
- En-têtes du tableau « Nomenclature de fixation » coupés (déjà noté en R21).
- Le choix du système affiche « Aucun (le système unique actif s'applique) » alors que plusieurs systèmes sont actifs.
- La conversion en ombrière via l'onglet Toit consomme le pan actif sans avertissement préalable (un message n'apparaît qu'après ; bouton Annuler présent).
- Erreurs console 403 à chaque ouverture d'un calepinage (connu).
- Pile lente : délais d'attente rejoués.

## Objets créés et remises
- Calepinages copies (dont 498, 501) et leads « Preuve-R28 ... » : non supprimables, laissés. Le calepinage 495 a été marqué modèle puis démarqué (200, liste des modèles vide).
- Systèmes de fixation jetables ids 9 à 13 : supprimés (204 chacun, `z.out`) ; catalogue relu : vide, comme avant (`catalogue_AVANT.json`).
- Fiche technique 274 (module 1165) : `sous_chaines_par_module` écrit à 3 puis remis à null (état d'avant : null) ; la relecture finale n'a pas pu être refaite en fin de session (adresse non retrouvée).
- Aucun montant ni nom de client dans cette trace.
