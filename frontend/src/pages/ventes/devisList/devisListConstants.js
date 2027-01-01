import { STATUT_DEVIS_LABELS } from '../../../features/ventes/devisStatuts.js'

// QJR654 — libellés et filtres de statut : la table unique (devisStatuts.js).
export const STATUT_DISPLAY = STATUT_DEVIS_LABELS

// WIR21 — vues sauvegardées côté serveur (apps.uxviews.SavedView, NTUX1/2).
export const DL_ECRAN = 'ventes.devis'

// Lot 7 — colonnes du tableau par disposition : la fiche d'un devis, la liste, les vieux brouillons.
export const NOMBRE_COLONNES = { fiche: 8, liste: 6, brouillons: 6, compacte: 3 }
