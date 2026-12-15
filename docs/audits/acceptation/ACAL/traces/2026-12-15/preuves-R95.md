# Preuves R95 — rejeu M3 / M5 (pile lot 24, lecture seule, compte anon_admin)
Captures : dossier R95/. Objets par numéro interne. Rien enregistré (601 : modifie_le et layout_hash inchangés après les visites).

## Questions ouvertes
(a) 601 : GET resultat = taux_couverture 0,5347 (= autonomie ; 2415/4517 kWh), taux_source "autre_installation" -> écran Résultats « De la consommation 53 % » (g601_resultats.png). L'étape Panneaux (capture prise pendant « Calcul en cours ») affichait « ≈ 55 % » = design-context chiffrage.couverture_pct 55,3 % (source conception, 11,36 kWc). 601 n'a pas de devis. 53 % = simulation de la pose ; 55 % = conception du lead. Le « Pourquoi ce chiffre ? » dit que la conception du lead décrit une autre installation (8 panneaux, 5,68 kWc) alors que le chiffrage dit 11,36 kWc : incohérent. Après chargement de la simulation, le texte de la carte Panneaux (g601_panneaux_long.png) ne montre plus « ≈ 55 % » à la lecture DOM (à vérifier sur la capture).
(b) 601 : en-tête, carte, resultat.pose.total_modules, zone geometry.count = 16 ; Expert > Toit : tableau de zone, « Total du site », « TOTAL — TOUTES LES ZONES » = 27 × 710 W, 19,17 kWc, avec 17 971 kWh/an (production de 16). 27 = proposition pleine densité de la zone, pas la pose (e601_total.png, e601_propo.png). DEFAUT : chiffres mêlés dans un même Total.

## M3
- 1629 : texte avant le bouton Optimiser (météo à un an) VU (e601_optimiser_meteo.png). Message de délai/refus NON JOUE (lancer = écriture). Constat : une erreur « TimeoutError » reste visible sur la comparaison NASA POWER (e601_production.png).
- 1631 : VU. 601 tuile 53 % + barres de consommation ; 561 tuile « — » + motif (g561_resultats.png). Le graphe de 601 est coupé par la barre du bas à 1440x900 (g601_resultats.png).
- 1634 : moitié « sans dégradation » VUE, formulation différente de la clause (601 : « tableau pluriannuel OMIS… »; 677 : « années suivantes non projetées »), deux libellés pour un même cas. « Avec dégradation » NON JOUE : aucun des 113 calepinages simulés n'a d'horizon.
- 1638 : 677 (devis lié) : « Écart au devis non calculé : ce devis imprime une production recalculée… » et non « Le devis annonce N kWh ». 601 sans devis : aucune ligne. Cas « annonce » non atteignable.
- 1646 : NON JOUE, aucune charge ignorée sur la pile (488 : charge comptée, e488_production.png).
- 1650 : NON JOUE (exige des réglages météo vides = écriture). Constat : 601 rail « Résultats 1 à régler » vs 6 lignes « Ce qui manque encore ».
- 1652 : étape mppt « Plage de tension de l'onduleur 0,0 % » VU (g601_26etapes.png). Coefficient de température unique : NON JOUE (thermique calculé).
- 1657 : VU 601 : « Année basse (variabilité météo, modèle de simulation, biais à long terme et incertitude de la fiche…) » ; les 4 composantes sont servies. Cas « météo seule » non atteint.

## M5
- 1914 : carte Panneaux de 601/677 lue après simulation (g601_panneaux_long.png, g677_panneaux_long.png) : « Production la première année 17 971 kWh » / « 8 856 kWh » cités. VU.
- 1932 : NON JOUE, aucun calepinage hors réseau.
- 1933 : 482 tuile « Écart avec PVGIS − 1,5 % : même site, mêmes panneaux, sans la perte par faible éclairement, que PVGIS compte » (g482_resultats.png). Aucune mention « à pertes système égales » ; l'étape omise (irradiance) est nommée. Cas « chaleur » non atteint.
- 1934 : NON JOUE (chaleur toujours calculée).
- 1939 : NON JOUE, aucun cas « N pertes — Voir les étapes » trouvé ; « Voir les 26 étapes » (carte cascade 601) est un autre lien.
- 1940 : 646 (0 onduleur) : Résultats = « Calcul à refaire / simulation périmée » ; la ligne « aucun onduleur désigné » n'apparaît pas (g646_resultats.png, e646_production.png). NON CONFIRME ; la simulation de 646 est périmée, relancer écrirait.
- 1959 : NON JOUE (backend).
