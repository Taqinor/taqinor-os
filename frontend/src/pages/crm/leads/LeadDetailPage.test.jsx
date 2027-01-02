// AERR120 — jumeau d'ACVI68 sur la fiche lead PLEINE PAGE (`/crm/leads/<id>`) :
// un refus d'acceptation rouvre « Signé » pré-rempli, l'erreur sous son champ,
// sans quitter la page. Nouveau fichier car : aucun module de test pour
// LeadDetailPage.
//
// Run : npx vitest run src/pages/crm/leads/LeadDetailPage.test.jsx
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, act, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom'
import { mockMatchMedia } from '../../../test/matchMedia'
import { memoriserFileLeads } from '../../../features/crm/fileLeads'
import { amorcerFicheAdressee, prendreLectureAmorcee, prendreEtapesAmorcees, oublierLectureAmorcee, FRAICHEUR_MS } from '../../../features/crm/lectureAmorcee'

const etat = vi.hoisted(() => ({
  props: null,
  devis: {
    id: 77, reference: 'DEV-SIGNE-77', statut: 'envoye', total_ttc: 90000, nb_options: 2,
    date_creation: '2026-09-01', mode_installation: 'industriel',
  },
}))

vi.mock('../../../api/crmApi', async (importOriginal) =>
  (await import('../../../test/etendreApi')).etendreApi(importOriginal, {
    getLead: vi.fn(() => Promise.resolve({ data: { id: 12, nom: 'Alami', prenom: 'Karim' } })),
    getRelanceEtapesLead: vi.fn(() => Promise.resolve({ data: { results: [] } })),
  }))
vi.mock('../../../api/ventesApi', async (importOriginal) =>
  (await import('../../../test/etendreApi')).etendreApi(importOriginal, {
    getDevis: vi.fn(() => Promise.resolve({ data: { results: [etat.devis] } })),
  }))
// La fiche elle-même est hors sujet : seul compte ce que la PAGE fait du
// refus que la fiche lui remonte (`onSigneRefuse`).
vi.mock('../../../features/crm/workspace/LeadWorkspace', () => ({
  default: (props) => { etat.props = props; return (
    <div data-testid="lead-workspace">
      <div data-nav-id="pro"><button type="button" data-field-anchor="lf-jours-ouverture">Jours d'ouverture</button></div>
    </div>
  ) },
}))
vi.mock('../../../features/uxviews/FavoriButton', () => ({ default: () => null }))

import LeadDetailPage from './LeadDetailPage'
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

describe('LeadDetailPage — L5F-268 fiche ouverte depuis le suivi', () => {
  const monter = (adresse) => render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes><Route path="/crm/leads/:id" element={<LeadDetailPage />} /><Route path="*" element={null} /></Routes>
      <Chemin />
    </MemoryRouter>,
  )
  it.each([
    ['/crm/leads/12?lead=12&file=suivi&etape=7', '/crm/relances'],
    ['/crm/leads/12', '/crm/leads'],
  ])('fermer %s ramène à %s', async (adresse, retour) => {
    crmApi.getLead.mockResolvedValueOnce({ data: { id: 12, nom: 'Test' } })
    monter(adresse)
    await screen.findByTestId('lead-workspace')
    act(() => { etat.props.onClose() })
    expect(screen.getByTestId('chemin')).toHaveTextContent(retour)
  })
  it('lead introuvable (autre société) depuis le suivi : « Retour au suivi »', async () => {
    crmApi.getLead.mockRejectedValueOnce({ response: { status: 404 } })
    monter('/crm/leads/12?lead=12&file=suivi&etape=7')
    expect(await screen.findByText('Lead introuvable')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retour au suivi' }))
    expect(screen.getByTestId('chemin')).toHaveTextContent('/crm/relances')
  })
})

describe('LeadDetailPage — L5F-218 flèches en pleine page, L5F-245 squelette', () => {
  const monter = (adresse = '/crm/leads/12') => render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes><Route path="/crm/leads/:id" element={<LeadDetailPage />} /></Routes>
      <Chemin />
    </MemoryRouter>,
  )
  const servir = () => crmApi.getLead.mockImplementationOnce((id) => Promise.resolve({ data: { id: Number(id), nom: 'Test' } }))
  it('la file de la liste donne les flèches, dans son ordre ; « suivant » change de page', async () => {
    memoriserFileLeads([{ id: 7 }, { id: 12 }, { id: 30 }], false)
    servir()
    monter()
    await screen.findByTestId('lead-workspace')
    expect(etat.props.leadsQueue).toEqual([{ id: 7 }, { id: 12 }, { id: 30 }])
    expect(etat.props.leadsQueueComplete).toBe(false)
    act(() => { etat.props.onNavigateLead({ id: 30 }) })
    await waitFor(() => expect(screen.getByTestId('chemin')).toHaveTextContent('/crm/leads/30'))
  })
  it.each([
    ['fiche absente de la file (ouverte par un lien)', '/crm/leads/12', () => memoriserFileLeads([{ id: 7 }], true)],
    ['aucune file gardée', '/crm/leads/12', () => sessionStorage.clear()],
    ['fiche ouverte depuis le suivi', '/crm/leads/12?lead=12&file=suivi&etape=7', () => memoriserFileLeads([{ id: 12 }, { id: 30 }], true)],
  ])('%s : pas de flèches', async (_cas, adresse, preparer) => {
    preparer()
    servir()
    monter(adresse)
    await screen.findByTestId('lead-workspace')
    expect([etat.props.leadsQueue, etat.props.onNavigateLead]).toEqual([null, null])
  })
  it('pendant la lecture : le squelette de la route, pas une ligne de texte', async () => {
    crmApi.getLead.mockImplementationOnce(() => new Promise(() => {}))
    monter()
    expect(screen.getByRole('status', { name: 'Chargement de la page' })).toBeInTheDocument()
    expect(screen.queryByText(/Chargement du lead/)).toBeNull()
  })
})

