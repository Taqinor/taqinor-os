# Preuves P41 — Batterie, Résultats (relecteur v2, 2026-12-05)

Pile de revue (front 5251, API 8041), compte anon_admin, 1440 x 900, clair. Scripts et captures : `C:/dev/taqinor-pile-revue/tmp/preuves/P41/`.

## Montage
- Les ids 1997 et 2041 n'existent pas sur la pile (ids 1 à 381). Aucun calepinage simulé de la pile ne porte de batterie (vérifié par `GET resultat/` sur les 37 simulés : bloc batterie nul).
- Lead « Preuve-P41 P41 … » (id 1654). Calepinage 381 « Preuve-P41 A » = duplication (API, montage) du calepinage 355 (6 panneaux, complet) rattachée au lead 1654.
- Société en météo « pluriannuel » (lu dans `resultat/meteo.mode` : `pluriannuel`, années 2014-2023) : aucune écriture aux réglages.
- Simulation 381 lancée (jobs 445 et 446), en file « queued » plusieurs minutes (pile partagée).

(Sections par tâche ci-dessous, ajoutées au fur et à mesure.)

## Etat d'avancement (écrit au fur et à mesure)
- Calepinage 381 : batterie du stock (produit 1073, lu au stock, aucune écriture au catalogue) déclarée par API (montage) avec stratégie « autoconso » et fenêtres charge [10-13] / décharge [18-21] pour le cas ACAL1911.
- File de simulation de la pile : les jobs 440 à 446 sont restés « queued » / « running » pendant plus de 30 minutes (un job de la pile a déjà échoué sur « La simulation a dépassé le temps alloué »). Aucune simulation de mon montage n'a abouti à ce moment ; tout ce qui exige un résultat simulé (tuile batterie, heures sans import, « Réserve déduite », courbe d'état de charge, « ? » des tuiles) dépend d'elle.

### ACAL970 (partiel, avant simulation)
- Clause 2 (Batterie : plus de liste grise ni de case native), calepinage 381, onglet Batterie, mode Expert, 1440 x 900, thème clair : capture `C:/dev/taqinor-pile-revue/tmp/preuves/P41/a970_batterie_declaration.png` (script `a970.mjs`, sorties `a970` en console). Lue : Stratégie et Couplage sont des listes à fond blanc bordées comme les champs « Nombre de packs » / « Seuil d'effacement » ; la case « Le site est hors réseau » est une case stylée (carré arrondi) avec libellé, pas la case native.
- Clause 1 (« Par pan » : colonnes séparées et « — » avant simulation) : sur le calepinage 381 non simulé, l'onglet Production affiche « Production pas encore calculée » + « Lancer la simulation » ; le libellé « Par pan » n'est pas dans le DOM (compte 0, `b970.json`), capture `b970_parpan_avant_simulation.png`. Le tableau « Par pan » n'est donc pas atteignable avant simulation sur cet écran : clause non vue.

## Etat final (relecture)
La simulation de 381 a abouti (jobs 445 et 446 « done »). Une seule configuration simulée (autoconso, Dyness 10 kWh, météo pluriannuelle, fenêtres 10-13 / 18-21). Chaque changement de stratégie exige « Enregistrer et relancer » puis une simulation dans une file partagée qui a mis des dizaines de minutes : les cas Secours, Décalage, appareils, durée, courbe de mars n'ont pas été rejoués faute de budget d'étapes et de file.

### ACAL1911 (stratégie autoconso + fenêtres saisies)
- Tuile et heures (Stratégie retenue « Autoconsommation », capacité utile 9 kWh, énergie stockée/restituée, taux d'autonomie 94,7 %, heures sans import réseau 7992 h) : `c1_heures.png` — lu, PROUVEE pour ce cas.
- Avertissement fenêtres ignorées : `c1_avert.png` — lu : « Les fenêtres de charge et de décharge saisies pilotent la stratégie de décalage, pas « autoconso » : elles sont ignorées, la batterie est simulée sans elles. » Présent sous la ligne du groupe. PROUVEE (formulation différente de celle citée dans la mission, sens identique).
- Remarque : sous la tuile, le verdict affiche « Pas de verdict : Verdict non rendu : réglage société non saisi (batterie_seuil_nuits_pct, batterie_seuil_jours_pleine_pct) » avec noms de clés techniques visibles de l'utilisateur (voir Autres observations).
- Cas Secours/backup : NON-JOUEE (simulation à relancer, file partagée).

### ACAL970
- Clause 2 (Batterie sans liste grise ni case native) : `a970_batterie_declaration.png` — PROUVEE.
- Clause 1 (« Par pan » colonnes séparées, « — ») : avant simulation, non atteignable (`b970_parpan_avant_simulation.png`) ; après simulation, le script `b970` a trouvé, dans la Résultats/Production, un tableau Pan | Mod. | kWc | Az. | Pente | m² | Occ. avec « — » pour Az. et Pente (cellules « title » absent sur « — ») : lu dans `b970.out` seulement, sans capture lisible => NON-JOUEE (DOM sans capture).

### ACAL875 (« ? » explicatifs)
- Un « ? » sur chaque tuile : `c1_heures.png` — vu. Contenu des bulles : voir `d1_capacite.png` / `d1_heures_aide.png` si présents (section ci-dessous). Sans capture lisible du contenu => NON-JOUEE pour le texte.

### ACAL1604, ACAL788, ACAL447, ACAL792
- NON-JOUEE : exigent d'autres simulations (Secours, appareils/durée, Décalage 80 % avec refus de chevauchement, courbe d'état de charge de mars). Seul constat : le sélecteur « Mars » et le texte « La série calculée porte 87648 points au pas de 60 min, au-delà de la borne de 8784 points (366 jours) que le résultat persiste… publiée agrégée au jour » sont affichés dans `c1_avert.png` (indice pour ACAL447, courbe elle-même non vue). Heures sans import 7992 h sur 8784 h annuelles (météo pluriannuelle) vues, cohérence avec la clause 1604 non établie.

