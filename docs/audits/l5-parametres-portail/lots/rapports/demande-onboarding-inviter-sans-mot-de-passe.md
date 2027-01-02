# Demande de « Rôles et connexion » au démarrage : inviter sans mot de passe

Décision du 02/01/2027 (transmise par le bureau) : personne ne tape le mot de passe d'un autre, on envoie un lien.

- `frontend/src/pages/onboarding/DemarrageWizard.jsx`, étape « Inviter un premier coéquipier » : le champ
  « Mot de passe temporaire » reste à retirer. Envoyer `{ email, username, role }` à `POST /users/inviter/` (adresse ou
  identifiant, au choix) au lieu de `POST /users/`. La réponse dit `courriel_parti` ; s'il est faux, montrer
  `FenetreLien` (`pages/admin/InviterPersonne.jsx`) avec `compte`, pour copier le lien.
- Son refus actuel « Impossible d'inviter ce coéquipier » cache la raison : depuis la règle des 12 caractères, un mot de
  passe plus court y échoue sans explication. Le passage au lien règle aussi cela.
- Un essai : aucun champ de mot de passe à cette étape, et l'adresse appelée est `/users/inviter/`.
