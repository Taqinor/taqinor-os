import { useEffect, useRef, useState } from 'react'
import { onOfflineOutboxChange } from '../../../lib/offlineOutbox'
import { reservesEnFile } from '../offline/fieldOutbox'

/* Les réserves notées sans réseau : l'écran les montre tant que le téléphone les garde, et se relit (`onPartie`)
   dès que l'une d'elles est partie. */
export default function useReservesGardees(chantier, onPartie) {
  const [gardees, setGardees] = useState([])
  const avant = useRef(0)
  useEffect(() => {
    if (!chantier) return undefined
    let vivant = true
    const relire = () => reservesEnFile(chantier).then((liste) => {
      if (!vivant) return
      setGardees(liste)
      if (liste.length < avant.current) onPartie()
      avant.current = liste.length
    }, () => undefined)
    relire()
    const desabonner = onOfflineOutboxChange(relire)
    return () => { vivant = false; desabonner() }
  }, [chantier, onPartie])
  return gardees
}
