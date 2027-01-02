// L5S-157 — l'appel passé depuis l'ERP et resté sans issue : son étape est gardée sur CET appareil (un seul
// appel à la fois), pour poser « Alors, cet appel ? » au retour, et encore après un rechargement.
import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'
import { safeGet, safeRemove, safeSet } from '../../../lib/safeStorage'

const CLE = 'taqinor.relance.appel'

/** Juste avant de composer : l'étape attend son issue, et le serveur compte le geste (jamais attendu : la page
 *  peut se décharger dans la foulée, et un échec n'empêche pas l'appel). */
export function enregistrerAppel(id) {
  safeSet(CLE, String(id))
  if (typeof crmApi.appelerRelanceEtape === 'function') crmApi.appelerRelanceEtape(id).catch(() => {})
}

export const appelSansIssue = (id) => String(safeGet(CLE)) === String(id)

/** Un geste a réussi sur l'étape : elle n'attend plus rien. */
export function oublierAppel(id) { if (appelSansIssue(id)) safeRemove(CLE) }

/** Vrai quand la question est à poser pour cette étape : au montage (page rechargée) et à chaque retour sur la
 *  page. La fermer n'écrit rien : elle revient au retour suivant, tant que l'étape n'a pas d'issue. */
export function useRetourAppel(id) {
  const [pose, setPose] = useState(() => appelSansIssue(id))
  useEffect(() => {
    const retour = () => { if (document.visibilityState === 'visible') setPose(appelSansIssue(id)) }
    document.addEventListener('visibilitychange', retour)
    window.addEventListener('pageshow', retour)
    return () => {
      document.removeEventListener('visibilitychange', retour)
      window.removeEventListener('pageshow', retour)
    }
  }, [id])
  return [pose, () => setPose(false)]
}
