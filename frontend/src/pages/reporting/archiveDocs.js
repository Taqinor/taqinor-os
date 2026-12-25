// N32 — Helpers purs pour l'archive documentaire (testables sans DOM).
// Les libellés FR des types de document et le tri par date décroissante.

import { fuseauMaroc } from '../../lib/dateLocale.js'
import { formatDate } from '../../lib/format.js'

// « 24/12/2026 » : un instant se lit au Maroc ; une date seule, telle quelle ; sans date, « — ».
export const dateLue = (d) => formatDate(d, String(d ?? '').length > 10 ? { timeZone: fuseauMaroc(d) } : {})

export const TYPE_LABELS = {
  devis: 'Devis',
  facture: 'Facture',
  avoir: 'Avoir',
  bon_commande: 'Bon de commande',
  pv_reception: 'PV de réception',
  bon_livraison: 'Bon de livraison',
  dossier_remise: 'Dossier de remise',
  attestation: 'Attestation',
}

export function typeLabel(doc) {
  return TYPE_LABELS[doc.type] || doc.label || doc.type
}

// Tri du plus récent au plus ancien ; les documents sans date passent en fin.
export function sortDocsDesc(docs) {
  return [...(docs || [])].sort((a, b) => {
    const da = a.date || ''
    const db = b.date || ''
    if (da === db) return 0
    return da < db ? 1 : -1
  })
}
