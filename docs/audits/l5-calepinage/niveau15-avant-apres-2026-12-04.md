# Niveau 15 : liste avant / après sur la copie anonymisée (04/12/2026)

Produite sur la pile privée de revue (copie anonymisée, code 21439813e de `dev-lot11`, qui contient ACAL921). Rien n'a été écrit en base : le niveau courant reste 14 (décision « no-go pour l'instant »).

## En 8 lignes

1. 22 devis comparés : 19 brouillons jamais envoyés (8 résidentiels, 6 commerce / industrie, 5 pompage) et 3 devis envoyés comme témoins.
2. Si l'on bascule aujourd'hui sans rien refaire, **aucun chiffre ne bouge** : sur la copie, toutes les simulations de toit sont périmées ou absentes, et le devis garde donc la moyenne de la ville.
3. Une fois le toit re-simulé, **7 brouillons résidentiels sur 8 changent** de production : 5 montent (de +1,8 % à +18,3 %) et 2 baissent (−32 % et −79,5 %). Le 8ᵉ reste sur la ville, parce que son toit a été modifié depuis le devis.
4. Parmi ces 7 devis, l'écart médian est de +12,2 %. Sur les 19 brouillons, la médiane est de 0 %.
5. Les deux baisses sont suspectes, à faire vérifier avant tout « go » : le devis 620 tombe à 322 kWh par kWc (4 panneaux, tous posés à plat), le devis 681 à 1 070 kWh par kWc.
6. Les économies suivent la production à des degrés divers : de +0,1 % à +18,3 %, et −80,9 % pour le 620. Le prix total, le nombre de panneaux et la puissance ne changent sur aucun devis.
7. Commerce / industrie et pompage : 0 changement, car aucun de ces brouillons n'a de toit dessiné sur la copie. Le kit de fixation déjà écrit et la ligne « Économies estimées » du format une page ne changent nulle part. Les 3 témoins envoyés sortent identiques.
8. Rien n'est « non calculé » : les 22 calculs ont abouti, avec un temps de 32 s à 8 min 16 s par devis.

## Tableau par devis

Lecture :
- « avant » = devis recalculé au niveau 14 ; « après » = recalculé au niveau 15, toit re-simulé quand un calepinage est lié.
- « après tel quel » = niveau 15 sans re-simulation : la simulation stockée sur la copie.
- Prix et économies : change oui / non et écart en % seulement (économies : scénario sans / avec batterie).
- Kit : quantités des lignes écrites au devis ; « à plat » = modules posés à plat dans le calepinage.

