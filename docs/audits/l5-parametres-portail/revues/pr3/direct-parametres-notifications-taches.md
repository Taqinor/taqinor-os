# Revue en direct PR 3 : Paramètres, Notifications, Tâches et agenda

Écran http://127.0.0.1:5261 (données de démo), 01/01/2027, tailles 1440x900 (« bureau ») et 390x844 (« tél. »).
Captures dans `captures-parametres-notifications-taches/`.

Verdict : aucun bloquant vu. L'essentiel des gestes rejoués marche, avec des refus en français clair.
Restent la liste des appareils répétée à trois endroits, deux coupures sur téléphone, une recherche de tâches périmée et un message d'erreur faux.

## Constats (numéro | gravité | tâche | rôle | taille | geste | vu | capture)

1. | à corriger | TP-01, TP-05, D-PP-18 | tous | bureau et tél. | menu de l'avatar, « Mon compte » puis « Mes appareils » (puis Paramètres > Sécurité du compte en Directeur) | la même liste de sessions existe à trois endroits avec trois présentations (détail ci-dessous) ; attendu : une seule liste, les autres écrans y renvoient | dir-d-mon-compte.png, dir-m-mes-appareils.png, dir-m-p-sessions.png
2. | à corriger | TP-05 | tous | tél. | ouvrir « Mes appareils » après plusieurs connexions | une ligne par connexion, plus de dix lignes au même nom et à la même adresse, aucun « Déconnecter tous les autres » : on ne sait pas laquelle fermer (les connexions répétées des revues grossissent la liste) | dir-m-mes-appareils.png
3. | à corriger | TP-05, D-PP-18 | Technicien | tél. | « Mes appareils », « Déconnecter » sur la carte « Cet appareil » (la première) | retour immédiat à l'écran de connexion, sans confirmation ; « Mon compte » n'offre pas ce bouton sur l'appareil courant | tec-m-appareils-deco-courant.png
4. | à corriger | TP-02 | Directeur | tél. | Paramètres > Devis & Factures | des champs « Jalon » sortent de l'écran à droite (13 éléments hors écran mesurés, aucun sur bureau) | dir-m-p-devis.png
5. | à corriger | Notifications, préférences | Technicien (et autres) | tél. | menu, préférences de notifications | tableau plus large que l'écran (410 pour 359) : colonne « Push sur cet appareil » coupée, interrupteurs étirés (36x44), liste de 125 lignes | tec-m-parametres_notifications.png
6. | à corriger | Tâches, recherche et suppression | Directeur | tél. | chercher une tâche essai, Actions > Supprimer > confirmer | le message « Supprimée · Annuler » s'affiche mais la tâche reste dans les résultats jusqu'à une nouvelle recherche (rejoué deux fois) | dir-m-taches-supprimee-toast.png
7. | à corriger | TP-09, TP-10, TP-11 | Directeur | bureau et tél. | ouvrir Paramètres (Société, Messages, Référentiels) quand la lecture échoue (erreur 500 simulée dans le navigateur, seules des lectures partaient) | bandeau rouge « Enregistrement impossible. Réessayez. » alors que rien n'a été enregistré ; attendu : « Chargement impossible » avec Réessayer. Sur Société, les deux messages se contredisent | dir-d-p-500-societe.png, dir-m-p-500-messages.png
8. | détail | Notifications, alerte de connexion | Commercial, Directeur | bureau et tél. | cloche, « À faire » | les anciennes alertes affichent la chaîne brute « Mozilla/5.0 ... HeadlessChrome... » et ne mènent nulle part. Les alertes fraîches sont claires et mènent à « Mes appareils » | com-d-cloche-survol.png ; fraîche : tec-m-alerte-fraiche.png
9. | détail | TP-01, double vérification | Technicien | tél. | « Mon compte », « Activer » | QR code impossible à scanner avec le téléphone qui l'affiche ; seule la saisie manuelle de la clé, sans bouton « Copier » ni lien d'ouverture vu (activation non confirmée) | tec-m-double-verif.png
10. | détail | Notifications, cloche | Directeur, Commercial | bureau | icônes sans texte à côté de « Régler » (coche, œil barré) | sens à deviner ; la coche se confond avec celle de « Terminé » | dir-d-cloche.png, com-d-cloche-survol.png
11. | détail | Tâches | Directeur | tél. | « Aujourd'hui », « Agenda » | les tâches tutoient (« Balaie une ligne », « Ajoute ton agenda ») alors que le reste vouvoie | dir-m-taches_aujourdhui.png, dir-m-taches_agenda.png
12. | détail | TT-59 | Directeur | tél. | pages Tâches en erreur 500 simulée | le bandeau « Réessayer » est bon, mais 2 à 3 messages « Erreur serveur » empilés couvrent l'en-tête (même chose dans Paramètres) | dir-m-taches-500-a-trier.png
13. | détail | TP-13 | Directeur | bureau | Paramètres > Messages & relances | l'aperçu est sans accolades (bien), mais l'aide dit « Placeholders disponibles » (anglais) et l'aperçu écrit « votre devis Votre société » | dir-d-p-messages-modeles.png

