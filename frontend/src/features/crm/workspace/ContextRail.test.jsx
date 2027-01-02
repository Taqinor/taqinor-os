import { useState } from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import * as axeMatchers from 'vitest-axe/matchers'
import { initState } from './draftCore'
import BarrePouce from './BarrePouce'
import ContextRail from './ContextRail'
import NoteComposer from './NoteComposer'
import api from '../../../api/axios'
import crmApi from '../../../api/crmApi'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { BrowserRouter, useLocation, useSearchParams } from 'react-router-dom'
import gedApi from '../../../api/gedApi'
import recordsApi from '../../../api/recordsApi'
import ventesApi from '../../../api/ventesApi'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

expect.extend(axeMatchers)

// VoletPieces (onglet Pièces) lit le rôle via useIsAdmin/useSelector —
// un Provider minimal suffit (même motif que LeadForm.test.jsx).
function makeStore() {
  return configureStore({
    reducer: { auth: (state = { role: 'admin', user: { id: 1 } }) => state },
  })
}
function renderWithStore(ui) {
  return render(<Provider store={makeStore()}>{ui}</Provider>)
}

/* LW19 — `ContextRail` : onglets ui/Tabs (Historique · Devis · Activités ·
   Pièces) avec badges de compte, mémorisation de l'onglet actif par session,
   hooks e2e (.act-form/.act-list/a.att-name) préservés dans les onglets
   Activités/Pièces. `userEvent` (pas `fireEvent.click`) pour activer un
   TabsTrigger Radix — même convention que features/flotte/VehiculeDetail.test.jsx.
   On mock uniquement ce que le montage initial (onglet Historique) et les
   panneaux réels (ActivitiesPanel/VoletPieces) déclenchent réellement au
   réseau — aucun mock de DevisTab (aucun effet au montage, tout est déclenché
   au clic). */
vi.mock('../../../api/recordsApi', () => ({
  default: {
    getActivities: vi.fn(() => Promise.resolve({
      data: [{ id: 1, done: false }, { id: 2, done: true }],
    })),
    getActivityTypes: () => Promise.resolve({ data: [] }),
  },
}))
vi.mock('../../../api/gedApi', () => ({
  default: {
    getPiecesDemandees: vi.fn(() => Promise.resolve({ data: [] })),
    getPieces: vi.fn(() => Promise.resolve({
      data: [{ source: 'piece', id: 9, nom: 'photo.jpg', mime: 'image/jpeg', url: '/x', date: '2027-01-02T09:00:00Z', origine: null }],
    })),
  },
}))
vi.mock('../../../api/crmApi', () => ({
  default: {
    getAssignableUsers: vi.fn(() => Promise.resolve({ data: [] })),
    getLeadPointsContact: vi.fn(() => Promise.resolve({ data: { count: 0, timeline: [] } })),
    // CRX37 — jalons devis fusionnés dans la timeline (enrichissement passif).
    getLeadJalonsDevis: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    // NTCRM19 — badge de consultation salle de vente, monté par DevisTab au
    // clic sur l'onglet Devis : no-op (aucune salle) pour ces tests.
    getLeadSalleVenteAnalytics: vi.fn(() => Promise.resolve({ data: null })),
  },
}))

// T2-02 — l'onglet Visite peut s'ouvrir par lien : son contenu n'est pas l'objet ici.
// La doublure affiche ce que le rail lui passe et offre « constat noté ».
vi.mock('./VisiteTab', () => ({
  default: ({ leadId, exemple, datePrevue, onConstat }) => (
    <div data-testid="visite-tab">
      {`lead ${leadId} · exemple ${exemple} · prévue ${datePrevue}`}
      <button type="button" onClick={onConstat}>constat noté</button>
    </div>
  ),
}))

afterEach(() => { cleanup(); vi.clearAllMocks() })
beforeEach(() => { try { sessionStorage.clear() } catch { /* noop */ } })

const leadState = (overrides = {}) => initState({
  lead: {
    id: 7,
    nom: 'Karim',
    devis: [{
      id: 1, reference: 'DEV-2026-001', statut: 'accepte', total_ttc: '15000',
      date_creation: '2026-01-05', option_acceptee: null, chantier: null,
    }],
    devis_auto: { pret: true, manquants: [], message: null },
    ...overrides,
  },
  mode: 'edit',
})

const baseProps = (overrides = {}) => ({
  state: leadState(),
  users: [],
  historique: [],
  refreshHistorique: vi.fn(),
  onAction: vi.fn(),
  ...overrides,
})