## Tableau final
| Tâche | Verdict |
|---|---|
| ACAL1911 | PROUVEE (cas autoconso) ; Secours NON-JOUEE |
| ACAL1604 | NON-JOUEE |
| ACAL970 | clause 2 PROUVEE ; clause 1 NON-JOUEE |
| ACAL875 | NON-JOUEE (présence des « ? » vue, texte non lu) |
| ACAL788 | NON-JOUEE |
| ACAL447 | NON-JOUEE (indices seulement) |
| ACAL792 | NON-JOUEE |

## Autres observations
- Verdict non rendu affiche des clés techniques brutes (batterie_seuil_nuits_pct, batterie_seuil_jours_pleine_pct) à l'utilisateur (`c1_heures.png`). Réglage société non saisi sur la pile : non modifié.
- Le tableau de groupe affiche « Capacité utile » et « Stratégie » collés (« 9 kWhAutoconsommation ») : `c1_avert.png`.
- Sur ce calepinage « Électrique 3 à régler », bandeau « Site non localisé » visible.
- Erreurs 403 en console relevées pendant les parcours (voir `c1.json`).
- Pile lente : jobs de simulation en file > 30 min.

## Objets créés
Lead 1654, calepinage 381 (copie de 355), jobs 445 et 446 (simulations). Aucune écriture au catalogue ni aux réglages société, aucun devis.

## Note finale
La capture `d1_capacite.png` (tentative d ouvrir la bulle « ? ») montre le panneau Toit et non la bulle : inexploitable, ACAL875 reste NON-JOUEE pour le texte des bulles. Les captures d1_heures_aide et d1_soc, si elles existent, n ont pas ete relues et ne sont pas citees comme preuve.

## Reprise (captures lisibles, calepinage 381 simulé, Chromium 1440 x 900, clair)
- ACAL970 clause 1 (« Par pan », colonnes séparées) : `e1_parpan.png` (script e1.mjs, onglet Production, Expert). Lu : tableau « Par pan » à droite de « Production mensuelle », colonnes Pan | Modules | kWc | P50 | P75 | P90 | PR | kWh/kWc, ligne « Zone 1 · 6 · 4,29 · 7 580 kWh · 7 349 kWh · 7 140 kWh · 78,6 % · 1 767,0 kWh/kWc ». Colonnes bien séparées : PROUVEE pour la séparation. Observation : « Zone 1 » et chaque valeur « 7 580 kWh » passent sur deux lignes (colonnes étroites) ; la partie « — » (valeur absente) n'est pas visible ici car aucune valeur absente sur ce calepinage : non vue.
- ACAL875 (« ? » ouverts) : `f1_capacite_utile.png` — bulle lue : « La batterie peut rendre 9,22 kWh par cycle : c'est la part réellement utilisable, pas la capacité écrite sur l'étiquette. Pour couvrir plus de soirées, ajoutez un module de batterie. Voir le lexique complet ». `f1_heures_sans_import.png` — bulle lue : « Pendant 7 992,3 heures de l'année, le foyer ne prend rien au réseau : le soleil ou la batterie couvrent tout. Les heures qui restent sont surtout la nuit et l'hiver. » PROUVEE pour ces deux tuiles (les 12 tuiles portent un « ? », `c1_heures.png`). Le « ? » de « jours d'autonomie » : champ de déclaration, pas de tuile, non vu. Observation : la tuile affiche « 9 kWh » alors que la bulle dit 9,22 kWh (arrondi).
- d1_capacite.png et d1_* : tentative ratée (panneau Toit), ne servent pas de preuve.
