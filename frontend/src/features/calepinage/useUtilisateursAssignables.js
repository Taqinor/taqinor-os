import { useEffect, useState } from 'react'
import crmApi from '../../api/crmApi'
import { useCanListAssignableUsers } from '../../hooks/useHasPermission'

/**
 * Utilisateurs assignables (responsable d'un calepinage) — une seule lecture
 * partagée par l'écran Nouveau et la fiche. `actif` faux ⇒ aucun appel ;
 * `cle` relance la lecture quand le document change. Échec ⇒ liste vide.
 * ACAL2107 — la route est réservée (`IsResponsableOrAdmin` + un code `crm_*`) :
 * un compte qui n'y a pas droit (rôle fin sans `crm_*`, lecteur) ne l'appelle pas
 * — le droit est celui que le serveur sert au front (`useCanListAssignableUsers`),
 * sinon chaque ouverture de l'atelier ajoutait un 403 en console.
 */
export default function useUtilisateursAssignables(actif = true, cle = null, leadId = null) {
  const [responsables, setResponsables] = useState([])
  const peutLire = useCanListAssignableUsers()
  useEffect(() => {
    if (!actif || !peutLire) return undefined
    let annule = false
    Promise.resolve()
      // T4-X3-016 — seulement ceux qui peuvent OUVRIR un calepinage (même droit que le serveur du module).
      // `lead` : le serveur y ajoute un compte qui n'a de visite que sur CE lead (rien ne change sans lead).
      .then(() => crmApi.getAssignableUsers(leadId
        ? { permission: 'calepinage_voir', lead: leadId } : { permission: 'calepinage_voir' }))
      .then((res) => {
        if (annule) return
        const brut = res?.data
        setResponsables(Array.isArray(brut) ? brut : (brut?.results ?? []))
      })
      .catch(() => { if (!annule) setResponsables([]) })
    return () => { annule = true }
  }, [actif, peutLire, cle, leadId])
  return responsables
}
