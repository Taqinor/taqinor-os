# Preuves R36 - ACAL710, ACAL694, ACAL711, ACAL712 (simulations lancées en direct)

Pile de revue (5251 / 8041), anon_admin, 1440x900 clair. Pièces dans `C:/dev/taqinor-pile-revue/tmp/preuves/R36/` (chemins relatifs). Aucun montant ni nom de client. Non committé.

Code servi par la pile : `C:/dev/taqinor-pile-revue/code-courant` pointe sur `code-555d628df` (export `git archive`, pas de dossier .git : `git log -1` impossible ; le SHA est celui du nom du dossier, 555d628df).

Relecteur seul à simuler et à écrire les réglages société (D-ACAL-182). 5 simulations, une à la fois (jobs 636, 640, 642, 648, 651), attendues par lectures espacées de 5 s. Aucun devis envoyé.

## Objets créés
- Lead 1788 ; calepinage 514 (copie de 488 par `dupliquer`, `{lead: 1788}`), puis réécrit par `POST layout/` : pan « Zone 1 » (6 modules, accès solaire par module [1, 1, 0,5, 1, 1, 1]) et pan « Zone 2 » (6 modules, accès 1,0), 12 modules, 2 chaînes. En fin de parcours le calepinage 514 n'a plus qu'un pan (zone 2 retirée pour la clause « un seul pan »). Laissé sur la pile.
- Rien d'autre créé ; rien supprimé.

## Réglages écrits, sauvegardés avant, restaurés après
- Avant : `SAUVEGARDE_parametres.json` (réponse complète de `GET calepinage/parametres/`) : `simulation.seuil_derivation_acces`, `modele_degradation`, `annees_exploitation` ABSENTS. `SAUVEGARDE_fiche_1165.json` : fiche technique 274 (module du produit 1165), les quatre champs `degradation_annuelle_pct`, `degradation_annee1_pct`, `garantie_pct_a_10_ans`, `garantie_pct_a_25_ans` = null.
- Écrits : `seuil_derivation_acces` 0,6 (puis 0,4 pour la simulation 2, puis 0,6), `modele_degradation` = lineaire, `annees_exploitation` 25 puis 20 ; sur la fiche 274 : dégradation 0,45 %/an, 1,00 % an 1, garanties 90,0 et 84,9. (`put_0.6.json`, `put_0.4.json`, `put2_set.json`.)
- Restauration : `put2_restore.json` (relu : les trois clés absentes) ; `RESTAURATION_parametres.json` est IDENTIQUE à la sauvegarde (comparaison JSON complète : true, true) ; `RESTAURATION_fiche.json` / sortie `relu null null null null` pour les quatre champs de la fiche.

