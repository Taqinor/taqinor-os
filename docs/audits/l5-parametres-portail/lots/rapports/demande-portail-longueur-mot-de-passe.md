# Demande de « Rôles et connexion » au Portail : la longueur du mot de passe

Décision du 02/01/2027 (transmise par le bureau) : 12 caractères au moins pour les comptes de l'équipe. Un
compte client, fournisseur ou partenaire garde 8. La règle lit la portée du compte (`password_policy.longueur_minimale`).

- **À changer** : `apps/portail/services.py`, `accepter_invitation_portail`. Le compte provisoire passé à
  `valider_mot_de_passe` n'a pas de portée : il passe pour un compte de l'équipe, et la personne invitée par un
  client doit taper 12 caractères au lieu de 8. Ajouter `portee=CustomUser.PORTEE_PORTAIL_CLIENT` à ce
  `CustomUser(...)`, avec un test qui accepte un mot de passe de 9 caractères.
- **Tant que ce n'est pas fait** : rien ne casse, l'écran dit la longueur demandée.
