# Preuves R30 — gestes manquants des tâches refusées par les vérifications lot19-a à d

Relecteur neuf, pile de revue (front 5251, API 8041), compte anon_admin. Décision D-ACAL-182 : catalogue modifiable, valeurs sauvegardées puis remises. Aucun réglage société écrit, aucune simulation lancée, aucun devis envoyé, aucun fichier produit modifié, rien committé. Preuves : `C:/dev/taqinor-pile-revue/tmp/preuves/R30/` (chemins relatifs à ce dossier). Travail sur des copies créées (lead 1773, calepinage 499 ; lead 1774 ; copie 500).

| id | verdict | clauses | preuves |
|---|---|---|---|
| ACAL831 | PROUVÉE | Sur calepinage verrouillé (devis accepté), le POST pompage répond 200 avec `enregistre=false` et un `motif_non_enregistre` ; `pompage_dernier` inchangé (hash identique avant/après). Défaut de texte : le motif arrive en lettres espacées (voir observations). | a831.out, a831_brut.out |
| ACAL902 | PROUVÉE | Lexique : entrées Voc, Vmp, Isc, DC/AC rendues avec leur définition lisible. | a902.out, 902_Voc/Vmp/Isc/DCAC.png |
| ACAL901 | PROUVÉE | Fiche modifiée (Vmax onduleur 100 V) : verdict passe de « Compatible » à « Incompatible » avec cause chiffrée (Voc froid 51,9 V, Isc cumulé 74,4 A > 22,0 A) ; valeurs remises, verdict final « Compatible ». | a901a.out, a901d.out, catalogue_avant_901.json |
| ACAL687 | PROUVÉE | Verdict électrique : « À compléter : 3 points » ; après saisie de la phase, le verdict relu après rechargement change (texte comparé). 687_02 et 687_04 sont identiques (haut d'onglet seulement) : la preuve est la différence de texte, pas la capture. | a687c.out, a687d.out, a687d_full.out, 687_00 à 687_05 |
| ACAL527 | PARTIELLE | Bandeau « 3 écarts avec la visite » et tableau Pente 22°/15°, Longueur 12.4/10 m, Largeur 8.6/6 m, Orientation sud/180° rendus. Clause restante non jouée (voir a527.out). | a527.out, 527_01_bandeau.png, 527_02_tableau.png |
| ACAL697 | PARTIELLE | Bouton Remettre cliqué deux fois : la ligne reste « v1 — à jour », aucun message visible, pas de « déjà remise » (clause manquante, voir observations). | a697c/d/e.out, 697_00 à 697_05 |
| ACAL710 | PARTIELLE | Fiches 256 et 271 : champs dégradation/garantie posés puis remis à null (relu). Onglet Production affiche « simulation périmée » : l'effet sur un résultat frais demande une simulation, non jouée : simulation. | a710a/b/c.out, catalogue_avant_256/271.json, 710_01_production_avec_fiche.png |
| ACAL694 | PARTIELLE | Même geste que 710 côté fiche ; résultat frais non jouée : simulation. | a710*.out |
| ACAL667 | PARTIELLE | Recette de commissioning lue (1 exemplaire), valeurs attendues, voc_v fiche 48.50 posé puis remis ; la recette créée est supprimée (204, puis 404). Clause du chantier complet non jouée. | a667a à e.out, catalogue_avant_667.json |
| ACAL834 | PARTIELLE | API : pompe 7.5 kW + variateur retenus ; 21 modules en série → `hors_fenetre`, Voc froid 1067 V > 780 V, fenêtre 1 à 15. La section Pompage du PDF rapport d'étude n'a pas été comparée. | a834a.out, a834b.out, 834_post_serie21.json |
| ACAL811 | PARTIELLE | API : même verdict `hors_fenetre`, longueur max 15. Écran : onglet Panneaux > Pompage, 21 saisi, « Calculer » → « Voc à froid —, fenêtre du variateur inconnue, aucun variateur retenu » car le formulaire (besoin, HMT…) n'était pas renseigné ; la ligne rouge n'a pas été vue à l'écran. | a811b.out, a811c.out, a811e.out, 811_01_hors_fenetre.png |
| ACAL711 | NON JOUÉE | non jouée : simulation | — |
| ACAL712 | NON JOUÉE | non jouée : simulation | — |
| ACAL597 | NON JOUÉE | Exige devis complet, acceptation et nouveau chantier ; chantiers existants listés seulement. | a597a.out |
| ACAL595 | NON JOUÉE | Reste à faire : réécriture d'une ligne de trace R14, pas un geste. | — |

## Autres observations
- Défaut (831) : `motif_non_enregistre` du POST pompage sur calepinage verrouillé est renvoyé en lettres espacées (« D e v i s   a c c e p t é … »), illisible si affiché. Preuve : a831.out, a831_brut.out.
- Défaut (697) : Remettre sans retour visible ni message « déjà remise » ; le second clic ne change rien à l'écran (a697e.out, 697_04, 697_05).
- Mineur (902) : bruit de sous-chaînes dans la recherche du lexique.
- 811 : sans variateur retenu, l'écran dit « fenêtre du variateur inconnue » ; il faut une pompe chiffrée avec courbe pour obtenir le verdict (comportement attendu, à vérifier côté libellé).

## Objets créés
Lead 1773 et 1774, calepinage 499 et copie 500, une recette de commissioning (supprimée, 204).

## Réglages écrits puis remis
- Fiches 256 et 271 : dégradation/garantie null avant, remis null (relu).
- Fiches 256, 262, 270, 271 : `ond_v_max_abs` / `voc_v` modifiés puis remis (256 voc 48.30, 270 vmax 600.0, 271 voc 48.73 ; relu).
- Fiche 667 : `voc_v` 48.50 remis.
- Produit 1113 (pompe OSP 30/8) : `prix_vente` 0.00 avant, posé à une valeur d'essai, remis à 0.00 (relu « 0.00 », a811e.out).
