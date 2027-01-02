/* Nouveau fichier car : FilterBar.jsx et ViewSwitcher.jsx n'avaient que des
   tests lisant leur source (FilterBar.test.mjs, ViewSwitcherSegmented.test.mjs) ;
   les rendus voisins regardés (LeadsPage.*.test.jsx, QuickFilterChips,
   views/ListView.rendu, views/ChartsView) ne figent ni le débounce de la
   recherche ni le sélecteur de vue. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createElement, useState } from 'react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import crmReducer from '../../../features/crm/store/crmSlice'
import { EMPTY_FILTERS, PIPELINE_STAGES } from '../../../features/crm/stages'
import { polyfillResizeObserver } from '../../../test/selectNatif'
import { mockMatchMedia } from '../../../test/matchMedia'

const mobileCanonique = vi.hoisted(() => vi.fn(() => false))
vi.mock('../../../ui/ResponsiveDialog', async (importOriginal) => ({
  ...(await importOriginal()),
  useIsMobile: mobileCanonique,
}))
vi.mock('../../../api/crmApi', async (importOriginal) =>
  (await import('../../../test/etendreApi')).etendreApi(importOriginal, {
    getCanaux: vi.fn(() => Promise.resolve({ data: [] })),
    getObjectifsAttainment: vi.fn(() => Promise.resolve({ data: [] })),
    getRoiSources: vi.fn(() => Promise.resolve({ data: [] })),
    getSlaBreach: vi.fn(async () => (await import('../../../test/fixtures/contractSamples')).reponseContrat(
      'crm', 'lead_sla_resume', 'exemple_vide')),
  }))

import FilterBar from './FilterBar'
import ViewSwitcher from './ViewSwitcher'
import ListView from './views/ListView'
import ChartsView from './views/ChartsView'

beforeAll(polyfillResizeObserver)
beforeEach(() => { mockMatchMedia(false); mobileCanonique.mockClear() })
afterEach(() => { cleanup(); vi.useRealTimers() })

const CHAMP = 'Nom, téléphone, ville…'
const champ = () => screen.getByPlaceholderText(CHAMP)
const taper = (texte) => fireEvent.change(champ(), { target: { value: texte } })
const attendre = (ms) => act(() => { vi.advanceTimersByTime(ms) })

/* Barre branchée sur un vrai état : `pilote` rend l'état et le setter du parent. */
function monter(initial = EMPTY_FILTERS, props = {}) {
  const pilote = { ecrits: [] }
  function Hote() {
    const [filters, setFilters] = useState(initial)
    pilote.filtres = filters
    pilote.poser = setFilters
    const ecrire = (suite) => { pilote.ecrits.push(suite); setFilters(suite) }
    return <FilterBar filters={filters} setFilters={ecrire} leads={[]} {...props} />
  }
  pilote.vue = render(<Hote />)
  return pilote
}
const ouvrirPanneau = () => fireEvent.click(screen.getByRole('button', { name: /Filtres/ }))
const effacer = () => screen.queryByRole('button', { name: 'Effacer les filtres' })

describe('FilterBar — recherche débouncée', () => {
  beforeEach(() => { vi.useFakeTimers() })

  it('affiche la recherche déjà posée, puis la frappe tout de suite', () => {
    const p = monter({ ...EMPTY_FILTERS, q: 'ancien' })
    expect(champ()).toHaveValue('ancien')
    taper('ancien nom')
    expect(champ()).toHaveValue('ancien nom')
    expect(p.filtres.q).toBe('ancien')
  })

  it('n’écrit le filtre qu’après 150 ms de pause, une frappe relançant le délai', () => {
    const p = monter()
    taper('ab')
    attendre(100)
    taper('abc')
    attendre(149)
    expect(p.ecrits).toHaveLength(0)
    attendre(1)
    expect(p.ecrits).toHaveLength(1)
    expect(p.filtres.q).toBe('abc')
  })

  it('démontée avant la fin du délai, n’écrit rien', () => {
    const p = monter()
    taper('abc')
    p.vue.unmount()
    attendre(1000)
    expect(p.ecrits).toHaveLength(0)
  })

  it('reprend immédiatement une recherche changée de l’extérieur', () => {
    const p = monter()
    act(() => p.poser((f) => ({ ...f, q: 'vue enregistrée' })))
    expect(champ()).toHaveValue('vue enregistrée')
    act(() => p.poser((f) => ({ ...f, q: '' })))
    expect(champ()).toHaveValue('')
  })

  it('un autre filtre qui change pendant la frappe n’efface pas le texte tapé', () => {
    const p = monter()
    taper('xyz')
    act(() => p.poser((f) => ({ ...f, stage: PIPELINE_STAGES[1] })))
    expect(champ()).toHaveValue('xyz')
    attendre(250)
    expect(p.filtres).toMatchObject({ q: 'xyz', stage: PIPELINE_STAGES[1] })
  })

  it('remise à zéro par le parent pendant le délai : le texte tapé ne revient pas', () => {
    const p = monter({ ...EMPTY_FILTERS, stage: PIPELINE_STAGES[1] })
    taper('xyz')
    act(() => p.poser({ ...EMPTY_FILTERS }))
    expect(champ()).toHaveValue('')
    attendre(1000)
    expect(p.filtres.q).toBe('')
    expect(p.ecrits).toHaveLength(0)
  })

  it('« Effacer les filtres » pendant le délai : le texte tapé ne revient pas', () => {
    const p = monter({ ...EMPTY_FILTERS, stage: PIPELINE_STAGES[1] })
    taper('xyz')
    ouvrirPanneau()
    fireEvent.click(effacer())
    attendre(1000)
    expect(champ()).toHaveValue('')
    expect(p.filtres).toEqual(EMPTY_FILTERS)
  })

  it('« Effacer les filtres » vide le champ même quand le parent ne re-rend pas', () => {
    const setFilters = vi.fn()
    const filtres = { ...EMPTY_FILTERS, stage: PIPELINE_STAGES[1] }
    render(<FilterBar filters={filtres} setFilters={setFilters} leads={[]} />)
    taper('xyz')
    ouvrirPanneau()
    fireEvent.click(effacer())
    expect(champ()).toHaveValue('')
    attendre(1000)
    expect(setFilters.mock.calls).toEqual([[EMPTY_FILTERS]])
  })

  it('« Effacer les filtres » n’existe que si un filtre est actif', () => {
    const p = monter()
    ouvrirPanneau()
    expect(effacer()).toBeNull()
    act(() => p.poser((f) => ({ ...f, stage: PIPELINE_STAGES[1] })))
    expect(effacer()).toBeInTheDocument()
  })

  it('suit sa prop `mobile`, pas la largeur d’écran', () => {
    mobileCanonique.mockReturnValueOnce(true)
    mockMatchMedia(true)
    monter()
    expect(champ()).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rechercher' })).toBeNull()
  })
})

