// Soumission commune des dialogues de l'onglet Contrats : garde « en cours » et
// le refus du serveur (son `detail`, affiché en place).
import { useState } from 'react'
import { detailErreur } from './outils'
import { estRefusFranchissable } from '../../../lib/passeOutre'

/** `soumettre(appel)` : lance l'appel ; réussi, rend sa donnée (`res.data`, ou true
 *  s'il n'en rend pas) — toujours vraie ; refusé, pose le detail du serveur et rend false. */
export function useSoumission({ surConflit } = {}) {
  const [occupe, setOccupe] = useState(false)
  const [erreur, setErreur] = useState('')
  const soumettre = async (appel) => {
    setOccupe(true)
    setErreur('')
    try {
      const res = await appel()
      return res?.data || true
    } catch (err) {
      // APOD12 — « Annuler » au dialogue du passe-outre : un choix, pas un refus à afficher.
      if (estRefusFranchissable(err)) return false
      setErreur(await detailErreur(err))
      // L'acte a changé ailleurs : le dossier se relit derrière la fenêtre, le refus reste affiché.
      if (err?.response?.status === 409) surConflit?.()
      return false
    } finally {
      setOccupe(false)
    }
  }
  return { occupe, erreur, setErreur, soumettre }
}
