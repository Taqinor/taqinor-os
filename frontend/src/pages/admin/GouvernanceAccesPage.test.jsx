import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
// PACT13 : la forme serveur vient du contrat partagé, jamais d'un mock écrit à la main.
import REVUE_ACCES from '../../../../backend/django_core/apps/roles/contract_samples/revue_acces.json'

/* WIR135 — l'écran Gouvernance des accès lance une campagne, atteste/révoque un
   item, liste les règles SoD + violations, et lit le rapport de certification. */

const H = vi.hoisted(() => ({
  campList: vi.fn(() => Promise.resolve({ data: [
    { id: 1, nom: 'Q3 2026', statut: 'ouverte', items: [
      // Forme serveur : accessreview.services.generate_items fige un objet.
      { id: 10, user: 5, user_nom: 'Sami', role_snapshot: { role_id: 3, role_nom: 'Commercial' }, decision: 'en_attente' },
    ] },
  ] })),
  campGet: vi.fn(() => Promise.resolve({ data: { id: 1, nom: 'Q3 2026', statut: 'ouverte', items: [
    { id: 10, user: 5, role_snapshot: { role_id: 3, role_nom: 'Commercial' }, decision: 'revoque' },
  ] } })),
  campCreate: vi.fn(() => Promise.resolve({ data: { id: 2 } })),
  attester: vi.fn(() => Promise.resolve({ data: {} })),
  sodList: vi.fn(() => Promise.resolve({ data: [] })),
  sodViolations: vi.fn(() => Promise.resolve({ data: [{ user_id: 5, username: 'sami', permission_a: 'ventes_creer', permission_b: 'ventes_valider' }] })),
  sodCreate: vi.fn(() => Promise.resolve({ data: {} })),
  revueAcces: vi.fn(),
  constats: vi.fn(), marquerRevus: vi.fn(),
}))
vi.mock('../../api/accessReviewApi', () => ({
  default: {
    campaigns: { list: H.campList, get: H.campGet, create: H.campCreate, remove: vi.fn(), attester: H.attester },
    sodRules: { list: H.sodList, create: H.sodCreate, remove: vi.fn(), violations: H.sodViolations, seedStandard: vi.fn() },
    revueAcces: H.revueAcces, revueAccesCsv: vi.fn(),
    constats: { lire: H.constats, marquerRevus: H.marquerRevus },
  },
}))

import GouvernanceAccesPage from './GouvernanceAccesPage'

const renderPage = () => render(<MemoryRouter><ThemeProvider><ConfirmProvider><GouvernanceAccesPage /></ConfirmProvider></ThemeProvider></MemoryRouter>)

const ouvrirRevues = () => userEvent.setup().click(screen.getByRole('tab', { name: /Revues/ }))

beforeEach(() => {
  Object.values(H).forEach((f) => f.mockClear())
  H.constats.mockResolvedValue({ data: { revu_le: null, revu_par: null } })
  H.revueAcces.mockImplementation(() => Promise.resolve({ data: { ...REVUE_ACCES.exemple } }))
})
afterEach(() => cleanup())