describe('LW19 — ContextRail : onglets + badges', () => {
  it('rend 4 onglets, Historique actif par défaut', () => {
    renderWithStore(<ContextRail {...baseProps()} />)
    expect(screen.getByRole('tab', { name: 'Historique' })).toHaveAttribute('data-state', 'active')
    expect(screen.getByRole('tab', { name: /1 devis/ })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Activités' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Pièces' })).toBeInTheDocument()
  })

  it('badge devis = state.server.devis.length (absent quand 0)', () => {
    renderWithStore(<ContextRail {...baseProps({ state: leadState({ devis: [] }) })} />)
    expect(screen.getByRole('tab', { name: 'Devis' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Devis \(/ })).toBeNull()
  })

  it('badges Activités/Pièces se peuplent après chargement (recordsApi)', async () => {
    renderWithStore(<ContextRail {...baseProps()} />)
    await waitFor(() => expect(screen.getByRole('tab', { name: /Activités \(1\)/ })).toBeInTheDocument())
    expect(screen.getByRole('tab', { name: /Pièces \(1\)/ })).toBeInTheDocument()
  })

  it('changer d\'onglet (clavier/clic) mémorise le choix par session', async () => {
    const user = userEvent.setup()
    renderWithStore(<ContextRail {...baseProps()} />)
    await user.click(screen.getByRole('tab', { name: /devis/i }))
    expect(screen.getByRole('tab', { name: /devis/i })).toHaveAttribute('data-state', 'active')
    expect(sessionStorage.getItem('taqinor.lw.contextTab')).toBe('devis')
  })

  it('les flèches clavier déplacent le focus entre onglets (Radix, gratuit)', async () => {
    const user = userEvent.setup()
    renderWithStore(<ContextRail {...baseProps()} />)
    screen.getByRole('tab', { name: 'Historique' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: /devis/i })).toHaveFocus()
  })

  it('T2-02 — un lien de notification `?onglet=visite` ouvre l’onglet Visite', () => {
    window.history.pushState({}, '', '/crm/leads?lead=7&onglet=visite')
    try {
      renderWithStore(<ContextRail {...baseProps()} />)
      expect(screen.getByRole('tab', { name: 'Visite' })).toHaveAttribute('data-state', 'active')
    } finally {
      window.history.pushState({}, '', '/')
    }
  })

  it('F2 — sous le routeur, `?onglet=` est retiré PAR le routeur et fermer la fiche ne le remet pas', async () => {
    const user = userEvent.setup()
    // Hôte minimal : même geste que LeadsPage.closeForm (retire `lead` via setSearchParams).
    function Hote() {
      const [params, setParams] = useSearchParams()
      const location = useLocation()
      return (
        <>
          <output data-testid="adresse">{location.search}</output>
          {params.has('lead') && <ContextRail {...baseProps()} />}
          <button type="button" onClick={() => setParams((prev) => {
            const next = new URLSearchParams(prev)
            next.delete('lead')
            return next
          }, { replace: true })}>Fermer</button>
        </>
      )
    }
    window.history.pushState({}, '', '/crm/leads?lead=7&onglet=visite')
    try {
      renderWithStore(<BrowserRouter><Hote /></BrowserRouter>)
      expect(screen.getByRole('tab', { name: 'Visite' })).toHaveAttribute('data-state', 'active')
      await waitFor(() => expect(screen.getByTestId('adresse').textContent).toBe('?lead=7'))
      await user.click(screen.getByRole('button', { name: 'Fermer' }))
      expect(screen.getByTestId('adresse').textContent).toBe('')
      expect(window.location.search).toBe('')
    } finally {
      window.history.pushState({}, '', '/')
    }
  })

  it('un remontage relit l\'onglet mémorisé en session', () => {
    sessionStorage.setItem('taqinor.lw.contextTab', 'pieces')
    renderWithStore(<ContextRail {...baseProps()} />)
    expect(screen.getByRole('tab', { name: /Pièces/ })).toHaveAttribute('data-state', 'active')
  })

  it('onglet Activités : .act-list et .act-form (hooks e2e) restent atteignables', async () => {
    const user = userEvent.setup()
    renderWithStore(<ContextRail {...baseProps()} />)
    await user.click(screen.getByRole('tab', { name: /Activités/ }))
    await waitFor(() => expect(document.querySelector('.act-list')).toBeInTheDocument())
    await user.click(screen.getByText('＋ Planifier une activité'))
    expect(document.querySelector('.act-form')).toBeInTheDocument()
  })

  it('DT-38 — au téléphone, « Pièces » de la barre du bas ouvre le volet et l’amène à l’écran', async () => {
    const amener = vi.fn()
    Element.prototype.scrollIntoView = amener
    renderWithStore(<><ContextRail state={leadState()} users={[]} historique={[]} refreshHistorique={vi.fn()} /><BarrePouce leadId={7} callPhone="0661223344" waPhone="0661223344" /></>)
    await userEvent.click(screen.getByRole('button', { name: /Pièces/ }))
    expect(screen.getByRole('tab', { name: /Pièces/ })).toHaveAttribute('data-state', 'active')
    expect(await screen.findByText('photo.jpg')).toBeInTheDocument()
    expect(amener).toHaveBeenCalled()
  })

  it('onglet Pièces : a.att-name (hook e2e) reste présent', async () => {
    const user = userEvent.setup()
    renderWithStore(<ContextRail {...baseProps()} />)
    await user.click(screen.getByRole('tab', { name: /Pièces/ }))
    await waitFor(() => expect(document.querySelector('a.att-name')).toBeInTheDocument())
  })

  it('« Appliquer un plan » dans l\'onglet Activités appelle onAction(\'plan\')', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    renderWithStore(<ContextRail {...baseProps({ onAction })} />)
    await user.click(screen.getByRole('tab', { name: /Activités/ }))
    await user.click(screen.getByText('📋 Appliquer un plan'))
    expect(onAction).toHaveBeenCalledWith('plan')
  })

  // LW44 — `ui/Checkbox` est un bouton Radix (role="checkbox"), jamais un
  // `<input type="checkbox">` : l'ancien sélecteur `input[type="checkbox"]`
  // ne matchait RIEN, le focus WhatsApp était un no-op silencieux.
  it('lw:open-whatsapp-composer ouvre l’onglet Devis et focus le PREMIER Checkbox réel', async () => {
    renderWithStore(<ContextRail {...baseProps()} />)
    window.dispatchEvent(new CustomEvent('lw:open-whatsapp-composer'))
    await waitFor(() => expect(screen.getByRole('tab', { name: /devis/i })).toHaveAttribute('data-state', 'active'))
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: /Sélectionner DEV-2026-001 pour WhatsApp/ })).toHaveFocus()
    })
  })

  it('A3-02 — « lw:open-onglet » ouvre l’onglet demandé, et ignore un nom inconnu', async () => {
    renderWithStore(<ContextRail {...baseProps()} />)
    window.dispatchEvent(new CustomEvent('lw:open-onglet', { detail: { onglet: 'visite' } }))
    await waitFor(() => expect(screen.getByRole('tab', { name: /visite/i })).toHaveAttribute('data-state', 'active'))
    window.dispatchEvent(new CustomEvent('lw:open-onglet', { detail: { onglet: 'nimporte' } }))
    expect(screen.getByRole('tab', { name: /visite/i })).toHaveAttribute('data-state', 'active')
  })
})

