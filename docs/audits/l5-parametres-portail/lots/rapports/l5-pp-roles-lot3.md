# Rôles et connexion, lot 3 « Inviter » et points de la revue du lot 2

Branche `l5-pp/roles-lot2`, à la suite du lot 2. Aucune PR, aucun déploiement, rien touché en production.

## Inviter une personne (TR-23, TR-24, TR-25, TR-26)
Un seul commit : les quatre tâches partagent le même lien, la même fenêtre et la même ligne.
- Une adresse et un rôle ; personne ne choisit le mot de passe d'un autre. Le rôle proposé est le plus limité, avec une phrase tirée de ses droits réels.
- La ligne dit « Invité le …, pas encore venu. Le lien expire le … » ; renvoyer (l'ancien lien ne sert plus), copier le lien, annuler.
- Courriel non parti : la fenêtre donne le lien tout de suite. Adresse commune (contact@, info@) : avertissement, sans bloquer.
- Le lien ne suit ni un autre rôle, ni une autre adresse, ni un compte désactivé. Un Directeur ne s'invite que par un Directeur.
- Migration additive `authentication/0038` (trois colonnes sur `LienMotDePasse`).

## Revue en direct du lot 2
1. Session expirée : l'écran dit que la saisie est gardée en se reconnectant sur place, et perdue par la page de connexion.
2. Attentes en minutes ou « une heure », côté serveur pour tous les écrans. 6. Le compte à rebours descend.
3. et 4. Mot de passe : un seul message. La bannière de connexion ne lève plus d'avis par-dessus le titre.
5. « Vous n'êtes plus connecté. Reconnectez-vous, puis recommencez. » 7. Trop court : une phrase. 8. Libellés reliés.
9. `/outillage` sans le droit : page « Accès refusé ».
- Trouvé en rejouant : depuis Paramètres, « Mettre à jour le mot de passe » rechargeait la page sans rien envoyer (formulaire imbriqué). Corrigé.
- Société suspendue : clé d'accès (en-tête et adresse), OAuth, SCIM et agenda ne répondent plus ; tout revient à la réouverture.

## Contrôles
- Serveur : `authentication`, `apps.roles`, `core`, enveloppe d'erreur, 4 575 tests, 5 rouges connus, rouges aussi sur la base avec ces réglages rapides (sans migrations). `apps.publicapi`, `apps.identity`, agenda : 842 tests, 2 rouges dus aux mêmes réglages (table non amorcée, migrations absentes).
- Écran : 1 371 tests verts, puis Paramètres 440 verts.
- Vrai navigateur à 390 px contre un serveur local : inviter, copier, accepter, entrer, renvoyer ; puis les points 1, 2, 3, 5, 6, 7, 9.
- Pas joués : suite e2e, envoi réel d'un courriel (aucune clé ici).

## À savoir
- `constats.md` du lot 2 n'est pas encore sur `l5-pp/notes` : travaillé depuis le message.
- Fichiers hors module touchés à la demande : `publicapi`, `identity`, `reporting/calendar.py`, `installations/module.config.jsx`, `core/exceptions.py`.
- TR-27 attend la décision 8. Décisions 2 (longueur du mot de passe) et 7 (Directeur et mot de passe oublié) toujours ouvertes.
