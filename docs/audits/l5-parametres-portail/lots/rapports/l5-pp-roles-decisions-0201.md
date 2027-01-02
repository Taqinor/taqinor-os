# Rôles et connexion : décisions du 02/01/2027 et revue de la demande 1842

Branche `l5-pp/roles-lot2`. Décisions transmises par le bureau ; aucune n'a été prise ici.

## Questions au fondateur, avec ma recommandation

1. **Clé d'API d'une personne dont le rôle a été réduit.** Recommandé : la clé ne peut jamais plus que le rôle actuel de son auteur ; ses accès en trop sont coupés et la personne prévenue. Rien n'est construit.
2. **« Lecture seule ».** Le rôle livré ne porte aucun prix d'achat, marge, salaire, paie ni export ; il voit les prix de vente et les coordonnées des clients. C'est conforme au registre, relu en base. La revue a vu le **bouton** du même nom dans l'éditeur : il coche aussi prix d'achat, marges et bulletins de paie. L'écran le dit maintenant. Recommandé : que le bouton laisse ces données à cocher une par une.
3. **Compte sans rôle** (essayé en local) : il voit les prix d'achat et la marge dans le catalogue, et les listes de devis, factures, commandes fournisseurs, chantiers et documents lui répondent. Clients, tickets, tâches et comptes lui sont refusés. « Mes droits » lui dit pourtant qu'il n'a pas de rôle. Repli voulu pour les anciens comptes ; l'API ne permet plus d'en créer. Recommandé : ne rien ouvrir sans rôle, après avoir compté ces comptes en production.
4. **Un Administrateur peut-il encore entrer dans le compte d'un autre ?** Oui, pas dans celui d'un Directeur. Il change l'adresse e-mail de la personne (accepté, vérifié), puis envoie le lien à cette adresse. Il peut aussi copier l'invitation d'un compte pas encore ouvert. Tout est à l'historique. Recommandé : prévenir l'ancienne adresse, et attendre 24 h avant tout lien après un changement d'adresse. Le texte « Vie privée » reste vrai.

Toujours en attente : TR-63, décision 11 (TR-60).

## Décidé et construit

| N° | Décision | État |
|---|---|---|
| 1 | Rôle « Directeur » et rôles avec passe-outre, copies comprises : réservés à un Directeur | DEC-1 |
| 2 | Accès d'urgence : « Mettre fin maintenant », coupé aussitôt, à l'historique | DEC-2 |
| 3 | « Mot de passe oublié » par e-mail s'il désigne un seul compte ; même réponse, même durée | DEC-3 |
| 4 | Client anonymisé : accès portail fermé, nom et e-mail effacés | déjà construit par Portail ; ses essais passent |
| 5 | 12 caractères pour l'équipe, au prochain changement ; comptes externes : 8 | DEC-5 |
| 6 | Un Directeur peut utiliser « Mot de passe oublié » | DEC-6 |
| 7 | Plus de mot de passe tapé pour un autre : un lien de 30 minutes | DEC-7 |
| 8 | Compte d'un Directeur : un Administrateur le débloque, rien d'autre | DEC-8 |

À savoir : l'ancien mot de passe marche jusqu'au choix du nouveau ; sans courriel réglé, le lien ne part pas et l'écran le dit ; identifiant et e-mail ont chacun leur compteur, soit 6 courriels par heure au plus au lieu de 3 ; `POST /users/` et `auth/register/` acceptent encore un mot de passe à la création (l'assistant de démarrage s'en sert) ; « Nouvel utilisateur » et « Inviter » se recouvrent.

## Revue 1842

- Liste des rôles à 390 px : 1004 px de large avant, 367 après. Nom refusé : sous son champ, curseur dessus.
- Le résumé nomme prix d'achat, marges, appels d'offres, coût des défauts, salaires, paie, journal et chaque export. « Lecture seule » ne coche plus « Voir et modifier les salaires », qui écrit.
- Export des achats refusé : un message s'affiche chez moi, mais il montre un code et le bouton ne devrait pas paraître. Demande à Stock.

## Demandes et contrôles

Demandes : `demande-stock-export-achats.md`, `demande-onboarding-inviter-sans-mot-de-passe.md`, `demande-portail-longueur-mot-de-passe.md`, `demande-parametres-longueur-mot-de-passe.md`. Fichier d'une autre session touché : deux lignes de `apps/taches/tests/test_jetons.py`.
Contrôles : essais serveur de mes modules et voisins (6 452), sans rouge nouveau ; 236 essais d'écran ; eslint, flake8, forme du code, contrats d'import, schéma et devise. Gardes du dépôt encore rouges, aucune par mes fichiers : écrans atteignables, page 1 des listes, essais sur source, blocs copiés et propriétaires (`features/lien`, `features/portail`, `client.html`), attente fixe et erreur avalée (Tâches), lignes longues (`photos_client.py`, `test_securite_liens.py`). Les essais e2e modifiés n'ont pas été lancés.
