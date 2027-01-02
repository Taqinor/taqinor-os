import { lazy, Suspense } from 'react'
import { Spinner } from '../../../ui'
import { chargerFiche } from './chargerFiche'

const LeadWorkspace = lazy(chargerFiche)

export default function FicheDuLead(props) {
  return <Suspense fallback={<Spinner />}><LeadWorkspace {...props} /></Suspense>
}
