import { lazy } from 'react'
import ParForme from '../coque/ParForme'

const Bureau = lazy(() => import('../ecrans/FicheArticle'))
const Telephone = lazy(() => import('../ecrans/Chercher'))

export default function AdresseFiche() {
  return <ParForme bureau={<Bureau />} telephone={<Telephone />} />
}
