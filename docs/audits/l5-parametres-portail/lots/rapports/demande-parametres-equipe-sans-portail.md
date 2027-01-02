# Demande à la session Paramètres : aucun compte portail dans « Équipe »

Origine : constat F3 du rejeu de la PR 1836. Établi par lecture du code le 02/01/2027 ; l'écran « Équipe » n'a pas été rejoué.

**Constat.** `frontend/src/pages/parametres/EquipeSection.jsx:783` lit `/users/`, qui rend aussi les comptes des clients, fournisseurs et partenaires. Le filtre suivant n'écarte que les comptes inactifs. Ces comptes sont donc proposés comme responsable d'un département (l. 397), chef (l. 528) et membres d'une équipe (l. 540).

**À faire à l'écran.** Écarter `isPortalUser(u)` (`features/portail/portalScope.js`) dans ce même filtre, avec un test. Garder visible un compte portail déjà chef ou membre, pour pouvoir le retirer.

**Déjà tenu par le serveur** (branche `l5-pp/roles-lot2`) : départements et équipes de l'organisation refusent ces comptes en 400, sous le champ `responsable`, `chef` ou `membres`. Celui qui y était déjà n'empêche pas d'enregistrer.

**Pas fait, autres propriétaires.** Les équipes commerciales (`apps/crm/serializers_clients.py::EquipeCommercialeSerializer`) et de terrain (`apps/installations/serializers.py::EquipeSerializer`) s'écrivent depuis le même écran. Joué le 02/01/2027 : leur serveur accepte ces comptes. Demandes : `demande-crm-comptes-portail.md` et `demande-chantiers-equipe-sans-portail.md`.
