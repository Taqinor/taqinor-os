// Nouveau fichier car : CorpsFiche (le fil et les groupes) est monté seul, avec ses API et l'onglet Visite simulés
// pour tout le fichier.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import * as axeMatchers from 'vitest-axe/matchers'
import { useReducer, useState } from 'react'
import { initState, reducer } from './draftCore'
import BarrePouce from './BarrePouce'
import CorpsFiche from './CorpsFiche'
import NoteComposer from './NoteComposer'
import api from '../../../api/axios'
import crmApi from '../../../api/crmApi'
import { ouvrirGroupe } from '../../../test/ouvrirGroupe'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { BrowserRouter, useLocation, useSearchParams } from 'react-router-dom'
import gedApi from '../../../api/gedApi'
import recordsApi from '../../../api/recordsApi'
import ventesApi from '../../../api/ventesApi'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

expect.extend(axeMatchers)

// VoletPieces (groupe Pièces) lit le rôle via useIsAdmin/useSelector —
// un Provider minimal suffit (même motif que LeadForm.test.jsx).
function makeStore() {
  return configureStore({
    reducer: { auth: (state = { role: 'admin', user: { id: 1 } }) => state },
  })
}
function renderWithStore(ui) {
  return render(<Provider store={makeStore()}>{ui}</Provider>)
}

/* LW19 porté (L5F-227) — `CorpsFiche` : le fil du client, puis « Le reste de la fiche ».
   Les anciens groupes Devis · Visite · Activités · Pièces sont des groupes de la table ;
   les hooks e2e (.act-form/.act-list/a.att-name) restent dans leurs groupes. On mock
   uniquement ce que les panneaux réels lisent au réseau. */
const ligne = (cle) => document.querySelector(`button[data-groupe="${cle}"]`)
const ouverte = (cle) => expect(ligne(cle)).toHaveAttribute('aria-expanded', 'true')
const fermee = (cle) => expect(ligne(cle)).toHaveAttribute('aria-expanded', 'false')
const sections = {
  setField: vi.fn(), errors: {}, custom: {}, refData: { users: [], tags: [], canaux: {}, motifs: [] },
}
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
    getRelanceEtapesLead: vi.fn(() => Promise.resolve({ data: { count: 0, results: [] } })),
    getLeadPhotoToit: vi.fn(() => Promise.resolve({ data: {} })),
    getLeadPointsContact: vi.fn(() => Promise.resolve({ data: { count: 0, timeline: [] } })),
    // CRX37 — jalons devis fusionnés dans la timeline (enrichissement passif).
    getLeadJalonsDevis: vi.fn(() => Promise.resolve({ data: { results: [] } })),
    // NTCRM19 — badge de consultation salle de vente, monté par DevisTab au
    // clic sur l'groupe Devis : no-op (aucune salle) pour ces tests.
    getLeadSalleVenteAnalytics: vi.fn(() => Promise.resolve({ data: null })),
  },
}))

// T2-02 — l'groupe Visite peut s'ouvrir par lien : son contenu n'est pas l'objet ici.
// La doublure affiche ce que la fiche lui passe et offre « constat noté ».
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
  sections,
  onAction: vi.fn(),
  ...overrides,
})

