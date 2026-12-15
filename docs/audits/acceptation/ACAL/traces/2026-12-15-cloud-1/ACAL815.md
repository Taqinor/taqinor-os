# ACAL815 - joueur (pile 2, Chromium 1440x900 et 390x844, onglet Pompage, mode expert)
Clause ECRAN jouee: "cartes cote a cote sur ordinateur, l'une sous l'autre sur telephone, champ de 44 px" (+ carte direct dit quel champ remplir sans heures).
Etat prepare (disclosure): le catalogue de demo n'avait aucune pompe avec courbe: j'ai donne a la pompe id 50 ("Pompe immergee solaire 5.5 CV Triphase") pompe_kw=5.5 et une courbe {debits 0-25 m3/h, hmt 90-20 m} dans la base de la pile 2 (shell Django). Calepinage 50. Les chiffres (15,0 / 4,6 m3/h) n'ont aucune valeur (courbe inventee, faux PVGIS); seul le gabarit se juge. L'exemple 6,0 / 2,4 du contrat n'est pas rejoue (donnees non disponibles).
Gestes (spec zze1-p7b.spec.js, zze1-p7c.spec.js): /calepinage/50?mode=expert&onglet=pompage; saisie niveau statique 20, HMT saisie 40, besoin 30 m3/j, debit souhaite 10, reservoir 30; "Calculer le dimensionnement"; puis "Heures par jour ou l'on tire l'eau" = 2; recalcul. Telephone: Avance > onglet Pompage.
ATTENDU: deux cartes cote a cote (une sous l'autre sur telephone), "Debit de conception : X m3/h · Mois critique · Jours ou l'eau manque : N"; sans heures la carte direct dit quel champ remplir; champ >= 44 px.
VU: 
- sans heures: carte "POMPAGE DIRECT: Non calcule : fenetre de demande non saisie — a remplir : Heures par jour ou l'on tire l'eau" (lien souligne) ; carte "AVEC LE RESERVOIR: Debit de conception : 4,6 m3/h · Mois critique : Fev · Jours ou l'eau manque : — / production non calculee" (capture ACAL815-1-sans-heures.png).
- avec 2 h: direct "15,0 m3/h · Mois critique : Jan · Jours ou l'eau manque : —", reservoir "4,6 m3/h · Fev" : direct > reservoir (ACAL815-2-avec-heures-bureau.png).
- BUREAU: les deux cartes sont EMPILEES, pas cote a cote: carte 1 x1112 y358 240x122, carte 2 x1112 y492 240x122 (meme x). Cause visible: l'onglet vit dans le panneau lateral de 384 px (contenu 290 px) alors que le code ne passe en 2 colonnes qu'a partir de @lg (512 px de conteneur) => sur ordinateur la clause "cote a cote" n'est jamais vraie dans l'atelier.
- TELEPHONE (Avance > Pompage): cartes empilees x70 y286 / y420, 250x122 chacune (ACAL815-3-telephone.png).
- champ heures: 240x44 (bureau), 250x44 (telephone): 44 px tenu.
- "Jours ou l'eau manque" = "—" avec la mention "production non calculee" alors que le tableau des volumes mensuels au-dessus affiche des valeurs et des "490 %" (faux PVGIS; observation, non jugee).
Console: 403/409 deja connus de la pile (non lies).
Avis: 44 px tenu; une sous l'autre sur telephone tenu; motif+champ a remplir tenu; "cote a cote sur ordinateur" NON TENU dans l'atelier (empile). 6,0/2,4 non rejoue.
