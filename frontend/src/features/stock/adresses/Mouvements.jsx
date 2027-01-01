import { lazy } from 'react'
import ParForme from '../coque/ParForme'

const Bureau = lazy(() => import('../ecrans/Mouvements'))
const Telephone = lazy(() => import('../ecrans/MouvementsTelephone'))

export default function AdresseMouvements() {
  return <ParForme bureau={<Bureau />} telephone={<Telephone />} />
}
