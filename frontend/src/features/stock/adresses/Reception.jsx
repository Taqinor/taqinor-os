import { lazy } from 'react'
import ParForme from '../coque/ParForme'

const Bureau = lazy(() => import('../ecrans/Reception'))
const Telephone = lazy(() => import('../ecrans/RecevoirTelephone'))

export default function AdresseReception() {
  return <ParForme bureau={<Bureau />} telephone={<Telephone />} />
}
