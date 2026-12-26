import { lazy } from 'react'
import ParForme from '../coque/ParForme'

const Bureau = lazy(() => import('../ecrans/Inventaire'))
const Telephone = lazy(() => import('../ecrans/CompterTelephone'))

export default function AdresseInventaire() {
  return <ParForme bureau={<Bureau />} telephone={<Telephone />} />
}