describe('LeadDetailPage — lecture partie au démarrage de l’appli (vitesse d’ouverture)', () => {
  const monter = () => render(
    <MemoryRouter initialEntries={['/crm/leads/12']}>
      <Routes><Route path="/crm/leads/:id" element={<LeadDetailPage />} /></Routes>
    </MemoryRouter>,
  )
  beforeEach(() => { oublierLectureAmorcee(); crmApi.getLead.mockClear() })
  afterEach(() => oublierLectureAmorcee())

  it('adresse d’une fiche : UNE lecture, partie avant la page, et la page la prend sans relire', async () => {
    crmApi.getLead.mockImplementationOnce(() => Promise.resolve({ data: { id: 12, nom: 'Amorcée' } }))
    amorcerFicheAdressee('/crm/leads/12')
    expect(crmApi.getLead.mock.calls).toEqual([['12', { silencieuxExpiration: true, suppressErrorToast: true }]])
    monter()
    await screen.findByTestId('lead-workspace')
    expect(etat.props.lead).toMatchObject({ id: 12, nom: 'Amorcée' })
    expect(crmApi.getLead).toHaveBeenCalledTimes(1)
  })

  it('lecture amorcée en échec : la page lit elle-même', async () => {
    crmApi.getLead.mockImplementationOnce(() => Promise.reject({ response: { status: 401 } }))
    amorcerFicheAdressee('/crm/leads/12')
    monter()
    await screen.findByTestId('lead-workspace')
    expect(crmApi.getLead).toHaveBeenCalledTimes(2)
    expect(crmApi.getLead.mock.calls[1]).toEqual(['12'])
  })

  it.each([
    ['une autre adresse', '/crm/leads', '12'],
    ['la fiche d’un autre lead', '/crm/leads/30', '12'],
  ])('%s : rien n’est pris, la page lit comme avant', (_cas, adresse, id) => {
    amorcerFicheAdressee(adresse)
    expect(prendreLectureAmorcee(id)).toBeNull()
  })

  it('les étapes du suivi partent aussi au démarrage et servent la première demande de la fiche, une fois', async () => {
    crmApi.getRelanceEtapesLead.mockClear()
    crmApi.getRelanceEtapesLead.mockImplementation(() => Promise.resolve({ data: { results: [{ id: 7 }] } }))
    amorcerFicheAdressee('/crm/leads/12')
    expect(crmApi.getRelanceEtapesLead.mock.calls).toEqual([['12']])
    const { lecturesApi } = await import('../../../features/crm/workspace/lecturesFiche')
    expect((await lecturesApi.etapes(12)).data.results).toEqual([{ id: 7 }])
    expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(1)
    await lecturesApi.etapes(12)
    expect(crmApi.getRelanceEtapesLead).toHaveBeenCalledTimes(2)
    expect(prendreEtapesAmorcees(30)).toBeNull()
  })

  it('la lecture amorcée ne sert qu’une fois, et pas si elle est trop ancienne', () => {
    amorcerFicheAdressee('/crm/leads/12')
    expect(prendreLectureAmorcee(12)).not.toBeNull()
    expect(prendreLectureAmorcee(12)).toBeNull()
    oublierLectureAmorcee()
    const maintenant = vi.spyOn(Date, 'now').mockReturnValue(1000)
    amorcerFicheAdressee('/crm/leads/12')
    maintenant.mockReturnValue(1000 + FRAICHEUR_MS + 1)
    expect(prendreLectureAmorcee(12)).toBeNull()
    maintenant.mockRestore()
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

describe('LeadDetailPage — L5F-142 une seule lecture', () => {
  it('la fiche reçoit ce que la page a lu, sans copie préchargée plus ancienne', async () => {
    const { setPrefetched, getPrefetched } = await import('../../../features/crm/workspace/leadPrefetch')
    setPrefetched(12, { id: 12, nom: 'Ancienne copie' })
    crmApi.getLead.mockClear()
    render(
      <MemoryRouter initialEntries={['/crm/leads/12']}>
        <Routes><Route path="/crm/leads/:id" element={<LeadDetailPage />} /></Routes>
      </MemoryRouter>,
    )
    await screen.findByTestId('lead-workspace')
    expect(crmApi.getLead).toHaveBeenCalledTimes(1)
    expect(etat.props).toMatchObject({ ficheLue: true, lead: { id: 12, nom: 'Alami' } })
    expect(getPrefetched(12)).toBeNull()
  })
})
