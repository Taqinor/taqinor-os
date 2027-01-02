import { vi } from 'vitest'
import './ficheSansDevis'
import { render } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import crmReducer from '../features/crm/store/crmSlice'
import LeadWorkspace from '../features/crm/workspace/LeadWorkspace'

/* Fiche montée en entier SANS le harnais commun (il simule le client HTTP et
   `useDuplicateCheck`, que ces suites gardent réels) : seules les pièces à
   réseau sont rendues vides. */
vi.mock('../features/crm/useCanaux', () => ({ default: () => ({ labels: {} }) }))
vi.mock('../components/AssigneePicker', () => ({ default: () => null }))
vi.mock('../components/CustomFieldsInput', () => ({ default: () => null }))
vi.mock('../features/crm/workspace/AppointmentBooker', () => ({ default: () => null }))
vi.mock('../features/crm/workspace/PlanActiviteDialog', () => ({ default: () => null }))
vi.mock('../features/crm/workspace/ConvertirClientDialog', () => ({ default: () => null }))

export function monterFiche(lead) {
  const auth = (e = { user: { id: 42 }, role: 'admin' }) => e
  return render(
    <Provider store={configureStore({ reducer: { crm: crmReducer, auth } })}>
      <MemoryRouter>
        <LeadWorkspace lead={lead} onClose={vi.fn()} onSaved={vi.fn()} />
      </MemoryRouter>
    </Provider>,
  )
}