// LW43 — garde d'identité sur les compteurs d'onglets (Activités/Pièces) :
// une réponse LENTE pour le lead A ne doit plus jamais peindre le compteur
// affiché sur le lead B après une navigation rapide (course reproduite en
// gardant la promesse de A EN VOL pendant le rerender vers B).
describe('LW43 — ContextRail : garde d’identité sur les compteurs Activités/Pièces', () => {
  it('réponse Activités du lead A résolue APRÈS navigation vers B → jamais peinte sur B', async () => {
    let resolveA
    recordsApi.getActivities.mockImplementationOnce(() => new Promise((res) => { resolveA = res }))
    const wrap = (state) => (
      <Provider store={makeStore()}>
        <ContextRail {...baseProps({ state })} />
      </Provider>
    )
    const { rerender } = render(wrap(leadState({ id: 7 })))
    rerender(wrap(leadState({ id: 8 })))
    // Le rendu du lead B a déjà déclenché SON propre getActivities (2e appel,
    // retour par défaut du mock : 1 activité ouverte sur 2).
    await waitFor(() => expect(recordsApi.getActivities).toHaveBeenCalledTimes(2))
    // La réponse tardive de A arrive maintenant, avec un compte DIFFÉRENT (3
    // ouvertes) — si la garde manquait, elle peindrait « Activités (3) » sur B.
    resolveA({ data: [{ id: 1, done: false }, { id: 2, done: false }, { id: 3, done: false }] })
    await waitFor(() => expect(screen.getByRole('tab', { name: /Activités \(1\)/ })).toBeInTheDocument())
    expect(screen.queryByRole('tab', { name: /Activités \(3\)/ })).toBeNull()
  })
})