describe('LW19 — CorpsFiche : fil et groupes', () => {
  it('le fil est là d’emblée ; les anciens groupes sont des groupes, tous fermés', () => {
    renderWithStore(<CorpsFiche {...baseProps()} />)
    expect(document.querySelector('.lw-context-timeline')).toBeVisible()
    ;['devis', 'visite', 'origine', 'documents'].forEach(fermee)
  })

  it('le nombre de devis vient de state.server.devis.length (« Aucun » quand 0)', () => {
    const { unmount } = renderWithStore(<CorpsFiche {...baseProps()} />)
    expect(ligne('devis')).toHaveTextContent('1 devis')
    unmount()
    renderWithStore(<CorpsFiche {...baseProps({ state: leadState({ devis: [] }) })} />)
    expect(ligne('devis')).toHaveTextContent('Aucun')
  })

  it('les nombres d’activités et de pièces arrivent après chargement (recordsApi)', async () => {
    renderWithStore(<CorpsFiche {...baseProps()} />)
    await ouvrirGroupe('origine')
    expect(await screen.findByText('Activités (1)')).toBeInTheDocument()
    expect(ligne('documents')).toHaveTextContent('1')
  })

  it('un groupe s’ouvre et se ferme au clavier', async () => {
    const user = userEvent.setup()
    renderWithStore(<CorpsFiche {...baseProps()} />)
    ligne('devis').focus()
    await user.keyboard('{Enter}')
    ouverte('devis')
    await user.keyboard('{Enter}')
    fermee('devis')
  })

  it('T2-02 — un lien de notification `?onglet=visite` ouvre le groupe Visite', async () => {
    window.history.pushState({}, '', '/crm/leads?lead=7&onglet=visite')
    try {
      renderWithStore(<CorpsFiche {...baseProps()} />)
      await waitFor(() => ouverte('visite'))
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
          {params.has('lead') && <CorpsFiche {...baseProps()} />}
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
      await waitFor(() => ouverte('visite'))
      await waitFor(() => expect(screen.getByTestId('adresse').textContent).toBe('?lead=7'))
      await user.click(screen.getByRole('button', { name: 'Fermer' }))
      expect(screen.getByTestId('adresse').textContent).toBe('')
      expect(window.location.search).toBe('')
    } finally {
      window.history.pushState({}, '', '/')
    }
  })

  it('groupe Activités : .act-list et .act-form (hooks e2e) restent atteignables', async () => {
    const user = userEvent.setup()
    renderWithStore(<CorpsFiche {...baseProps()} />)
    await ouvrirGroupe('origine')
    await waitFor(() => expect(document.querySelector('.act-list')).toBeInTheDocument())
    await user.click(screen.getByText('＋ Planifier une activité'))
    expect(document.querySelector('.act-form')).toBeInTheDocument()
  })

  it('DT-38 — au téléphone, « Pièces » de la barre du bas ouvre le volet et l’amène à l’écran', async () => {
    const amener = vi.fn()
    Element.prototype.scrollIntoView = amener
    renderWithStore(<><CorpsFiche {...baseProps()} /><BarrePouce leadId={7} callPhone="0661223344" waPhone="0661223344" /></>)
    fermee('documents')
    await userEvent.click(screen.getByRole('button', { name: 'Pièces' }))
    ouverte('documents')
    expect(await screen.findByText('photo.jpg')).toBeInTheDocument()
    await waitFor(() => expect(amener).toHaveBeenCalled())
  })

  it('groupe Pièces : a.att-name (hook e2e) reste présent', async () => {
    renderWithStore(<CorpsFiche {...baseProps()} />)
    await ouvrirGroupe('documents')
    await waitFor(() => expect(document.querySelector('a.att-name')).toBeInTheDocument())
  })

  it('« Appliquer un plan » dans l\'groupe Activités appelle onAction(\'plan\')', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    renderWithStore(<CorpsFiche {...baseProps({ onAction })} />)
    await ouvrirGroupe('origine')
    await user.click(screen.getByText('Appliquer un plan'))
    expect(onAction).toHaveBeenCalledWith('plan')
  })

  // LW44 — `ui/Checkbox` est un bouton Radix (role="checkbox"), jamais un
  // `<input type="checkbox">` : l'ancien sélecteur `input[type="checkbox"]`
  // ne matchait RIEN, le focus WhatsApp était un no-op silencieux.
  it('lw:open-whatsapp-composer ouvre l’groupe Devis et focus le PREMIER Checkbox réel', async () => {
    renderWithStore(<CorpsFiche {...baseProps()} />)
    window.dispatchEvent(new CustomEvent('lw:open-whatsapp-composer'))
    await waitFor(() => ouverte('devis'))
    await waitFor(() => {
      expect(screen.getByRole('checkbox', { name: /Sélectionner DEV-2026-001 pour WhatsApp/ })).toHaveFocus()
    })
  })

  it('A3-02 — « lw:open-onglet » ouvre l’groupe demandé, et ignore un nom inconnu', async () => {
    renderWithStore(<CorpsFiche {...baseProps()} />)
    window.dispatchEvent(new CustomEvent('lw:open-onglet', { detail: { onglet: 'visite' } }))
    await waitFor(() => ouverte('visite'))
    window.dispatchEvent(new CustomEvent('lw:open-onglet', { detail: { onglet: 'nimporte' } }))
    ouverte('visite')
  })
})

