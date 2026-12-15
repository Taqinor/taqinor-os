# Preuves R87 — Résultats, rapport d'étude, schéma (SIMULE)

Pile locale (front 5251, API 8041), compte Directeur, 1440x900. Montants et références masqués avant capture. Captures : `captures-R87/`. Aucun objet créé, aucun fichier produit modifié, aucun devis envoyé.

## ACAL1304 — Écran Résultats plein largeur (calepinages 601 et 5, Guidé) : PARTIEL (PROCHE, pas FIDÈLE)
- Plein largeur sans carte ni panneau droit : vu (`1304_601_guide.png`, maquette `maq_Resultats.png`).
- Tuiles : production la 1re année, part de consommation (+ « Pourquoi ce chiffre ? »), pertes au total. La tuile « Écart avec PVGIS » de la maquette est absente ; la tuile Pertes n'a pas la jauge « Dans la plage habituelle ».
- L'écran dépasse 900 px (`.cal-coque-plein` scrollHeight 1127 pour 661 visibles) : l'axe des mois du graphique est coupé sans défilement ; la maquette tient en un écran.
- Pied : « Année basse (…) : 16 941 kWh » et bouton « Préparer les documents → » présents (`1304_601_guide_bas.png`). Pas de « Dans 25 ans » : motif donné (« La fiche du module ne porte pas sa dégradation »).
- « Ne montre que ces blocs » est faux à l'écran : en bas, « Ce que ce résultat suppose » (carte) ET « Ce qui est supposé » (petit texte non stylé) ET « Détail des pertes et réglages » (`1304_5_guide_bas.png`). Texte à amender confirmé.
- Voisin : sur le calepinage 5, bandeau « Site non localisé… » en tête.

## ACAL1630 — « Ce qui est supposé » : PARTIEL
- Guidé 601 et 5 : bloc rendu sous la production avec « Allée technique de 0,60 m (valeur du moteur : rien n'est réglé) — À renseigner : panneau Allées de l'atelier » (lien).
- Sur le 5 : « Longueur des chaînes à confirmer — Choisissez l'onduleur… » (code `longueur_chaine_dossier`, valeur nulle). Le libellé « Longueur de chaîne de dossier : 16 modules » n'a pas été vu : sur la pile aucun calepinage ne le sert (2029 absent, 404).
- Le champ n'a pas été cliqué. Expert › Production : section « Ce qui est supposé » non vérifiée (à vérifier).

## ACAL1633 — Tableau mensuel Expert (601) : PARTIEL
- Colonnes Mois, Irradiation horizontale, Irradiation du plan, Température, Production, PR toutes servies, mois en lettres (`1633_601_production_mensuelle.png`).
- Cas « colonne non servie : — et motif une fois » NON JOUÉ : aucun calepinage de la pile n'a de colonne non servie (le PR mensuel est servi pour 5, 665, 650, 628, 241, 208, 488 et 677).
- Défaut de mise en page : le tableau est comprimé en demi-largeur à côté de « Par pan » ; les en-têtes « Irradiation du plan » et « Température » se chevauchent et les valeurs passent à la ligne (« 1 042 kWh », « 81,0 % »).

## ACAL1654 — Motifs sans code de tâche (601 Expert) : CONFORME, réserve de mise en page
- Recherche regex `CALX\d+|core\.calepinage\S*|\btexte\b|\(CAL\w+\)` dans les textes de Production, Pertes, Économie et Batterie : 0 occurrence. La source se lit « Page publiée » (`1654_601_reglages_utilises.png`, `1654_601_ou_va_energie.png`).
- Pas de phrase répétée 5 fois constatée. L'onglet Pertes liste des lignes « omise — … » à motif long, sans code.
- Tableau σ (`1654_601_sigma.png`) : colonnes « σ » et « Source » collées (« σSource », « 1,6 %PVGIS »), colonne Composante étroite (4 lignes) et Référence très large, références en anglais très longues. Défaut mineur de lisibilité.

## ACAL1617 — Onglets Expert pleine largeur (601, pas de 241 testé) : PARTIEL
- Production, Pertes, Économie et Batterie s'ouvrent dans une carte pleine largeur (~1222 px, x 155 à 1377). `scrollWidth` = `clientWidth` = 1440. Dans le tableau Par pan, « kWh/kWc » a right = 1360, carte right = 1377 : ne dépasse plus.
- Le tableau « Chaîne de pertes » mesure 4286 px dans un conteneur à défilement interne (`1654_pertes_chaine.png` non regardée, à vérifier).
- Économie 601 : « Aucun devis lié » donc tuiles VAN/TRI/LCOE non jouées. Batterie : « Aucune batterie… bloc omis ».
- Voisin : en Expert la page empile le panneau Toit/Métadonnées avant les onglets ; il faut défiler pour atteindre le contenu.

## Défaut voisin (à confirmer)
- À l'ouverture de l'Expert sur le 601, un toast « La connexion a expiré. Vérifiez votre connexion et réessayez. » apparaît alors que la connexion est bonne (santé 200). Rejoué avec le filtre corrigé : seule écriture réseau `POST reporting/problemes-client/`, aucun HTTP ≥ 400 autre que maptiler 403 (clé factice). Statut du POST non relevé : à vérifier.

## ACAL1744 — Rapport d'étude PDF (GET rapport-etude.pdf, calepinages 208 et 488, 24 pages) : PARTIEL
- Texte extrait du PDF (pas de capture d'écran, montants non reproduits ici). 208 p.15 « Hors réseau » : tableau avec Janvier à Décembre en lettres, « Décembre (mois le plus défavorable) » ; 208 p.14 et 488 p.14 « Consommation et hypothèses » : mois en lettres. Aucun « layout » dans les 24 pages des deux PDF.
- « Origine de la courbe : saisie du calepinage » lu sur 208 et 488. La variante « profil de la facture » n'a pas été vue (aucun des deux n'a ce cas) : NON JOUÉ.
- Voisin : sur 208 p.15 le texte mêle « 98.0 % » et « 61237.2 kWh sur 3652.0 jour(s) » (point décimal, notation anglaise) à « 34,221 » (virgule, 3 décimales). Le 488 p.14 affiche « 6 123,717 » kWh avec 3 décimales. Incohérence de format visible d'un client.
- Le 488 n'a pas de page « Hors réseau » (calepinage raccordé) : la page 14 demandée est bien Consommation.

## ACAL1612, ACAL995, ACAL1442, ACAL1723 : NON JOUÉ
Raison : session épuisée avant ces montages (pile lente). Aucune preuve produite, aucun verdict avancé. 1936, 1969, 2029 et 1898 n'existent pas sur la pile (404) ; équivalents envisagés : 208 et 488 (1744), 677 devis lié (995), 664 (1723).

## Objets créés
Aucun (aucun « Preuve-R87 » créé).
