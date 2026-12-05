# Preuves R26 — 2026-12-05 (pile de revue, compte anon_admin)

Captures, scripts, sorties : `C:/dev/taqinor-pile-revue/tmp/preuves/R26/`. Montage : lead de test 1764 « Preuve-R26 … », calepinage 490 (copie du 488 : un pan, 6 panneaux, 4,29 kWc, obstacle, accès par bande). Aucun devis envoyé. Tests nommés trouvés par Grep, non exécutés par moi. Réglages société et fiche 274 écrits puis remis : `RESTAURATION.out`.

## Durée de chaque simulation (une à la fois, copie 490)

| # | job | conditions | durée (sondage 15 s) | issue | fichiers |
|---|---|---|---|---|---|
| SA | 598 | seuil 0,6, obstacle 3 m, fiche 91,5/84,8/3 sous-chaînes | 157 s | aboutie | SA_resultat.json, SA_lecture.out |
| SB | 600 | seuil 0,95, 2e obstacle de 12 m | 168 s | aboutie | SB_resultat.json |
| SC | 602 | seuil 0,95, optimiseur sur area-2#4 et #5 | 151 s | aboutie | SC_resultat.json, carte_SC.out |
| SD | 604 | seuil 0,95, optimiseur sur les 6 modules | 168 s | aboutie | SD_resultat.json, carte_SD.out |

4 simulations sur 8 permises.

## Verdicts

| id | verdict | preuve |
|---|---|---|
| ACAL693 | PROUVÉE (sur le résultat servi) | Réglages société `annees_exploitation` 25, `modele_degradation` linéaire, fiche 91,5 / 84,8. SA : `production.duree_de_vie` = garantie {91,5 ; 84,8}, `horizon_annees` 25, `source_horizon` « reglage », motif vide ; `production.projection` 25 lignes (année 1 facteur 0,99 ; année 2 0,986 « linéaire — fiche produit » ; année 25 0,894, P50 6707 kWh) ; 1 − 0,01 − 24 × 0,004 = 0,894. Lecture faite sur le résultat servi, PAS sur l'écran Résultats. Plusieurs modèles de garanties différentes : non joué (un seul module) ; test `test_calx178_vieillissement.py::DureeDeVieTest::test_paires_differentes_aucune_retenue`. |
| ACAL722 | PROUVÉE par bande, exemple 9,09 % non joué | SA (seuil 0,6) : diodes calculées « par bande » (sous-chaînes 3, seuil cité), excédent 0 % car toutes les bandes ≥ 0,927 (au-dessus du seuil). SB (seuil 0,95) : `mismatch_ombrage` 5,313 % (modules area-2#4 et #5 dérivés), diodes par bande, bornée, excédent par bande 6,0838 ramené à la borne 5,3135, source « fiche ». Un effet non nul exige un seuil de 0,95 : à 0,6 l'effet est nul sur ce montage. L'exemple 9,09 % (chaînes de 3 modules minimum) n'est pas constructible ici ; test `test_acal_etape_diodes.py::ChaineAffineeParBande::test_exemple_a_trois_bandes_rend_9_09_pour_cent`. |
| ACAL724 | PROUVÉE | SB (sans optimiseur) : excédent 5,313 %. SC (#4 et #5 équipés, drapeau posé à l'écran et relu) : `modules_equipes` [area-2#4, area-2#5], excédent borne basse 0 %, haute 1,393 %, perte de chaîne 4,424–5,755 %, diodes 1,393 %. La carte ACAL712 reste (« Chaîne 1 touchée par l'ombre… perte entre 4,4 % et 5,8 % ») : cohérent avec une chaîne à moitié équipée. SD (6 modules équipés) : les deux bornes à 0 %, perte 4,424 %, carte ACAL712 absente (0 carte dans le DOM). |
| ACAL974 | PROUVÉE | Fiche 274 `noct_c` 45 (temporaire) : proposition « Proposée — à confirmer : 4,18 °C / 72,59 °C (TMY + NOCT de la fiche) », bouton « Utiliser ces températures » remplit 4,18 / 72,59. Saisie 7 / 66, « Enregistrer les saisies », rechargement : champs 7 / 66, liste de propositions vide, 0 bouton « Utiliser » (974_4_apres_rechargement.png). `noct_c` remis à null et relu. |
| ACAL874 | PROUVÉE avec réserve | Raccordement à 3 phases : « Déséquilibre entre phases : 100,00 % » ; son « ? » : « Écart de puissance injectée entre les phases du raccordement : 100 %… » (874r26_raccordement_3.png). Alerte non bloquante « Ratio DC/AC face à la borne du devis ou de la société » : son « ? » cite « 0,86, sous le seuil bas de 1,00 réglé par la société (… 1,35 au plus) » ; servi : ratio_dc_ac 0,858, borne 1,35, seuil bas 1 (servi874.out ; 874r26_verdict_q9.png). Réserves : la valeur servie du déséquilibre n'a pas été relue par l'API (`servi874_desequilibre.out` est vide, à ne pas citer) ; le déséquilibre est calculé entre ONDULEURS (un onduleur monophasé sur réseau triphasé = 100 %), pas entre chaînes : la clause « chaînes déséquilibrées » n'est pas jouée. |

## Observations hors tâches
- Carte « Accès solaire » : « moyenne du pan 98,7 % sur 13 module(s) » pour un pan de 6 panneaux (déjà vu en R25, toujours présent).
- SD : l'étape diodes est omise avec le motif « Aucune chaîne ne porte… des bandes en nombre égal aux sous-chaînes… Champ manquant : bandes d'accès solaire des modules » alors que les bandes existent : motif trompeur à vérifier.
- SC et SD : étape optimiseur omise (« sa fiche ne publie pas son rendement ») : attendu pour cette fiche.
- Deux erreurs console 403 à chaque ouverture ; textes parasites (« Enregistré à 18:00 », « Le devis passe en avec batterie… ») dans la bulle du « ? » ouvert.

## Objets créés et remise en état
- Lead 1764 et calepinage 490 : créés, non supprimables.
- Réglages société : sauvegarde `SAUVEGARDE.json` ; 3 clés ajoutées (envoyées à null pour les retirer, la section se fusionne clé par clé) ; relu : 13 sections identiques, aucune clé en plus.
- Fiche 274 : cinq champs remis à null, seul `date_mise_a_jour` diffère ; fiche 256 inchangée. Aucun montant, aucun nom de client.
