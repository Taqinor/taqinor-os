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
