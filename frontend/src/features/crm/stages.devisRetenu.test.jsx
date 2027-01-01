/* L5F-294 — l'écran lit le drapeau `retenu` servi par le serveur sur chaque
   ligne de `devis[]` (L5F-284) : il ne choisit plus lui-même le devis. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import crmReducer from './store/crmSlice'
import { devisRetenu, latestDevisTotal, formatMAD, SIGNED_STAGE, STAGE_LABELS } from './stages'
import { initState } from './workspace/draftCore'
import FaitsIdentite from './workspace/FaitsIdentite'
import ListView from '../../pages/crm/leads/views/ListView'
import LeadCard from '../../pages/crm/leads/views/LeadCard'
import { NombresExacts } from '../../pages/crm/leads/nombresExacts'
import { polyfillResizeObserver } from '../../test/selectNatif'

vi.mock('../../api/crmApi', () => ({
  default: {
    getLeadDuplicates: vi.fn(() => Promise.resolve({ data: [] })),
    getLeadClientMatch: vi.fn(() => Promise.resolve({ data: [] })),
    getRelanceEtapesLead: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    getMessagePremiereTouche: vi.fn(() => Promise.resolve({ data: {} })),
    getLeadVisites: vi.fn(() => Promise.resolve({ data: { visites: [] } })),
  },
}))
vi.mock('../../hooks/useDuplicateCheck', () => ({ useDuplicateCheck: () => [] }))
vi.mock('../../components/AssigneePicker', () => ({ default: () => null }))
vi.mock('../sav/useDroitMetier', () => ({ default: () => true }))

// Lignes servies du plus récent au plus ancien : un brouillon créé APRÈS le
// devis accepté ; le serveur marque l'accepté.
const BROUILLON = {
  id: 2, reference: 'DEV-2', statut: 'brouillon', is_active: true, total_ttc: '90000.00', retenu: false,
}
const ACCEPTE = {
  id: 1, reference: 'DEV-1', statut: 'accepte', is_active: true, total_ttc: '48500.00', retenu: true,
}
const LEAD = () => ({
  id: 7, nom: 'Essai', prenom: '', stage: SIGNED_STAGE, is_archived: false,
  date_creation: '2026-09-01T10:00:00Z', tags: '', devis: [BROUILLON, ACCEPTE],
})
// `formatMAD` pose des espaces insécables : comparaison espaces normalisés.
const plat = (s) => s.replace(/\s+/g, ' ')

beforeAll(polyfillResizeObserver)
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('devisRetenu — le drapeau du serveur, aucune règle à l’écran', () => {
  it('signé puis brouillon plus récent : le devis accepté et son montant', () => {
    expect(devisRetenu(LEAD()).id).toBe(1)
    expect(latestDevisTotal(LEAD())).toBe(48500)
  })
  it('aucune ligne marquée : ni devis ni montant, quel que soit le statut', () => {
    const lead = { devis: [{ ...BROUILLON }, { ...ACCEPTE, retenu: false }] }
    expect(devisRetenu(lead)).toBeNull()
    expect(latestDevisTotal(lead)).toBe(0)
    expect(devisRetenu({})).toBeNull()
  })
  it('deux lignes marquées par erreur : la première, jamais une somme', () => {
    const lead = { devis: [{ ...BROUILLON, retenu: true }, ACCEPTE] }
    expect(devisRetenu(lead).id).toBe(2)
    expect(latestDevisTotal(lead)).toBe(90000)
  })
})

const magasin = () => configureStore({
  reducer: { crm: crmReducer, auth: (etat = { role: 'admin', permissions: [], user: { id: 1 } }) => etat },
})
const dansLApplication = (enfant) => (
  <Provider store={magasin()}>
    <ThemeProvider>
      <MemoryRouter>
        <NombresExacts.Provider value>
          <ConfirmProvider>{enfant}</ConfirmProvider>
        </NombresExacts.Provider>
      </MemoryRouter>
    </ThemeProvider>
  </Provider>
)

describe('signé puis brouillon plus récent : le montant de l’accepté partout', () => {
  it('en liste (total du groupe « Par étape »)', () => {
    localStorage.setItem('taqinor.leads.listGroup', 'stage')
    const { container } = render(dansLApplication(<ListView leads={[LEAD()]} onRefetch={vi.fn()} />))
    const signe = [...container.querySelectorAll('tr.lv-group')]
      .find((g) => g.textContent.includes(STAGE_LABELS[SIGNED_STAGE]))
    expect(plat(signe.querySelector('.lv-group-total').textContent)).toMatch(/^48 500(,00)? MAD$/)
  })
  it('en carte : aucun pictogramme « Devis en brouillon » sur la fiche signée', () => {
    const { container } = render(dansLApplication(<LeadCard lead={LEAD()} users={[]} />))
    expect(container.querySelector('.kb-card-devis')).toBeNull()
  })
  it('en fiche (montant estimé, statut et référence du même devis)', () => {
    render(dansLApplication(<FaitsIdentite state={initState({ lead: LEAD() })} conceptionCalepinage={null} />))
    const montant = document.querySelector('.lw-facts-amount')
    expect(plat(montant.textContent)).toBe(plat(formatMAD(48500)))
    expect(screen.getByRole('link', { name: 'DEV-1' })).toBeInTheDocument()
    expect(screen.queryByText('DEV-2')).toBeNull()
  })
})
