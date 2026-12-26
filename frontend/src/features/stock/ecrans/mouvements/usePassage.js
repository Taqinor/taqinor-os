/* Un envoi gardé qui quitte la file (passé tout seul, ou refusé) : la liste à l'écran date d'avant lui. Le bouton
   reste éteint tant qu'elle n'est pas relue, puis l'écran dit ce qui s'est passé. */
import { useEffect, useRef, useState } from 'react'
import useEnvois from '../../commun/useEnvois'

/* Refus reçus par un écran qui attendait encore : la file ne les range pas dans ses refusés. */
export const refusees = new Map()
const laisserRepondre = () => new Promise((fin) => setTimeout(fin, 300))

/** `suivi` : { concerne(garde), occupe, relire() → vrai si lu, apres?(garde), passe, refuse }. */
export default function usePassage(suivi) {
  const { gardes = [], refuses = [] } = useEnvois()
  const [vus, setVus] = useState(() => new Map())
  const [dit, setDit] = useState({ phrase: '', echec: false })
  const nouveaux = suivi && !suivi.occupe ? gardes.filter((g) => !vus.has(g.cle) && suivi.concerne(g)) : []
  if (nouveaux.length) {
    setVus(new Map([...vus, ...nouveaux.map((g) => [g.cle, g])]))
    setDit({ phrase: '', echec: false })
  }
  const partis = [...vus.values()].filter((g) => !gardes.some((x) => x.cle === g.cle))
  const marque = partis.map((g) => g.cle).join(' ')
  const dernier = useRef(null)
  useEffect(() => { dernier.current = { suivi, refuses, partis } })

  const relire = async () => {
    const { partis: lot } = dernier.current
    setDit({ phrase: '', echec: false })
    const [lu] = await Promise.all([dernier.current.suivi.relire(), laisserRepondre()])
    const { suivi: s, refuses: ranges } = dernier.current
    const raison = (g) => refusees.get(g.cle) ?? ranges.find((r) => r.cle === g.cle)?.raison
    const refuse = lot.find(raison)
    const phrase = refuse ? `${s.refuse} : ${raison(refuse)}` : s.passe
    if (!lu) { setDit({ phrase: `${phrase} La liste n’a pas pu être relue.`, echec: true }); return }
    lot.filter((g) => !raison(g)).forEach((g) => s.apres?.(g))
    setVus((v) => new Map([...v].filter(([c]) => !lot.some((g) => g.cle === c))))
    setDit({ phrase, echec: false })
  }
  useEffect(() => { if (marque) Promise.resolve().then(relire) }, [marque])

  return { bloque: partis.length > 0, phrase: dit.phrase, reessayer: dit.echec ? relire : null }
}
