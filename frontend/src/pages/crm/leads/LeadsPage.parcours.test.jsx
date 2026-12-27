/* Nouveau fichier car : aucun test existant de la page ne fige son adresse ni sa
   session en la RENDANT. Regardés :
   - LeadsPage.droits.test.jsx : page rendue, mais il ne couvre que les droits par
     code (ses attentes et son montage n'ont pas d'adresse observable) ;
   - LeadsPageUrlFilters.test.mjs, urlFilters.test.mjs, les autres
     LeadsPage*.test.mjs : ils lisent le code source ou le module pur, ils ne
     rendent jamais la page ;
   - ArchivedAccess.test.jsx : composants isolés (FilterBar, ArchivedSearchHint),
     pas la page ;
   - views/ListView.confirmMaison.test.jsx : la vue liste seule, sans la page ;
     il simule le toast, donc ne voit ni le texte affiché ni « Annuler ».

   Store Redux et page réels ; seul le réseau (`crmApi`) est simulé. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, screen, waitFor, fireEvent, within, configure } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, useLocation } from 'react-router-dom'
import crmReducer from '../../../features/crm/store/crmSlice'
import { PIPELINE_STAGES, EMPTY_FILTERS } from '../../../features/crm/stages'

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

// La page entière est lourde à rendre : sur une machine chargée, la seconde par défaut d'un `findBy` ne suffit pas
// (vu une fois : « recherche sans lead actif » en échec dans une passe du dossier entier, vert seul).
configure({ asyncUtilTimeout: 10000 })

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

// Gestes de la page : chacun vérifie l'appel à `crmApi` ET le texte affiché.
describe('LeadsPage — gestes', () => {
  const VUE_LISTE = '/crm/leads?view=liste'
  const ligne = (nom) => screen.getByRole('button', { name: nom }).closest('tr')
  const barre = () => screen.getByRole('region', { name: 'Actions en masse' })

  // La file des toasts est globale : on vise le « Annuler » du message voulu.
  const annulerDe = (message) =>
    within(screen.getByText(message).closest('li')).getByRole('button', { name: 'Annuler' })

  async function monterListe() {
    monter({ url: VUE_LISTE })
    await attendreLead('Alpha')
  }

  it('ouvrir : cliquer le nom lit la fiche du lead et l\'affiche', async () => {
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[0], note: '' } })
    await monterListe()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(crmApi.getLead).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Alpha' }))

    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    expect(within(fiche).getByRole('button', { name: 'Fermer' })).toBeInTheDocument()
    expect(fiche).toHaveTextContent('Alpha')
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1))
  })

  it('archiver depuis une ligne : confirmation nommée, « Lead archivé. », « Annuler » restaure', async () => {
    crmApi.archiverLead.mockResolvedValue({ data: { ...LEADS[0], is_archived: true } })
    crmApi.restaurerLead.mockResolvedValue({ data: LEADS[0] })
    await monterListe()

    await userEvent.click(within(ligne('Alpha')).getByRole('button', { name: 'Archiver' }))
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent('Archiver « Alpha » ?')
    expect(crmApi.archiverLead).not.toHaveBeenCalled()
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Archiver' }))

    expect(await screen.findByText('Lead archivé.')).toBeInTheDocument()
    expect(crmApi.archiverLead.mock.calls).toEqual([[1]])
    expect(within(ligne('Alpha')).getByRole('button', { name: 'Restaurer' })).toBeInTheDocument()

    await userEvent.click(annulerDe('Lead archivé.'))
    await waitFor(() => expect(crmApi.restaurerLead.mock.calls).toEqual([[1]]))
    expect(await within(ligne('Alpha')).findByRole('button', { name: 'Archiver' })).toBeInTheDocument()
  })

  it('action de masse : la charge envoyée, le bilan affiché, la relecture et « Annuler »', async () => {
    crmApi.bulkLeads.mockResolvedValue({
      data: { updated: 1, unchanged: 0, skipped: [{ id: 2, nom: 'Bravo', reason: 'devis en cours' }] },
    })
    await monterListe()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner Alpha' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner Bravo' }))
    expect(barre()).toHaveTextContent('2 sélectionnés')
    const lectures = crmApi.getLeads.mock.calls.length

    await userEvent.click(within(barre()).getByRole('button', { name: 'Archiver' }))

    expect(await screen.findByText('1 mis à jour · 1 ignoré — Bravo (devis en cours)')).toBeInTheDocument()
    expect(crmApi.bulkLeads.mock.calls).toEqual([[{ ids: [1, 2], action: 'archive' }]])
    expect(await screen.findByText('Leads archivés.')).toBeInTheDocument()
    await waitFor(() => expect(crmApi.getLeads.mock.calls.length).toBeGreaterThan(lectures))

    await userEvent.click(annulerDe('Leads archivés.'))
    await waitFor(() => expect(crmApi.bulkLeads).toHaveBeenLastCalledWith({ ids: [1, 2], action: 'unarchive' }))
  })

  it('vue enregistrée : l\'appliquer filtre la liste et donne son nom au sélecteur', async () => {
    crmApi.listSavedViews.mockResolvedValue({
      data: [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: { score: 'chaud' }, view: 'liste' } }],
    })
    // Une session existe déjà : la vue de rang 1 ne s'applique pas d'office.
    sessionStorage.setItem('taqinor.leads.view', 'liste')
    await monterListe()
    expect(crmApi.listSavedViews).toHaveBeenCalledWith('crm.leads')
    await userEvent.click(screen.getByRole('button', { name: 'Vues — vue active : Pipeline 2' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Chauds du jour/ }))

    expect(await screen.findByRole('button', { name: 'Vues — vue active : Chauds du jour 1' })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull())
    await waitFor(() => expect(params().get('score')).toBe('chaud'))
  })

  it('vue enregistrée : la vue de rang 1 s\'applique d\'office à une connexion nue', async () => {
    crmApi.listSavedViews.mockResolvedValue({
      data: [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: { score: 'chaud' }, view: 'liste' } }],
    })
    monter()
    expect(await screen.findByRole('button', { name: 'Vues — vue active : Chauds du jour 1' },
      { timeout: 10000 })).toBeInTheDocument()
    expect(await attendreLead('Bravo')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
  })

  it('vue enregistrée : « Enregistrer la vue actuelle… » envoie les filtres et la vue, puis la liste', async () => {
    let vues = []
    crmApi.listSavedViews.mockImplementation(() => Promise.resolve({ data: vues }))
    crmApi.createSavedView.mockImplementation((corps) => {
      vues = [{ id: 8, rank: 0, ...corps }]
      return Promise.resolve({ data: vues[0] })
    })
    await monterListe()
    await userEvent.click(screen.getByRole('button', { name: /^Vues —/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Enregistrer la vue actuelle/ }))
    await userEvent.type(await screen.findByLabelText('Nom de la vue enregistrée'), 'Ma vue')
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))

    await waitFor(() => expect(crmApi.createSavedView.mock.calls).toEqual([[{
      page: 'crm.leads', name: 'Ma vue', payload: { filters: EMPTY_FILTERS, view: 'liste' },
    }]]))
    await userEvent.click(screen.getByRole('button', { name: /^Vues —/ }))
    expect(await screen.findByRole('menuitem', { name: /Ma vue/ })).toBeInTheDocument()
  })

  it('recherche sans lead actif : les archivés sont proposés et le clic les lit', async () => {
    const archive = lead(3, 'Charlie', { is_archived: true })
    crmApi.getLeads.mockImplementation((p) => Promise.resolve({
      data: { ...LISTE, results: p?.archived ? [...LEADS, archive] : LEADS, next: null },
    }))
    await monterListe()
    expect(crmApi.getLeads.mock.calls[0][0]).not.toHaveProperty('archived')

    await userEvent.type(recherche(), 'Charlie')
    expect(await screen.findByText(/Aucun lead actif ne correspond à « Charlie »/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Chercher aussi dans les leads archivés' }))

    expect(await attendreLead('Charlie')).toBeInTheDocument()
    expect(crmApi.getLeads).toHaveBeenLastCalledWith(
      { archived: 'all', page: 1, page_size: expect.any(Number) }, expect.anything())
    expect(screen.queryByText(/Aucun lead actif ne correspond/)).toBeNull()
  })
})
