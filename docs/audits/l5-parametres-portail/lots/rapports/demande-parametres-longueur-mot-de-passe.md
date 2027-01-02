# Demande de « Rôles et connexion » à Paramètres : la longueur du mot de passe

Décision du 02/01/2027 (transmise par le bureau) : 12 caractères au moins pour les comptes de l'équipe, appliquée par
`authentication/password_policy.py`. Le réglage de la société ne peut plus que demander davantage.

- `frontend/src/pages/parametres/AvanceSection.jsx` : le texte « longueur 8 » est faux. Écrire : « Un compte de
  l'équipe demande toujours 12 caractères au moins ; ce réglage peut en demander plus. »
- `frontend/src/pages/parametres/limites.js` et `apps/parametres/bornes.py` : une valeur sous 12 n'a d'effet que sur
  les comptes des clients et partenaires ; le dire sous le champ.
