# ACAL970 - tableau "Par pan" et onglet Batterie (clair 1440x900)

Avis du joueur : TENU sur ce qui a pu etre joue (calepinage non simule) ; la moitie "simule" du geste NON JOUEE. Pas le verdict final.

Geste (scripts/zze1-ACAL970.spec.js) : calepinage demo a 2 pans (Pan Sud 120 modules, Pan Est 30), Expert, Resultats, onglet Production, clic "Lancer la simulation", onglet Batterie, clic sur le libelle "Le site est hors reseau".
ATTENDU (tache) : colonnes separees, pas de "270191,70", "--" avant simulation ; listes Strategie/Couplage au ton des champs ; case de l'ERP, libelle cliquable.
VU (captures ACAL970-2-par-pan, ACAL970-3-batterie-listes, vues ; mesures ACAL970-mesures.json) :
- Par pan : en-tetes Pan / Modules / kWc / P50 / P75 / P90 / PR / kWh/kWc, lignes "Pan Sud 120 85,20 - - - - -" et "Pan Est 30 21,30 - - - - -" : colonnes separees, tirets partout, pas de concatenation.
- Batterie : Strategie et Couplage de 44 px de haut, fond blanc, texte fonce, meme hauteur que les champs voisins ; bordure mesuree rgb(210,217,234) pour les listes contre rgba(12,19,53,0.14) pour les champs (tres legere difference, a l'oeil les deux se valent).
- Case "Le site est hors reseau" : role checkbox (1), aria-checked false -> true apres clic sur le LIBELLE.
Non joue : (a) calepinage SIMULE : "Lancer la simulation" refuse ("La simulation ne peut pas demarrer : Choisissez le mode meteo ... Choisissez la fenetre d'annees meteo ..."), reglages societe non poses ; je n'ai pas fait ces choix (hors geste) ; donc pas de valeurs P50/P75/P90 a verifier ; (b) batterie declaree : aucune batterie du stock (liste "Batterie du stock" absente) ; (c) fidelite a Resultats.dc.html non comparee capture contre maquette.
Observation : le meme refus "La simulation ne peut pas demarrer" apparait des l'ouverture de l'onglet, avant tout clic (texte "Ce qui manque encore") ; lisible, rien de faux.