| Devis | Marché | Statut | Toit dessiné | Production kWh/an avant → après | kWh/kWc | Écart prod. | Après tel quel | Panneaux | kWc | Kit (lignes, inchangées) | « Économies estimées » une page | Eau m³/j | Prix change | Économies change | Base après |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 650 | résidentiel | brouillon | oui | 17 447 → 17 769 | 1 536 → 1 564 | +1,8 % | 0 % (simulation périmée) | 16 → 16 | 11,36 → 11,36 | 16 structures, 32 socles ; 0 à plat | absente → absente | s.o. | non | oui +1,8 % / +1,4 % | pose simulée |
| 620 | résidentiel | brouillon | oui | 4 465 → 915 | 1 572 → 322 | **−79,5 %** | 0 % (périmée) | 4 → 4 | 2,84 → 2,84 | 4 structures, 8 socles ; 4 à plat | absente → absente | s.o. | non | oui −80,9 % / −80,9 % | pose simulée |
| 621 | résidentiel | brouillon | oui | 5 581 → 5 581 | 1 572 → 1 572 | 0 % | 0 % | 5 → 5 | 3,55 → 3,55 | 5 structures, 10 socles ; 8 à plat au calepinage | absente → absente | s.o. | non | non | ville : « Conception modifiée depuis le devis : resynchronisez le devis. » |
| 625 | résidentiel | brouillon | oui | 37 336 → 44 183 | 1 536 → 1 817 | +18,3 % | 0 % (périmée) | 34 → 34 | 24,31 → 24,31 | 34 structures, 68 socles ; 0 à plat | absente → absente | s.o. | non | oui +18,3 % / +18,3 % | pose simulée |
| 646 | résidentiel | brouillon | oui | 39 333 → 44 123 | 1 572 → 1 764 | +12,2 % | 0 % (aucune simulation) | 35 → 35 | 25,02 → 25,02 | 35 structures, 70 socles ; 0 à plat | absente → absente | s.o. | non | oui +0,1 % / +0,1 % | pose simulée |
| 652 | résidentiel | brouillon | oui | 38 216 → 42 890 | 1 572 → 1 764 | +12,2 % | 0 % (périmée) | 34 → 34 | 24,31 → 24,31 | 34 structures, 68 socles ; 0 à plat | absente → absente | s.o. | non | oui +0,1 % / +0,1 % | pose simulée |
| 674 | résidentiel | brouillon | oui | 6 744 → 7 581 | 1 572 → 1 767 | +12,4 % | 0 % (périmée) | 6 → 6 | 4,29 → 4,29 | 6 structures, 12 socles ; 0 à plat | absente → absente | s.o. | non | oui +1,0 % / +1,0 % | pose simulée |
| 681 | résidentiel | brouillon | oui | 22 480 → 15 295 | 1 572 → 1 070 | **−32,0 %** | 0 % (périmée) | 20 → 20 | 14,3 → 14,3 | 20 structures, 40 socles ; 0 à plat | absente → absente | s.o. | non | oui −1,6 % / −1,6 % | pose simulée |
| 637 | commerce | brouillon | non | 96 481 → 96 481 | 1 516 → 1 516 | 0 % | 0 % | 89 → 89 | 63,63 → 63,63 | 125 structures, 248 socles | présente → présente | s.o. | non | non | ville (aucune simulation) |
| 587 | commerce | brouillon | non | 54 905 → 54 905 | 1 536 → 1 536 | 0 % | 0 % | 50 → 50 | 35,75 → 35,75 | 87 structures, 170 socles | présente → présente | s.o. | non | non | ville |
| 539 | commerce | brouillon | non | 54 905 → 54 905 | 1 536 → 1 536 | 0 % | 0 % | 50 → 50 | 35,75 → 35,75 | 51 structures | présente → présente | s.o. | non | non | ville |
| 636 | industrie | brouillon | non | 199 855 → 199 855 | 1 536 → 1 536 | 0 % | 0 % | 182 → 182 | 130,13 → 130,13 | 183 structures, 364 socles | présente → présente | s.o. | non | non | ville |
| 578 | industrie | brouillon | non | 52 709 → 52 709 | 1 536 → 1 536 | 0 % | 0 % | 48 → 48 | 34,32 → 34,32 | 85 structures, 166 socles | présente → présente | s.o. | non | non | ville |
| 605 | industrie | brouillon | non | 546 857 → 546 857 | 1 536 → 1 536 | 0 % | 0 % | 498 → 498 | 356,07 → 356,07 | 871 structures, 1 738 socles | présente → présente | s.o. | non | non | ville |
| 632 | pompage | brouillon | non | 30 747 → 30 747 | 1 536 → 1 536 | 0 % | 0 % | 28 → 28 | 20,02 → 20,02 | 28 structures, 56 socles | absente → absente | 93,1 → 93,1 | non | non | ville (marché non résidentiel) |
| 631 | pompage | brouillon | non | 2 196 → 2 196 | 1 536 → 1 536 | 0 % | 0 % | 2 → 2 | 1,43 → 1,43 | 2 structures, 4 socles | absente → absente | non renseignée | non | non | ville |
| 579 | pompage | brouillon | non | 6 566 → 6 566 | 1 541 → 1 541 | 0 % | 0 % | 6 → 6 | 4,26 → 4,26 | 6 structures, 12 socles | absente → absente | non renseignée | non | non | ville |
| 630 | pompage | brouillon | non | 12 087 → 12 087 | 1 536 → 1 536 | 0 % | 0 % | 11 → 11 | 7,87 → 7,87 | 11 structures, 22 socles | absente → absente | non renseignée | non | non | ville |
| 171 | pompage | brouillon | non | 11 995 → 11 995 | 1 536 → 1 536 | 0 % | 0 % | 11 → 11 | 7,81 → 7,81 | 11 structures, 22 socles | absente → absente | non renseignée | non | non | ville |
| 640 | résidentiel | **envoyé (témoin)** | oui | 45 738 → 45 738 | 1 599 → 1 599 | 0 % | — | 40 → 40 | 28,6 → 28,6 | 40 structures, 80 socles | absente → absente | s.o. | non | non | niveau 14 gardé |
| 591 | commerce | **envoyé (témoin)** | non | 23 068 → 23 068 | 1 536 → 1 536 | 0 % | — | 21 → 21 | 15,02 → 15,02 | 37 structures, 70 socles | présente → présente | s.o. | non | non | niveau 14 gardé |
| 535 | pompage | **envoyé (témoin)** | non | 9 084 → 9 084 | 1 599 → 1 599 | 0 % | — | 8 → 8 | 5,68 → 5,68 | 8 structures, 16 socles | absente → absente | non renseignée | non | non | niveau 12 gardé |

Témoins : pour chacun, le rendu stocké est identique au rendu recalculé, et son niveau en base est inchangé après le passage (14, 14 et 12).

## Points à lire avant un « go »

