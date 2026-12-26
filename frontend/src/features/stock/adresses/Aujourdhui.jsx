import { lazy } from 'react'
import ParForme from '../coque/ParForme'

const Bureau = lazy(() => import('../ecrans/Aujourdhui'))
const Telephone = lazy(() => import('../ecrans/AccueilTelephone'))

export default function AdresseAujourdhui() {
  return <ParForme bureau={<Bureau />} telephone={<Telephone />} />
}
