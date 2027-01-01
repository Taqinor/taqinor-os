/* Montage de la page des leads entière, partagé par ses fichiers de parcours.
   L'appelant simule `crmApi` (voir `crmApiVide`) et appelle `installerCadreLeadsPage()`. */
/* eslint-disable react-refresh/only-export-components */
import { afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, screen, configure } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom'
import crmApi from '../api/crmApi'
import crmReducer from '../features/crm/store/crmSlice'
import { PIPELINE_STAGES, STAGE_LABELS } from '../features/crm/stages'
import LeadsPage from '../pages/crm/leads/LeadsPage'
import { ConfirmProvider } from '../providers/ConfirmProvider'
import { ThemeProvider } from '../design/ThemeProvider'
import { Toaster } from '../ui/Toaster'
import userEvent from '@testing-library/user-event'
import { mockMatchMedia } from './matchMedia'
import { installerShimsJsdom } from './shimsEcran'
import { exempleContrat } from './fixtures/contractSamples'

// La vue liste est `lazy` : elle se transforme ici, pas sous le délai d'un `findBy`.
await import('../pages/crm/leads/views/ListView')

// La page entière est lourde à rendre : sur une machine chargée, la seconde par défaut d'un `findBy` ne suffit pas
// (vu une fois : « recherche sans lead actif » en échec dans une passe du dossier entier, vert seul).
configure({ asyncUtilTimeout: 10000 })

const [PREMIERE] = PIPELINE_STAGES
export const LISTE = exempleContrat('crm', 'lead_list')
export const lead = (id, nom, plus = {}) => ({
  ...LISTE.results[0], id, nom, prenom: '', societe: '', stage: PREMIERE, owner: null, owner_nom: '',
  devis: [], tags: [], perdu: false, is_archived: false, stage_since_days: 1, ...plus,
})
export const LEADS = [
  lead(1, 'Alpha', { owner_nom: 'moi', score_label: 'Froid' }),
  lead(2, 'Bravo', { owner_nom: 'collegue', score_label: 'Chaud' }),
]

// Le rôle de repli (`auth.role`) décide le défaut « Mes leads » ; les permissions
// ouvrent les gestes (mêmes codes CRM que LeadsPage.droits.test.jsx).
export const PERMISSIONS = ['crm_voir', 'crm_creer', 'crm_modifier', 'crm_export']

function Adresse() {
  // `data-navigation` : PUSH, REPLACE ou POP (dernière écriture d'adresse).
  return <div data-testid="adresse" data-navigation={useNavigationType()}>{useLocation().search}</div>
}
export const params = () => new URLSearchParams(screen.getByTestId('adresse').textContent)

export function monter({ role = 'responsable', url = '/crm/leads', permissions = PERMISSIONS } = {}) {
  const auth = { role, permissions, user: { id: 5, username: 'moi', is_staff: false } }
  const store = configureStore({
    reducer: { crm: crmReducer, auth: (s = auth) => s },
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
  })
  const rendu = render(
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
  return { ...rendu, store }
}

// Le premier montage à froid de la page dépasse la seconde par défaut.
export const attendreLead = (nom) => screen.findByRole('link', { name: nom }, { timeout: 10000 })
export const attendreCarte = (nom) => screen.findByText(nom, {}, { timeout: 10000 })

export const VUE_LISTE_ = '/crm/leads?view=liste'
export const barreMasse = () => screen.queryByRole('region', { name: 'Actions en masse' })
export const coche = (nom) => screen.getByRole('checkbox', { name: `Sélectionner ${nom}` })
export const colonne = (etape) => screen.getByLabelText(new RegExp(`^Étape ${STAGE_LABELS[etape]} — `))

export const menuCarte = async (nom) => {
  await userEvent.click(await screen.findByRole(
    'button', { name: `Actions du lead ${nom}` }, { timeout: 10000 }))
}
export const servir = (...leads) => crmApi.getLeads.mockResolvedValue({
  data: { ...LISTE, count: leads.length, results: leads, next: null },
})

export async function ouvrirListeEtCocher(...noms) {
  installerShimsJsdom({ pointerCapture: true })
  const rendu = monter({ url: VUE_LISTE_ })
  await attendreLead(noms[0])
  for (const nom of noms) await userEvent.click(coche(nom))
  return rendu
}

export function installerCadreLeadsPage() {
  beforeEach(() => {
    mockMatchMedia(false)
    crmApi.getLeads.mockResolvedValue({ data: { ...LISTE, results: LEADS, next: null } })
    // `clearAllMocks` garde les réponses posées : sans vue enregistrée par défaut.
    crmApi.listSavedViews.mockResolvedValue({ data: [] })
  })
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    sessionStorage.clear()
    localStorage.clear()
  })
}

// Les écouteurs clavier posés sur `window` et pas encore retirés ; `rendre` remet les vraies méthodes.
export function suivreEcouteursClavier() {
  const actifs = new Set()
  const { addEventListener, removeEventListener } = window
  const poser = vi.spyOn(window, 'addEventListener').mockImplementation((type, fn, opts) => {
    if (type === 'keydown') actifs.add(fn)
    addEventListener.call(window, type, fn, opts)
  })
  const oter = vi.spyOn(window, 'removeEventListener').mockImplementation((type, fn, opts) => {
    if (type === 'keydown') actifs.delete(fn)
    removeEventListener.call(window, type, fn, opts)
  })
  const rendre = () => { poser.mockRestore(); oter.mockRestore() }
  return { actifs, rendre }
}
