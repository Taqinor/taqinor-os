# Relectures adverses du lot 25 — sommaire

Base : `origin/dev-lot25`. Une ligne par branche, sur la dernière tête relue. Détail : `relecture-<branche>.md`.

| Branche | Tête relue | Verdict | Gravité | En bref |
|---|---|---|---|---|
| cloud/serveur-niveau15 | b1bfba0fba | A REPRENDRE | bloquant | Sélection, verrou et retour arrière corrects ; la liste à blanc dit « aucun chiffre ne change » alors que des chiffres affichés bougent ; sauvegarde hors base ; ACAL2063 pas faite. Ne pas lancer. |
| lot25/reste-a-payer | 465bea5096 | A REPRENDRE | bloquant | Liste et fiche servent le même reste (un seul calcul). Un test jumeau (`DevisRowVersionRemplacee.test.jsx`) attend encore l'ancien libellé et est rouge sur la branche. |
| cloud/serveur-liste-devis | 2f1b5f3e0f | PRÊTE | mineur | Moins de requêtes par page ; cloisonnement, goldens et contract_samples intacts. Tests à base non exécutés. |
| lot25/reprises-o | d89fefe713 (tête depuis : suite à relire) | A REPRENDRE | bloquant | Régression : contour du champ au sol et tables dans deux repères (plan PDF, DXF, 3D faux hors plein sud) ; reprise M-B2 partielle ; libellé « facture du lead » faux ; reprises L2/L4 absentes de la branche. |
