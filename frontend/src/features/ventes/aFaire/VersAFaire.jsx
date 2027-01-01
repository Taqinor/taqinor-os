import { Navigate } from 'react-router-dom'
import { ROUTE_A_FAIRE } from './textesAFaire'

/** Anciennes adresses du cockpit et d'« Action requise » (favoris, liens de l'assistant). */
export default function VersAFaire() {
  return <Navigate to={ROUTE_A_FAIRE} replace />
}
