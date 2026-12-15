# Preuves R99 (lot 25, M4 et M6) - pile 5251/8041, code f7a50050b
Objets : leads 1958/1959, calepinages 685 (M4) et 686 (M6), copies de 105 (original non touche). Aucun reglage societe modifie. Aucun envoi.

## ACAL1667 (M4)
Geste : 685, onglet Batterie, hors reseau coche, veille 30 / entretien 25 / arret 10, groupe 5 kW demarrage 20 %, Enregistrer, puis rechargement.
Vu : POST avec soc_demarrage_pct 20 et veille_pct 30, "Declaration enregistree". APRES rechargement l'avertissement "Le groupe demarre sous le seuil de veille : il ne tournera jamais (demarrage a 20 %, veille a 30 %)" est affiche (petit texte orange sous les boutons). Capture : m4_1667_apres_reload.png. Mesure : testid acal167-avertissements = 0 juste apres l'enregistrement (a verifier visuellement, non capture a cet instant).
Premier essai sans "recharge d'entretien" : message rouge clair "Recharge d'entretien : a saisir, en pourcentage ... aucun seuil n'est suppose" (m4_1667_avert_apres_save.png).
Clause non jouee : capture exacte juste apres le save (avant reload).

## ACAL1644 (M4)
Geste : ajout d'un 2e appareil vide + Enregistrer (1440) ; strategie decalage, 2e fenetre de charge 14h->10h, 150 %, Enregistrer.
Vu : refus 400. Sous le champ "Puissance en marche (kW)" : "Appareil 2 : la puissance CONTINUE (kW) est a saisir - elle se lit sur la plaque de l'appareil" ; bandeau "Declaration non enregistree : a corriger - Puissance en marche de l'appareil 2". Libelle "en marche" vs message "CONTINUE" : mot different. 2e fenetre : sous le champ fin, "La 2e fenetre de charge : l'heure de fin doit suivre l'heure de debut." Aucun chemin technique (pas de fenetres.charge[1].heures). Captures : m4_1644_refus_appareil2.png, m4_1644_refus_fenetre_1440.png.
Mesure 1440 : champs 44 px de haut ; cases hors reseau/groupe 20x20 dans une ligne cliquable 1188x44.
Clause non jouee : captures et mesures a 375 px.

## Non joues (budget) : ACAL1661, 1645, 1643, 1668, 1608 ; tout M6 (1320, 1655, 1716, 1719, 1722, 2035). Copie 686 creee, intacte.

## 375 px (a verifier)
Rejeu m4g.mjs a 375 : le select #acal167-strategie existe mais "element is not visible" apres Commencer/Expert (30 s). Je n'ai pas determine si c'est un panneau replie a 375 ou mon script ; non rejoue, donc NON retenu comme constat.
