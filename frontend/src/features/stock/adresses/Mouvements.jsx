import { lazy } from 'react'
import ParForme from '../coque/ParForme'

const Bureau = lazy(() => import('../ecrans/Mouvements'))
const Telephone = lazy(() => import('../../../pages/stock/MouvementsPage'))

export default function AdresseMouvements() {
  return <ParForme bureau={<Bureau />} telephone={<Telephone />} />
}