// LW43 — garde d'identité sur les compteurs d'groupes (Activités/Pièces) :
// une réponse LENTE pour le lead A ne doit plus jamais peindre le compteur
// affiché sur le lead B après une navigation rapide (course reproduite en
// gardant la promesse de A EN VOL pendant le rerender vers B).
describe('LW43 — CorpsFiche : garde d’identité sur les compteurs Activités/Pièces', () => {
  it('réponse Activités du lead A résolue APRÈS navigation vers B → jamais peinte sur B', async () => {
    let resolveA
    recordsApi.getActivities.mockImplementationOnce(() => new Promise((res) => { resolveA = res }))
    const wrap = (state) => (
      <Provider store={makeStore()}>
        <CorpsFiche {...baseProps({ state })} />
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
    await ouvrirGroupe('origine')
    await waitFor(() => expect(screen.getByText('Activités (1)')).toBeInTheDocument())
    expect(screen.queryByText('Activités (3)')).toBeNull()
  })
})

/* LW35 — passe a11y axe-core sur le rail contexte monté (groupes ui/Tabs déjà
   conformes ARIA/clavier — on vérifie qu'aucune régression de balisage ne
   s'est glissée autour : badges, boutons, panneaux). Onglet par défaut
   (Historique) ET groupe Devis (cartes/DropdownMenu) couverts. */
describe('LW35 — CorpsFiche : axe-core, aucune violation critique', () => {
  it('fil seul (à l’ouverture) n\'a aucune violation axe', async () => {
    const { container } = renderWithStore(<CorpsFiche {...baseProps()} />)
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })

  it('groupe Devis (cartes, badges, menu) n\'a aucune violation axe', async () => {
    const { container } = renderWithStore(<CorpsFiche {...baseProps()} />)
    await ouvrirGroupe('devis')
    await screen.findAllByText('DEV-2026-001')
    const results = await axe(container)
    expect(results).toHaveNoViolations()
  })
})

describe('Corps de la fiche — ce qu’il transmet et ce qu’il écoute', () => {
  it('l’groupe Visite reçoit le lead, le drapeau d’essai et la date prévue ; un constat rafraîchit la fiche', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    const state = leadState({ exemple: true, visite_prevue_le: '2026-04-02' })
    renderWithStore(<CorpsFiche {...baseProps({ state, onAction })} />)
    await ouvrirGroupe('visite')
    expect(screen.getByTestId('visite-tab')).toHaveTextContent('lead 7 · exemple true · prévue 2026-04-02')
    await user.click(screen.getByRole('button', { name: 'constat noté' }))
    expect(onAction.mock.calls).toEqual([['refresh']])
  })

  it('« lw:open-note-composer » met le curseur dans la note', async () => {
    renderWithStore(<CorpsFiche {...baseProps({ state: { ...leadState(), composer: { noteBody: '', fichiers: [] } } })} />)
    await ouvrirGroupe('origine')
    window.dispatchEvent(new CustomEvent('lw:open-note-composer'))
    await waitFor(() => expect(document.activeElement).toHaveClass('chatter-note-input'))
    ouverte('origine')
  })
})