/* LW35 — passe a11y axe-core sur le rail contexte monté (onglets ui/Tabs déjà
   conformes ARIA/clavier — on vérifie qu'aucune régression de balisage ne
   s'est glissée autour : badges, boutons, panneaux). Onglet par défaut
   (Historique) ET onglet Devis (cartes/DropdownMenu) couverts. */
describe('LW35 — ContextRail : axe-core, aucune violation critique', () => {
  it('onglet Historique (par défaut) n\'a aucune violation axe', async () => {
    const { container } = renderWithStore(<ContextRail {...baseProps()} />)
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })

  it('onglet Devis (cartes, badges, menu) n\'a aucune violation axe', async () => {
    const user = userEvent.setup()
    const { container } = renderWithStore(<ContextRail {...baseProps()} />)
    await user.click(screen.getByRole('tab', { name: /devis/i }))
    await screen.findByText('DEV-2026-001')
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })
})

describe('Rail de droite — ce qu’il transmet et ce qu’il écoute', () => {
  it('l’onglet Visite reçoit le lead, le drapeau d’essai et la date prévue ; un constat rafraîchit la fiche', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    const state = leadState({ exemple: true, visite_prevue_le: '2026-04-02' })
    renderWithStore(<ContextRail {...baseProps({ state, onAction })} />)
    await user.click(screen.getByRole('tab', { name: /visite/i }))
    expect(screen.getByTestId('visite-tab')).toHaveTextContent('lead 7 · exemple true · prévue 2026-04-02')
    await user.click(screen.getByRole('button', { name: 'constat noté' }))
    expect(onAction.mock.calls).toEqual([['refresh']])
  })

  it('« lw:open-note-composer » revient sur l’historique et met le curseur dans la note', async () => {
    const user = userEvent.setup()
    renderWithStore(<ContextRail {...baseProps({ state: { ...leadState(), composer: { noteBody: '', fichiers: [] } } })} />)
    await user.click(screen.getByRole('tab', { name: 'Activités' }))
    window.dispatchEvent(new CustomEvent('lw:open-note-composer'))
    await waitFor(() => expect(document.activeElement).toHaveClass('chatter-note-input'))
    expect(screen.getByRole('tab', { name: 'Historique' })).toHaveAttribute('data-state', 'active')
  })
})

// La conception arrive du réseau APRÈS la zone de note : sa carte ne doit rien
// pousser. jsdom ne mesure pas de hauteur ; on lit l'ordre dans la page.
describe('Rail de droite — la note garde sa place quand la conception arrive', () => {
  const avant = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  // Tout ce qui précède la note dans le rail, ancêtres exclus.
  const auDessus = (note) => [...screen.getByTestId('lw-context-rail').querySelectorAll('*')]
    .filter((el) => !el.contains(note) && avant(el, note))

  it('la carte Conception est sous la note et le journal, et rien ne s’insère au-dessus', async () => {
    let servir
    const lecture = vi.spyOn(ventesApi, 'getConceptionLead')
      .mockImplementation(() => new Promise((res) => { servir = res }))
    try {
      renderWithStore(<ContextRail {...baseProps()} />)
      await screen.findByRole('tab', { name: /Activités \(1\)/ })
      await waitFor(() => expect(servir).toBeTypeOf('function'))
      const note = document.querySelector('.chatter-note-input')
      expect(screen.queryByTestId('carte-conception')).toBeNull()
      const precedents = auDessus(note)
      servir({ data: exempleContrat('ventes', 'conception_lead') })
      const carte = await screen.findByTestId('carte-conception')
      expect(avant(note, carte)).toBe(true)
      expect(avant(document.querySelector('.lw-context-timeline'), carte)).toBe(true)
      expect(document.querySelector('.lw-context-timeline').contains(carte)).toBe(false)
      expect(auDessus(note)).toEqual(precedents)
    } finally {
      lecture.mockRestore()
    }
  })
})