## ACAL711 : PROUVÉE (toutes les clauses)
Résultat `GET calepinages/514/resultat/`, étape `mismatch_ombrage` (rang 16) :
- Deux pans, seuil 0,6 (`res_s1.json`, simulation 636) : `entree.chaines` contient LES DEUX chaînes (Zone 1 / Zone 2). Chaîne 1 : `bornes.basse` {derivation, excedent 9,091, perte_chaine 16,667}, `bornes.haute` {courant_serie, excedent 45,455, perte_chaine 50}, `ecart_bornes_pct` 36,364, `modules_ombres` [{acces 0,5, module « area-2#6 »}], `module_le_plus_ombre` {area-2#6, 0,5}. Chaîne 2 : écart 0, `modules_ombres` []. `entree.pans` = [Zone 1, Zone 2] ; `entree.bornes` null, `entree.ecart_bornes_pct` null, `bornes_motif` « bornes agrégées non publiées : plusieurs pans ».
- Dérivation à la main sur la chaîne 1 (6 modules, un à 0,5) : linéaire 5,5 ; courant série 6 x 0,5 = 3 ; dérivation (module 0,5 < 0,6 retiré) 5,0 ; perte de chaîne basse (6 - 5)/6 = 16,667, haute (6 - 3)/6 = 50 ; excédents (5,5 - 5)/5,5 = 9,091 et (5,5 - 3)/5,5 = 45,455 : tous concordent.
- Seuil modifié puis rejoué à 0,4 (`res_s2.json`, simulation 640) : le module 0,5 n'est plus sous le seuil : `modules_ombres` [], `modules_derives` [], basse perte 8,333 (linéaire), haute 50, `ecart_bornes_pct` 45,455 ; `seuil_acces_derivation.valeur` 0,4 dans l'entrée.
- UN seul pan (zone 2 retirée, seuil 0,6, `res_s4.json`, simulation 648) : l'entrée garde ses clés d'avant (`pan` « Zone 1 », `bornes` chiffrées, `ecart_bornes_pct` 36,364), pas de `pans` ni de `bornes_motif`.
- Sans seuil (`res_s5.json`, simulation 651, après restauration) : `entree` null, motif « Aucun seuil d'accès solaire de dérivation n'est saisi... » (déjà vu en R31).
- Non rejoué ici (tests nommés dans la tâche, pas un geste en direct) : les deux mutants (`_etape_sommee` recopie le premier pan ; `perte_chaine_pct` rapportée à `lineaire`) et l'exemple `exemple_ombrage_chaines` du contrat.
- Remarque : avec le seuil à 0,4, la chaîne a des bornes différentes (8,3 % à 50 %) mais `modules_ombres` est vide et `module_le_plus_ombre` null : la chaîne ne nomme alors aucun module. À vérifier sur l'écran 712 pour ce cas (non capturé).

## ACAL712 : PROUVÉE sur l'écran Expert ; PARTIELLE pour la section Verdict de l'étape guidée
- Expert > Électrique > onglet « Verdict électrique » (`?onglet=verdict-electrique`), simulation 636 : UNE carte `acal712-carte-Zone 1-1` : « Chaîne 1 touchée par l'ombre (pan Zone 1) » ; « 1 module sous le seuil de votre société ; le module le plus ombré reçoit 50 % du soleil ; perte de la chaîne entre 16,7 % et 50 % » ; l'hypothèse servie (paysage, texte de `hypothese_orientation`) ; « Parades possibles : mettre ces modules sur une chaîne à part ; poser un optimiseur sur ces modules ; déplacer ou retirer ces modules » (aucun % dans la liste) ; bouton « Modifier une chaîne » : lien `A /calepinage/514?onglet=affectation`, 44 px de haut (`712_a_carte.png`, sortie du script).
- La chaîne du pan Zone 2 (écart 0) ne rend AUCUNE carte (un seul `acal712-carte-*`).
- « Modifier une chaîne » : clic, arrivée sur l'onglet Affectation (`712_a_apres_clic.png`, modules de Zone 1 et Zone 2 listés).
- Étape omise (simulation 651, sans seuil) : 0 élément `acal712-*` (`712_omise_verdict.png`).
- Non vu : en mode Guidé, l'étape « Le raccordement » ne montre aucune section Verdict ni carte (`712_guide_electrique.png`, 0 `acal712-*`, mot « Verdict » absent). La parenthèse de la tâche (« section Verdict de l'étape guidée ») n'est donc pas atteignable par ce chemin : PARTIELLE sur ce point, à arbitrer (soit la section n'existe pas encore en Guidé, soit elle s'ouvre par un autre geste que je n'ai pas trouvé).

