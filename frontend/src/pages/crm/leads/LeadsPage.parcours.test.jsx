/* Nouveau fichier car : aucun test existant de la page ne fige son adresse ni sa
   session en la RENDANT. Regardés :
   - LeadsPage.droits.test.jsx : page rendue, mais il ne couvre que les droits par
     code (ses attentes et son montage n'ont pas d'adresse observable) ;
   - LeadsPageUrlFilters.test.mjs, urlFilters.test.mjs, les autres
     LeadsPage*.test.mjs : ils lisent le code source ou le module pur, ils ne
     rendent jamais la page ;
   - ArchivedAccess.test.jsx : composants isolés (FilterBar, ArchivedSearchHint),
     pas la page ;
   - views/ListView.confirmMaison.test.jsx : la vue liste seule, sans la page.

   Store Redux et page réels ; seul le réseau (`crmApi`) est simulé. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, screen, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, useLocation } from 'react-router-dom'
import crmReducer from '../../../features/crm/store/crmSlice'
import { PIPELINE_STAGES } from '../../../features/crm/stages'

vi.mock('../../../api/crmApi', () => {
  const vide = () => Promise.resolve({ data: [] })
  const defaut = {}
  return { default: new Proxy(defaut, { get: (t, k) => (k in t ? t[k] : (t[k] = vi.fn(vide))) }) }
})

import crmApi from '../../../api/crmApi'
import LeadsPage from './LeadsPage'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { ThemeProvider } from '../../../design/ThemeProvider'
import { Toaster } from '../../../ui/Toaster'
import { mockMatchMedia } from '../../../test/matchMedia'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

// La vue liste est `lazy` : elle se transforme ici, pas sous le délai d'un `findBy`.
await import('./views/ListView')

const [PREMIERE] = PIPELINE_STAGES
const LISTE = exempleContrat('crm', 'lead_list')
const lead = (id, nom, plus = {}) => ({
  ...LISTE.results[0], id, nom, prenom: '', societe: '', stage: PREMIERE, owner: null, owner_nom: '',
  devis: [], tags: [], perdu: false, is_archived: false, stage_since_days: 1, ...plus,
})
const LEADS = [
  lead(1, 'Alpha', { owner_nom: 'moi', score_label: 'Froid' }),
  lead(2, 'Bravo', { owner_nom: 'collegue', score_label: 'Chaud' }),
]

// Le rôle de repli (`auth.role`) décide le défaut « Mes leads » ; les permissions
// ouvrent les gestes (mêmes codes CRM que LeadsPage.droits.test.jsx).
const PERMISSIONS = ['crm_voir', 'crm_creer', 'crm_modifier', 'crm_export']

function Adresse() {
  return <div data-testid="adresse">{useLocation().search}</div>
}
const params = () => new URLSearchParams(screen.getByTestId('adresse').textContent)

function monter({ role = 'responsable', url = '/crm/leads' } = {}) {
  const auth = { role, permissions: PERMISSIONS, user: { id: 5, username: 'moi', is_staff: false } }
  const store = configureStore({
    reducer: { crm: crmReducer, auth: (s = auth) => s },
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
  })
  return render(
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter initialEntries={[url]}>
          <ConfirmProvider>
            <LeadsPage />
            <Adresse />
            <Toaster />
          </ConfirmProvider>
        </MemoryRouter>
      </ThemeProvider>
    </Provider>,
  )
}

// Le premier montage à froid de la page dépasse la seconde par défaut.
const attendreLead = (nom) => screen.findByRole('button', { name: nom }, { timeout: 10000 })
const attendreCarte = (nom) => screen.findByText(nom, {}, { timeout: 10000 })
const recherche = () => screen.getByPlaceholderText('Rechercher nom, téléphone, email…')
const chip = (nom) => screen.getByRole('button', { name: nom })

beforeEach(() => {
  mockMatchMedia(false)
  crmApi.getLeads.mockResolvedValue({ data: { ...LISTE, results: LEADS, next: null } })
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  sessionStorage.clear()
  localStorage.clear()
})

describe('LeadsPage — adresse et session', () => {
  it('une recherche, un filtre rapide et la vue se lisent dans l\'adresse et reviennent après démontage', async () => {
    monter()
    await attendreCarte('Alpha')
    expect(screen.getByTestId('adresse').textContent).toBe('')

    await userEvent.type(recherche(), 'Brav')
    await userEvent.click(chip(/^Chauds/))
    await userEvent.click(screen.getByRole('radio', { name: 'Vue liste' }))
    await waitFor(() => {
      expect(params().get('q')).toBe('Brav')
      expect(params().get('score')).toBe('chaud')
      expect(params().get('view')).toBe('liste')
    })
    expect([...params().keys()].sort()).toEqual(['q', 'score', 'view'])
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull())

    // Retour sur la page par le menu : adresse nue, la session rend filtre et vue.
    cleanup()
    monter()
    await attendreLead('Bravo')
    expect(recherche()).toHaveValue('Brav')
    expect(chip(/^Chauds/)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
    await waitFor(() => {
      expect(params().get('q')).toBe('Brav')
      expect(params().get('view')).toBe('liste')
    })
  })

  it('une adresse collée, sans session, rend le même écran et l\'emporte sur la session', async () => {
    sessionStorage.setItem('taqinor.leads.filters', JSON.stringify({ q: 'Alpha' }))
    sessionStorage.setItem('taqinor.leads.view', 'kanban')
    monter({ url: '/crm/leads?q=Bravo&view=liste' })
    await attendreLead('Bravo')
    expect(recherche()).toHaveValue('Bravo')
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
  })

  it('rôle Commercial (palier « normal ») : « Mes leads » actif d\'office et écrit dans l\'adresse', async () => {
    monter({ role: 'normal' })
    await attendreCarte('Alpha')
    expect(chip('Mes leads')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Bravo')).toBeNull()
    await waitFor(() => expect(params().get('mesLeads')).toBe('true'))
  })

  it('autre rôle : « Mes leads » inactif, tous les leads visibles', async () => {
    monter({ role: 'responsable' })
    await attendreCarte('Alpha')
    expect(chip('Mes leads')).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Bravo')).toBeInTheDocument()
    expect(params().has('mesLeads')).toBe(false)
  })

  it('« Mes leads » désactivé par le Commercial le reste au retour sur la page', async () => {
    monter({ role: 'normal' })
    await attendreCarte('Alpha')
    await userEvent.click(chip('Mes leads'))
    await attendreCarte('Bravo')

    cleanup()
    monter({ role: 'normal' })
    await attendreCarte('Bravo')
    expect(chip('Mes leads')).toHaveAttribute('aria-pressed', 'false')
  })

  // Comportement ACTUEL, figé tel quel : une puce cochée puis décochée avant les
  // 250 ms de la saisie ramène tous les filtres au défaut, ce que la barre
  // traite comme « Effacer les filtres » : la recherche tapée disparaît.
  it('une puce cochée puis décochée pendant la saisie efface le texte tapé', async () => {
    monter()
    await attendreCarte('Alpha')
    fireEvent.change(recherche(), { target: { value: 'Brav' } })
    fireEvent.click(chip('☎ Rappels'))
    fireEvent.click(chip('☎ Rappels'))
    await waitFor(() => expect(recherche()).toHaveValue(''))
    expect(screen.getByText('Alpha')).toBeInTheDocument()
  })
})
