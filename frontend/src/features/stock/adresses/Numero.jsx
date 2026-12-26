import { lazy } from 'react'
import ParForme from '../coque/ParForme'

const Bureau = lazy(() => import('../ecrans/Numero'))
const Telephone = lazy(() => import('../ecrans/NumeroTelephone'))

export default function AdresseNumero() {
  return <ParForme bureau={<Bureau />} telephone={<Telephone />} />
}
