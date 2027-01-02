# Paramètres : la recherche, deuxième essai (02/01/2027)

57 recherches tapées au téléphone (390 px) par le Directeur, le premier résultat ouvert à chaque fois. Les neuf demandées (tva, logo, rib, numéro de devis, mot de passe, whatsapp, relance, horaires, ramadan) ouvraient déjà le bon réglage. Puis 78 autres formulations, sans écran.

## Ce qui n'allait pas

| Ce qu'on tape | Avant | Maintenant |
|---|---|---|
| mentions légales, ajouter un utilisateur, supprimer un client, sms, samedi, vacances, déconnexion, facebook | rien | le bon réglage, ou la page |
| prix | « Prise en main » (« prise » se lisait comme « prix ») | Prix cible par kWc |
| onduleur | hypothèses de rentabilité | Gammes & marques |
| notifications | modèles WhatsApp des notifications | Qui reçoit quoi |
| relancer un client | rien | Cadences de relance commerciale |
| une phrase (« tva de mon devis », « comment changer le numéro de mes factures ») | rien | le réglage qui porte le plus de ses mots |
| mode sombre, ou un mot inventé | rien | rien : ce réglage n'existe pas, aucun n'est proposé au hasard |

**Le bon réglage, hors de l'écran.** « notifications » et « facebook » ouvraient la bonne section, puis une liste chargée au-dessus poussait le réglage plusieurs écrans plus bas. La page l'y ramène maintenant, jusqu'au premier geste de la personne. Remesuré après correction sur six recherches, au milieu de l'écran pour les six.

Tests : `rechercheReglages.test.js` (20 recherches de plus), `viserChamp.test.js`.

## `test_ci_guards` : pourquoi un test est rouge ici

`test_feuille_neuve_jugee_par_les_tests_de_logique_pure` lit le fichier concerné dans le rapport de `node --test`. Node 22 (ce poste) ne l'écrit pas, Node 24 oui. Rejoué avec Node 24.24.0 : les 20 tests du groupe sont verts. Aucun fichier de Paramètres n'est en cause. `scripts/controle_branche.py` répond donc « non jugé », jamais « vert », quand un test de logique échoue sous Node 22. Sur GitHub, ce test est vert sur le dernier commit de `main` (2612be11b, lu dans le journal du contrôle `stage-names`).