- **Deux baisses invraisemblables.** Le 620 donne 322 kWh/kWc, alors que ses 4 panneaux sont posés à plat au calepinage. Le 681 donne 1 070 kWh/kWc. Un toit marocain normal est autour de 1 500 à 1 800 kWh/kWc. À l'opposé, le 625 monte à 1 817 kWh/kWc. Ces trois chiffres iraient au client tels quels : la cause n'est pas établie ici (orientation lue, ombrage ou pose), elle est **à vérifier**.
- **Production et économies se découplent.** Sur les 646 et 652, la production monte de +12,2 % mais les économies seulement de +0,1 %. Le client verrait donc plus de kWh pour la même économie. Ce n'est pas expliqué ici, et c'est à vérifier.
- **L'outil prévu (ACAL1000) mélange deux effets.** Sa fonction `ecarts_du_devis(devis, 15)` compare le rendu STOCKÉ au rendu recalculé. Sur la copie, elle annonce −1,7 % de production sur 620, 621, 646 et 652, et −4,2 % d'eau sur le 632 (97,2 → 93,1 m³/j). Or ces écarts existent déjà au niveau 14 : ce sont des études stockées anciennes, recalculées par le code d'aujourd'hui, pas un effet du niveau 15.
- **L'outil ne voit pas l'essentiel.** Il ne re-simule pas le toit, donc il ne voit pas les écarts de la ligne 3 du résumé (de −79,5 % à +18,3 %). Il ne recalcule pas non plus l'étude commerce / industrie (`etude_ci`).
- **Kit de fixation.** Les lignes déjà écrites ne bougent pas à la bascule. Le passage « posé à plat → kit seul » ne jouerait qu'à la recomposition des lignes : le 620 a 4 panneaux à plat sur 4, et le 621 a 8 modules à plat dans un calepinage modifié depuis le devis. Effet en quantités **non mesuré** (aucune recomposition faite).
- **Ce que la copie ne permet pas de mesurer.** Aucun brouillon commerce / industrie ou pompage n'a de toit dessiné : pour ces marchés, l'effet du niveau 15 n'est pas mesuré, et le 0 % du tableau ne le prouve pas. La règle 8 (lead sans toit, plan par défaut) n'a pas été mesurée non plus : elle ne joue que sur un devis neuf.
- **La ligne « Économies estimées » du format une page** ne change sur aucun des 22 devis. Elle est absente en résidentiel et en pompage, présente en commerce / industrie, aux deux niveaux.

## Comment cette liste a été produite

- Pile : `l5t` (copie anonymisée du 26/11), code `C:/dev/taqinor-pile-revue/code-21439813e`.
- Script : `C:/dev/taqinor-pile-revue/tmp/lot11/niveau15/comparer.py`, lancé un devis à la fois. Pour chaque devis :
  `docker exec -i -e DEVIS_ID=<id> l5t-django timeout 900 python manage.py shell < comparer.py`
- Pour chaque devis, le script fait trois rendus :
  1. le rendu stocké, par `build_quote_data` (`pdf_mode` `full`, puis `onepage` avec `render_html_for` pour chercher « Économies estimées ») ;
  2. un rendu dans `transaction.atomic()` + `set_rollback(True)` : `rafraichir_etudes_du_devis(force=True)` au niveau du devis (« avant ») ;
  3. la même chose avec le niveau forcé à 15 en mémoire : d'abord tel quel, puis, si un calepinage est lié, après `simuler_calepinage(forcer=True)` dans la même transaction annulée (« après »).
- Il appelle aussi la fonction de l'outil prévu, `regles_calcul_ecarts_dryrun.ecarts_du_devis(devis, 15)`, dans une transaction annulée.
- La commande `manage.py regles_calcul_ecarts_dryrun --niveau 15` n'a pas été lancée telle quelle : elle n'a pas de filtre par devis et parcourt les 609 devis de la copie, ce qui prendrait plusieurs heures sur cette pile.
- Ce qui n'a pas été écrit en base :
  - aucun niveau, aucun devis, aucune étude, aucune simulation de calepinage ;
  - `REGLES_COURANTES` = 14 au début et à la fin ;
  - le compte de devis par `regles_calcul` est identique au début et à la fin : 1:92, 2:24, 3:7, 7:1, 9:8, 10:4, 11:5, 12:32, 14:436 (609 devis, 413 brouillons) ;
  - les relevés sont dans `base-debut.txt` et `base-fin.txt`, et la comparaison des deux fichiers ne montre aucune différence.
- Seul effet hors base possible : le cache des données météo publiques (PVGIS) pendant les re-simulations.
- Aucune migration, aucun envoi.
- Données brutes (confidentielles, sur la pile seulement) : `C:/dev/taqinor-pile-revue/tmp/lot11/niveau15/r<id>.txt`.
