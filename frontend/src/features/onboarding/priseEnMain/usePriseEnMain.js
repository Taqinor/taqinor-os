import { useEffect, useMemo, useState } from 'react'
import { onOfflineOutboxChange } from '../../../lib/offlineOutbox'
import { binaryOutbox, fieldOutbox } from '../../installations/offline/fieldOutbox'
import { CHANGEMENT, lireAvecCopie, marquer, ouverturesGardees } from './copieLocale'
import { lirePriseEnMain } from './priseEnMainApi'

const RIEN = { ops: [], ouvertures: [] }

/* La réponse « moi » pour l'employé connecté. Rend null tant qu'il n'y a rien à montrer : non
   accordé, ou interrupteur éteint. Sans réseau : la dernière copie (PEM38), et les gestes encore
   dans une file sont marqués « à envoyer » ou « à refaire ».
   `lire` nul (fonction éteinte pour la société) : aucune lecture, pas même la copie. */
export default function usePriseEnMain(lire = lirePriseEnMain) {
  const [donnees, setDonnees] = useState(null)
  const [saisies, setSaisies] = useState(RIEN)
  const [tour, setTour] = useState(0)

  useEffect(() => {
    if (!lire) return undefined
    let vivant = true
    lireAvecCopie(lire)
      .then((d) => { if (vivant) setDonnees(d?.accorde && d.paliers?.length ? d : null) })
      .catch(() => { if (vivant) setDonnees(null) })
    return () => { vivant = false }
  }, [lire, tour])

  useEffect(() => {
    let vivant = true
    let gardees = 0
    const relire = async () => {
      const [ops, photos, ouvertures] = await Promise.all(
        [fieldOutbox.pending(), binaryOutbox.pending(), ouverturesGardees()].map((p) => p.catch(() => [])))
      if (!vivant) return
      const reste = [...ops, ...photos, ...ouvertures].filter((o) => !o.serverError && !o.refus).length
      if (reste < gardees) setTour((t) => t + 1) // un envoi est parti : la coche vient du serveur
      gardees = reste
      setSaisies({ ops: [...ops, ...photos], ouvertures })
    }
    relire()
    const desabonner = onOfflineOutboxChange(relire)
    window.addEventListener(CHANGEMENT, relire)
    return () => {
      vivant = false
      desabonner()
      window.removeEventListener(CHANGEMENT, relire)
    }
  }, [])

  return useMemo(() => (lire ? marquer(donnees, saisies) : null), [lire, donnees, saisies])
}
