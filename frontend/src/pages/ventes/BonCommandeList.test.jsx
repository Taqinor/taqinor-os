// XSAL12 — colonne « Reliquat » + dialogue de livraison partielle sur le
// Kanban des bons de commande (bc.reliquat_par_ligne / est_partiellement_livre,
// déjà sérialisés par BonCommandeSerializer). ZSAL8 — bouton PDF du BC.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ventesReducer from '../../features/ventes/store/ventesSlice'

vi.mock('../../api/crmApi', () => ({
  default: { getClients: vi.fn(() => Promise.resolve({ data: [] })) },
}))
vi.mock('../../api/ventesApi', () => ({
  default: {
    getBonsCommande: vi.fn(() => Promise.resolve({ data: [] })),
    livrerPartielBC: vi.fn(),
    getBonCommandePdf: vi.fn(),
    patchBonCommande: vi.fn(),
  },
}))
// La liste ne doit toucher aucun réseau au montage — on neutralise le thunk
// de chargement (même pattern que DevisList.test.jsx) pour garder l'état
// préchargé du store dans le test.
vi.mock('../../features/ventes/store/ventesSlice', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, fetchBonsCommande: () => ({ type: 'ventes/fetchBonsCommande/noop' }) }
})

import crmApi from '../../api/crmApi'
import ventesApi from '../../api/ventesApi'
import BonCommandeList from './BonCommandeList'
import { statusTone } from '../../ui/StatusPill'

const BC_AVEC_RELIQUAT = {
  id: 1,
  reference: 'BC-2026-001',
  client: 5,
  client_nom: 'Client Test',
  devis_reference: 'DEV-2026-001',
  total_ttc: '10000.00',
  date_livraison_prevue: null,
  statut: 'confirme',
  has_facture: false,
  facturable: { ok: true, motif: '' },
  est_partiellement_livre: false,
  reliquat_par_ligne: [
    { ligne_devis_id: 42, designation: 'Panneau Solaire 550W', quantite_commandee: 10, quantite_livree: 0, reliquat: 10 },
  ],
}

function makeStore(bonsCommande = [], auth = {}) {
  return configureStore({
    reducer: { ventes: ventesReducer, auth: () => auth },
    preloadedState: {
      ventes: { devis: [], bonsCommande, factures: [], loading: false, error: null, pdfLoading: false },
    },
  })
}

function renderPage(bonsCommande, auth, entree = '/ventes/bons-commande') {
  return render(
    <Provider store={makeStore(bonsCommande, auth)}>
      <MemoryRouter initialEntries={[entree]}><BonCommandeList /></MemoryRouter>
    </Provider>,
  )
}

beforeEach(() => { vi.clearAllMocks() })

