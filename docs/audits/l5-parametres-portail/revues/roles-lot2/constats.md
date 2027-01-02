# Rôles lot 2, revue en direct (écran 5261, code 63b493e0c)

Tailles : d = 1440x900, t = 390x844. Captures dans `captures/`.
Bilan : aucun bloquant, 5 à corriger (1 à 5), 4 détails (6 à 9).

## Constats

1. à corriger (le plus grave) | Commercial (compte d'essai) | d + t | « Nouveau lead », saisir Nom/Prénom/Téléphone/Ville, effacer les jetons, « Créer le lead », puis « Aller à la page de connexion » dans « Session expirée » | une 2e boîte « Quitter sans enregistrer ? » se pose sur la première, qui promet « votre travail en cours est conservé » ; après « Quitter », reconnexion, retour sur les leads : « Nouveau lead » est vide, la saisie est perdue et rien ne la propose. Attendu : saisie restaurée (point 5 du brief). Le bouton « Se reconnecter » sur place, lui, garde tout (d). | 05-lien-d/t, 05-quitter-d/t, 05-rouvert-d/t
2. à corriger | sans compte (identifiant inventé zz.limite) | t (mesuré) | « Mot de passe oublié », demander puis renvoyer jusqu'à la limite horaire (3 acceptées) | quota épuisé (l'API répond environ 3460 s), l'écran dit « Un autre lien vient de partir » sans parler de la limite, puis « dans 58 secondes », « 22 », « 20 » ; après 62 s d'attente, toujours refusé (« dans 21 secondes »). « dans 57 minutes » n'est apparu qu'une fois, sur un renvoi depuis le même écran. Attendu : la vraie attente, à chaque fois. | 02-limite-heure-envoi-t, 02-limite-heure-t, 02-limite-heure-apres-t, 02-limite-renvoi3-t, 02-limite-4-t
3. à corriger | compte d'essai | t (texte vu), aussi sur l'écran forcé (429) | « Changer mon mot de passe », 5 envois dans l'heure (réussis compris) puis un de plus | « Requête ralentie. Disponible à nouveau dans 3566 secondes. » et en plus un message flottant « Trop de requêtes — patientez un instant avant de réessayer. » : technique, en secondes, et « un instant » contredit 1 heure. | 03-court-t
4. à corriger | compte d'essai | t | écran de changement (ou changement forcé après réinitialisation par le Directeur), envoyer une saisie refusée | la même erreur deux fois (dans le formulaire et en message flottant) ; le message flottant couvre le titre et le haut de page. À l'écran forcé, il répète le texte de la page et cache le titre. | 03-force-390, 03-faux-actuel-t, 03-court-t
5. à corriger | Commercial (compte d'essai) | d + t | session expirée pendant la saisie d'un lead (geste du constat 1, avant tout clic dans la boîte) | le pied du formulaire affiche en rouge « Informations d'authentification non fournies. » à côté de la boîte « Session expirée » : texte technique, on croit à une 2e panne. | 05-lien-t, 05-retour-d/t
6. détail | sans compte | t | « Renvoyer le lien » moins de 60 s après | le compte à rebours est figé (« dans 59 secondes » encore après 8 s et après 61 s), et le haut de l'écran dit toujours « un lien vient de partir » alors que la demande est refusée. | 02-limite-1-t, 02-limite-2-t, 02-bis-connu-t
7. détail | compte d'essai | d + t | nouveau mot de passe trop court | trois phrases qui se répètent (« trop court… au minimum 8 caractères. Ce mot de passe est trop courant. Le mot de passe doit comporter au moins 8 caractères. »), placées sous la confirmation ; la règle n'est pas annoncée avant l'envoi. | 03-court-d/t
8. détail | compte d'essai | d + t | « Changer mon mot de passe », toucher le libellé d'un champ | le libellé n'est pas relié au champ (le `for` ne vise aucun `id`) : le champ ne prend pas le focus. | 03-page-d/t
9. détail | Commercial, Admin Ventes | d (aussi Commercial t) | ouvrir /outillage par son adresse (favori) | « Erreur — Impossible de charger l'outillage. Réessayez. » avec « Réessayer » (inutile), « Nouvel outil », « Scanner », puis « Accès réservé aux rôles du module. ». Attendu : dire seulement que la page n'est pas pour ce rôle. | 06-page-com-d, 06-page-adv-d, 06-page-com-t

## Ce qui marche

- Connexion au clavier seul : Identifiant, Mot de passe, Afficher, Se connecter, Mot de passe oublié ; libellés reliés ; Entrée envoie (d + t).
- Mauvais mot de passe : message sous le champ, qui dit quoi faire, focus rendu au champ, rien sur l'existence du compte.
- Connexion et mot de passe oublié : conformes aux maquettes, rien de coupé à 390, boutons de 48 à 56 px.
- Mot de passe oublié : identifiant repris de la connexion ; compte connu et inconnu donnent le même écran et la même réponse.
- Lien absent ou faux : « Ce lien ne marche pas », « Demander un lien », « Revenir à la connexion » ; le jeton disparaît de la barre d'adresse.
- /register, adresse inconnue, /crm/leads et / sans connexion : écran de connexion, aucune page blanche.
- « Changer mon mot de passe » dans le menu du compte (d + t) : actuel demandé, faux refusé, succès, le nouveau connecte et l'ancien est refusé.
- Réinitialisation par le Directeur : changement forcé à la connexion suivante.
- Session expirée, « Se reconnecter » sur place (d) : les 4 valeurs saisies restent.
- Outillage : entrée absente pour Commercial et Admin Ventes (rail, « Plus », tiroir mobile) ; présente pour le Technicien, la page s'ouvre.

## Non rejoué, et pourquoi

- Le vrai lien de réinitialisation (mot de passe trop court sur cet écran, succès, connexion avec le nouveau, lien réutilisé, renvoi sur place) : le lien ne se lit que par `docker logs`, que les règles de cette revue interdisent. Rien n'est affirmé sur ce parcours.
- Reconnexion sur place à 390 : boîte vue, bouton « Se reconnecter » non rejoué à cette taille.
- Limite par adresse IP : non essayée.

## À vérifier (pas un constat)

- Le pied de la connexion dit « vous envoie une invitation » ; l'écran Utilisateurs du Directeur ne propose que « Nouvel utilisateur » avec mot de passe. La maquette porte le même texte.

## État laissé

- Deux comptes d'essai créés par le Directeur (un de plus que prévu, pour contourner la limite horaire du constat 3) : `essai-l5-mdp` et `essai-l5-mdp2`, tous deux désactivés et vus « Inactif » (08-comptes-desactives).
- Aucun lead créé. Aucun mot de passe `rev_*` touché. Compteurs de limite (mot de passe oublié, changement) qui expirent en 1 h.