const DIRECTES = [
  ['liste', 'Liste', 'lucide-layout-list'],
  ['kanban', 'Par étape', 'lucide-columns-3'],
]
const AUTRES = [
  ['calendrier', 'Calendrier'], ['carte', 'Carte'], ['graphique', 'Graphiques'], ['prevision', 'Prévision'],
]

function monterSelecteur() {
  const choix = []
  function Hote() {
    const [view, setView] = useState('kanban')
    return <ViewSwitcher view={view} setView={(v) => { choix.push(v); setView(v) }} />
  }
  render(<Hote />)
  return choix
}

/* Les rôles « radio » et ces noms sont ceux que `setLeadsView`
   (e2e/helpers.js) clique dans les parcours Playwright. */
describe('ViewSwitcher — « Liste », « Par étape » et « Autres vues »', () => {
  it('deux vues en boutons radio, chacune avec son icône', () => {
    monterSelecteur()
    expect(screen.getByRole('radiogroup', { name: 'Changer de vue' })).toBeInTheDocument()
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(DIRECTES.length)
    DIRECTES.forEach(([, nom, icone], i) => {
      expect(radios[i]).toHaveAccessibleName(nom)
      expect(radios[i].querySelector('svg')).toHaveClass(icone)
    })
    expect(radios[1]).toHaveAttribute('aria-checked', 'true')
  })

  it('les quatre autres vues sont au menu, et la vue ouverte s\'y lit', async () => {
    const user = userEvent.setup()
    const choix = monterSelecteur()
    await user.click(screen.getByRole('button', { name: /Autres vues/ }))
    expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent.trim()))
      .toEqual(AUTRES.map(([, nom]) => nom))
    await user.click(screen.getByRole('menuitem', { name: 'Carte' }))
    expect(choix).toEqual(['carte'])
    expect(screen.getByRole('button', { name: 'Autres vues — vue active : Carte' })).toBeInTheDocument()
    expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0)
  })

  it('flèches, Fin et Début au clavier, avec une seule entrée de tabulation', async () => {
    const user = userEvent.setup()
    const choix = monterSelecteur()
    await user.tab()
    expect(screen.getByRole('radio', { name: 'Par étape' })).toHaveFocus()
    await user.keyboard('{ArrowLeft}{End}{Home}')
    expect(choix).toEqual(['liste', 'kanban', 'liste'])
    await user.tab()
    expect(screen.queryAllByRole('radio').some((r) => r === document.activeElement)).toBe(false)
  })
})

describe('Vues liste et graphique — un seul hook « écran étroit »', () => {
  const SESSION = { role: 'admin', permissions: [], user: { id: 1, active_company_id: 1 } }
  const magasin = () => configureStore({
    reducer: { crm: crmReducer, auth: (etat = SESSION) => etat },
  })

  it.each([
    { nom: 'liste', Vue: ListView },
    { nom: 'graphique', Vue: ChartsView },
  ])('la vue $nom interroge le hook de ui/ResponsiveDialog', ({ Vue }) => {
    render(
      <Provider store={magasin()}>
        <ThemeProvider>
          <MemoryRouter>
            <ConfirmProvider>{createElement(Vue, { leads: [], onRefetch: () => {} })}</ConfirmProvider>
          </MemoryRouter>
        </ThemeProvider>
      </Provider>,
    )
    expect(mobileCanonique).toHaveBeenCalledWith('(max-width: 768px)')
  })
})
