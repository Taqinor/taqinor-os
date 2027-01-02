# Demande à Chantiers : un lien coupé ne se refait pas sans dire par qui (02/01/2027)

**Décision du fondateur (question V).** Avant de donner un nouveau lien de suivi après une coupure, la personne lit qui l'a coupé et quand, puis confirme.
Construit dans le portail (« Liens envoyés »). Il reste une porte : `GET installations/interventions/<id>/lien-client/`
(`apps/installations/views/intervention.py`, `token = interv.ensure_lien_client_token()`) refait un lien coupé sans rien dire.

## À changer
1. La route : avant cette ligne, appeler `coupure_a_lire(interv, numero)` de `apps/installations/liens_envoyes.py`, prêt et testé. Il lève un 409 avec
   la phrase à montrer ; `numero` est le paramètre `coupure` de la demande (`coupe.id` rendu par la liste du portail).
2. Trois écrans appellent la route : `InterventionLiensPublicsPanel.jsx:133` (« Générer le lien de suivi »), `useRappelPose.jsx:30` (rappel de pose, avale
   les erreurs) et `PhotosDuClient.jsx:73` (« Prévenir le client »). Les deux derniers ne disent pas qu'un lien neuf est fait : montrer la phrase du 409 et
   renvoyer vers « Liens envoyés » suffit.

Preuve : couper un lien, puis l'une de ces trois actions ; un lien neuf part sans avertissement.
