# Constats au fil de l'eau (relecteur neuf, 529caca2dd)
- (b) fiche 119 et Réception 119 : acompte en brouillon -> « 30 % d'acompte, à facturer » / « à facturer : Acompte » (S2-adv-04, 05). OK
- (a) rev_technicien2, intervention 29 (ZT Reception) : Check-in sans chargement -> « Sur site depuis 13:27 », phrase, bouton ; confirmé -> « Statut : Sur site. » (CA-04, CB-01, CB-02). OK
- D1 (à prouver par contenu périmé) Ma journée reste sur « Données gardées » quand ma-tournee répond en plus d'1 s, réseau présent (C2-02, C2-03, C3, C4).
- D1 PROUVÉ (moyen/mineur) : D2-01/03 — réponse du serveur en 1,8 s disant 1/8, écran resté à « 0 / 8 », « Données gardées de 09:30 » pendant plus de 9 s ; à 2,5 s jamais mis à jour en 16 s (C4). Sur la pile sans aucun ralentissement : C2-02, C2-03, C3-02, CB-03.
- D2 (à qualifier) check-in sans chargement depuis « Sur le toit » : cet écran ne dit rien du chargement non confirmé (C2-01, CA-02) ; si une autre session est ouverte, Ma journée ne le dit pas non plus (C2-02).
- (d) OK : « Demande de matériel envoyée : 10 × ZT : serre-câbles » avant et après rechargement (D2-06, D2-07).

## (e) OK — page publique : « Confirmer la pose du {date} » (E1, chantier 119, intervention 30)
Page ouverte « du 28 déc. », le bureau déplace au 29, le client clique l'ancien bouton : POST date-de-pose {reponse:confirmer,date:2026-12-28} -> 409 « La date de pose a changé : elle est maintenant le 29/12/2026. Rechargez la page. », rien de confirmé. Après rechargement « du 29 déc. » -> {date:2026-12-29} 200, fil du bureau « Le client a confirmé la pose du 29 déc. ». Report au 30 : confirmation tombée, bouton « du 30 déc. ».

## P4 joué (rev_technicien2, iv 29)
Nom de l'arrêt -> Sur le toit ; check-list cochée/décochée et relue ; numéro de série ajouté, relu, retiré ; fin de journée 13:32 ; après la fin : aucune position envoyée, plus « Sur site ». Photos : bouton éteint « Photo possible une fois la sécurité signée » (signature interdite). MON SCRIPT a posé un fichier par le champ caché du bouton éteint (« Chantier nettoyé ») : accepté 201 par le serveur ; pas un geste d'utilisateur.

## P2 technicien / commercial
- Technicien : 5 chantiers à lui ; onglets lisibles, champs éteints, aucun montant ; BL et PV téléchargés (P2-acte-*.pdf : seul montant = capital social de pied de page) ; contrat et quitus « Ce document porte des montants : il n'est pas visible avec votre profil. » ; photo déposée sur 118 acceptée (201).
- Commercial : 2 chantiers à lui, lecture d'état seule, aucun montant ; Aujourd'hui/Planning/Réception non offerts dans son menu (adresse tapée -> « Accès refusé (403) »).
- P1 Directeur : filtres, recherches, vues, onglets, note, « Ce que voit le client », Échap : OK. Coût prévu lisible « (vous seul le voyez) ».

## Compléments (fin de passe)
- (c) OK : P6-02, P6-03, P6l-04. (f) OK sur écrans et sur les PDF BL et PV ; aucun PDF de devis ouvert.
- P2 responsable, P2 directeur, P3, P5, P6 (jusqu'à la signature), P7 : joués, règle tenue.

### D3 mineur — Admin Ventes, fiche 118 et Réception 121 : photos demandées puis refusées
Ouvrir la fiche 118 : 404 sur la photo du fil, « Photo non accessible » ; ouvrir la Réception 121 : 403 sur la photo, « La photo ne s'ouvre pas ici ». Erreur de console dans les deux cas. Attendu : ne pas demander l'image, et dire « réservées à l'équipe du chantier » comme l'onglet Photos.

### D4 mineur — Aujourd'hui : « 3 équipes sur 4 » alors qu'il y a trois équipes
Le Planning dit « 3 équipes », `/installations/equipes/` en rend 3 actives, seul Karim est sans chantier. Attendu : 2 sur 3. Lu 4 fois, 3 profils (P3-01, P3-03).

### D5 moyen, hors Chantiers (Ventes) — Admin Ventes, « Facturer… »
« Émettre tout de suite » est coché d'office ; « Créer la facture » → 403 « Émettre ou encaisser une facture exige le droit d'encaissement. » Joué deux fois (S2-adv-02 sur le devis 2330, X4 sur 2329). Attendu : interrupteur éteint ou absent pour ce profil.

### D6 mineur — « Ce que voit le client » au clavier
Ouvrir par Entrée puis Échap : le focus retombe sur la page (BODY), pas sur le bouton. Joué avec le Responsable (X5) ; premier signe au Directeur en P1.

### À vérifier
(« À encaisser » : relu deux fois de suite, 2 055 670 DH sur Aujourd'hui et en somme des colonnes, X6 — l'écart de 720 DH de la première lecture ne s'est pas reproduit.) suggestion du planning sur le 1er janvier (vue une fois) ; onglet « Photos 6 » d'une intervention qui en a une ; photo posée par erreur par le technicien : aucun bouton pour la retirer sur la fiche ; formulaire de devis « Total TTC 23 700 MAD » contre 46 400 enregistré (A1-01).