## ACAL710 : PROUVÉE avec deux défauts d'affichage
- Fiche complète + `modele_degradation` lineaire + `annees_exploitation` 25 (simulation 642, `res_s3.json`) : `production.duree_de_vie` {horizon 25, source « reglage », garantie 90 / 84,9, motif_omission ""}, `projection` sur 25 lignes.
- Écran Résultats > Production, Expert (`710_positif_ecran.png`, `710_positif_tableau_ouvert.png`) : « Année basse (...9 années sur 10 au-dessus) : 12 145 kWh · Dans 25 ans : 11 476 kWh (garantie fabricant : 85 %) » ; `<details>` « Sur 25 ans » replié au départ, colonnes Année / Production (P50) / Facteur / Garantie ; la garantie n'est imprimée que sur les lignes 10 (90 %) et 25 (85 %) ; 25 lignes `acal710-annee-*`.
- Horizon 20 (simulation 648) : « Dans 20 ans : 5 929 kWh » SANS garantie, « Sur 20 ans » (N jamais écrit en dur ; garantie seulement à 10 ou 25).
- Omission (fiche sans dégradation, simulation 636 : `710_omis_ecran.png`) : la ligne « Année basse » reste, le motif servi (« La fiche du module ne porte pas sa dégradation : le tableau pluriannuel est OMIS... ») remplace « Dans N ans » et le tableau, avec le lien « Voir la fiche du module ». Aucun verdict « garantie tenue » dans aucun état.
- Garantie à 84,9 en fiche, servie 84,9 (API et PDF « 84,9 »), mais l'écran dit « 85 % » : arrondi à l'entier, DÉFAUT D'AFFICHAGE (un chiffre de fiche déformé ; la ligne du PDF 694 écrit 84,9). Écran Résultats, ligne « garantie fabricant » et colonne Garantie, ligne 25. Piste : l'écran formate la garantie avec zéro décimale (`LigneSurLaDuree.jsx`, non lu par moi).
- Le « % » passe seul à la ligne suivante (« ...garantie fabricant : 85 / % », `710_positif_ecran.png`) : pas d'espace insécable. Mineur.
- Le libellé affiché est « Année basse (variabilité météo, modèle de simulation, biais à long terme et incertitude de la fiche, 9 années sur 10 au-dessus) » et non « Année basse (9 fois sur 10 au-dessus) » du texte de la tâche : texte allongé par une tâche voisine ; observation, pas un défaut.
- Niveau expert : en Guidé, l'écran Résultats ne porte aucun `acal710-*` (0 élément) : conforme à « niveau expert pour la ligne ». (`710_guide_resultats.png`.)

## ACAL694 : PROUVÉE avec une observation de lisibilité
- Rapport d'étude PDF (`rapport-etude.pdf/`, 200, application/pdf) de la simulation 642 (`694_s3.pdf`, `694_s3.txt`) : section Production, table « Production année par année » : Année / Production P50 (kWh) / Facteur / Garantie du fabricant (%), 25 lignes, valeurs identiques au résultat servi (ex. année 10 : 12 354,05 ; 0,9495 ; 90,0 ; année 25 : 11 475,8 ; 0,882 ; 84,9), tiret sur les autres lignes ; note « L'année est un rang, pas un millésime. » ; aucun verdict (`694_s3_page13.png`).
- Horizon 20 (`694_s4.pdf`) : 20 lignes, garantie 90,0 à l'année 10 seulement, aucune ligne de garantie à l'année 20.
- Omission (fiche sans dégradation, `694_s5.pdf`, simulation 651) : titre « Production année par année » puis le motif servi à la place de la table (`694_s5_page12.png`).
- Observation : la table de 25 lignes saute de page après l'année 8 et l'en-tête n'est pas répété en haut de la page 13 (`694_s3_page13.png`) : la lecture des lignes 9 à 25 perd les titres de colonnes.
- Observation : le rendu de `rapport-etude.pdf` a pris plusieurs minutes sur cette pile (premier essai : délai de 30 s dépassé ; autres : plus de 3 min, puis réponse 200). Non attribué (pile partagée avec un autre relecteur).
- Non rejoué : les mutants de test (imprimer `facteur` à la place de `p50_kwh`).

## Récapitulatif
| tâche | verdict | pièces | clause manquante |
|---|---|---|---|
| ACAL711 | PROUVÉE | res_s1, res_s2, res_s4, res_s5 | mutants et exemple de contrat : tests nommés |
| ACAL712 | PROUVÉE (Expert) / PARTIELLE (Guidé) | 712_a_carte, 712_a_apres_clic, 712_omise_verdict, 712_guide_electrique | section Verdict de l'étape guidée introuvable |
| ACAL710 | PROUVÉE avec DÉFAUT D'AFFICHAGE | 710_omis_ecran, 710_positif_ecran, 710_positif_tableau_ouvert, 710_n20 (texte) | garantie 84,9 affichée 85 % |
| ACAL694 | PROUVÉE | 694_s3 / s4 / s5 (pdf, txt, pages png) | mutants : tests nommés |

## Fichiers
Scripts : `lib.mjs`, `i0..i3.mjs`, `put1.mjs`, `put2.mjs`, `f1.mjs`, `sim.mjs`, `pdf.mjs`, `v710.mjs`, `v712b.mjs`, `guide.mjs`. Résultats : `res_s1..s5.json`, `sim*.log`. Erreurs console : deux 403 « Failed to load resource » sur chaque écran du calepinage (anon_admin), non attribuées, vues aussi avant mes gestes.
