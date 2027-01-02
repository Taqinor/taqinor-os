# Rôles et connexion : décisions du 02/01/2027 et revue de la demande 1842

Branche `l5-pp/roles-lot2`. Décisions transmises par le bureau ; aucune n'a été prise ici.

## Questions ouvertes (02/01/2027, avec la recommandation)

1. **Renvoyer ses accès à un client dont l'adresse vient d'être corrigée** : faut-il la même prudence que pour l'équipe ? Recommandé : prévenir l'ancienne adresse et l'écrire à l'historique, sans attente de 24 heures (la correction est le cas courant, PT-06).
2. **Un abonnement webhook déjà créé par une personne dont le rôle est réduit** : continue-t-il ? Recommandé : non, il suit le rôle comme une clé. Aujourd'hui la règle ne vaut qu'à la création et à la modification.
3. **Voir l'application comme un rôle (TR-63)** : recommandé, non pour l'instant ; « Mes droits », le résumé d'un rôle et la comparaison répondent déjà à la question.
4. **Demander un accès depuis un refus (TR-60)** : recommandé, oui, par une notification aux administrateurs.

Autorisation demandée au bureau : toucher `core/views.py` et `core/health.py` hors de `ScheduledExportViewSet`, pour finir REP-5 (deux points ; cette session ne peut pas écrire au bureau, le détail est dans son dernier message).

À compter en production avant la mise en ligne : les clés d'API dont l'auteur n'a plus « Gérer les intégrations », « Voir les coordonnées des clients » ou « Voir les prix de vente » ; elles, ou la portée en cause, s'arrêteront.

## Questions déjà répondues

Quatre questions posées (clé d'API, bouton « Lecture seule », compte sans rôle, adresse e-mail changée par un Administrateur). Détail donné au bureau ; réponses du 02/01/2027 construites, voir `l5-pp-roles-reponses-0201.md`.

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
