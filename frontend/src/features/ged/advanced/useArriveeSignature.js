/* Arriver sur une signature : `/ged/approbation?onglet=signatures` ouvre
   l'onglet, `&signer=<id>` la demande pour ce document. */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

export const ADRESSE_SIGNATURES = '/ged/approbation?onglet=signatures'
export const adresseFaireSigner = (doc) => `${ADRESSE_SIGNATURES}&signer=${doc.id}`

export default function useArriveeSignature() {
  const [adresse, setAdresse] = useSearchParams()
  const signer = adresse.get('signer')
  const [arrivee] = useState({
    onglet: adresse.get('onglet') === 'signatures' ? 'signatures' : 'approbations',
    signer: /^\d+$/.test(signer ?? '') ? { id: Number(signer) } : null,
  })
  // La demande ne se rouvre ni au retour en arrière, ni à l'actualisation.
  useEffect(() => {
    if (signer) setAdresse({ onglet: 'signatures' }, { replace: true })
  }, [signer, setAdresse])
  return arrivee
}
