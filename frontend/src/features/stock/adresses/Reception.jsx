import { Navigate, useSearchParams } from 'react-router-dom'

/* « Recevoir » : l'écran de réception actuel, sur la commande demandée. L'écran de la maquette le remplace dès que le
   serveur sert les brouillons, l'abîmé et le numéro du bon (lot 2, docs/audits/l5-stock/ETAT.md). */
export default function AdresseReception() {
  const [parametres] = useSearchParams()
  const commande = parametres.get('commande')
  return <Navigate replace to={commande ? `/stock/receptions-fournisseur?commande=${commande}` : '/stock/receptions-fournisseur'} />
}
