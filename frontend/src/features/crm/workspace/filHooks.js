import { useCallback, useContext } from 'react'
import { ReactReduxContext } from 'react-redux'
import api from '../../../api/axios'
import { toastError, errorMessageFrom } from '../../../lib/toast'

const FUSEAU_DEFAUT = 'Africa/Casablanca'

// Le fuseau de la société, lu sans abonnement.
export function useFuseau() {
  const redux = useContext(ReactReduxContext)
  return redux?.store?.getState?.()?.parametres?.profile?.fuseau_horaire || FUSEAU_DEFAUT
}

// Épingler / désépingler une entrée du fil (backend LW28).
export function useEpingle(leadId, refreshHistorique) {
  return useCallback((item) => {
    if (!leadId) return
    const path = item.pinned ? 'desepingler' : 'epingler'
    api.post(`/crm/leads/${leadId}/activites/${item.id}/${path}/`)
      .then(() => refreshHistorique?.())
      .catch((err) => toastError(errorMessageFrom(err, "L'action n'a pas pu être effectuée — réessayez.")))
  }, [leadId, refreshHistorique])
}
