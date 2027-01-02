import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import crmApi from '../../api/crmApi'
import { lirePriseEnMain } from '../../features/onboarding/priseEnMain/priseEnMainApi'
import config from '../../features/crm/module.config'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'
import { mockMatchMedia } from '../../test/matchMedia'
import CrmCockpit from './CrmCockpit'
import RelancesSuiviPage from './RelancesSuiviPage'
import CockpitEquipePage from './CockpitEquipePage'

/* L5S-211 — les trois écrans du suivi dans leur coque : une seule fois au bureau, sans bandeau ni rail
   au téléphone. Les blocs voisins, qui ont leurs propres essais, sont doublés. */
vi.mock('../../features/crm/store/crmSlice', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchClients: () => ({ type: 'crm/fetchClients/noop' }),
  fetchLeads: () => ({ type: 'crm/fetchLeads/noop' }),
}))
vi.mock('./leads/CrmInsightsPanel', () => ({ default: () => null }))
vi.mock('./ControleSuiviPanel', () => ({ default: () => null }))
vi.mock('./KpiRelancesPanel', () => ({ default: () => null }))
vi.mock('./PlacementAnciensLeadsCard', () => ({ default: () => null }))
vi.mock('./ListeFroideCard', () => ({ default: () => null }))
vi.mock('./DormantAccountsWidget', () => ({ default: () => null }))
vi.mock('./dashboard/PortfolioWidget', () => ({ default: () => null }))
vi.mock('./RelancesEquipePanel', () => ({ default: () => null }))
vi.mock('./MesureCadencePanel', () => ({ default: () => null }))
vi.mock('../../features/onboarding/priseEnMain/priseEnMainApi', async (importOriginal) => ({
  ...(await importOriginal()),
  lirePriseEnMain: vi.fn(() => Promise.resolve(null)),
}))
vi.mock('../../features/onboarding/priseEnMain/PanneauAide', () => ({ default: () => <p>Panneau d’aide</p> }))
vi.mock('../../features/onboarding/priseEnMain/AidePosee', () => ({ default: () => null }))

const DUES = reponseContrat('crm', 'relance_etape_v2')
const matchMediaDorigine = window.matchMedia

beforeEach(() => {
  vi.spyOn(crmApi, 'getRelanceEtapesDues').mockResolvedValue({
    data: { ...DUES.data, file: { maintenant: 4, demain: 0, semaine: 4, traitees_aujourdhui: 3 } },
  })
  vi.spyOn(crmApi, 'getRelanceEtapesSuivi').mockResolvedValue({ data: { results: [], resume: {} } })
  vi.spyOn(crmApi, 'getCockpitEquipe').mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple'))
  vi.spyOn(crmApi, 'getPermanences').mockResolvedValue(reponseContrat('crm', 'dispatch_permanences'))
  vi.spyOn(crmApi, 'getChaineCommerciale').mockRejectedValue({ response: { status: 403 } })
  vi.spyOn(crmApi, 'getAssignableUsers').mockResolvedValue({ data: [] })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.matchMedia = matchMediaDorigine
})

