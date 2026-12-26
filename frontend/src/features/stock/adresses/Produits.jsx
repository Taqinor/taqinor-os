import { lazy } from 'react'
import ParForme from '../coque/ParForme'

const Bureau = lazy(() => import('../ecrans/Produits'))
const Telephone = lazy(() => import('../../../pages/stock/StockList'))

export default function AdresseProduits() {
  return <ParForme bureau={<Bureau />} telephone={<Telephone />} />
}