describe('ContextRail — compteurs non lus', () => {
  const delaiDepasse = () => Promise.reject({ code: 'ECONNABORTED' })

  it('lecture ratée : les deux nombres sont nommés « Non chargé », « Réessayer » les relit', async () => {
    recordsApi.getActivities.mockImplementationOnce(delaiDepasse)
    gedApi.getPieces.mockImplementationOnce(delaiDepasse)
    renderWithStore(<ContextRail {...baseProps()} />)
    await waitFor(() => expect(screen.getByText(/Non chargé : nombre d’activités, nombre de pièces/)).toBeInTheDocument())
    expect(screen.getByRole('tab', { name: 'Activités' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Activités (1)' })).toBeInTheDocument())
    expect(screen.getByRole('tab', { name: 'Pièces (1)' })).toBeInTheDocument()
    expect(screen.queryByText(/Non chargé/)).not.toBeInTheDocument()
  })

  it('le nombre du lead précédent ne reste pas quand la lecture du suivant échoue', async () => {
    const { rerender } = renderWithStore(<ContextRail {...baseProps()} />)
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Activités (1)' })).toBeInTheDocument())
    recordsApi.getActivities.mockImplementation(delaiDepasse)
    rerender(<Provider store={makeStore()}><ContextRail {...baseProps({ state: leadState({ id: 8 }) })} /></Provider>)
    await waitFor(() => expect(screen.getByText(/Non chargé : nombre d’activités/)).toBeInTheDocument())
    expect(screen.queryByRole('tab', { name: 'Activités (1)' })).not.toBeInTheDocument()
    recordsApi.getActivities.mockImplementation(() => Promise.resolve({ data: [{ id: 1, done: false }, { id: 2, done: true }] }))
  })
})

describe('Rail de droite — un compteur non lu ne pousse pas la note', () => {
  it('l’échec arrive tard : rien de neuf avant la note, le signalement vient après', async () => {
    let rater
    recordsApi.getActivities.mockImplementationOnce(() => new Promise((_, reject) => { rater = reject }))
    renderWithStore(<ContextRail {...baseProps()} />)
    const rail = screen.getByTestId('lw-context-rail')
    const note = rail.querySelector('.chatter-note-input')
    const avantLaNote = () => [...rail.querySelectorAll('*')].filter((el) => !el.contains(note)
      && (note.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING))
    const avant = avantLaNote()

    await waitFor(() => expect(rater).toBeTypeOf('function'))
    rater({ code: 'ECONNABORTED' })

    const signal = await screen.findByText(/Non chargé : nombre d’activités/)
    expect(avantLaNote()).toEqual(avant)
    expect(note.compareDocumentPosition(signal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

const COLLEGUES = [
  { id: 1, username: 'sara.k', nom: 'Sara Kabbaj', poste: 'Commerciale' },
  { id: 2, username: 'omar', nom: 'Omar Élalami', poste: null },
]

function Banc() {
  const [composer, setEtat] = useState({ note: '', file: null })
  return (
    <NoteComposer
      leadId={7}
      composer={composer}
      setComposer={(patch) => setEtat((c) => ({ ...c, ...patch }))}
      resetComposer={() => setEtat({ note: '', file: null })}
    />
  )
}

const champ = () => screen.getByPlaceholderText(/Écrire une note/)

/* NT-03 — taper « @ » dans une note de lead propose les collègues qui peuvent ouvrir ce lead. */
describe('NT-03 — citer un collègue dans une note', () => {
  const { getAssignableUsers } = crmApi
  let apiPost
  beforeEach(() => {
    getAssignableUsers.mockResolvedValue({ data: COLLEGUES })
    apiPost = vi.spyOn(api, 'post').mockResolvedValue({ data: { id: 1 } })
  })
  afterEach(() => { apiPost.mockRestore() })

  it('« @ » propose les collègues, le choix au clavier complète la note, qui part telle quelle', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.type(champ(), 'À voir avec @el')
    expect(await screen.findByRole('option', { name: /Omar Élalami/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Sara/ })).toBeNull()
    expect(getAssignableUsers).toHaveBeenCalledWith({ permission: 'crm_voir', lead: 7 })
    await user.keyboard('{Enter}')
    expect(champ()).toHaveValue('À voir avec @omar ')
    expect(screen.queryByRole('listbox')).toBeNull()
    await user.keyboard('merci{Control>}{Enter}{/Control}')
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith(
      '/crm/leads/7/noter/', { body: 'À voir avec @omar merci' }))
  })

  it('un clic choisit ; la flèche change la ligne ; Échap ferme', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.type(champ(), '@')
    await user.click(await screen.findByRole('option', { name: /Sara Kabbaj/ }))
    expect(champ()).toHaveValue('@sara.k ')
    await user.type(champ(), '@{ArrowDown}{Enter}')
    expect(champ()).toHaveValue('@sara.k @omar ')
    await user.type(champ(), '@')
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('une adresse de courriel n’ouvre rien et ne lit rien', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.type(champ(), 'client@exemple.ma')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(getAssignableUsers).not.toHaveBeenCalled()
  })

  it('une panne se dit', async () => {
    getAssignableUsers.mockRejectedValue(new Error('panne'))
    const user = userEvent.setup()
    render(<Banc />)
    await user.type(champ(), '@')
    expect(await screen.findByText(/n’ont pas pu être chargés/)).toBeInTheDocument()
  })
})