function monter(Page, chemin) {
  const etat = {
    auth: { role: 'admin', permissions: [], user: { id: 1 }, modulesDesactives: [] },
    crm: { clients: [], leads: [], loading: false, error: null },
  }
  const store = configureStore({
    reducer: { auth: (s = etat.auth) => s, crm: (s = etat.crm) => s },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[chemin]}>
        <ThemeProvider>
          <ConfirmProvider><Page configCoque={config} /></ConfirmProvider>
        </ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}

const ECRANS = [
  ['/crm/cockpit', CrmCockpit],
  ['/crm/relances', RelancesSuiviPage],
  ['/crm/cockpit-equipe', CockpitEquipePage],
]

describe('L5S-211 — le suivi dans sa coque', () => {
  it.each(ECRANS)('%s : bandeau, rail et zone principale, chacun une seule fois', (chemin, Page) => {
    monter(Page, chemin)
    expect(screen.getAllByRole('navigation', { name: 'Menu du CRM' })).toHaveLength(1)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(document.querySelectorAll('.cs-bandeau')).toHaveLength(1)
  })

  it.each(ECRANS)('%s au téléphone : ni bandeau ni rail', (chemin, Page) => {
    mockMatchMedia(true)
    monter(Page, chemin)
    expect(screen.queryByRole('navigation', { name: 'Menu du CRM' })).not.toBeInTheDocument()
    expect(document.querySelector('.cs-bandeau')).not.toBeInTheDocument()
  })

  it('le bandeau du cockpit dit l’avancement et l’heure de la file lue', async () => {
    monter(CrmCockpit, '/crm/cockpit')
    const bandeau = document.querySelector('.cs-bandeau')
    expect(await within(bandeau).findByText(/sur 7/)).toHaveTextContent('3 faites sur 7')
    expect(within(bandeau).getByText(/À jour, \d{1,2} h \d{2}/)).toBeInTheDocument()
  })

  it.each([
    ['/crm/relances', RelancesSuiviPage, 'Suivi des relances'],
    ['/crm/cockpit-equipe', CockpitEquipePage, 'Équipe'],
  ])('%s : un seul titre, celui du bandeau', async (chemin, Page, titre) => {
    monter(Page, chemin)
    expect(await screen.findByText(/À jour, /)).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(document.querySelector('.cs-bandeau__titre')).toHaveTextContent(titre)
  })
})

// Bureau large : deux colonnes, et pas un téléphone.
const grandEcran = () => {
  window.matchMedia = (query) => ({
    matches: query === '(min-width: 1280px)', media: query,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
  })
}
const colonne = () => document.querySelector('.cs-colonne')

function soixanteRelances() {
  const { data } = reponseContrat('crm', 'relance_etapes_suivi')
  const jour = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date())
  const results = Array.from({ length: 60 }, (_, i) => ({
    ...data.results[0], id: 1000 + i, lead: 2000 + i, lead_nom: `Client ${i}`, statut: 'a_faire',
    due_date: jour, canal: 'appel', est_tache: false, exemple: false,
  }))
  return { data: { ...data, results } }
}

describe('L5S-184 — le titre de l’onglet du navigateur', () => {
  it.each([['bureau', false], ['téléphone', true]])('%s : trois écrans, trois titres justes, rendus en partant', (_, telephone) => {
    mockMatchMedia(telephone)
    document.title = 'Clients'
    const lus = ECRANS.map(([chemin, Page]) => {
      const vue = monter(Page, chemin)
      const titre = document.title
      vue.unmount()
      expect(document.title).toBe('Clients')
      return titre
    })
    expect(lus).toEqual(['Relances', 'Suivi des relances', 'Équipe'])
  })
})