describe('BonCommandeList — XSAL12 livraison partielle', () => {
  it('affiche « Livrer partiellement » pour un BC confirmé avec devis', () => {
    renderPage([BC_AVEC_RELIQUAT])
    expect(screen.getByRole('button', { name: 'Livrer partiellement' })).toBeInTheDocument()
  })

  it('le badge Reliquat affiche « Partiel » quand est_partiellement_livre est vrai', () => {
    renderPage([{ ...BC_AVEC_RELIQUAT, est_partiellement_livre: true }])
    expect(screen.getByText('Partiel')).toBeInTheDocument()
  })

  it('ouvre le dialogue et envoie la livraison saisie', async () => {
    ventesApi.livrerPartielBC.mockResolvedValue({ data: { ...BC_AVEC_RELIQUAT, id: 1 } })
    renderPage([BC_AVEC_RELIQUAT])
    fireEvent.click(screen.getByRole('button', { name: 'Livrer partiellement' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText(/Quantité livrée — Panneau Solaire 550W/), {
      target: { value: '4' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer la livraison' }))
    await waitFor(() => expect(ventesApi.livrerPartielBC).toHaveBeenCalledWith(
      1, expect.objectContaining({ lignes: [{ ligne_devis: 42, quantite: '4' }] })))
  })

  it('refuse la soumission sans quantité saisie', async () => {
    renderPage([BC_AVEC_RELIQUAT])
    fireEvent.click(screen.getByRole('button', { name: 'Livrer partiellement' }))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enregistrer la livraison' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/au moins une quantité/)
    expect(ventesApi.livrerPartielBC).not.toHaveBeenCalled()
  })
})

describe('BonCommandeList — ATOT49 porte de facturation', () => {
  it('affiche « Facture » seulement si facturable.ok', () => {
    renderPage([BC_AVEC_RELIQUAT])
    expect(screen.getByRole('button', { name: /Facture/ })).toBeInTheDocument()
  })

  it('pas de bouton Facture si facturable.ok faux', () => {
    renderPage([{ ...BC_AVEC_RELIQUAT, facturable: { ok: false, motif: 'Ce devis est déjà facturé par FAC-1 : corrigez-la par un avoir.' } }])
    expect(screen.queryByRole('button', { name: /Facture/ })).not.toBeInTheDocument()
  })
})

describe('BonCommandeList — ZSAL8 PDF', () => {
  it('télécharge le PDF du BC via le bouton PDF', async () => {
    ventesApi.getBonCommandePdf.mockResolvedValue({ data: new Blob(['%PDF'], { type: 'application/pdf' }) })
    URL.createObjectURL = vi.fn(() => 'blob:mock')
    URL.revokeObjectURL = vi.fn()
    renderPage([BC_AVEC_RELIQUAT])
    fireEvent.click(screen.getByRole('button', { name: 'PDF' }))
    await waitFor(() => expect(ventesApi.getBonCommandePdf).toHaveBeenCalledWith(1))
  })
})

describe('BonCommandeList — client d\'un BC confirmé (passe-outre)', () => {
  const DIRECTEUR = { role: 'admin', role_nom: 'Directeur', permissions: ['passe_outre_directeur'] }
  const RESPONSABLE = { role: 'responsable', role_nom: 'Responsable', permissions: ['ventes_creer'] }

  async function ouvrirEdition(auth) {
    crmApi.getClients.mockResolvedValue({ data: [
      { id: 5, nom: 'Client Test' }, { id: 6, nom: 'Autre Client' },
    ] })
    const user = userEvent.setup()
    renderPage([BC_AVEC_RELIQUAT], auth)
    await user.click(screen.getByRole('button', { name: 'Éditer' }))
    const dialog = await screen.findByRole('dialog')
    return { user, dialog, champ: within(dialog).getByRole('combobox') }
  }

  async function choisirAutreClient(user, champ) {
    await user.click(champ)
    await user.click(await screen.findByRole('option', { name: /Autre Client/ }))
  }

  it('le Directeur change le client d\'un BC confirmé', async () => {
    ventesApi.patchBonCommande.mockResolvedValue({ data: { ...BC_AVEC_RELIQUAT, client: 6 } })
    const { user, dialog, champ } = await ouvrirEdition(DIRECTEUR)
    expect(champ).toBeEnabled()
    await choisirAutreClient(user, champ)
    await user.click(within(dialog).getByRole('button', { name: 'Mettre à jour' }))
    await waitFor(() => expect(ventesApi.patchBonCommande).toHaveBeenCalledWith(
      1, expect.objectContaining({ client: 6 })))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('« Annuler » au passe-outre : formulaire ouvert, aucune erreur', async () => {
    ventesApi.patchBonCommande.mockRejectedValue({
      response: { status: 409, data: {
        detail: 'Un bon de commande confirmé ne change plus de devis ni de client.',
        passe_outre: 'directeur',
      } },
    })
    const { user, dialog, champ } = await ouvrirEdition(DIRECTEUR)
    await choisirAutreClient(user, champ)
    const bouton = within(dialog).getByRole('button', { name: 'Mettre à jour' })
    await user.click(bouton)
    await waitFor(() => expect(ventesApi.patchBonCommande).toHaveBeenCalled())
    await waitFor(() => expect(bouton).toBeEnabled())
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('un responsable voit le champ Client désactivé', async () => {
    const { champ } = await ouvrirEdition(RESPONSABLE)
    expect(champ).toBeDisabled()
  })
})

describe('BonCommandeList — une pastille distincte par statut', () => {
  it('colore chaque statut de vente (StatusPill), libellé conservé', () => {
    expect(['en_attente', 'confirme', 'livre', 'emise', 'annulee'].map(statusTone))
      .toEqual(['warning', 'info', 'success', 'info', 'danger'])
  })
})

describe('BonCommandeList — lien depuis un devis (?q=)', () => {
  it('ouvre la liste filtrée sur le bon de commande demandé', () => {
    renderPage([BC_AVEC_RELIQUAT, { ...BC_AVEC_RELIQUAT, id: 2, reference: 'BC-2026-002' }],
      undefined, '/ventes/bons-commande?q=BC-2026-002')
    expect(screen.getByText('BC-2026-002')).toBeInTheDocument()
    expect(screen.queryByText('BC-2026-001')).toBeNull()
  })
})

describe('BonCommandeList — colonnes nommées au téléphone', () => {
  it('chaque valeur porte son data-label', () => {
    renderPage([BC_AVEC_RELIQUAT])
    const ligne = screen.getByText('BC-2026-001').closest('tr')
    expect([...ligne.querySelectorAll('td[data-label]')].map((td) => td.dataset.label))
      .toEqual(['Client', 'Devis', 'Total TTC', 'Livraison prévue', 'Statut', 'Reliquat', 'Facture'])
  })
})
