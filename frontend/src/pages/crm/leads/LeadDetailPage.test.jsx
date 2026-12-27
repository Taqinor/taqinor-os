// AERR120 — jumeau d'ACVI68 sur la fiche lead PLEINE PAGE (`/crm/leads/<id>`) :
// un refus d'acceptation rouvre « Signé » pré-rempli, l'erreur sous son champ,
// sans quitter la page. Nouveau fichier car : aucun module de test pour
// LeadDetailPage.
//
// Run : npx vitest run src/pages/crm/leads/LeadDetailPage.test.jsx
import { StrictMode } from 'react'
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'
import { render, screen, act, waitFor, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
// En premier : neutralise les enfants de la vraie fiche qui liraient le réseau au montage.
import '../../../test/leadWorkspaceMocks'
import { makeStore } from '../../../test/leadWorkspaceHarness'
import { MemoryRouter, Routes, Route, useLocation, Link } from 'react-router-dom'
import { mockMatchMedia } from '../../../test/matchMedia'

const etat = vi.hoisted(() => ({
  props: null,
  reelle: false,  // la vraie fiche (L5F-142), sinon la sonde
  devis: {
    id: 77, reference: 'DEV-SIGNE-77', statut: 'envoye', total_ttc: 90000, nb_options: 2,
    date_creation: '2026-09-01', mode_installation: 'industriel',
  },
}))

vi.mock('../../../api/crmApi', async (importOriginal) =>
  (await import('../../../test/etendreApi')).etendreApi(importOriginal, {
    getLead: vi.fn(() => Promise.resolve({ data: { id: 12, nom: 'Alami', prenom: 'Karim' } })),
  }))
vi.mock('../../../api/ventesApi', async (importOriginal) =>
  (await import('../../../test/etendreApi')).etendreApi(importOriginal, {
    getDevis: vi.fn(() => Promise.resolve({ data: { results: [etat.devis] } })),
  }))
// La fiche est remplacée par une sonde (seul compte ce que la PAGE fait du refus
// qu'elle lui remonte, `onSigneRefuse`), sauf quand un cas demande la vraie.
vi.mock('../../../features/crm/workspace/LeadWorkspace', async (importOriginal) => {
  const Reelle = (await importOriginal()).default
  return {
    default: (props) => {
      etat.props = props
      if (etat.reelle) return <Reelle {...props} />
      return (
        <div data-testid="lead-workspace">
          <div data-nav-id="pro"><button type="button" data-field-anchor="lf-jours-ouverture">Jours d'ouverture</button></div>
        </div>
      )
    },
  }
})
vi.mock('../../../features/crm/workspace/ContextRail', () => ({ default: () => null }))
vi.mock('../../../features/crm/workspace/IdentityRail', () => ({ default: () => null }))
vi.mock('../../../features/uxviews/FavoriButton', () => ({ default: () => null }))

import LeadDetailPage from './LeadDetailPage'
import LeadWorkspace from '../../../features/crm/workspace/LeadWorkspace'
import { resetPrefetchCache, setPrefetched } from '../../../features/crm/workspace/leadPrefetch'
import { oublierEchanges } from '../../../features/crm/workspace/useLeadDraft'
import crmApi from '../../../api/crmApi'

beforeAll(() => { if (typeof window.matchMedia !== 'function') mockMatchMedia(false) })

function Chemin() {
  return <span data-testid="chemin">{useLocation().pathname}</span>
}

describe('LeadDetailPage — AERR120 refus de « Signé »', () => {
  it('refus de Signé : dialogue rouvert pré-rempli, page gardée', async () => {
    render(
      <MemoryRouter initialEntries={['/crm/leads/12']}>
        <Routes>
          <Route path="/crm/leads/:id" element={<><LeadDetailPage /><Chemin /></>} />
          <Route path="/crm/leads" element={<Chemin />} />
        </Routes>
      </MemoryRouter>,
    )
    await screen.findByTestId('lead-workspace')
    // La fiche a fermé son dialogue au clic (fête), puis le serveur refuse.
    act(() => {
      etat.props.onSigneRefuse({ id: 12, nom: 'Alami', prenom: 'Karim' }, {
        saisie: {
          devisId: '77', optionChoice: 'avec_batterie', nom: 'K. Alami', date: '2026-11-02',
          entrepriseSaisie: { raison_sociale: 'Alami SARL', signataire_qualite: 'Gérant', ice: '001122334455667' },
          message: null,
        },
        erreurs: { date: 'Date invalide.' },
      })
    })
    await screen.findByLabelText('Devis accepté')
    expect(screen.getByLabelText(/Nom de la personne/)).toHaveValue('K. Alami')
    expect(screen.getByLabelText("Date d'acceptation")).toHaveValue('2026-11-02')
    expect(screen.getByRole('radio', { name: /Avec batterie/ })).toBeChecked()
    expect(screen.getByLabelText('ICE')).toHaveValue('001122334455667')
    expect(screen.getByText('Date invalide.')).toBeInTheDocument()
    expect(screen.getByTestId('chemin')).toHaveTextContent('/crm/leads/12')
  })
})

describe('LeadDetailPage — AERR112 lecture en panne', () => {
  const monter = () => render(
    <MemoryRouter initialEntries={['/crm/leads/12']}>
      <Routes><Route path="/crm/leads/:id" element={<LeadDetailPage />} /></Routes>
    </MemoryRouter>,
  )

  it('500 : Lecture impossible + Réessayer, jamais « Lead introuvable »', async () => {
    crmApi.getLead.mockRejectedValueOnce({ response: { status: 500 } })
    monter()
    expect(await screen.findByText('Lecture impossible')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
    expect(screen.queryByText('Lead introuvable')).not.toBeInTheDocument()
  })

  it('403 (T4-X8-016) : le droit manquant est dit, sans « Réessayer » ni « Vérifiez votre connexion »', async () => {
    crmApi.getLead.mockRejectedValueOnce({ response: { status: 403, data: { detail: 'Refus.' } } })
    monter()
    expect(await screen.findByText('Accès refusé')).toBeInTheDocument()
    expect(screen.getByText(/Vous n'avez pas le droit d'ouvrir ce lead\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
    expect(screen.queryByText(/Vérifiez votre connexion/)).toBeNull()
  })

  it('404 : Lead introuvable', async () => {
    crmApi.getLead.mockRejectedValueOnce({ response: { status: 404 } })
    monter()
    expect(await screen.findByText('Lead introuvable')).toBeInTheDocument()
  })
})

describe('LeadDetailPage — lot 73 (P87-4) lien « ?champ= »', () => {
  it('la fiche s’ouvre sur le champ nommé par le refus', async () => {
    Element.prototype.scrollIntoView = () => {}
    render(
      <MemoryRouter initialEntries={['/crm/leads/12?champ=jours_ouverture']}>
        <Routes><Route path="/crm/leads/:id" element={<LeadDetailPage />} /></Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByRole('button', { name: "Jours d'ouverture" })).toHaveFocus())
  })
})

describe('LeadDetailPage — la fiche n’est lue qu’une fois', () => {
  const FICHE = { id: 12, nom: 'Alami', prenom: 'Karim', ville: 'Rabat', stage: 'NEW', is_archived: false }
  const ville = () => document.querySelector('#lf-ville')
  const parAdresse = (envelopper = (page) => page) => render(envelopper(
    <Provider store={makeStore()}>
      <MemoryRouter initialEntries={['/crm/leads/12']}>
        <Routes><Route path="/crm/leads/:id" element={<LeadDetailPage />} /></Routes>
      </MemoryRouter>
    </Provider>,
  ))
  // Laisse partir les effets et les promesses qui suivent l'affichage.
  const calme = () => act(() => new Promise((r) => { setTimeout(r, 50) }))
  const lectures = () => crmApi.getLead.mock.calls.filter(([id]) => String(id) === '12').length

  beforeEach(() => {
    etat.reelle = true
    resetPrefetchCache()
    oublierEchanges()
    crmApi.getLead.mockReset()
    crmApi.getLead.mockImplementation(() => Promise.resolve({ data: { ...FICHE } }))
    return () => { etat.reelle = false }
  })

  it('ouverture par adresse : un seul GET de la fiche', async () => {
    parAdresse()
    await waitFor(() => expect(ville()).toHaveValue('Rabat'))
    await calme()
    expect(lectures()).toBe(1)
  })

  it('effets joués deux fois (StrictMode) : le moteur n’ajoute aucune lecture à celles de la page', async () => {
    parAdresse((page) => <StrictMode>{page}</StrictMode>)
    await waitFor(() => expect(ville()).toHaveValue('Rabat'))
    await calme()
    expect(lectures()).toBe(2)
  })

  it('une copie pré-chargée plus ancienne ne remplace pas la fiche que la page vient de lire', async () => {
    setPrefetched(12, { ...FICHE, ville: 'Ancienne' })
    parAdresse()
    await waitFor(() => expect(ville()).not.toBeNull())
    await calme()
    expect(ville()).toHaveValue('Rabat')
  })

  it('fiche quittée pendant un envoi puis rouverte : lue avant l’enregistrement, elle est relue et montre la valeur enregistrée', async () => {
    let base = { ...FICHE }; let enregistrer; let servir
    const envoi = vi.spyOn(crmApi, 'updateLead').mockImplementation((id, corps) => new Promise((ok) => {
      enregistrer = () => { base = { ...base, ...corps }; ok({ data: { ...base } }) }
    }))
    crmApi.getLead.mockImplementation(() => Promise.resolve({ data: { ...base } }))
    const suivre = (nom) => act(async () => { fireEvent.click(screen.getByRole('link', { name: nom })) })
    render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/crm/leads/12']}>
          <Link to="/crm/leads">Vers la liste</Link>
          <Link to="/crm/leads/12">Vers la fiche</Link>
          <Routes>
            <Route path="/crm/leads" element={<p>Liste</p>} />
            <Route path="/crm/leads/:id" element={<LeadDetailPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    )
    await waitFor(() => expect(ville()).toHaveValue('Rabat'))
    fireEvent.change(ville(), { target: { value: 'Fès' } })
    await suivre('Vers la liste')
    await waitFor(() => expect(envoi).toHaveBeenCalledTimes(1))
    // La page relit : le serveur répond « Rabat » (pas encore enregistré), et cette réponse n'arrive qu'après l'enregistrement.
    crmApi.getLead.mockImplementationOnce(() => { const lue = { ...base }; return new Promise((ok) => { servir = () => ok({ data: lue }) }) })
    await suivre('Vers la fiche')
    await act(async () => { enregistrer() })
    const avant = lectures()
    await act(async () => { servir() })
    await waitFor(() => expect(ville()).not.toBeNull())
    await calme()
    expect(ville()).toHaveValue('Fès')
    expect(lectures()).toBe(avant + 1)
    envoi.mockRestore()
  })

  it('depuis la liste : la ligne partielle est toujours complétée par une relecture', async () => {
    render(
      <Provider store={makeStore()}>
        <MemoryRouter>
          <LeadWorkspace lead={{ id: 12, nom: 'Alami', stage: 'NEW' }} onClose={vi.fn()} onSaved={vi.fn()} />
        </MemoryRouter>
      </Provider>,
    )
    await waitFor(() => expect(ville()).toHaveValue('Rabat'))
    await calme()
    expect(lectures()).toBe(1)
  })
})
