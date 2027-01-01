import { normalizePhoneE164 } from '../../../lib/format'
import { getField } from './draftCore'

// L5F-212 — les numéros de la fiche, calculés UNE fois (rail et barre-pouce).
export function contactDuLead(state) {
  const telephone = (getField(state, 'telephone') || '').trim()
  const whatsapp = (getField(state, 'whatsapp') || '').trim()
  const callPhone = telephone || whatsapp
  // LW7 — bouton WhatsApp armé UNIQUEMENT sur un numéro normalisable (sinon
  // null). 25/08/2026 — E.164 générale : un numéro étranger arme aussi.
  const waPhone = normalizePhoneE164(whatsapp || telephone)
  // La raison d'un bouton grisé, écrite à côté (« invalide » seulement quand un numéro existe).
  const raisonNumero = !callPhone ? 'Aucun numéro sur cette fiche'
    : (!waPhone ? 'Numéro de téléphone invalide' : null)
  return { telephone, whatsapp, callPhone, waPhone, raisonNumero }
}