describe('L5S-173/174 — la file sans ligne', () => {
  const ECRANS_FILE = [
    ['/crm/cockpit', CrmCockpit, 'getRelanceEtapesDues'],
    ['/crm/relances', RelancesSuiviPage, 'getRelanceEtapesSuivi'],
  ]
  // Le titre, les pastilles, le bandeau et la pièce : aucun nombre (la date du jour mise à part).
  const sansNombre = () => {
    const periodes = /7 (prochains |derniers )?jours/g // des noms de période, pas des comptes
    expect(document.querySelector('.cs-file').textContent.replace(periodes, '')).not.toMatch(/\d/)
    expect(document.querySelector('.cs-jauge')).toBeNull()
    expect(document.querySelectorAll('.cs-filtre__compte')).toHaveLength(0)
  }

  it.each(ECRANS_FILE)('%s : tant que la file arrive, des lignes grises, aucun nombre, jamais « c’est fait »', async (chemin, Page, lecture) => {
    grandEcran()
    crmApi[lecture].mockReturnValue(new Promise(() => {}))
    monter(Page, chemin)
    expect(await screen.findByText('La file se charge.')).toBeInTheDocument()
    expect(document.querySelectorAll('.cs-file .cs-ligne')).toHaveLength(4)
    expect(document.querySelectorAll('.cs-filtre')).toHaveLength(5)
    expect(document.querySelector('.cs-ajour')).toHaveTextContent('chargement en cours')
    expect(document.querySelector('.cs-etat')).toBeNull()
    sansNombre()
  })

  it.each(ECRANS_FILE)('%s : pas arrivée, « Réessayer », « pas à jour », aucun nombre', async (chemin, Page, lecture) => {
    grandEcran()
    crmApi[lecture].mockRejectedValue({ response: { status: 500 } })
    monter(Page, chemin)
    const bloc = (await screen.findByRole('heading', { name: 'La file n’est pas arrivée' })).closest('.cs-etat')
    expect(within(bloc).getAllByRole('button').map((b) => b.textContent)).toEqual(['Réessayer'])
    expect(bloc).toHaveTextContent('rien n’est marqué comme fait')
    // Le bandeau reçoit l'état de la file juste après elle : on attend son état final.
    await waitFor(() => expect(document.querySelector('.cs-ajour')).toHaveTextContent('pas à jour'))
    expect(document.querySelector('[data-genre="fini"]')).toBeNull()
    sansNombre()
  })

  it('tout est traité : « C’est fait pour aujourd’hui », et la suite de demain', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 0, results: [], file: { semaine: 5, maintenant: 0, traitees_aujourdhui: 8, demain: 3 } } })
    monter(CrmCockpit, '/crm/cockpit')
    const bloc = (await screen.findByRole('heading', { name: 'C’est fait pour aujourd’hui' })).closest('.cs-etat')
    expect(bloc).toHaveTextContent('8 étapes faites aujourd’hui.')
    expect(within(bloc).getAllByRole('button').map((b) => b.textContent)).toEqual(['Voir demain (3)'])
  })

  it('rien à faire et rien fait : on ne félicite pas', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 0, results: [], file: { semaine: 5, maintenant: 0, traitees_aujourdhui: 0, demain: 0 } } })
    monter(CrmCockpit, '/crm/cockpit')
    expect(await screen.findByRole('heading', { name: 'Rien à faire maintenant' })).toBeInTheDocument()
    expect(screen.queryByText(/C’est fait/)).not.toBeInTheDocument()
  })

  it('un filtre sans résultat le dit, et « Enlever le filtre » rend la file', async () => {
    grandEcran()
    crmApi.getRelanceEtapesSuivi.mockResolvedValue(soixanteRelances())
    monter(RelancesSuiviPage, '/crm/relances')
    await screen.findByRole('button', { name: 'Voir les 10 suivantes' })
    fireEvent.click(document.querySelectorAll('.cs-filtre')[4])
    const bloc = screen.getByRole('heading', { name: 'Aucun résultat pour ce filtre' }).closest('.cs-etat')
    expect(bloc).toHaveTextContent('60 étapes sont dans le reste de la file.')
    fireEvent.click(within(bloc).getByRole('button', { name: 'Enlever le filtre' }))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(50)
  })

  it('un statut sans résultat se retire du même geste', async () => {
    grandEcran()
    crmApi.getRelanceEtapesSuivi.mockResolvedValue(soixanteRelances())
    monter(RelancesSuiviPage, '/crm/relances')
    await screen.findByRole('button', { name: 'Voir les 10 suivantes' })
    fireEvent.click(screen.getByRole('button', { name: /^Afficher :/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Faites' }))
    fireEvent.click(screen.getByRole('button', { name: 'Enlever le filtre', hidden: true }))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(50)
  })
})

describe('le suivi dans sa coque — titres, file et aide', () => {
  it.each([
    ['/crm/cockpit', CrmCockpit, 'Relances'],
    ['/crm/cockpit?vue=controle', CrmCockpit, 'Contrôle'],
    ['/crm/cockpit-equipe', CockpitEquipePage, 'Équipe'],
  ])('%s : la tuile active porte le titre du bandeau', (chemin, Page, titre) => {
    monter(Page, chemin)
    const menu = screen.getByRole('navigation', { name: 'Menu du CRM' })
    const courantes = within(menu).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page')
    expect(courantes.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([[titre, chemin]])
    expect(document.querySelector('.cs-bandeau__titre').textContent).toBe(titre)
  })

  it.each([
    ['/crm/cockpit', CrmCockpit, 'getRelanceEtapesDues'],
    ['/crm/relances', RelancesSuiviPage, 'getRelanceEtapesSuivi'],
  ])('%s : première lecture en échec, rien n’est annoncé « Rien de prévu »', async (chemin, Page, lecture) => {
    grandEcran()
    crmApi[lecture].mockRejectedValue({ response: { status: 500 } })
    monter(Page, chemin)
    expect(await screen.findByRole('button', { name: /réessayer/i })).toBeInTheDocument()
    expect(within(colonne()).queryByText('Rien de prévu')).not.toBeInTheDocument()
  })

  it('un filtre de statut qui ne retient rien garde la prochaine action', async () => {
    grandEcran()
    crmApi.getRelanceEtapesSuivi.mockResolvedValue(soixanteRelances())
    monter(RelancesSuiviPage, '/crm/relances')
    expect(await within(colonne()).findByRole('heading', { name: /^Rappeler Client/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Afficher :/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Faites' }))
    expect(screen.queryAllByTestId('relance-etape-row')).toHaveLength(0)
    expect(within(colonne()).getByRole('heading', { name: /^Rappeler Client/ })).toBeInTheDocument()
  })

  it('cocher un statut après « Voir les suivantes » revient à 50 lignes', async () => {
    crmApi.getRelanceEtapesSuivi.mockResolvedValue(soixanteRelances())
    monter(RelancesSuiviPage, '/crm/relances')
    fireEvent.click(await screen.findByRole('button', { name: 'Voir les 10 suivantes' }))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(60)
    fireEvent.click(screen.getByRole('button', { name: /^Afficher :/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'À faire' }))
    expect(screen.getAllByTestId('relance-etape-row')).toHaveLength(50)
  }, 20000)

  it.each(ECRANS)('%s : le bandeau garde « ? Aide » de la prise en main', async (chemin, Page) => {
    lirePriseEnMain.mockResolvedValue(exempleContrat('onboarding', 'prise_en_main_moi'))
    monter(Page, chemin)
    const bouton = await within(document.querySelector('.cs-bandeau')).findByRole('button', { name: '? Aide' })
    fireEvent.click(bouton)
    expect(await screen.findByText('Panneau d’aide')).toBeInTheDocument()
    lirePriseEnMain.mockResolvedValue(null)
  })

  it('/crm/cockpit-equipe, sans garde de route, refuse dans la page un compte non admis', async () => {
    crmApi.getCockpitEquipe.mockRejectedValue({ response: { status: 403 } })
    monter(CockpitEquipePage, '/crm/cockpit-equipe')
    expect(await screen.findByRole('alert')).toHaveTextContent('Vous n’avez pas accès au cockpit d’équipe.')
  })
})

// SE13, L5S-286 — au téléphone, au-dessus de la pièce : le titre, puis les pastilles ; aucun onglet.
describe('le suivi au téléphone — la tête de file', () => {
  const avant = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

  it.each([['téléphone', true], ['ordinateur', false]])('L5S-286 /crm/cockpit, %s : le titre et les pastilles hors de la pièce blanche ; périodes et portes sous la file', async (_, etroit) => {
    mockMatchMedia(etroit)
    monter(CrmCockpit, '/crm/cockpit')
    const ligne = (await screen.findAllByTestId('relance-etape-row'))[0]
    const piece = document.querySelector('.cs-file')
    const titre = screen.getByRole('heading', { level: 2, name: '4 relances à faire' })
    const pastilles = screen.getByRole('group', { name: 'Filtrer par type' })
    const periodes = screen.getByRole('radiogroup', { name: 'Période de la file' })
    for (const e of [titre, pastilles]) {
      expect(piece).not.toContainElement(e)
      expect(avant(e, piece)).toBe(true)
    }
    for (const e of [periodes, screen.getByRole('link', { name: 'Voir le suivi' })]) {
      expect(piece).toContainElement(e)
      expect(avant(ligne, e)).toBe(true)
    }
    // Ailleurs que « Maintenant », le titre dit la période : les onglets ne sont plus à côté de lui.
    fireEvent.click(within(periodes).getByRole('radio', { name: /^Demain/ }))
    expect(await screen.findByRole('heading', { level: 2, name: /à faire demain$/ })).toBeInTheDocument()
  })

  it('/crm/relances : le titre, puis les pastilles ; les périodes en tête de pièce, « Afficher » sous la file', async () => {
    mockMatchMedia(true)
    crmApi.getRelanceEtapesSuivi.mockResolvedValue(soixanteRelances())
    monter(RelancesSuiviPage, '/crm/relances')
    const ligne = (await screen.findAllByTestId('relance-etape-row'))[0]
    const tete = document.querySelector('.cs-suivi-tete')
    expect(tete).not.toContainElement(screen.getByRole('tab', { name: '7 derniers jours' }))
    expect(avant(screen.getByRole('tab', { name: '7 derniers jours' }), ligne)).toBe(true)
    expect(avant(tete, screen.getByRole('group', { name: 'Filtrer par type' }))).toBe(true)
    expect(avant(screen.getByRole('group', { name: 'Filtrer par type' }), ligne)).toBe(true)
    expect(avant(ligne, screen.getByRole('button', { name: /^Afficher :/ }))).toBe(true)
  }, 20000)
})

// L5S-211 — « Retour » : les tuiles sont de vraies adresses, l'historique ramène au même écran.
describe('le suivi dans sa coque — L5S-211 le bouton Retour', () => {
  function Retour() {
    const aller = useNavigate()
    return <button type="button" onClick={() => aller(-1)}>Retour du navigateur</button>
  }

  it('L5S-211 cockpit, puis « Suivi des relances », puis Retour : le même écran, coque comprise', () => {
    const etat = {
      auth: { role: 'admin', permissions: [], user: { id: 1 }, modulesDesactives: [] },
      crm: { clients: [], leads: [], loading: false, error: null },
    }
    const store = configureStore({ reducer: { auth: (s = etat.auth) => s, crm: (s = etat.crm) => s } })
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/crm/cockpit']}>
          <ThemeProvider>
            <ConfirmProvider>
              <Routes>
                <Route path="/crm/cockpit" element={<CrmCockpit configCoque={config} />} />
                <Route path="/crm/relances" element={<RelancesSuiviPage configCoque={config} />} />
                <Route path="/crm/cockpit-equipe" element={<CockpitEquipePage configCoque={config} />} />
              </Routes>
              <Retour />
            </ConfirmProvider>
          </ThemeProvider>
        </MemoryRouter>
      </Provider>,
    )
    const ecran = () => [
      document.querySelector('.cs-bandeau__titre').textContent,
      screen.getByRole('navigation', { name: 'Menu du CRM' }).querySelector('[aria-current="page"]').getAttribute('href'),
    ]
    const depart = ecran()
    expect(depart).toEqual(['Relances', '/crm/cockpit'])
    // L5S-286 — « Suivi des relances » est rangé sous « Plus » ; le contrôle a sa tuile.
    const menu = () => within(screen.getByRole('navigation', { name: 'Menu du CRM' }))
    fireEvent.click(menu().getByRole('link', { name: 'Contrôle' }))
    expect(ecran()).toEqual(['Contrôle', '/crm/cockpit?vue=controle'])
    expect(screen.getByRole('heading', { level: 1, name: 'Contrôle du suivi' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retour du navigateur' }))
    expect(ecran()).toEqual(depart)
    fireEvent.click(menu().getByRole('button', { name: 'Plus' }))
    fireEvent.click(screen.getByRole('link', { name: 'Suivi des relances' }))
    expect(document.querySelector('.cs-bandeau__titre')).toHaveTextContent('Suivi des relances')
    fireEvent.click(screen.getByRole('button', { name: 'Retour du navigateur' }))
    expect(ecran()).toEqual(depart)
  })
})
