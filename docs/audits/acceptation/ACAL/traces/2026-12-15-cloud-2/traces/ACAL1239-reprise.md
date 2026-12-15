# ACAL1239 — reprise : calepinage DESSINÉ à l'écran, lead avec facture 900/600, devis brouillon
> Simulation sur faux PVGIS : chiffres sans valeur (seule la cohérence se juge)
- Pile 2, 1440x900. Lead 38 / calepinage 39 (Casablanca) : toit 12x8 créé dans l'atelier, 20°, Jinko 710 W, 18 panneaux 12,78 kWc, enregistré (« Enregistré à 19:14 »). Devis DEV-202612-0004 (id 15, BROUILLON, jamais envoyé). Scripts zzPS-1239a..f ; JSON ACAL1239r_a/_b/_c/_d/_e/_f.
## VU
1. Avant devis (après 40 s + rechargement) : bandeau « Année 1 : —. Dans la durée : non estimée dans l'atelier. » ; onglet Économie « Aucun devis lié… ». Aucun chiffre d'économie avant devis (API design-context : 5170 MAD/4465 kWh = « conception du lead 2,84 kWc, standard_ville », autre objet que la pose).
2. « Générer le devis » (bouton d'en-tête) depuis l'étape Électrique : POST generer-devis = 409 confirmation_taille ; RIEN de visible sur cet écran (capture ACAL1239r_gen_6s ouverte, bouton qui redevient « Générer le devis »). La question « La pose compte 18 panneaux (12,78 kWc, 73 900,00 MAD TTC), plus de 2 fois les 4 panneaux de la cible… Confirmez » n'est lue que dans l'étape Résultats (capture ACAL1239r_confirmation.png). « Confirmer et générer » -> 201, devis 15 brouillon.
3. Après devis, rechargé (+60 s, 2 passages) : bandeau « Année 1 ~7 983 kWh/an (simulation) » (capture ACAL1239r_t1_chiffre_bandeau.png) ; onglet Économie (issue du devis) : Économie année 1 = 5 475 MAD, Production année 1 = 7 982 kWh, investissement 73 900 MAD (ACAL1239r_economie_tableau.png). PDF devis 15 (3 p., pages ouvertes p.1) : 7 982 kWh/an, 5 475 MAD/an, 73 900,00 MAD ; « économie ≈ 5 475 MAD/an » (pdftotext l.63, 186).
4. Égalité : Économie = PDF = 5 475 MAD / 7 982 kWh (égaux). Atelier bandeau 7 983 vs devis/PDF 7 982 : 1 kWh d'écart (P50 simulation vs moteur de devis). L'écart 5 226/4 902 vs 5 535/9 091 du premier joueur ne se reproduit PAS ici (aucune valeur de ce type vue).
5. Atelier Résultats : « Économies estimées » = « — » + « Le chiffre du devis est dans l'onglet Économie » ; ligne « Conception du lead (2,84 kWc) : 4 465 kWh/an — production standard de la ville » restée affichée à côté de 7 983 (étiquetée, mais deux chiffres de production côte à côte).
## Écarts
- Pas d'écart chiffré atelier/Économie/PDF (sauf 1 kWh).
- Défaut de retour : en-tête « Générer le devis » depuis une étape autre que Résultats = silence total après le 409 (voir 2).
- Mise en page : onglet Économie, colonnes Valeur et Source collées (« 5 475 MADdevis DEV-… », « sansdevis… »), capture ACAL1239r_economie_tableau.png.
