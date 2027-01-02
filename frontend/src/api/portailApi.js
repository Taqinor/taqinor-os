import api from './axios'
import { ENVOI_FICHIER } from '../features/lien/envoi'

/* ============================================================================
   NTPRT10/NTPRT11 — API du portail CLIENT authentifié.
   ----------------------------------------------------------------------------
   Toutes les routes vivent sous `/api/django/portail/…` et sont gardées côté
   serveur par `roles.IsPortalClientUser` (portée EXACTE `portail_client` +
   rattachement non nul). Aucun id de client n'est envoyé par le client : le
   scope est déduit du compte connecté côté serveur — un paramètre client_id
   dans l'URL serait exactement le trou qu'on évite.

   Le PDF du devis passe par l'UNIQUE chemin canonique `/proposal`
   (CLAUDE.md règle #4), jamais par un rendu spécifique au portail.
   ========================================================================== */

const corpsVirement = ({ date, montant, recu, corrige }) => {
  const corps = new FormData()
  corps.append('date', date)
  corps.append('montant', montant)
  if (recu) corps.append('recu', recu)
  if (corrige) corps.append('corrige', 'true')
  return corps
}

const portailApi = {
  // NTPRT19 — marque du portail pour le domaine appelant. PUBLIC (sans
  // session) : la page de login doit pouvoir se brander avant toute auth. La
  // société est résolue côté serveur par l'en-tête Host — on n'envoie AUCUN
  // identifiant de société (ce serait un énumérateur de tenants).
  themePublic: () => api.get('/public/portail/theme/'),
  // NTPRT34 — langue du shell portail. SERVEUR (suit le compte), jamais un
  // cookie : c'est le critère d'acceptation. Ouvert aux TROIS portées portail.
  preference: {
    get: () => api.get('/portail/ma-preference/'),
    set: (langue) => api.put('/portail/ma-preference/', { langue }),
  },
  // NTPRT9 — cartes résumé du tableau de bord CLIENT (devis en attente,
  // factures impayées + échéance la plus proche, tickets SAV ouverts,
  // prochain jalon chantier). Aucun id envoyé : le scope vient du compte
  // portail connecté, côté serveur.
  tableauDeBord: () => api.get('/portail/client/tableau-de-bord/'),
  // ADOC117 — acceptation PUBLIQUE d'une invitation (sans session) : corps
  // `{token, mot_de_passe}` SEULS (contrat invitation_accepter.json).
  invitation: {
    // PT-09 — le lien est-il ouvert ? `{marque, langue}`, ou 404 (invitation_verifier.json).
    verifier: (token) =>
      api.post('/public/portail/invitations/verifier/', { token }),
    accepter: (payload) =>
      api.post('/public/portail/invitations/accepter/', payload),
  },
  // ADOC135 — « Mes documents » (contrat mes_documents.json). Le
  // téléchargement est un lien direct (binaire, Content-Disposition attachment) ;
  // le dépôt est un multipart `{fichier, type_document, libelle?}`.
  documents: {
    liste: () => api.get('/portail/mes-documents/'),
    telechargerUrl: (id) => `/api/django/portail/mes-documents/${id}/telecharger/`,
    deposer: (formData) => api.post('/portail/mes-documents/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }, timeout: ENVOI_FICHIER.timeout,
    }),
  },
  // ADOC138 — « Mon équipe » (contrat mon_equipe.json) : invitations/membres,
  // inviter et révoquer réservés à l'administrateur du portail (403 sinon).
  equipe: {
    liste: () => api.get('/portail/mon-equipe/'),
    inviter: (payload) => api.post('/portail/mon-equipe/', payload),
    renvoyer: (id) => api.post(`/portail/mon-equipe/${id}/renvoyer/`, {}),
      revoquer: (id) => api.post(`/portail/mon-equipe/${id}/revoquer/`, {}),
  },
  // ADOC139 — « Mes contrats » de maintenance (contrat
  // mes_contrats_maintenance.json) ; `demander` = renouvellement/résiliation,
  // une DEMANDE traitée en interne (jamais une modification du contrat).
  contrats: {
    liste: () => api.get('/portail/mes-contrats-maintenance/'),
    demander: (id, payload) =>
      api.post(`/portail/mes-contrats-maintenance/${id}/demander/`, payload),
  },
  // ADOC140 — « Ma consommation » (contrat ma_consommation.json) : série de
  // production + alertes ouvertes ; `params.chantier` borne les alertes.
  consommation: (params) =>
    api.get('/portail/client/ma-consommation/', { params }),
  // ADOC141 — recherche scopée au client (contrat recherche_portail.json) et
  // export « mes données » (binaire zip : lien direct, nom de fichier servi).
  recherche: (q) => api.get('/portail/client/recherche/', { params: { q } }),
  exportMesDonneesUrl: () => '/api/django/portail/client/mes-donnees/export/',
  devis: {
    liste: () => api.get('/portail/mes-devis/'),
    detail: (id) => api.get(`/portail/mes-devis/${id}/`),
    accepter: (id, payload) =>
      api.post(`/portail/mes-devis/${id}/accepter/`, payload),
    // Règle #4 — chemin canonique du PDF client, ouvert au propriétaire.
    pdfUrl: (id) => `/api/django/ventes/devis/${id}/proposal/`,
    // PT-33 — `{type: 'modifier'|'refuser', motif, texte}`.
    repondre: (id, reponse) => api.post(`/portail/mes-devis/${id}/reponse/`, reponse, { suppressErrorToast: true }),
  },
  // PT-24 — « Votre dossier », la page par lien du client (contrat dossier_client.json).
  dossier: {
    lire: (token) => api.get(`/public/portail/dossier/${token}/`, { suppressErrorToast: true }),
    demanderNouveauLien: (token) => api.post(`/public/portail/dossier/${token}/nouveau-lien/`, null, { suppressErrorToast: true }),
    facturePdfUrl: (token, id) => `/api/django/public/portail/dossier/${token}/factures/${id}/pdf/`,
    // PT-33 — `{type: 'modifier'|'refuser', motif, texte}`.
    repondreDevis: (token, id, reponse) =>
      api.post(`/public/portail/dossier/${token}/devis/${id}/reponse/`, reponse, { suppressErrorToast: true }),
    // PT-30 — `type` : devis-signe | recu | partage.
    documentUrl: (token, type, id) => `/api/django/public/portail/dossier/${token}/documents/${type}/${id}/`,
    annoncerVirement: (token, id, avis) =>
      api.post(`/public/portail/dossier/${token}/factures/${id}/virement-effectue/`, corpsVirement(avis), { suppressErrorToast: true, timeout: ENVOI_FICHIER.timeout }),
    // Au bureau : relire, ouvrir ou fermer le lien d'un client.
    lien: (clientId) => api.get(`/portail/clients/${clientId}/lien-dossier/`, { suppressErrorToast: true }),
    ouvrirLien: (clientId) => api.post(`/portail/clients/${clientId}/lien-dossier/`, {}),
    fermerLien: (clientId) => api.delete(`/portail/clients/${clientId}/lien-dossier/`),
  },
  factures: {
    liste: () => api.get('/portail/mes-factures/'),
    detail: (id) => api.get(`/portail/mes-factures/${id}/`),
    pdfUrl: (id) => `/api/django/portail/mes-factures/${id}/pdf/`,
    payer: (id) => api.post(`/portail/mes-factures/${id}/payer/`, {}),
    // PT-25 — `{date, montant, recu?}` (contrat mes_factures_virement.json) : un avis, jamais un paiement.
    annoncerVirement: (id, avis) =>
      api.post(`/portail/mes-factures/${id}/virement-effectue/`, corpsVirement(avis), { suppressErrorToast: true, timeout: ENVOI_FICHIER.timeout }),
  },
  // WIR216 — « Mes livraisons » : lecture seule, scopée serveur au client
  // connecté (jamais cout_transport ni prix d'achat, voir selectors
  // installations.livraisons_client_portail).
  livraisons: {
    liste: () => api.get('/portail/mes-livraisons/'),
    // AUD147/AUD301 — la preuve de livraison (POD) se LIT par l'API portail
    // scopée au client connecté. L'écran ne rend plus `pod_url` en lien brut :
    // ce chemin renvoie un DOCUMENT (signataire, tracé de signature,
    // horodatage, photo), pas un fichier — un `<a href>` n'affichait que du
    // JSON. L'ancien lien pointait, lui, l'endpoint INTERNE
    // `/installations/preuves-livraison/<id>/` (403 garanti hors portée
    // interne).
    preuve: (id) => api.get(`/portail/mes-livraisons/${id}/preuve/`),
  },
  // AUD525 — « Mes demandes SAV » (FG233) : la surface CLIENT, jusqu'ici
  // inexistante (le seul ViewSet était gardé `IsResponsableOrAdmin`, refusé à
  // tout rôle portail — code mort). La société et le client viennent du
  // compte connecté, jamais du corps. SOLMVP16 — la déflection KB
  // (`suggestionsKb`/`consulterArticleKb`, XSAV22) a été retirée : kb est un
  // module sorti du produit.
  demandesSav: {
    liste: () => api.get('/portail/mes-demandes-sav/'),
    detail: (id) => api.get(`/portail/mes-demandes-sav/${id}/`),
    creer: (payload) => api.post('/portail/mes-demandes-sav/', payload),
    // ADOC136 — fil client-visible du ticket lié (contrat mes_tickets_fil.json).
    fil: (id) => api.get(`/portail/mes-demandes-sav/${id}/fil/`),
  },
  // NTPRT14, PT-11 — « Mes chantiers » : le détail porte la page de suivi du
  // lien (`suivi_client`), jamais de donnée financière.
  chantiers: {
    liste: () => api.get('/portail/mes-chantiers/'),
    detail: (id) => api.get(`/portail/mes-chantiers/${id}/`),
    repondreDatePose: (id, payload) =>
      api.post(`/portail/mes-chantiers/${id}/date-de-pose/`, payload),
    // AGR618 — « Relevés de ma pompe » (contrat `mes_releves_pompage.json`) :
    // le client connecté saisit heures de pompage / index du compteur d'eau.
    // Le chantier, la société et le client viennent du COMPTE, jamais du corps.
    releves: (id) => api.get(`/portail/mes-chantiers/${id}/releves/`),
    ajouterReleve: (id, payload) =>
      api.post(`/portail/mes-chantiers/${id}/releves/`, payload),
  },
  // NTPRT20/NTPRT27 — portails FOURNISSEUR et PARTENAIRE. Même principe que
  // ci-dessus : aucun identifiant d'entité n'est envoyé, le serveur borne au
  // rattachement du compte connecté.
  fournisseur: {
    tableauDeBord: () => api.get('/portail/fournisseur/tableau-de-bord/'),
    // NTPRT21 — « Mes bons de commande » : le fournisseur est déduit du compte
    // connecté côté serveur. `confirmer` produit le MÊME effet que l'ancien
    // lien tokenisé XPUR22 (accusé posé, date demandée jamais écrasée).
    bonsCommande: {
      liste: (params) => api.get('/portail/mes-bons-commande/', { params }),
      detail: (id) => api.get(`/portail/mes-bons-commande/${id}/`),
      confirmer: (id, payload) =>
        api.post(`/portail/mes-bons-commande/${id}/confirmer/`, payload, { suppressErrorToast: true }),
    },
  },
  partenaire: {
    tableauDeBord: () => api.get('/portail/partenaire/tableau-de-bord/'),
    // NTPRT28 — deal registration : le partenaire vient du compte connecté,
    // jamais du corps. Un 409 signifie « déjà soumis » (anti-doublon 30 j).
    soumissions: {
      liste: (params) => api.get('/portail/mes-soumissions/', { params }),
      detail: (id) => api.get(`/portail/mes-soumissions/${id}/`),
      creer: (payload) => api.post('/portail/mes-soumissions/', payload),
    },
    // NTPRT30 — relevé de commissions (lecture seule) + son PDF. Le PDF est
    // un FICHIER : `responseType: 'blob'`. Il porte le MÊME total que l'écran
    // (le serveur ne calcule le relevé qu'une fois).
    commissions: {
      releve: (params) => api.get('/portail/mes-commissions/', { params }),
      pdf: (params) => api.get('/portail/mes-commissions/pdf/', {
        params, responseType: 'blob',
      }),
    },
  },
  // PACT96-101 — administration ERP du portail (ComptePortailClient et son
  // provisioning, preuve d'acceptation de devis, rapprochement des paiements,
  // documents client, jalons de chantier, demandes de ticket SAV). Distinct
  // de la surface self-service CLIENT ci-dessus : ces ViewSets restent gardés
  // `IsResponsableOrAdmin` côté serveur (`IsAdminRole` en plus pour
  // `provisionner-acces`) — voir apps/portail/views.py.
  admin: {
    // PT-44 — les liens remis aux clients ; l'adresse n'y est jamais (AUD141).
    liensEnvoyes: {
      liste: () => api.get('/portail/liens-envoyes/'),
      // `coupure` : le numéro de la coupure que la personne vient de lire (question V).
      remettreSuivi: (interventionId, remis = false, coupure = undefined) => api.post(`/portail/liens-envoyes/suivi/${interventionId}/`, { remis, coupure }),
      couperSuivi: (interventionId) => api.delete(`/portail/liens-envoyes/suivi/${interventionId}/`),
    },
    comptes: {
      liste: (params) => api.get('/portail/comptes-portail/', { params }),
      creer: (payload) => api.post('/portail/comptes-portail/', payload),
      // N2 — la ligne et l'accès en une seule demande ; refaite, elle rend le même accès.
      ouvrirAcces: (client) => api.post('/portail/comptes-portail/ouvrir-acces/', { client }, { timeout: 60000 }),
      patch: (id, payload) => api.patch(`/portail/comptes-portail/${id}/`, payload),
      provisionnerAcces: (id) =>
        api.post(`/portail/comptes-portail/${id}/provisionner-acces/`, {}),
      // PT-06 — nouveau mot de passe temporaire, par e-mail seulement.
      renvoyerIdentifiants: (id) =>
        api.post(`/portail/comptes-portail/${id}/renvoyer-identifiants/`, {}),
      // AUD141 — le jeton d'accès ne figure plus dans le payload de liste
      // (seul un aperçu `token_apercu`). Le lien complet se DEMANDE, par une
      // action POST réservée à l'administrateur et journalisée côté serveur.
      lienAcces: (id) => api.post(`/portail/comptes-portail/${id}/lien-acces/`, {}),
    },
    acceptationsDevis: {
      liste: (params) => api.get('/portail/acceptations-devis-portail/', { params }),
    },
    // ACT-1 — ce que les clients font par leurs liens.
    activiteClients: { liste: () => api.get('/portail/activite-clients/') },
    // MATIN-1 — tout ce qui attend le bureau dans le portail.
    aTraiter: { lire: () => api.get('/portail/a-traiter/') },
    // BUR-5 — les virements que les clients disent avoir faits.
    virementsAnnonces: { liste: () => api.get('/portail/virements-annonces/') },
    paiementsFacture: {
      liste: (params) => api.get('/portail/paiements-facture-portail/', { params }),
      rapprocher: (id, payload) =>
        api.post(`/portail/paiements-facture-portail/${id}/rapprocher/`, payload ?? {}),
    },
    documentsClient: {
      liste: (params) => api.get('/portail/documents-client-portail/', { params }),
      marquerTraite: (id) =>
        api.post(`/portail/documents-client-portail/${id}/marquer_traite/`, {}),
    },
    jalonsChantier: {
      liste: (params) => api.get('/portail/jalons-chantier-portail/', { params }),
      // ADOC129 — plus de création manuelle (POST 405 côté serveur) : on
      // corrige un jalon synchronisé (tracé), on ne supprime qu'un hérité.
      corriger: (id, payload) => api.patch(`/portail/jalons-chantier-portail/${id}/`, payload),
      supprimer: (id) => api.delete(`/portail/jalons-chantier-portail/${id}/`),
      marquerAtteint: (id) =>
        api.post(`/portail/jalons-chantier-portail/${id}/marquer_atteint/`, {}),
      marquerNonAtteint: (id) =>
        api.post(`/portail/jalons-chantier-portail/${id}/marquer_non_atteint/`, {}),
    },
    demandesTicket: {
      liste: (params) => api.get('/portail/demandes-ticket-portail/', { params }),
      prendreEnCharge: (id, payload) =>
        api.post(`/portail/demandes-ticket-portail/${id}/prendre_en_charge/`, payload ?? {}),
      // ADOC118 — corrige le ticket SAV lié (même borne serveur : ticket de
      // CE client dans CETTE société ; 409 sur une demande résolue/refusée).
      lierTicket: (id, payload) =>
        api.post(`/portail/demandes-ticket-portail/${id}/lier-ticket/`, payload ?? {}),
      // ASOC98 — refus motivé ({ motif }) ; 409 sur une demande close.
      refuser: (id, payload) =>
        api.post(`/portail/demandes-ticket-portail/${id}/refuser/`, payload ?? {}),
    },
  },
}

export default portailApi
