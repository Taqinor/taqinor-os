# Relectures adverses du lot 25 — sommaire

Base : `origin/dev-lot25`. Une ligne par branche, sur la dernière tête relue. Détail : `relecture-<branche>.md`.

| Branche | Tête relue | Verdict | Gravité | En bref |
|---|---|---|---|---|
| cloud/serveur-niveau15 | b1bfba0fba | A REPRENDRE | bloquant | Sélection, verrou et retour arrière corrects ; la liste à blanc dit « aucun chiffre ne change » alors que des chiffres affichés bougent ; sauvegarde hors base ; ACAL2063 pas faite. Ne pas lancer. |
| lot25/reste-a-payer | 465bea5096 | A REPRENDRE | bloquant | Liste et fiche servent le même reste (un seul calcul). Un test jumeau (`DevisRowVersionRemplacee.test.jsx`) attend encore l'ancien libellé et est rouge sur la branche. |
| cloud/serveur-liste-devis | 2f1b5f3e0f | PRÊTE | mineur | Moins de requêtes par page ; cloisonnement, goldens et contract_samples intacts. Tests à base non exécutés. |
| lot25/reprises-o | d89fefe713 (tête depuis : suite à relire) | A REPRENDRE | bloquant | Régression : contour du champ au sol et tables dans deux repères (plan PDF, DXF, 3D faux hors plein sud) ; reprise M-B2 partielle ; libellé « facture du lead » faux ; reprises L2/L4 absentes de la branche. |
| lot25/champ-trace | 09753ecab2 | A REPRENDRE | bloquant | Ne pas fusionner seule : 3D et planche PDF non suivies, tables hors contour et cotes fausses sur le PDF d'un plan neuf hors plein sud ; anciens plans sans marqueur de repère ni migration. |
| lot25/champ-trace-3d | dd5d4f37b0 | A REPRENDRE | bloquant critique | La 3D (atelier et page client) tourne aussi les anciens plans et les champs rectangles non tracés : tables hors du champ. Planche PDF toujours fausse pour un plan neuf. 2D, 3D et planche ne lisent pas la même règle. |
| cloud/serveur-liste | 9a39e8a493 | PRÊTE | aucune | Production périmée masquée dans la liste des calepinages (ACAL2070) ; ce n'est pas la liste du niveau 15, qui vit dans cloud/serveur-niveau15. Tests sans base verts, mutant rouge. |
| cloud/serveur-pans | 602d8ad1e8 | PRÊTE | mineur | D-ACAL-267 fait aux appelants réels, devis envoyés inchangés ; le cas de parité prévu par ACAL1003 n'est pas ajouté (facultatif). Tests à base non exécutés. |
| lot25/reprises-l | 0bd2332425 (tête depuis : suite à relire) | A REPRENDRE | bloquant | Le correctif L2 remet deux tests de `ToitureDesign.calepinage.test.jsx` au rouge (en-tête « non enregistré : aucun panneau » sur une pose enregistrée) ; L3 / ACAL2075 non fait ; câblage de L4 non testé. |
| lot25/documents-schema | 3318c88304 (tête depuis : suite à relire) | A REPRENDRE | bloquant | Sans norme électrique choisie, la ligne Câbles du Schéma dit « non calculés » et renvoie à tort vers « Tracer les liaisons » : cause affichée fausse, aucun test. |
