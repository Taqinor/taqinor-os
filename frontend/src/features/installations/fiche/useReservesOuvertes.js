import { useEffect, useState } from 'react'
import installationsApi from '../../../api/installationsApi'
import { formatNumber, toNumber } from '../../../lib/format'
import { estReserveOuverte } from '../statuses'

const lire = (id) => Promise.resolve().then(() => installationsApi.getReservesChantier(id))
  .then((r) => { if (!Array.isArray(r?.data)) throw new Error('réserves illisibles'); return r.data.filter(estReserveOuverte) })

/* Réserves OUVERTES du chantier, lues sur la même route que la fiche de
   recette. Pas encore lues, refusées ou en panne : liste vide, rien n'est dit
   (jamais un « 0 » qu'on n'a pas lu). `version` change quand le chantier est relu. */
export default function useReservesOuvertes(id, actif, version) {
  const [lu, setLu] = useState({ id: null, liste: [] })
  useEffect(() => {
    if (!actif) return undefined
    let vivant = true
    lire(id).catch(() => []).then((liste) => { if (vivant) setLu({ id, liste }) })
    return () => { vivant = false }
  }, [id, actif, version])
  return lu.id === id ? lu.liste : []
}

/* « Marquer réceptionné » : ce qu'il faut savoir avant, dans le dialogue de
   l'ERP. Réserves relues au clic ; illisibles, c'est dit. `null` = rien à demander. */
export async function questionReception(id, completion) {
  const reserves = await lire(id).catch(() => null)
  const incomplete = Number.isInteger(completion) && completion < 100
  if (reserves?.length === 0 && !incomplete) return null
  const n = reserves?.length ?? 0
  const phrases = [
    n > 0 && `${n} réserve${n > 1 ? 's' : ''} encore ouverte${n > 1 ? 's' : ''} : ${reserves.map((r) => r.description || 'sans description').join(' ; ')}.`,
    reserves === null && 'Les réserves de ce chantier n’ont pas pu être lues.',
    incomplete && `La checklist est faite à ${completion} %.`,
  ].filter(Boolean)
  return { title: 'Marquer ce chantier « Réceptionné » ?', description: phrases.join(' '), confirmLabel: 'Marquer réceptionné', cancelLabel: 'Annuler', destructive: false }
}

/* Avant de clôturer : le reste dû, relu au clic sur la route « L'argent » de la fiche. Vide quand tout
   est encaissé, sans vente liée, ou pour qui le serveur refuse les montants (403). */
export async function resteAEncaisser(id) {
  try {
    const reste = toNumber((await installationsApi.getChantierArgent(id)).data?.reste_ttc)
    if (!(reste > 0)) return ''
    return `Il reste ${formatNumber(reste, { decimals: Number.isInteger(reste) ? 0 : 2 }).replace(/\u202f/g, '\u00a0')} DH à encaisser sur ce chantier.`
  } catch (err) {
    return err?.response?.status === 403 ? '' : 'Le reste à encaisser sur ce chantier n’a pas pu être lu.'
  }
}

/* Fiche : prévenir du reste dû avant de clôturer, jamais bloquer. Faux = « Annuler ». */
export async function accordDeCloture(id, confirmer) {
  const reste = await resteAEncaisser(id)
  return !reste || confirmer({ title: 'Clôturer ce chantier ?', description: reste, confirmLabel: 'Clôturer', cancelLabel: 'Annuler', destructive: false })
}
