import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

/* AUD132 (PAY-10) — « chèque impayé » était INGÉRABLE depuis le produit.
   L'action serveur `POST /ventes/paiements/{id}/rejeter/` (YLEDG5) existait
   sans aucun appelant (grep `rejeter` dans `ventesApi.js` : seulement
   `rejeterEtapeDevis`), et l'écran Encaissements listait montant/date/mode/
   auteur/écriture SANS colonne statut — un paiement rejeté s'y lisait donc
   comme un encaissement valide, compté dans le total. */

vi.mock('../../api/ventesApi', () => ({
  default: {
    getPaiements: vi.fn(() => Promise.resolve({ data: [] })),
    importReleveDryRun: vi.fn(),
    importReleveCommit: vi.fn(),
    rejeterPaiement: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))
// Palier responsable/admin — même garde que le serveur (IsResponsableOrAdmin).
vi.mock('../../hooks/useHasPermission', () => ({
  useHasPermission: () => true,
  useHasRole: () => true,
  useIsAdmin: () => true,
  useIsAdminOrResponsable: () => true,
  // Le geste « Supprimer » du Directeur (passe-outre) n'est pas ce que ce test regarde.
  useEstDirecteur: () => false,
}))
import ventesApi from '../../api/ventesApi'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import PaiementsPage from './PaiementsPage'

const VALIDE = {
  id: 11, facture: 7, facture_reference: 'FAC-2026-0007',
  client: 3, client_nom: 'ACME SARL', montant: '3000.00',
  date_paiement: '2026-08-01', mode: 'virement', mode_display: 'Virement',
  statut: 'encaisse', statut_display: 'Encaissé', created_by_username: 'meryem',
}
const REJETE = {
  id: 12, facture: 8, facture_reference: 'FAC-2026-0008',
  client: 3, client_nom: 'ACME SARL', montant: '30000.00',
  date_paiement: '2026-08-02', mode: 'cheque', mode_display: 'Chèque',
  statut: 'rejete', statut_display: 'Rejeté',
  motif_rejet: 'Chèque sans provision', created_by_username: 'meryem',
}

beforeEach(() => {
  ventesApi.getPaiements.mockResolvedValue({ data: [VALIDE, REJETE] })
  ventesApi.rejeterPaiement.mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

const renderPage = () => render(
  <ThemeProvider><MemoryRouter initialEntries={['/ventes/paiements']}>
    <PaiementsPage />
  </MemoryRouter></ThemeProvider>,
)

/** Les gestes d'un paiement vivent dans le menu « … » de sa ligne. */
const ouvrirMenu = async (user, reference) => {
  const ligne = (await screen.findByText(reference)).closest('tr')
  await user.click(within(ligne).getByRole('button', { name: /^Actions sur le paiement/ }))
  return screen.findByRole('menu')
}
const geste = async (user, reference, name) => user.click(within(await ouvrirMenu(user, reference)).getByRole('menuitem', { name }))

describe('PaiementsPage (AUD132 — chèque impayé)', () => {
  it('pastille « Chèque rejeté » et montant barré sur la ligne rejetée seule', async () => {
    renderPage()
    expect(await screen.findByText('FAC-2026-0008')).toBeInTheDocument()
    const pastille = screen.getByText('Chèque rejeté')
    expect(pastille).toHaveAttribute('title', 'Chèque sans provision')
    const ligne = pastille.closest('tr')
    expect(within(ligne).getByText('FAC-2026-0008')).toBeInTheDocument()
    expect(ligne.querySelectorAll('s')).toHaveLength(1)
    expect(document.querySelectorAll('tbody s')).toHaveLength(1)
  })

  it('un paiement rejeté SORT du total affiché', async () => {
    renderPage()
    await screen.findByText('FAC-2026-0008')
    // 3 000 seul — jamais 33 000 (le rejeté ne compte pas).
    expect(screen.getByTestId('paiements-total')).toHaveTextContent(/^1 paiement reçu, 3\s000\sMAD au total$/)
  })

  it('« Rejeter » n\'existe que sur un paiement non rejeté', async () => {
    const user = userEvent.setup()
    renderPage()
    expect(within(await ouvrirMenu(user, 'FAC-2026-0008')).queryByRole('menuitem', { name: 'Rejeter' })).toBeNull()
    await user.keyboard('{Escape}')
    expect(within(await ouvrirMenu(user, 'FAC-2026-0007')).getByRole('menuitem', { name: 'Rejeter' })).toBeInTheDocument()
  })

  it('l\'appel de rejet part avec le motif saisi', async () => {
    const user = userEvent.setup()
    renderPage()
    await geste(user, 'FAC-2026-0007', 'Rejeter')
    const motif = await screen.findByLabelText('Motif du rejet')
    await user.type(motif, 'Chèque sans provision')
    await user.click(
      screen.getByRole('button', { name: 'Confirmer le rejet' }))

    await waitFor(() => expect(ventesApi.rejeterPaiement).toHaveBeenCalled())
    const [id, body] = ventesApi.rejeterPaiement.mock.calls[0]
    expect(id).toBe(11)
    expect(body.motif).toBe('Chèque sans provision')
  })

  it('sans motif, la confirmation reste désactivée (le serveur refuse en 400)', async () => {
    const user = userEvent.setup()
    renderPage()
    await geste(user, 'FAC-2026-0007', 'Rejeter')
    await screen.findByLabelText('Motif du rejet')
    expect(
      screen.getByRole('button', { name: 'Confirmer le rejet' }),
    ).toBeDisabled()
  })
})
