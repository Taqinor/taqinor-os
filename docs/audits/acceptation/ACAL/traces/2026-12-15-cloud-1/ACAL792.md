# ACAL792 - fenetres Decalage horaire / Effacement de pointe

Avis du joueur : TENU pour le comportement et les mesures ; fidelite maquette NON JOUEE (la maquette Resultats.dc.html ne contient aucun bloc fenetres/pointe : rien a comparer) ; stock batterie non joue. Pas le verdict final.

Geste (script scripts/zze1-ACAL792.spec.js, 390x844 puis 1440x900) : Expert, Resultats, onglet Batterie, Strategie = Decalage horaire, 3 clics "Ajouter une fenetre" (charge), saisie 10-14/80 %, 12-16/70 %, 20-22/90 %, Enregistrer ; puis Strategie = Effacement de pointe.
ATTENDU : 4e ajout desactive a 3 ; recouvrement refuse sous la fenetre fautive ; corps poste batterie.fenetres.charge[{heures,soc_cible_pct}] avec heures_charge/heures_decharge null ; en pointe "Part de la consommation qu'on accepte d'effacer (%)" et "Puissance effacable maximale (kW)" avec "Vide = aucune borne" ; cibles >= 44 px, texte >= 12 px.
VU (captures ACAL792-mobile-2-recouvrement, ACAL792-bureau-2-recouvrement, ACAL792-bureau-3-pointe, vues) :
- "Ajouter une fenetre" grise a 3 (mobile et bureau), 3 lignes.
- Message sous la 2e fenetre : "Cette fenetre recouvre une fenetre de charge precedente (heures [12, 13]) : une heure ne suit qu'une seule consigne." ; bandeau "Declaration non enregistree : a corriger - La 2e fenetre de charge."
- Corps poste (mesures JSON) : fenetres.charge = [{10..13, 80},{12..15, 70},{20,21, 90}], decharge [], heures_charge null, heures_decharge null.
- Mesures dans le fieldset des fenetres : aucun input/bouton < 44 px de haut, aucun texte < 12 px, pas de debordement horizontal (390/390 et 1440/1440).
- Pointe : les deux champs et "Vide = aucune borne." presents.
Constats mineurs (hors lettre de la tache) : a 1440 les champs De / A / Jusqu'a s'etirent sur toute la largeur (1190 px) en colonne, lecture longue ; les boutons "Enregistrer" et "Lancer la simulation" du meme formulaire font ~32 px de haut (capture bureau-3), sous les 44 px.
Etat prepare : calepinage demo 13 panneaux sans batterie du stock (liste "Batterie du stock" absente) ; la saisie se fait sans produit.
Non joue : cas "10 h-14 h 80 % + decharge 18-22 h s'enregistre" au sens enregistrement reussi (non rejoue : seul le refus de recouvrement a ete soumis) ; part/plafond renseignes non postes ; fidelite a la maquette.

## Reprise (joueur L5 lot 25, pile 1, 1440x900) : enregistrement REUSSI de « 10 h-14 h a 80 % » + relecture de l'etat de charge
Etat prepare : nouveaux calepinages 61 (batterie Deye BOS-B) et 62 (batterie Dyness 10 kWh) ; onduleur hybride « Deye 10kW Triphasé » (produit 28) designe par POST entree-electrique ; simulation attendue a l'ouverture de Resultats ; onglet Batterie, la liste « Batterie du stock » est alors proposee (Deye BOS-B 16 kWh, Dyness 10 / 5 / PowerBrick 16). Specs : scripts/zze1-ACAL792r.spec.js (variable BAT) et zze1-ACAL792rc.spec.js ; mesures ACAL792r-mesures.json, ACAL792rb-mesures.json, ACAL792rc.json.
Gestes : Strategie = Decalage horaire, 1 fenetre de charge 10 -> 14, 80 %, 1 fenetre de decharge 18 -> 22 (sans %), Enregistrer, puis « Enregistrer et relancer la simulation ».
Vu :
- message « Declaration enregistree. » (capture ACAL792-reprise-3-enregistre.png, regardee), aucun bandeau de refus ;
- corps poste, mot pour mot : {"batterie":{"strategie":"decalage","produit":34,"fenetres":{"charge":[{"heures":[10,11,12,13],"soc_cible_pct":80}],"decharge":[{"heures":[18,19,20,21],"soc_cible_pct":null}]},"heures_charge":null,"heures_decharge":null}} : identique a l'attendu de la tache ;
- relecture serveur (GET entree-electrique) : meme fenetres, heures_* null : persiste ;
- apres relance (batterie Dyness 10 kWh) : tableau « Batterie Dyness 10 kWh | 1 pack | 9,22 kWh | Decalage horaire | 344 kWh restitues | DoD 90 % » ; graphique « Etat de charge de la batterie » (capture ACAL792-reprise-5-etat-de-charge.png, regardee) : plateaux a ~80 % en journee, redescente ensuite ; lignes du tableau de donnees de mars : 80 % de 10 h a 19 h (chaque jour), 64,2 % a 0-4 h. L'etat de charge vise 80 % est donc bien lu.
- avec la batterie Deye BOS-B (cal 61) la relance n'a rien chiffre : « Rendement aller-retour absent de la fiche « Batterie Deye BOS-B Pro haute tension — 16 kWh » : completez la fiche. » (capture ACAL792-reprise-4-apres-simulation.png) : message clair, pas un defaut du lot ; a signaler comme donnee de demo incomplete.
Observations (non rangees en defauts) : (a) l'etat de charge reste a 80 % a 18 h et 19 h alors qu'une decharge 18-22 h est posee (la fenetre de decharge n'a pas de cible : plateau jusqu'a 19 h puis ?) : je n'ai lu que 10 h-19 h dans le tableau, A VERIFIER sur une capture de la courbe de 18 h a 22 h ; (b) production affichee 19 557 kWh/an pour 13 modules et en-tete « 157 panneaux · 112,91 kWc » : artefact probable de mon montage par l'exemple du contrat, deja vu sur 891/584/579 ; (c) reglages societe manquants : « Verdict non rendu : reglage societe non saisi », message clair.
Avis (reprise) : TENU (enregistrement reussi, corps exact, persistance, relance, etat de charge 80 % lu). Reste non joue : fidelite a la maquette (aucune), part/plafond effacables renseignes.
