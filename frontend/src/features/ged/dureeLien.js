import { useState } from 'react'
import { formatDate } from '../../lib/format'

/* D-PP-12 (Reda, 01/01/2027) : un lien public dure 30 jours si rien n'est
   réglé ; la date se voit avant la création et se change sur chaque lien. */
export const DUREE_LIEN_JOURS = 30

const finDeJournee = (d) => { d.setHours(23, 59, 59, 0); return d }

/** « 1er février 2027 », « 3 février 2027 ». */
export const jourLong = (d) => formatDate(d, { long: true }).replace(/^1 /, '1er ')

/** « jusqu'au 3 février » s'entend jour compris, à l'heure de la personne. */
export function finDans(jours) {
  const d = new Date()
  d.setDate(d.getDate() + jours)
  return finDeJournee(d)
}

/** Jour choisi dans un champ date (« 2027-02-03 ») ; null si vide ou passé. */
export function finDuJour(jour) {
  const [a, m, j] = String(jour || '').split('-').map(Number)
  if (!a || !m || !j) return null
  const fin = finDeJournee(new Date(a, m - 1, j))
  return fin > new Date() ? fin : null
}

/** Choix d'une durée : `fin` est la date retenue, null tant qu'elle manque. */
export function useDuree() {
  const [choix, setChoix] = useState(String(DUREE_LIEN_JOURS))
  const [jour, setJour] = useState('')
  const fin = choix === 'date' ? finDuJour(jour) : finDans(Number(choix))
  return { choix, setChoix, jour, setJour, fin }
}

/** Copie une adresse ; false si le navigateur refuse (elle reste lisible). */
export async function copierAdresse(url) {
  try {
    await navigator.clipboard.writeText(url)
    return true
  } catch { return false }
}
