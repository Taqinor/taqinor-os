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
| lot25/documents-schema | b11981b15a | A REPRENDRE | bloquant | Le geste « toucher le premier coin » ferme vraiment. Toujours ouvert : ligne Câbles du Schéma à la cause fausse sans norme choisie. Nouveau : trois consignes disent encore « cliquez / double-cliquez » au doigt (fini quand d'ACAL1808 non atteint). |
| lot25/defauts-r95 | 5a32a7d31b | A REPRENDRE | bloquant | Défauts R95 n° 1, 2 et 5 fermés sur le chemin réel ; n° 3 : le PDF garde deux formulations du motif stocké, et la phrase n'est pas celle de la clause d'ACAL1634. |
| lot25/telephone | 5bbfbd092e | A REPRENDRE | bloquant | ACAL1813 sans le test de bout en bout ni la preuve WebKit demandés ; ACAL1982 prouvé seulement en jsdom avec rectangles simulés, autres fichiers que ceux de la tâche. |
| lot25/mot-cible | d4739176a8 | A REPRENDRE | bloquant | Jumeau oublié : « Posés ÷ cible » de `layoutEditor.ts` divise encore par le nombre à installer quand aucune cible n'est servie. |
| cloud/ci-ete | f79ea712c0 | A REPRENDRE | bloquant | Un brouillon dont l'étude est déjà enregistrée ne lit jamais la facture d'été (contraire à ACAL1230, test qui fige le défaut) ; liste des écarts non livrée. Envoyés inchangés : correct. |
| cloud/une-page-economie | 7b19eac7bf | PRÊTE | mineur | Test seul d'ACAL1216, correct. À planifier ailleurs : le format une page imprime encore des économies estimées sans consommation pour un devis de niveau 14 (ACAL1220, D-ACAL-45). |
| cloud/toit-plat | 55d2813024 | PRÊTE | aucune | Liste en lecture seule conforme à D-ACAL-62 ; ACAL1250 reste ouverte (le calcul change après lecture de la liste). Tests à base non exécutés. |
| cloud/corrections-mixte-b | 49f18205b0 | A REPRENDRE | bloquant | 26 commits relus, 27 mutants rouges. ACAL2015 retire la ligne « Le devis annonce » pour un brouillon lié à taille égale, contre la tâche ouverte ACAL1638, et garde la simulation au lieu de la conception (« choix à confirmer » dans le commit). |
| cloud/ci-compteur | 43e777578c | A REPRENDRE | bloquant | Le compteur Huawei sort bien de l'option « avec » non-Huawei, prix et devis envoyés inchangés ; mais la règle est une seconde définition, plus étroite que celle que la tâche demande de réutiliser (compteur sans marque ou d'une autre marque : aperçu et devis divergent). |
