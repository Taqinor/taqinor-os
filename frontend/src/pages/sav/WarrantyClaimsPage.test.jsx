import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

/* FG83 — écran de réclamations garantie fournisseur (RMA). savApi mocké. */

vi.mock('../../api/savApi', () => ({
  default: {
    getWarrantyClaims: vi.fn(),
    getEquipements: vi.fn(() => Promise.resolve({ data: [] })),
    saveWarrantyClaim: vi.fn(),
    getDossiersFabricant: vi.fn(),
    noterEtapeDossier: vi.fn(),
  },
}))

import savApi from '../../api/savApi'
import WarrantyClaimsPage, { WarrantyClaimStatutPill } from './WarrantyClaimsPage'
import DossierFabricant from '../../components/sav/DossierFabricant'

afterEach(() => { cleanup(); vi.clearAllMocks() })

// DataTable lit la densité via useDensity → <ThemeProvider> et persiste ses
// filtres via useSearchParams → <Router> (même patron que FleetPage.test.jsx)
// — nécessaire dès qu'une ligne rend la DataTable.
function renderPage(ui) {
  return render(<MemoryRouter><ThemeProvider>{ui}</ThemeProvider></MemoryRouter>)
}

describe('WarrantyClaimsPage — FG83 flux RMA', () => {
  it('affiche la liste des réclamations avec statut et fournisseur', async () => {
    savApi.getWarrantyClaims.mockResolvedValue({
      data: [{
        id: 1, equipement_produit: 'Onduleur Huawei', equipement_serie: 'SN-001',
        fournisseur_nom_cache: 'Huawei Maroc', statut: 'ouvert', rma_ref: '',
        date_signalement: '2026-07-01', date_resolution: null,
      }],
    })
    renderPage(<WarrantyClaimsPage />)
    // DataTable rend simultanément une vue tableau (desktop) et une vue carte
    // (mobile) — chaque cellule apparaît donc deux fois (même patron que
    // FleetPage.test.jsx : getAllByText(...).length).
    await waitFor(() => expect(
      screen.getAllByText(/Onduleur Huawei/).length).toBeGreaterThan(0))
    expect(screen.getAllByText('Huawei Maroc').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Ouvert').length).toBeGreaterThan(0)
  })

  it('affiche un état vide quand aucune réclamation', async () => {
    savApi.getWarrantyClaims.mockResolvedValue({ data: [] })
    render(<WarrantyClaimsPage />)
    expect(await screen.findByText('Aucune réclamation')).toBeInTheDocument()
  })

  it('édite le statut d\'une réclamation et enregistre', async () => {
    savApi.getWarrantyClaims.mockResolvedValue({
      data: [{
        id: 7, equipement_produit: 'Variateur VEICHI', equipement_serie: 'SN-007',
        fournisseur_nom_cache: 'VEICHI', statut: 'ouvert', rma_ref: '',
        date_signalement: '2026-06-01', date_resolution: null,
      }],
    })
    savApi.saveWarrantyClaim.mockResolvedValue({ data: {} })
    renderPage(<WarrantyClaimsPage />)
    // DataTable rend simultanément une vue tableau (desktop) et une vue carte
    // (mobile) — chaque ligne/bouton apparaît donc deux fois ; on agit sur la
    // première occurrence (vue tableau).
    await waitFor(() => expect(
      screen.getAllByText(/Variateur VEICHI/).length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('button', { name: /Éditer/ })[0])
    fireEvent.click(screen.getAllByRole('button', { name: /Enregistrer/ })[0])
    await waitFor(() => expect(savApi.saveWarrantyClaim).toHaveBeenCalledWith(
      7, {}))
  })
})

describe('WarrantyClaimStatutPill', () => {
  it('rend le libellé FR du statut', () => {
    render(<WarrantyClaimStatutPill claim={{ statut: 'resolu' }} />)
    expect(screen.getByText('Résolu')).toBeInTheDocument()
  })
})

describe('DossierFabricant — XS-F10 / D4', () => {
  const DOSSIER = {
    id: 7, statut: 'envoye', marque: 'Deye', produit: 'Onduleur', ticket: 3,
    ticket_reference: 'SAV-2027-0007', qui_agit: 'fabricant', relance_le: null,
    rappel: 'Accord du fabricant avant de remplacer.',
    incomplet: 'Incomplet : il manque les photos',
    etapes: [
      { cle: 'prepare', libelle: 'Préparé', fait: true, date: '2026-12-29' },
      { cle: 'envoye', libelle: 'Envoyé', fait: true, date: '2026-12-30' },
      { cle: 'accord', libelle: 'Accord reçu', fait: false, date: null },
      { cle: 'piece', libelle: 'Pièce reçue', fait: false, date: null },
      { cle: 'renvoyee', libelle: 'Ancienne pièce renvoyée', fait: false, date: null },
      { cle: 'clos', libelle: 'Clos', fait: false, date: null },
    ],
    pieces: [
      { cle: 'numero_serie', libelle: 'Numéro de série', fourni: true, valeur: 'SN-1' },
      { cle: 'photos', libelle: 'Photos', fourni: false, valeur: '' },
    ],
    echeances: [{
      cle: 'renvoyer', libelle: "Renvoyer l'ancienne pièce", date: null,
      texte: 'Délai à régler avec votre distributeur', en_retard: false,
    }],
  }

  it('affiche étapes, manque, rappel et note l\'accord', async () => {
    savApi.getDossiersFabricant.mockResolvedValue({ data: [DOSSIER] })
    savApi.noterEtapeDossier.mockResolvedValue({ data: DOSSIER })
    render(<MemoryRouter><DossierFabricant reclamationId={7} /></MemoryRouter>)
    expect(await screen.findByText('Incomplet : il manque les photos')).toBeInTheDocument()
    expect(screen.getByText('Accord du fabricant avant de remplacer.')).toBeInTheDocument()
    expect(screen.getByText('Ancienne pièce renvoyée')).toBeInTheDocument()
    expect(screen.getByText('Délai à régler avec votre distributeur')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: "Noter l'accord reçu" }))
    await waitFor(() => expect(savApi.noterEtapeDossier).toHaveBeenCalledWith(
      7, { etape: 'accord', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }))
  })

  it('« Régler les délais » seulement pour qui ouvre les réglages', async () => {
    savApi.getDossiersFabricant.mockResolvedValue({ data: [DOSSIER] })
    const avec = (role) => {
      const auth = { role, permissions: ['sav_voir'] }
      const store = configureStore({ reducer: { auth: (state = auth) => state } })
      render(<Provider store={store}><MemoryRouter><DossierFabricant reclamationId={7} /></MemoryRouter></Provider>)
      return screen.findByText('Échéances')
    }
    await avec('normal')
    expect(screen.queryByRole('link', { name: /Régler les délais/ })).toBeNull()
    cleanup()
    await avec('responsable')
    expect(screen.getByRole('link', { name: /Régler les délais/ })).toBeInTheDocument()
  })

  it('s\'ouvre depuis la liste des réclamations', async () => {
    savApi.getWarrantyClaims.mockResolvedValue({
      data: [{ id: 7, equipement_produit: 'Onduleur', statut: 'envoye' }],
    })
    savApi.getDossiersFabricant.mockResolvedValue({ data: [DOSSIER] })
    renderPage(<WarrantyClaimsPage />)
    await waitFor(() => expect(
      screen.getAllByRole('button', { name: /Dossier/ }).length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('button', { name: /Dossier/ })[0])
    expect(await screen.findByText('Retour au fabricant')).toBeInTheDocument()
  })
})

describe('WarrantyClaimsPage — D8 le technicien lit', () => {
  it('ni création ni « Éditer », le dossier reste ouvert à la lecture', async () => {
    savApi.getWarrantyClaims.mockResolvedValue({
      data: [{ id: 4, equipement_produit: 'Onduleur Nord', equipement_serie: 'SN-4', statut: 'ouvert' }],
    })
    const auth = { role: 'normal', permissions: ['sav_voir', 'sav_gerer', 'equipement_voir'] }
    const store = configureStore({ reducer: { auth: (state = auth) => state } })
    renderPage(<Provider store={store}><WarrantyClaimsPage /></Provider>)
    await waitFor(() => expect(screen.getAllByText(/Onduleur Nord/).length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: /Éditer|Créer/ })).toBeNull()
    expect(screen.queryByText('Équipement requis.')).toBeNull()
    expect(screen.queryByLabelText('Équipement')).toBeNull()
    expect(screen.getAllByRole('button', { name: /Dossier/ }).length).toBeGreaterThan(0)
  })

  it('D3 — liste vide : rien ne lui dit de créer', async () => {
    savApi.getWarrantyClaims.mockResolvedValue({ data: [] })
    const auth = { role: 'normal', permissions: ['sav_voir', 'sav_gerer', 'equipement_voir'] }
    const store = configureStore({ reducer: { auth: (state = auth) => state } })
    renderPage(<Provider store={store}><WarrantyClaimsPage /></Provider>)
    expect(await screen.findByText('Le bureau les crée : votre compte les lit seulement.')).toBeInTheDocument()
    expect(screen.queryByText(/Créez une réclamation/)).toBeNull()
  })
})
