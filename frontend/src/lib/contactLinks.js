// VX108 — liens tel:/wa.me partagés (extraits de LeadCard.jsx) afin que tout
// écran affichant un numéro de téléphone puisse offrir un lien cliquable
// (tap-to-call / WhatsApp) au lieu d'un simple texte à recomposer.
// Présentation pure : aucune mutation, aucune dépendance externe.
// Extension explicite : module testé sous `node --test` (ESM strict).
import { normalizePhoneE164 } from './format.js'

// Numéro de téléphone nettoyé pour un lien tel: (chiffres et + initial).
export function telHref(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return null
  const cleaned = s.replace(/[^\d+]/g, '')
  return cleaned ? `tel:${cleaned}` : null
}

// QJR635 — LE constructeur de lien wa.me (déménagé de
// features/ventes/clientProposalLink.js, qui le ré-exporte). `digitsE164`
// doit déjà être normalisé (« 2126… ») ; sans numéro → null (jamais un wa.me
// inventé) ; sans texte → pas de `?text=`.
export function buildWaUrl(digitsE164, text) {
  if (!digitsE164) return null
  const base = `https://wa.me/${digitsE164}`
  return text ? `${base}?text=${encodeURIComponent(text)}` : base
}

// QJR635 — lien wa.me depuis un numéro SAISI : normalisé (« 06 61… » →
// 212661…) par `normalizePhoneE164`, LA règle du serveur ; null sinon.
// AVIS12 (tour 8 du L5 visites) — un numéro étranger sans « + » ni « 00 »
// n'est plus accepté ici : le serveur le refuse (« Aucun numéro WhatsApp
// exploitable »), la carte offrait donc un lien que le dialogue démentait.
export function waHref(raw, text) {
  const s = String(raw ?? '').trim()
  if (!s) return null
  return buildWaUrl(normalizePhoneE164(s), text)
}
