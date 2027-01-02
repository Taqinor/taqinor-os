/* POI-2 — les adresses que le client ouvre depuis un message, avec la page de chacune (chemin sous
   `src/`). Source unique : le routeur du client, le préchargement (vite.config.js) et la garde de
   nginx.conf la lisent. `/portail/client/*` (compte connecté) reste avec l'application. */
export const PAGES_CLIENT = {
  '/dossier/:token': 'features/portail/dossier/DossierClientPage.jsx',
  '/intervention/:token': 'pages/installations/InterventionSuiviPublicPage.jsx',
  '/intervention-rapport/:token': 'pages/installations/InterventionRapportPublicPage.jsx',
  '/suivi/:token': 'pages/sav/TicketSuiviPage.jsx',
  '/e/:token': 'pages/sav/EquipementSignalerPage.jsx',
  '/payer/:token': 'pages/ventes/factureList/PagePaiementPublic.jsx',
  '/acte/:token': 'pages/installations/contrats/ActePublicPage.jsx',
  '/pre-visite/:token': 'pages/visites/PreVisitePublicPage.jsx',
  '/rdv/:token': 'pages/crm/PublicBookingPage.jsx',
  '/ged/signature/:token': 'pages/ged/PublicSignaturePage.jsx',
  '/ged/signataire/:token': 'pages/ged/PublicSignaturePage.jsx',
  '/ged/partage/:token': 'pages/ged/PublicPartagePage.jsx',
  '/ged/depot/:token': 'pages/ged/PublicDepotPage.jsx',
  '/portail/invitation/accepter': 'features/portail/PortailInvitationAccepter.jsx',
}
export const ADRESSES_CLIENT = Object.keys(PAGES_CLIENT)

/** Cette adresse (sans paramètres) reçoit-elle client.html ? Même réponse que nginx.conf : un lien abîmé
    (segment en trop) aussi, pour dire qu'il est incomplet au lieu de montrer « Se connecter ». */
export const estAdresseClient = (chemin) => ADRESSES_CLIENT.some((adresse) => (
  new RegExp(`^${adresse.replace(':token', '[^/]+(/.*)?')}/?$`).test(chemin)))
