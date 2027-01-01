import { normalizePhoneE164 } from '../../../lib/format'
import { getField, leadOppose } from './draftCore'
import { RAISON_WHATSAPP_OPPOSE } from '../stages'

// La garde de contact à l'écran : la raison du refus, ou null. Le serveur refuse de son côté (`garde_contact_du_lead`, 409).
export function refusWhatsApp(state) {
  if (leadOppose(state)) return RAISON_WHATSAPP_OPPOSE
  if (getField(state, 'perdu') || state.server?.perdu) return 'Lead perdu : pas de message WhatsApp.'
  if (state.server?.is_archived) return 'Lead archivé : pas de message WhatsApp.'
  return null
}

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
