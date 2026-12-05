# Preuves R8 (pile de revue, compte anon_admin, 2026-12-05)

Captures et .out : C:/dev/taqinor-pile-revue/tmp/preuves/R8/

| id | verdict | clauses vues | capture | reproduction / raison |
|---|---|---|---|---|
| ACAL725 | PROUVEE | Drapeau « optimiseur » par module posé en Shift-clic sur 3 modules de l'écran Affectation, enregistré, relu après rechargement (data-optimiseur=true, liseré sur la chaîne). | ACAL725_01..06*.png, ACAL725_a.out, ACAL725_b.out | Réserve : cible de 28x48 px ; « optimiseur » seulement en aria/title. Le « Relancer l'affectation automatique » (efface les drapeaux) n'a pas été rejoué jusqu'au bout. |
| ACAL628 | PROUVEE (comportement) | Contrôle rapide d'une chaîne : formulaire, calcul, bloc « Trop haut » avec borne. | ACAL628_*.png, ACAL628_a.out, ACAL628_b.out | Chiffres différents du plan (catalogue de la pile) ; libellés un peu différents du plan. |
| ACAL974 | NON JOUABLE (clause 1) / clause 2 vue | Clause 2 : rien de proposé sans donnée. Clause 1 : aucune fiche module avec NOCT dans le catalogue de la pile. | ACAL974_01_saisies.png, ACAL974_a.out | Il faudrait une fiche module avec noct_c (écriture catalogue interdite). |
| ACAL723 | PARTIEL | Clause 2 vue à l'écran : drapeau optimiseur sans rendement de fiche, onglet Pertes, ligne « Optimiseurs de puissance » omise, « Champ manquant : rendement de l'optimiseur (%) », aucune valeur supposée. Clause 1 (perte réelle avec fiche) non jouable : aucun produit optimiseur au catalogue. | ACAL723_03_ligne_optimiseur.png, ACAL723_02_Pertes.png, ACAL723_r417.out | Il faut un produit optimiseur avec rendement_pct. |
| ACAL686 | PARTIEL | Clause 2 vue : avec une norme choisie, onglet Schéma unifilaire sans bandeau « sans norme » ; SVG servi sans « Côté alternatif non dessiné ». Clause 1 (calepinage sans norme) non jouable : la norme est un réglage société (nf_c_15_100 choisi), non modifiable. | ACAL686_02_onglet_schema.png, ACAL686_tab.out, ACAL686_svg.out | ACAL686_01 invalide (page Toit), ignorée. |
| ACAL874 | NON JOUABLE (en grande partie) | Les « ? » du Raccordement s'ouvrent ; phrase cite 0 % pour le déséquilibre, « valeur non publiée » ailleurs faute de simulation réussie. Valeurs élévation/marge/injectée non comparées. | ACAL874_*.png, ACAL874_rac*.out | Simulations 502 (PVGIS), 505 et 508 : dépassement 170 s « fenetre_annees » ; ce n'est pas un verdict. |
| ACAL724 | NON JOUABLE | Exemption de chaîne nécessite un calepinage simulé avec ombrage ; la simulation de ma copie échoue deux fois sur délai, et le calepinage 417 n'a pas de matrice d'ombrage (carte « chaîne touchée par l'ombre » absente, normal). | — | Il faudrait une simulation avec ombrage aboutie. |

## Autres observations
- Un bandeau « Brouillon d'un autre poste » apparaît à l'ouverture alors que je n'ai rien modifié (ACAL686_01, ACAL723_03).
- La simulation dépasse 170 s sur la pile (fenetre_annees) : trois échecs sur quatre lancements.

## Objets créés
Leads 1690, 1691, 1692 ; calepinages 417, 418, 419 (copies d'essai). Aucun devis envoyé, aucune écriture catalogue/société.