// La conception arrive du réseau APRÈS la zone de note : sa carte ne doit rien
// pousser. jsdom ne mesure pas de hauteur ; on lit l'ordre dans la page.
describe('Corps de la fiche — la note garde sa place quand la conception arrive', () => {
  const avant = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  // Tout ce qui précède la note dans le rail, ancêtres exclus.
  const auDessus = (note) => [...screen.getByTestId('lw-context-rail').querySelectorAll('*')]
    .filter((el) => !el.contains(note) && avant(el, note))

  it('la carte Conception est sous la note et le journal, et rien ne s’insère au-dessus', async () => {
    let servir
    const lecture = vi.spyOn(ventesApi, 'getConceptionLead')
      .mockImplementation(() => new Promise((res) => { servir = res }))
    try {
      renderWithStore(<CorpsFiche {...baseProps()} />)
      await ouvrirGroupe('devis')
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

describe('CorpsFiche — compteurs non lus', () => {
  const delaiDepasse = () => Promise.reject({ code: 'ECONNABORTED' })

  it('lecture ratée : les deux nombres sont nommés « Non chargé », « Réessayer » les relit', async () => {
    recordsApi.getActivities.mockImplementationOnce(delaiDepasse)
    gedApi.getPieces.mockImplementationOnce(delaiDepasse)
    renderWithStore(<CorpsFiche {...baseProps()} />)
    await ouvrirGroupe('origine')
    await waitFor(() => expect(screen.getByText(/Non chargé : nombre d’activités, nombre de pièces/)).toBeInTheDocument())
    expect(screen.getByText('Activités')).toBeInTheDocument()
    // L5F-228 — un nombre non lu ne se dit pas « 0 ».
    expect(ligne('documents')).toHaveTextContent('Non chargé')
    expect(ligne('documents')).not.toHaveTextContent('0')
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByText('Activités (1)')).toBeInTheDocument())
    expect(ligne('documents')).toHaveTextContent('1')
    expect(screen.queryByText(/Non chargé/)).not.toBeInTheDocument()
  })

  it('le nombre du lead précédent ne reste pas quand la lecture du suivant échoue', async () => {
    const { rerender } = renderWithStore(<CorpsFiche {...baseProps()} />)
    await ouvrirGroupe('origine')
    await waitFor(() => expect(screen.getByText('Activités (1)')).toBeInTheDocument())
    recordsApi.getActivities.mockImplementation(delaiDepasse)
    rerender(<Provider store={makeStore()}><CorpsFiche {...baseProps({ state: leadState({ id: 8 }) })} /></Provider>)
    await ouvrirGroupe('origine')
    await waitFor(() => expect(screen.getByText(/Non chargé : nombre d’activités/)).toBeInTheDocument())
    expect(screen.queryByText('Activités (1)')).not.toBeInTheDocument()
    recordsApi.getActivities.mockImplementation(() => Promise.resolve({ data: [{ id: 1, done: false }, { id: 2, done: true }] }))
  })
})

describe('Corps de la fiche — un compteur non lu ne pousse pas la note', () => {
  it('l’échec arrive tard : rien de neuf avant la note, le signalement vient après', async () => {
    let rater
    recordsApi.getActivities.mockImplementationOnce(() => new Promise((_, reject) => { rater = reject }))
    renderWithStore(<CorpsFiche {...baseProps()} />)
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

// Le rail câblé sur le VRAI réducteur, comme dans la fiche (`draft.dispatch`) : ce qui est en cours sur un lead
// (note, sélection WhatsApp) ne passe jamais au suivant.
describe('Corps de la fiche — changer de lead vide la saisie en cours', () => {
  function FicheAvecMoteur() {
    const [state, dispatch] = useReducer(reducer, leadState())
    const suivant = () => dispatch({
      type: 'LOAD_LEAD', payload: { lead: { ...leadState().server, id: 8 }, mode: 'edit' },
    })
    return (
      <>
        <button type="button" onClick={suivant}>lead suivant</button>
        <CorpsFiche {...baseProps({ state, dispatch })} />
      </>
    )
  }
  const note = () => document.querySelector('.chatter-note-input')

  it('la note en cours se garde d’un groupe à l’autre et se vide au changement de lead', async () => {
    const user = userEvent.setup()
    renderWithStore(<FicheAvecMoteur />)
    await user.type(note(), 'à rappeler lundi')
    expect(note()).toHaveValue('à rappeler lundi')
    await ouvrirGroupe('devis')
    fireEvent.click(ligne('devis'))
    expect(note()).toHaveValue('à rappeler lundi')
    await user.click(screen.getByRole('button', { name: 'lead suivant' }))
    expect(note()).toHaveValue('')
  })

  it('la sélection WhatsApp se vide au changement de lead', async () => {
    const user = userEvent.setup()
    renderWithStore(<FicheAvecMoteur />)
    await ouvrirGroupe('devis')
    const coche = () => screen.getByRole('checkbox', { name: /Sélectionner DEV-2026-001 pour WhatsApp/ })
    await user.click(coche())
    expect(coche()).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'lead suivant' }))
    await ouvrirGroupe('devis')
    expect(coche()).not.toBeChecked()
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
