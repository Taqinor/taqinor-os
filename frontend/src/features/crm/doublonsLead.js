// L5F-185 — la règle du doublon d'un lead, écrite une fois pour la saisie courte et le formulaire complet :
// le numéro est cherché dès 8 chiffres (avant, trop de fiches répondent), l'e-mail dès qu'il est tapé.
import { useDuplicateCheck } from '../../hooks/useDuplicateCheck'

export const CHIFFRES_MIN_DOUBLON = 8
const compterChiffres = (saisi) => (saisi || '').replace(/\D/g, '').length

export function useDoublonsLead(telephone, email, options) {
  const cherche = compterChiffres(telephone) >= CHIFFRES_MIN_DOUBLON ? telephone : ''
  const trouves = useDuplicateCheck(cherche, email, options)
  return cherche || (email || '').trim() ? trouves : []
}
