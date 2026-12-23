// P98-06 — « Resynchroniser » réussi se DIT (le même Toaster que partout, `lib/toast`). L'atelier se recharge
// aussitôt après : la phrase est gardée pour être redite à l'ouverture suivante, sinon elle part avec la page.
import { toastSuccess } from '../../../lib/toast'
import { formatMAD, formatNumber } from '../../../lib/format'

const cle = (calepinageId) => `taqinor.calepinage.succes-devis.${calepinageId}`
const DUREE_MS = 60000
// Stockage refusé par le navigateur (navigation privée) : la phrase n'est alors dite qu'une fois.
const sansStockage = (erreur) => console.debug('Succès du devis non gardé', erreur)

/** La phrase, faite des seules valeurs SERVIES (aperçu confirmé, version créée) : une valeur absente est omise. */
export function phraseSuccesDevis(apercu, version) {
  const reference = version?.reference || apercu?.reference
  const detail = []
  if (apercu?.panneaux != null) {
    detail.push(`${formatNumber(apercu.panneaux)} panneau${apercu.panneaux > 1 ? 'x' : ''}`)
  }
  const ttc = apercu?.totaux?.apres?.ttc
  if (ttc != null) detail.push(`total ${formatMAD(ttc)} TTC`)
  return `Devis ${reference ? `${reference} ` : ''}mis à jour${detail.length ? ` : ${detail.join(', ')}` : ''}.`
}

export function annoncerSuccesDevis(calepinageId, phrase) {
  toastSuccess(phrase)
  try { sessionStorage.setItem(cle(calepinageId), JSON.stringify({ phrase, a: Date.now() })) } catch (erreur) { sansStockage(erreur) }
}

/** Oublie la phrase gardée : la page ne s'est pas rechargée, elle a déjà été lue. */
export function oublierSuccesDevis(calepinageId) {
  try { sessionStorage.removeItem(cle(calepinageId)) } catch (erreur) { sansStockage(erreur) }
}

export function redireSuccesDevis(calepinageId) {
  let garde = null
  try { garde = JSON.parse(sessionStorage.getItem(cle(calepinageId))) } catch (erreur) { sansStockage(erreur) }
  oublierSuccesDevis(calepinageId)
  if (garde?.phrase && Date.now() - garde.a < DUREE_MS) toastSuccess(garde.phrase)
}
