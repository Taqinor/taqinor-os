import { useCallback, useState } from 'react'

const RIEN = { ouverts: new Set(), vus: new Set() }

/* L'état ouvert / fermé des groupes de « Le reste de la fiche ». Tout est fermé à
   l'ouverture d'un lead, et un autre lead repart fermé. `vus` : les groupes déjà ouverts
   une fois, dont les listes lues au serveur restent montées. */
export default function useGroupesOuverts(leadId, toutes) {
  const [pour, setPour] = useState(leadId)
  const [etat, setEtat] = useState(RIEN)
  if (pour !== leadId) {
    setPour(leadId)
    setEtat(RIEN)
  }
  const poser = useCallback((calcul) => setEtat((e) => {
    const ouverts = calcul(e.ouverts)
    return { ouverts, vus: new Set([...e.vus, ...ouverts]) }
  }), [])
  const ouvrir = useCallback((cle) => poser((o) => new Set([...o, cle])), [poser])
  const basculer = useCallback((cle) => poser((o) => {
    const n = new Set(o)
    if (!n.delete(cle)) n.add(cle)
    return n
  }), [poser])
  const toutOuvrir = useCallback(() => poser(() => new Set(toutes)), [poser, toutes])
  return { ...etat, ouvrir, basculer, toutOuvrir }
}
