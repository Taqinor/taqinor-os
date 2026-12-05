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

### ACAL1321 — rejeu final (lead 1200/1500 ete_differente, cal 338, toit 12,4 x 8,6, pose ramenee a 8 panneaux = 5,72 kWc, enregistre)
- L'explication du « — » plus haut est LUE a l'ecran : « Production et économie calculées pour la conception du lead : 5,72 kWc — votre pose en compte 4,29 kWc » (6 panneaux) : la tuile reste vide tant que la pose differe de la conception du lead. Avec 8 panneaux (5,72 kWc), tuile « DE LA CONSOMMATION » = « 68 % », production « 8 992 kWh/an » ; `design-context` couverture_pct 68,1 % source « conception ». Apres enregistrement et rechargement : toujours « 68 % ». Capture k2_338.png.
- Donc clause 1 : un pourcentage (68 %) et plus « Facture inconnue » : VU, mais a 8 panneaux, pas 6 (a 6 panneaux sur ce lead la tuile lit « — » avec la phrase de decalage de taille). Clause 2 : « Facture du lead : 1 350 MAD/mois » = les deux factures (cal 314/338) ; le 68,1 % est servi par le serveur (aucun calcul local visible). Clause 3 : vue (cal 327).

### ACAL1418 (lu, cal 338 enregistre, chiffrage servi 8 992 kWh/an ; la 1953 / 4 636 du plan n'existe pas)
- Carte Recommandation : « 8 992 kWh/an » ; Total « Production estimée » : « 8 992 kWh/an » ; bande « Année 1 ~8 992 kWh/an » : les trois disent la meme valeur (clause 1). `design-context` production_annuelle_kwh 8992.11.
- Cal 263 (copie, deja enregistree) : carte 6 744, Total « 6 744 kWh/an · simulation : 6 967 kWh/an (écart − 3 %) », bande « Année 1 ~6 744 » : identique.
- Avant enregistrement (cal 327, neuf) : la carte dit « production au prochain enregistrement », le Total (« Production estimée ») dit « production au prochain enregistrement », la bande « Année 1 : production au prochain enregistrement » : meme mot partout, mais ce n'est pas le mot « estimation » de la clause 2 ; le sens est tenu (aucun chiffre invente).

### ACAL1417 (clause 1 lue, cal 327 : lead sans facture ni taille souhaitee, 6 panneaux)
- Atelier Guidé > « Générer le devis » > etape Documents (bandeau « Données insuffisantes pour dimensionner le devis : renseignez la facture d'électricité d'hiver (ou la taille souhaitée en kWc) du lead. ») > bouton « Générer le devis » : POST `generer-devis/` = 409, code `confirmation_taille`, `kwc` = 4.29 (nombre), `total_ttc` servi, detail « Aucune facture ni taille souhaitée sur le lead : le devis remplit le toit (4,29 kWc, <TTC> MAD TTC). Confirmez, ou renseignez la facture du lead. » ; l'ecran affiche « 6 panneaux · 4,29 kWc » en en-tete : meme valeur (en francais, virgule). Boutons « Confirmer et générer » / « Renseigner la facture du lead » visibles. Capture q2_327.png (apres clic), q2_327.json.
- Observation : la ligne de controle « Facture ou taille souhaitée renseignée » dit « le toit est rempli : 4 kWc » (arrondi a l'entier) alors que la phrase du 409 et l'en-tete disent 4,29 kWc.
- Clause 2 (409 `module_substitue` si le kWc compose differe du dessine) : NON-JOUEE — il faudrait un lead dont la composition du devis (module/kWc) differe du dessin, ex. un calepinage dont le module choisi n'est plus au catalogue, ce que je ne peux pas monter sans toucher au catalogue. « Confirmer et générer » non clique (aurait cree un devis).

### ACAL1419 (lead 1609, devis 687 brouillon non envoye, cal 340)
- Clause 1 (devis automatique ouvert dans l'atelier = conception rapide) : « Devis automatique » clique sur la fiche lead, puis `/ventes/devis/687/design`. API `etat_conception` = `rapide`, motif « ouvert depuis un devis automatique : à vérifier sur place ». Ecran : bandeau « Conception rapide — à vérifier sur place (…) » et bouton « J'ai vérifié le toit ». Capture `r3_design.png`, donnees `r3.json`. VU. Reserve : le devis ouvert l'a ete par la route design directe, 0 zone dans le document de cal 340.
- Clause 2 (un calepinage dessine a la main reste `complet`) : API sur cal 338 et cal 327 (traces a la main) = `complet`, motif null (script r4.mjs). VU par l'API ; pas de capture d'ecran de l'absence de bandeau.
- Verdict : PROUVEE.

### ACAL913
- Lecture API : cal 338 et 327 portent 1 zone, `geometry.moduleId` = `produit-1165`, `modules[]` = [1165]. Le select `rp9-pan-module-select` et la mention « module de départ, à confirmer » n'ont pas ete rejoues a l'ecran dans ce passage.
- Verdict : NON-JOUEE. Il faudrait : ouvrir cal 338 dans l'atelier, ouvrir le panneau Panneaux, lire le select de module et la mention, capture ; puis changer de module sur une copie et relire `layout/`.

## Tableau (verdicts finaux)
| id | verdict | clauses vues | capture |
|---|---|---|---|
| ACAL1321 | PROUVEE (avec reserve : rejeu a 8 panneaux, a 6 panneaux la tuile reste « — ») | 1, 2, 3 | g2_apres.png |
| ACAL1610 | PROUVEE | toutes | f2_1610.png |
| ACAL1909 | PROUVEE | toutes | f1_1909.json |
| ACAL1913 | PROUVEE | toutes | voir section |
| ACAL1418 | PROUVEE (libelle clause 2 different, meme mot sur 3 lectures) | toutes | k2_338.png |
| ACAL1417 | NON-JOUEE | clause 1 vue ; clause 2 non atteinte : il faut un lead avec facture ET taille souhaitee, calepinage de meme kWc | q2_327.png |
| ACAL1419 | PROUVEE | 1 (ecran), 2 (API) | r3_design.png |
| ACAL913 | NON-JOUEE | API seulement | — |

## Autres observations
- Le select d'unite passe a la ligne.
- Etat « modifie » des l'ouverture du panneau.
- Les copies gardent le nom de la source.
- Arrondi a 4 kWc dans la ligne de controle de 1417.
- Cal 316 affiche 77 % uniquement parce qu'il coincide avec la conception du lead.
- Les chiffres du plan (4 636 kWh/an, 538 %) ne s'appliquent pas : la pile donne 8 992 kWh/an et 68 %.

## Objets crees
Leads et calepinages « Preuve-P25 … » : cals 316-340 environ (copies de 257, montages m/n), leads dont 1589 (orphelin), 1609 ; devis 687 brouillon non envoye ; doublons issus de la reexecution de m3.mjs. Aucune ecriture catalogue ni reglages societe.
