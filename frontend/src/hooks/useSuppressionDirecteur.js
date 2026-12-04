import { useState } from 'react'
import { toast } from '../ui/confirm'
import { frenchError } from '../lib/frenchError'
import { estRefusFranchissable } from '../lib/passeOutre'

/* Le directeur peut tout (règle fondateur du 03/12/2026) — le geste
   « Supprimer » offert au seul Directeur, partagé par ses boutons (chantier,
   ticket SAV). La requête part ; un refus marqué `passe_outre` est repris par
   le dialogue COMMUN (intercepteur de `api/axios.js`), jamais réécrit ici.

   Un refus resté franchissable = « Annuler » dans ce dialogue : le Directeur
   a choisi de ne pas passer outre, rien à ajouter. Tout autre refus (ce qui
   retient encore l'objet) est dit par la phrase du serveur. */
export function useSuppressionDirecteur() {
  const [busy, setBusy] = useState(false)

  const supprimer = async (requete, succes, onDeleted) => {
    setBusy(true)
    try {
      await requete()
      toast.success(succes)
      onDeleted?.()
    } catch (err) {
      if (!estRefusFranchissable(err)) {
        toast.error(frenchError(err, 'Suppression impossible. Réessayez.'))
      }
    } finally {
      setBusy(false)
    }
  }

  return { busy, supprimer }
}
