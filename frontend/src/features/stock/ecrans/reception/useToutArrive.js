import { useState } from 'react'
import { saisieDe } from './modele'

/** « Tout est arrivé » ne remplace jamais des nombres tapés sans le demander. */
export default function useToutArrive(reception, remplir) {
  const [demande, setDemande] = useState(false)
  const deja = reception.lignes.some((l) => saisieDe(reception.saisie, l).bon !== '')
  const lancer = () => (deja && !demande ? setDemande(true) : (setDemande(false), remplir()))
  return { demande, lancer, renoncer: () => setDemande(false) }
}
