// P98-06 — « Resynchroniser » réussi se DIT (le même Toaster que partout, `lib/toast`). L'atelier se recharge
// aussitôt après : la phrase est gardée pour être redite à l'ouverture suivante, sinon elle part avec la page.
import { toastSuccess } from '../../../lib/toast'
import { formatMAD, formatNumber } from '../../../lib/format'

const cle = (calepinageId) => `taqinor.calepinage.succes-devis.${calepinageId}`
const DUREE_MS = 60000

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

/** Le stockage d'onglet, s'il répond : indisponible ou illisible rend `null` (le message a déjà été montré). */
function surSession(action) {
  try { return action(window.sessionStorage) } catch { return null }
}

export function annoncerSuccesDevis(calepinageId, phrase) {
  toastSuccess(phrase)
  surSession((s) => s.setItem(cle(calepinageId), JSON.stringify({ phrase, a: Date.now() })))
}

/** Oublie la phrase gardée : la page ne s'est pas rechargée, elle a déjà été lue. */
export function oublierSuccesDevis(calepinageId) {
  surSession((s) => s.removeItem(cle(calepinageId)))
}

export function redireSuccesDevis(calepinageId) {
  const garde = surSession((s) => JSON.parse(s.getItem(cle(calepinageId))))
  oublierSuccesDevis(calepinageId)
  if (garde?.phrase && Date.now() - garde.a < DUREE_MS) toastSuccess(garde.phrase)
}
