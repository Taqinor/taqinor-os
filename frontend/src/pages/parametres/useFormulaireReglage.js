// Le formulaire d'un réglage, de la même façon dans toutes les sections :
// « Enregistrer » au premier changement, question en quittant, refus dit sous
// son champ, et question avant de remplacer ce qu'un collègue vient d'écrire.
import { useState } from 'react'
import { useBrouillon } from './useBrouillonGarde'
import { useResultatEnregistrement } from './enregistrement'
import { listerChangements, useEcritureSure } from './ecrituresConcurrentes'

/** `saisie` : l'objet à l'écran (`null` tant qu'il n'est pas lu).
    `lire` : relit le réglage et le rend dans la MÊME forme que `saisie`.
    `poser` : remet un objet à l'écran (« Annuler »).
    `noms` : `{ champ: libellé d'écran }`. */
export function useFormulaireReglage(saisie, { lire, poser, noms = {}, ...options }) {
  const { recaler, modifie, lu } = useBrouillon(saisie, options)
  const { resultat, erreurs, signal, reussir, echouer, effacer } = useResultatEnregistrement(saisie)
  const verifier = useEcritureSure()
  const [enCours, setEnCours] = useState(false)
  const changements = modifie && lu && saisie ? listerChangements(lu, saisie, noms) : []

  /** `ecrire(changes)` n'est appelé qu'avec les champs changés. Rend vrai si écrit. */
  const enregistrer = async (ecrire) => {
    setEnCours(true)
    try {
      const changes = await verifier({ lire, lu, saisi: saisie, noms })
      if (!changes) return false
      await ecrire(changes)
      recaler()
      reussir()
      return true
    } catch (e) {
      echouer(e)
      return false
    } finally {
      setEnCours(false)
    }
  }

  return {
    recaler, modifie, lu, enCours, resultat, erreurs, signal, effacer, enregistrer, changements,
    annuler: () => poser(lu),
  }
}
