// D5 — les motifs d'attente d'un ticket et les dates « à revoir le ».
import { ymdLocal } from '../../pages/sav/ticketsLogique'

export const MOTIFS_ATTENTE = [
  { value: 'client', label: 'Réponse du client', reprise: 'Réponse reçue' },
  { value: 'piece', label: 'Pièce', reprise: 'Pièce reçue' },
  { value: 'fabricant', label: 'Fabricant', reprise: 'Réponse du fabricant reçue' },
  { value: 'retour', label: 'Retour à prévoir', reprise: 'Reprendre le ticket' },
]

/** Le motif servi ; une pause ancienne, sans motif, est une attente client. */
export function motifAttente(ticket) {
  const code = ticket.attente_motif || (ticket.en_attente_client ? 'client' : null)
  return MOTIFS_ATTENTE.find((m) => m.value === code) ?? null
}

const formater = (iso, options) => new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', options)

export const dateRelance = (iso) => formater(iso, { weekday: 'long', day: 'numeric', month: 'long' })
export const relanceDepassee = (iso) => Boolean(iso) && iso < ymdLocal(new Date())

/** Le badge de la liste : « En attente, relance jeudi 7 ». */
export function texteBadgeAttente(ticket) {
  const iso = ticket.attente_retour_le
  return iso ? `En attente, relance ${formater(iso, { weekday: 'long', day: 'numeric' })}` : 'En attente'
}
