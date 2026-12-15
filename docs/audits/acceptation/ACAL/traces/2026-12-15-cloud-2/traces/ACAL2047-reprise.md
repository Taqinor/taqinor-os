# ACAL2047 — reprise : deux envois, une clé, un seul calepinage
- Pile 2, 1440x900, /calepinage/nouveau onglet Client. Client « PVclimxp3vmc0 » (id 16) créé par l'API (POST crm/clients, 201) car le sélecteur ne montre que mes clients. Rien envoyé à personne.
- Script : zzPV-2047.spec.js ; JSON : /home/user/sortie/p2/ACAL2047r.json. Routes Playwright : (a) POST depuis-modele n°1 : `route.fetch()` (le serveur répond 201 et crée) puis, 1,5 s plus tard, `route.abort('failed')` ; n°2 : laissé passer. (b) GET de repli `calepinages/?client=16&depuis=…` COUPÉ (abort) pour que l'écran ne retrouve pas le calepinage (sinon, comme à la pile 1, il propose « Ouvrir le calepinage créé » et le bouton Créer disparaît).
## VU
1. 1er POST : Idempotency-Key d67a27ca-3e3d-4636-a71e-cde04ceee8a2, serveur 201, navigateur coupé.
2. Écran après l'échec (ACAL2047r_3, ouverte) : bandeau rouge « Le serveur n’a pas répondu à temps : le calepinage a peut-être été créé. Vérifiez la liste des calepinages avant de recommencer. » ; formulaire conservé (client, nom) ; bouton « Créer le calepinage » toujours là ; AUCUN bouton « Réessayer ». Le GET de repli a bien été émis une fois (JSON gets).
3. Second clic « Créer le calepinage » : 2e POST, MÊME clé d67a27ca-… (JSON posts[1].cle), réponse serveur 201 `{"id":43,"nom":"PV-2047 mxp3vqnd",…}` ; l'écran mène à /calepinage/43 (ACAL2047r_4, ouverte : atelier, titre « PV-2047 mxp3vqnd »).
4. Comptage (GET calepinage/calepinages/?client=16, lecture) : 1 seul calepinage, id 43, CAL-2612-0043, titre « PV-2047 mxp3vqnd » (JSON liste/nbListe=1). Pas de shell.
## Écarts
- Le message conseille « Vérifiez la liste des calepinages avant de recommencer » alors que recommencer est sans danger (même clé) : l'utilisateur est envoyé chercher dans une liste au lieu de recliquer. (S4)
- Bandeau « Connexion perdue. Vos saisies sont conservées et repartiront dès le retour du réseau. » affiché en même temps (déjà vu en pile 1) : contradictoire avec « le serveur n'a pas répondu » ; peut venir de l'abort provoqué (à revérifier avec un vrai étranglement).
## Console : ERR_FAILED x2 (les coupures provoquées).