## « Mon compte » et « Mes appareils » : ce que chacun montre

- Mon compte, bloc « Mes appareils connectés » : « Ordinateur Windows, Chrome » ou « Téléphone Android, Chrome », date seule, sans adresse ; appareil courant « Cet appareil, maintenant » avec une coche et sans bouton ; « Déconnecter » sur les autres. Contient aussi le mot de passe et la « Double vérification ».
- Mes appareils : « Chrome sur Windows », « Connecté le JJ/MM/AAAA HH:MM · adresse 172.21.0.1 », étiquette « Cet appareil », conseil « ... prévenez votre Directeur », « Déconnecter » sur toutes les cartes, y compris la courante.
- Paramètres > Sécurité du compte (Directeur) : troisième liste « Sessions actives », bouton « Révoquer » ; la 2FA y porte un autre nom (« Double authentification (2FA) »).
- Réponse : oui, « Mes appareils » répète entièrement la liste de « Mon compte », avec l'heure et l'adresse en plus et d'autres mots pour les mêmes appareils. Proposition : garder « Mes appareils » (l'alerte y mène, D-PP-18) et ne laisser dans « Mon compte » qu'un lien.

## Ce qui marche (rejoué)

- TP-01 : « Mon compte » ouvert pour les rôles essayés ; confirmation différente refusée (« Les deux nouveaux mots de passe ne correspondent pas. ») ; ancien mot de passe faux refusé (« Mot de passe actuel incorrect. ») ; écran de double vérification ouvert.
- TP-02 : sur téléphone, le contenu vient avant le menu (« Il reste à régler »). Réserve : constat 4.
- TP-03 : ni Commercial ni Technicien ne voient « Paramètres » ou « Utilisateurs » ; par l'adresse, page 403 en français clair.
- TP-08 : barre latérale, menu de l'avatar, préférences depuis la cloche : « Modifications non enregistrées » ; rechargement : avertissement du navigateur ; changer de section puis revenir garde la saisie.
- TP-12 : « Régler le Taux standard (%) » mène à Devis & Factures.
- Journal des changements : lisible aux deux tailles, avec filtres, aucun mot de passe affiché.
- Cloche : « À faire » en premier avec compte, « Pour information » (vide : « Aucune information récente. ») ; « Terminé » puis « Annuler » rétablit la ligne ; « Reporter » affiche la date proposée ; « Régler » ouvre le bon réglage.
- Alerte fraîche : « Chrome sur Android. Si ce n'était pas vous... », le toucher mène à « Mes appareils ».
- « Mes appareils » : déconnecter un autre appareil marche (« Edge sur Mac est déconnecté. »).
- Tâches : « demain 10h » compris, « Ajoutée · Annuler » ; hors ligne, « En attente d'envoi (1) » puis un seul envoi au retour ; suppression avec confirmation et « Annuler » ; corbeille avec « Restaurer » ; listes vides dites ; « Réessayer » sur les pages de tâches en erreur ; Commercial et Technicien refusés (403 clair).

Écart noté, sans constat : D-PP-4 veut les tâches pour tout le monde « après les correctifs graves » ; le lot 1 ne le livre pas.
Écart maquettes : « Parametres-TelCompte » montre 2 appareils (constat 2) ; la cloche sur téléphone n'a pas la croix de fermeture de la maquette ; « Reporter » ne proposait qu'un choix (peut dépendre du vendredi soir).

## À vérifier (non prouvé)

- Bureau : un aperçu flottant au survol d'une ligne de la cloche répéterait le texte avec « Dernière action » suivi de la date de création ; ma capture ne le montre pas.
- Pastille de la cloche (3) différente de « À faire · 7 » : probablement non lus contre à faire.
- Préférences sur téléphone : la colonne coupée s'atteint-elle en faisant glisser ?

## Non rejoué

- TP-06, TP-07 (traçage complet), TP-14 (palier de licence), TP-15 (cadences : onglets vus, lisibilité des lignes non contrôlée), TP-16 (droits par appel direct).
- NT-01, 03, 05, 06, 07, 08, 10 et le résumé de 07:30 : demandent de créer des objets d'autres modules ou d'attendre.
- Tâches : mélange entre sociétés, horaires de Ramadan, refus « Ce moment est passé. », rappels après restauration, comparaison aux maquettes Taches-*, rôles Responsable et Admin ventes.
- Maquettes des préférences de notifications non comparées.

## État laissé

- Deux tâches « essai-l5 revue appeler » et « essai-l5 revue horsligne » créées puis supprimées (restent 30 jours dans la corbeille des tâches).
- Notifications : une ligne de rev_commercial terminée puis rétablie ; une alerte marquée lue ; alertes touchées marquées lues.
- Les connexions de cette revue ont ajouté des sessions et des alertes « appareil inconnu » ; deux de mes propres sessions déconnectées.
- rev_technicien : un essai à mot de passe faux, double vérification ouverte mais non activée. Aucun mot de passe changé.
- Aucun paramètre enregistré (l'essai d'enregistrement en erreur a été intercepté dans le navigateur). Documents, corbeille des documents et comptes portail non touchés. Aucun fichier du produit modifié, aucune commande git.