describe('WIR135 GouvernanceAccesPage', () => {
  it('monte l’écran et liste les campagnes', async () => {
    renderPage()
    await ouvrirRevues()
    expect(screen.getByText('Gouvernance des accès')).toBeInTheDocument()
    await waitFor(() => expect(H.campList).toHaveBeenCalled())
    expect(await screen.findByText('Q3 2026')).toBeInTheDocument()
  })

  it('révoquer un item demande confirmation ; « Annuler » ne retire rien', async () => {
    renderPage()
    await ouvrirRevues()
    fireEvent.click(await screen.findByText('Q3 2026'))
    // Le rôle figé s'affiche par son libellé (jamais l'objet brut : React #31).
    expect(await screen.findByText('Commercial')).toBeInTheDocument()
    // APUB4 — confirmation maison nommant le compte ; « Annuler » n'appelle rien.
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer' }))
    expect(await screen.findByText(/Sami \(Compte #5\) perd le rôle « Commercial »/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByText(/perd le rôle/)).toBeNull())
    expect(H.attester).not.toHaveBeenCalled()
  })

  it('APUB4 — « Révoquer l’accès » confirmé retire le rôle via le serveur', async () => {
    // Rendu neuf : rouvrir la même AlertDialog Radix juste après « Annuler »
    // n'est pas fiable sous jsdom (2 échecs sur 3 en local, rouge en CI).
    renderPage()
    await ouvrirRevues()
    fireEvent.click(await screen.findByText('Q3 2026'))
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Retirer le rôle' }))
    await waitFor(() => expect(H.attester).toHaveBeenCalledWith(1,
      expect.objectContaining({ item: 10, decision: 'revoque' })))
  })

  it('lit TOUTES les pages des campagnes et des règles SoD (51 objets ⇒ 51 lignes)', async () => {
    const campagnes = Array.from({ length: 51 }, (_, i) => ({
      id: i + 1, nom: `Camp ${i + 1}`, statut: 'ouverte', items: [],
    }))
    const regles = Array.from({ length: 51 }, (_, i) => ({
      id: i + 1, permission_a: `a${i}`, permission_b: `b${i}`, severite: 'info',
    }))
    const paginer = (tout) => ({ page = 1 } = {}) => Promise.resolve({ data: {
      count: 51,
      next: page === 1 ? 'http://x/?page=2' : null,
      results: page === 1 ? tout.slice(0, 50) : tout.slice(50),
    } })
    H.campList.mockImplementation(paginer(campagnes))
    H.sodList.mockImplementation(paginer(regles))
    const user = userEvent.setup()
    renderPage()
    await ouvrirRevues()
    expect(await screen.findByText('Camp 51')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Cumuls de droits/ }))
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Supprimer la règle' })).toHaveLength(51))
    H.campList.mockImplementation(() => Promise.resolve({ data: [] }))
    H.sodList.mockImplementation(() => Promise.resolve({ data: [] }))
  })

  it('affiche les violations SoD', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('tab', { name: /Cumuls de droits/ }))
    await waitFor(() => expect(H.sodViolations).toHaveBeenCalled())
    expect(await screen.findByText(/^sami :/)).toBeInTheDocument()
  })

  it('TR-74 : les constats mènent à la fiche, sans les comptes désactivés ; « J’ai tout revu » se note', async () => {
    const [sami] = REVUE_ACCES.exemple.utilisateurs
    H.revueAcces.mockResolvedValue({ data: { ...REVUE_ACCES.exemple, utilisateurs: [
      { ...sami, permissions: ['roles_gerer'] },
      { ...sami, id: 6, nom_complet: 'Nour Alaoui', last_login: null, dormant: true, deux_fa: true },
      { ...sami, id: 7, nom_complet: 'Partie Ailleurs', is_active: false },
    ] } })
    H.marquerRevus.mockResolvedValue({ data: { revu_le: '2027-01-02T09:00:00Z', revu_par: 'Dina Saidi' } })
    renderPage()
    expect(await screen.findByText('Jamais venus : 1')).toBeInTheDocument()
    expect(screen.getByText('Administrateurs : 1')).toBeInTheDocument()
    expect(screen.getByText('Sans double vérification : 1')).toBeInTheDocument()
    expect(screen.getByText('Absents depuis longtemps : 0')).toBeInTheDocument()
    expect(screen.queryByText('Partie Ailleurs')).toBeNull()
    expect(screen.getByRole('link', { name: /Nour Alaoui/ })).toHaveAttribute('href', '/admin/users?compte=6')
    expect(screen.getByText('Jamais revu.')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: 'J\'ai tout revu' }))
    expect(await screen.findByText(/^Revu le .*, par Dina Saidi\.$/)).toBeInTheDocument()
  })

  it('AERR62 — lecture SoD rejetée : jamais « Aucune violation »', async () => {
    H.sodList.mockImplementationOnce(() => Promise.reject(new Error('panne')))
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('tab', { name: /Cumuls de droits/ }))
    expect(await screen.findByText(/illisible/)).toBeInTheDocument()
    expect(screen.queryByText('Personne ne cumule ces droits.')).toBeNull()
    expect(screen.queryByText('Aucune règle')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText(/^sami :/)).toBeInTheDocument()
  })

  it('AERR141 — campagnes illisibles : avis + Réessayer, jamais Aucune revue', async () => {
    H.campList.mockImplementationOnce(() => Promise.reject(new Error('panne')))
    renderPage()
    await ouvrirRevues()
    expect(await screen.findByText(/illisible/)).toBeInTheDocument()
    expect(screen.queryByText('Aucune revue')).toBeNull()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByTestId('campaigns')).toBeInTheDocument()
  })

  it('AERR62 — constats illisibles : avis d’échec, jamais « Rien à signaler »', async () => {
    H.revueAcces.mockImplementationOnce(() => Promise.reject(new Error('panne')))
    const user = userEvent.setup()
    renderPage()
    expect(await screen.findByText(/pas pu être lus/)).toBeInTheDocument()
    expect(screen.queryByText(/Rien à signaler/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('link', { name: /Sami Test/ })).toBeInTheDocument()
  })
})
