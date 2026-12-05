# Preuves R4 (calepinage L5, lot 11) - relecteur R4

Pile : front 5251, API 8041, compte anon_admin, Chromium 1440x900 clair, mode Expert. Scripts, sorties `.out`/`.json` et captures :
`C:/dev/taqinor-pile-revue/tmp/preuves/R4/` (rien dans le depot). Objets : lead 1676 + calepinage 403 (toit plat 12,4 x 8,6 m, 1 pan) ; lead 1679 + calepinage 406 (toit plat 20 x 12 m, 1 pan). Aucune simulation lancee a la main.

| id | verdict | clauses vues (texte lu) | capture / script | reproduction |
|---|---|---|---|---|
| ACAL546 | PROUVEE | (1) Bloc replie « Comparer les poses » (clic) : colonnes Configuration, Panneaux, kWc, kWh/an, % du besoin ; 118 lignes ; ligne « Recommande » en tete ; puces « Objectif du classement » au-dessus. Tri : en-tete « kWh/an » bascule fleche bas puis haut, lignes dans l'ordre (6 589, 6 585, 6 553... puis 5 709, 5 745, 5 769 en croissant, ligne recommandee epinglee). Clic sur la ligne « 15 deg sud-est (165) portrait » : inclinaison 30 -> 15 deg et titre de la pose change. (2) `rp9-compare-wrap data-sans-montant=1`, texte du bloc sans MAD/DH. | a2_546_tri_kwh.png, a2_546_apres_clic.png ; a2.mjs/a2.out/a2.json, a1.out | voir observations (chip orientation) |
| ACAL470 | PROUVEE | (1) 12000 : champ need = 12, note « 12 panneaux donnent 12675 kWh/an » (11 x ~1056 = ~11,6k < 12000 donc 12 est bien le plus petit) ; 999999 : need 30, « Le toit donne au plus 29 093 kWh/an avec 30 panneaux en paysage ». (2) Piege : apres Enregistrer + rechargement, « Production visee » vide, les panneaux (13) persistent. | a2_470_cible_12000.png, a2_470_cible_999999.png, a2_470_reouverture.png ; a2.out | - |

| ACAL585 | PROUVEE | remplissage automatique relu après clic | a4_585_apres_remplir.png | |
| ACAL547 | DEFAUT | 3 cartes au lieu de 4 ; N=24 affiché pour un besoin de 4 panneaux (735 %), un clic pose 28 et non 24 | a3_547_cartes.png | lead 1679, calepinage 406 (facture basse), ouvrir Expert, Comparer les poses |
| ACAL552 | DEFAUT probable | « Paysage : 0 panneaux » alors que la pose Paysage affiche 20 panneaux (cheminée 1,2 m, relevé sur place) | a6_552_apres_clic.png | calepinage 403, placer une cheminée, lire la ligne Paysage |
| ACAL607 | PROUVEE | Site : Zone 1 13 modules 9,3 kWc ; champ au sol 132 modules 93,72 kWc ; total 145 modules 103,02 kWc (somme exacte) | a8_607_site.png | |
| ACAL610 | PROUVEE | Terrain 30x22 m, 710 Wc : 132 modules -> 93,72 kWc = 132 x 710 ; identique après enregistrement et rechargement | a8_610_calcule_30x22.png, a8_610_relu.png | |
| ACAL577 | NON JOUEE | ni la saisie coupuresPavage ni la phrase de règle atteintes à l'écran dans le budget d'appels | | il faut régler rp9-coupure-n/largeur/source sur un pan, enregistrer, lire la règle |
| ACAL579 | NON JOUEE | nombre de triangles 3D non exposé dans le DOM | | il faut un compteur de triangles ou une mesure de capture 3D |

## Autres observations
- Chip Orientation reste « Plein sud ✓ » après clic sur une ligne sud-est.
- Calepinage 406 (facture 350) remplit 72 panneaux pour un besoin de 4.
- Bandeau « Brouillon d'un autre poste » apparu après des scripts antérieurs.
- Champ rp9-cible-kwh vide après rechargement alors que neededPanels persiste.
- 4 réponses 403 en console pendant a8 (ressources non identifiées).

## Objets créés
Leads 1676 et 1679 ; calepinages 403 et 406.
