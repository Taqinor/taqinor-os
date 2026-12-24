// R11-20 — la ville saisie sur un devis sans lead, liée au client pour lequel
// elle a été choisie (changer de client ne garde pas la ville du précédent).
import { useState } from 'react'

export function useVilleSansLead(clientId) {
  const [saisie, setSaisie] = useState({ client: '', ville: '' })
  const client = String(clientId || '')
  return [saisie.client === client ? saisie.ville : '', (ville) => setSaisie({ client, ville })]
}
