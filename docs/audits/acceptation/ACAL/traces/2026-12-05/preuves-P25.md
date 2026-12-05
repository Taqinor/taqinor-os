# Preuves P25 — consommation, factures mensuelles, production unique, devis automatique (ACAL1321, 1610, 1909, 1913, 1418, 1417, 1419, 913)

Pile : http://127.0.0.1:5251 (commit 2a28c75b2), compte anon_admin, 1440 x 900 clair. Scripts et captures : C:/dev/taqinor-pile-revue/tmp/preuves/P25/.

## Notes de montage
- Les calepinages 160 / 257-258 du plan, 1953 / 1997 / 2040 / 2041 n'existent pas sous ces numeros sur la pile (plus haut identifiant : 313 au depart). Montages refaits sur mes objets (leads « Preuve-P25 ... »).
- La tuile « Production ÷ consommation » n'a plus ce libelle : elle s'appelle « DE LA CONSOMMATION » (a cote de « PRODUCTION »), id `rp9-reco-cover`, Expert > Panneaux, carte « Recommandation ».

## Tableau
(en cours)

### ACAL1321 (lu)
- Lead A « ete » : facture hiver 1200, ete 1500, ete_differente = vrai (API : 1200.00 / 1500.00 / true). Calepinage neuf cree par l'ecran (toit 6 x 4 plat, 6 panneaux, 4,29 kWc), enregistre (API : layout_nb_panneaux 6), recharge : « Facture du lead : 1 350 MAD/mois » (clause 2 : la cible vient bien des deux factures, moyenne des deux), `design-context.consommation_lead` = 1350, source « lead ». Mais la tuile « DE LA CONSOMMATION » lit « — » (production « — » / « production au prochain enregistrement », economies « — »), pas un pourcentage. Captures n3_324 / t6_321.
- Temoin sans effet ete : lead 1350/1350, calepinage neuf 6 panneaux (cal 326), meme ecran : « production au prochain enregistrement », tuile « — ». Idem pour des copies de 257 a 900, 1200, 1350 (cal 316 etait la seule copie a montrer « 6 744 kWh/an » et « 77 % » : non reproduit sur 334, meme montage a 900). Donc sur cette pile la tuile ne lit pas de pourcentage tant que la production n'est pas servie, ete differente ou non : la clause 1 (« un pourcentage ») n'a pas pu etre vue sur le lead a ete differente. Ce qui est vu : le message « Facture inconnue » n'y est plus (la phrase n'apparait que sur le lead sans facture).
- Clause 3 (lu, cal 327, lead facture 0/0, 6 panneaux) : « Facture inconnue — saisissez-la pour voir la couverture. » dans le « pourquoi » de la carte ; economies « — facture inconnue ». Capture n3_327.png.
- Lead 258 « 538 % » : cal 258 (aucun panneau pose au chargement : « 0 × 715 W », « Configuration non viable ») ne montre pas 538 %, tuile « — » (t4.json).

### ACAL1610 (lu, cal 328 = copie de 257 rattachee a un lead industriel 3 000/mois ; la 1997 du plan n'existe pas)
- Expert > Toit > bouton « Affiner ma consommation » > « Mes factures (1 à 12 mois) » : grille a 12 lignes (mois, champ, liste kWh / MAD), vide au depart.
- Saisi janv. 520, févr. 480, mars 450 (unite kWh), enregistre par « Enregistrer le calepinage » : `GET layout/` consumption.factures_mois = [{mois:1,kwh,520},{2,480},{3,450}]. Recharge + rouverture : « janv.=520 kwh », « févr.=480 kwh », « mars=450 kwh » relus avec leur unite. Barres revenues : 12 colonnes, les 3 mois saisis en barres pleines (J 520 = 64 px, F 480 = 59 px, M 450 = 55 px), les 9 autres estimes en pointille (« 9 mois estimés par interpolation entre les mois connus »). Capture f2_1610.png (grille vue en bas), f1_1610_relu.png.
- 4e mois : avr. 400 ajoute, enregistre : serveur a 4 mois (520, 480, 450, 400), recharge : 4 lignes relues, barre A 400 = 49 px pleine, les 8 autres en pointille (M 413 ... D 507).
- Observation : la liste d'unite « kWh » passe a la ligne SOUS le champ et se lit comme appartenant a la ligne suivante (capture f2_1610.png).

### ACAL1909 (lu, cal 329 = copie de 257 sur un lead residentiel 900/mois ; la 2041 du plan n'existe pas)
- Janv./févr./mars = 120 / 130 / 140 kWh saisis, enregistres : `GET layout/` factures_mois = 3 entrees (mois 1-3, kwh, 120 / 130 / 140). Recharge : grille « janv.=120 kwh / févr.=130 kwh / mars=140 kwh ».
- Avril 150 saisi, enregistre : `GET layout/` factures_mois = 4 entrees (120, 130, 140, 150) ; recharge : 4 lignes relues (« avr.=150 kwh »). Les trois premiers mois n'ont pas ete ecrases. (f1_1909.json)

### ACAL1913 (lu, cal 330 = copie de 257 sur un lead residentiel 900/mois, rien saisi ; la 2040 du plan n'existe pas)
- Expert > Toit > « Affiner ma consommation », avant tout ajout : tuile « 18,2 kWh Conso/jour » (et non 0,0), « 11,3 kWh/j Autoconsommation ». Le 18,2 est celui du plan pour 900 MAD/mois.
- Apres « Recharge voiture électrique » + « + Ajouter » : message « Recharge voiture électrique ajouté (22,2 kWh/j). » et tuile « 40,4 kWh Conso/jour » = 18,2 + 22,2 (somme avec la charge). Autoconsommation passe a 13,9 kWh/j. Textes DOM (g2.mjs) ; la capture g2_apres.png ne montre pas les tuiles (panneau defile ailleurs), la preuve est le texte DOM.
- Rien enregistre pour cette clause (affichage).
