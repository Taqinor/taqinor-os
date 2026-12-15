# ACAL1602 reprise — panneaux hors chaîne fabriqués à l'écran
> Simulation sur faux PVGIS : chiffres sans valeur
Pile 3, 1440x900, Guidé, calepinage 16 (13 panneaux, Deye 5 kW, chaînes 7+6). Aucun shell. Scripts zzPU-1602a..e ; JSON ACAL1602r_a/b/c/d/e.json.
## Geste (réussi)
Électrique > « Modifier une chaîne » > panneaux 11, 12, 13 (Maj+clic), champs Chaîne/MPPT/Onduleur laissés VIDES > « Affecter la sélection » > « Enregistrer l'affectation manuelle » -> « Affectation manuelle enregistrée. » Grille : 11-13 « affectation manuelle », gris ; autres teintés chaîne 1 (7) et chaîne 2 (8-10).
Essai B (chaîne = 0) : refusé « Le numéro de chaîne doit être un entier strictement positif. » (ACAL1602r_3_tentB). Avant enregistrement le verdict serveur dit « Bloquant : 1 point du dossier — Vmp à chaud 106,0 V < bas de plage MPPT 150,0 V — chaîne trop courte » (ACAL1602r_2_tentA) bien que l'enregistrement passe.
## VU
- Électrique (ACAL1602r_5_electrique.png, ouverte) : bandeau « Chaînes 7 + 3 panneaux » ; AUCUNE phrase sur les 3 panneaux non raccordés à cette étape ; en-tête reste « 13 panneaux · 9,23 kWc » ; ligne « Rapport de puissance … : 0,92, sous le seuil bas de 1,00 » (inchangée ; 9,23 kWc / 5 kW = 1,85, ni 0,92 ni 1,42 : chiffre incohérent à l'écran, vient de la conception du lead selon le juge).
- Résultats avant relance (ACAL1602r_6_resultats_avant.png) : « Calcul à refaire », et le texte « 3 panneaux posés ne sont raccordés à aucune chaîne. Les raccorder dans l'étape Électrique » (dans les données avant relance).
- Résultats après « Relancer la simulation » (ACAL1602r_7_resultats_apres.png, ouverte) : bandeau jaune « 3 panneaux ne sont raccordés à aucun onduleur : ils ne sont pas comptés dans la production (leur énergie possible est donnée à part, « hors chaîne »). » + « Production comptée sur 10 des 13 panneaux posés (7,10 kWc sur 9,23 kWc). » ; 6 005 kWh, 846 kWh/kWc (6005/7,10 = 846 : cohérent sur les 10).
## Écarts
- E1 (S2) en tête de Résultats : « Production de la conception : 14 510 kWh par an » contredit les 6 005 kWh de la carte juste dessous (avant relance : 7 032).
- E2 (S3) texte client avec clés brutes : « indiquez la batterie (batterie_kwh ou batterie_produit_id) ».
- E3 (S3) les deux phrases n'ont pas le même mot : « aucune chaîne » (avant) / « aucun onduleur » (après) ; et l'étape Électrique ne dit rien des 3 hors chaîne.
- Le réglage « 0,92 » ci-dessus.
