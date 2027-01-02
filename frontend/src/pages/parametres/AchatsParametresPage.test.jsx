import { describe, it, expect, vi, beforeAll } from 'vitest'
import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

beforeAll(polyfillResizeObserver)

function renderPage(ui, auth = ADMIN) {
  return afficher(<MemoryRouter><ThemeProvider><ConfirmProvider>{ui}</ConfirmProvider></ThemeProvider></MemoryRouter>, auth)
}

/* WIR26 — Paramètres → Achats (`stock.AchatsParametres`, singleton par
   société). Le PATCH exige un `id` (route détail du ViewSet) : obtenu via le
   GET précédent, jamais deviné côté client. */

vi.mock('../../api/stockApi', () => ({
  default: {
    getAchatsParametres: vi.fn(() => Promise.resolve({
      data: {
        id: 9,
        bloquer_paiement_conformite_expiree: false,
        ras_tva_actif: false,
        tolerance_prix_pct: '0.00',
        tolerance_prix_absolu_mad: '0.00',
        tolerance_quantite_pct: '0.00',
      },
    })),
    updateAchatsParametres: vi.fn((id, data) => Promise.resolve({
      data: {
        id,
        bloquer_paiement_conformite_expiree: false,
        ras_tva_actif: false,
        tolerance_prix_pct: '0.00',
        tolerance_prix_absolu_mad: '0.00',
        tolerance_quantite_pct: '0.00',
        ...data,
      },
    })),
  },
}))

import stockApi from '../../api/stockApi'
import AchatsParametresPage from './AchatsParametresPage'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import { polyfillResizeObserver } from '../../test/selectNatif'
import { renderAvecAuth } from '../../test/renderAvecAuth'

const ADMIN = { role: 'admin', role_nom: null, permissions: [] }
const LECTEUR = { role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] }
const afficher = (ui, auth = ADMIN) => renderAvecAuth(ui, auth, { routeur: false })

describe('écran de réglages à adresse propre', () => {
  it('le quitter avec une saisie demande une fois ; « Rester » la garde', async () => {
    const user = userEvent.setup()
    const router = createMemoryRouter([
      { path: '/parametres/achats', element: <AchatsParametresPage /> },
      { path: '/ailleurs', element: <p>Autre page</p> },
    ], { initialEntries: ['/parametres/achats'] })
    afficher(<ThemeProvider><ConfirmProvider><RouterProvider router={router} /></ConfirmProvider></ThemeProvider>, ADMIN)
    const champ = await screen.findByLabelText('Écart de prix toléré (%)')
    await user.clear(champ)
    await user.type(champ, '3')
    await act(() => router.navigate('/ailleurs'))
    await user.click(await screen.findByRole('button', { name: 'Rester sur la page' }))
    expect(champ).toHaveValue(3)
    await act(() => router.navigate('/ailleurs'))
    await user.click(await screen.findByRole('button', { name: 'Quitter sans enregistrer' }))
    expect(await screen.findByText('Autre page')).toBeInTheDocument()
  })
})

describe('AchatsParametresPage (WIR26 — Paramètres → Achats)', () => {
  it('charge le réglage existant', async () => {
    renderPage(<AchatsParametresPage />)

    expect(await screen.findByText('Achats')).toBeInTheDocument()
    await waitFor(() => expect(stockApi.getAchatsParametres).toHaveBeenCalled())
    expect(screen.getByRole('switch', { name: /RAS-TVA/i })).not.toBeChecked()
  })

  it('basculer RAS-TVA puis enregistrer envoie le PATCH sur l\'id du GET', async () => {
    renderPage(<AchatsParametresPage />)
    await screen.findByText('Achats')

    const rasTvaSwitch = await screen.findByRole('switch', { name: /RAS-TVA/i })
    await userEvent.click(rasTvaSwitch)
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer/i }))

    await waitFor(() => expect(stockApi.updateAchatsParametres).toHaveBeenCalledWith(
      9, expect.objectContaining({ ras_tva_actif: true }),
    ))
  })

  it('modifier une tolérance XPUR10 puis enregistrer envoie la nouvelle valeur', async () => {
    renderPage(<AchatsParametresPage />)
    await screen.findByText('Achats')

    const tolInput = await screen.findByLabelText(/Écart de prix toléré \(%\)/i)
    await userEvent.clear(tolInput)
    await userEvent.type(tolInput, '5')
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer/i }))

    await waitFor(() => expect(stockApi.updateAchatsParametres).toHaveBeenCalledWith(
      9, expect.objectContaining({ tolerance_prix_pct: '5' }),
    ))
  })

  it('lecture ratée : pas de bouton sans changement, et désactivé sans id', async () => {
    stockApi.getAchatsParametres.mockImplementationOnce(() => Promise.reject({ response: { status: 500 } }))
    renderPage(<AchatsParametresPage />)

    await screen.findByText(/Réglages illisibles/)
    expect(screen.queryByRole('button', { name: /Enregistrer/i })).toBeNull()
  })
})

describe('AERR124 — lecture ratée : on le dit', () => {
  it('« Réglages illisibles » + Réessayer, Enregistrer désactivé ; Réessayer réussi rend le bouton', async () => {
    stockApi.getAchatsParametres.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    renderPage(<AchatsParametresPage />)
    expect(await screen.findByText(/Réglages illisibles/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByText(/Réglages illisibles/)).toBeNull())
    await userEvent.click(await screen.findByRole('switch', { name: /RAS-TVA/i }))
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled()
  })
})

describe('ACEL42 — relance proposée des BCF en retard', () => {
  it('cocher « Proposer la relance des BCF en retard » puis enregistrer envoie relance_bcf_actif: true', async () => {
    renderPage(<AchatsParametresPage />)
    const relance = await screen.findByRole('switch', { name: /relance des BCF en retard/i })
    expect(relance).not.toBeChecked()
    await userEvent.click(relance)
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer/i }))
    await waitFor(() => expect(stockApi.updateAchatsParametres).toHaveBeenCalledWith(
      9, expect.objectContaining({ relance_bcf_actif: true }),
    ))
  })
})

describe('Achats : bouton au changement, refus sous le champ, deux personnes', () => {
  const SERVI = {
    id: 9, bloquer_paiement_conformite_expiree: false, ras_tva_actif: false,
    tolerance_prix_pct: '0.00', tolerance_prix_absolu_mad: '0.00', tolerance_quantite_pct: '0.00',
  }

  it('joue les trois cas sur la tolérance de prix', async () => {
    const user = userEvent.setup()
    let servi = SERVI
    stockApi.getAchatsParametres.mockImplementation(() => Promise.resolve({ data: servi }))
    stockApi.updateAchatsParametres.mockClear()
    stockApi.updateAchatsParametres.mockRejectedValueOnce({
      response: { status: 400, data: { tolerance_prix_pct: ['Valeur trop grande.'] } } })
    renderPage(<AchatsParametresPage />)
    const champ = await screen.findByLabelText(/Écart de prix toléré \(%\)/i)
    const bouton = () => screen.queryByRole('button', { name: 'Enregistrer' })
    await waitFor(() => expect(champ).toHaveValue(0))
    expect(bouton()).toBeNull()
    await user.clear(champ)
    await user.type(champ, '5')
    await user.click(bouton())
    expect(await screen.findByTestId('erreur-tolerance_prix_pct')).toHaveTextContent('Valeur trop grande.')
    expect(champ).toHaveValue(5)

    servi = { ...SERVI, tolerance_prix_pct: '3.00' }
    await new Promise((r) => setTimeout(r, 450)) // le bouton maison ignore un 2e clic
    await user.click(bouton())
    await user.click(await screen.findByRole('button', { name: 'Ne pas enregistrer' }))
    expect(stockApi.updateAchatsParametres).toHaveBeenCalledTimes(1)
    await new Promise((r) => setTimeout(r, 450))
    await user.click(bouton())
    await user.click(await screen.findByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(stockApi.updateAchatsParametres)
      .toHaveBeenLastCalledWith(9, { tolerance_prix_pct: '5' }))
  })
})

describe('Achats : tolérances hors bornes', () => {
  it('refuse -5 et 250 sous le champ, sans rien envoyer', async () => {
    const user = userEvent.setup()
    stockApi.getAchatsParametres.mockImplementation(() => Promise.resolve({ data: {
      id: 9, tolerance_prix_pct: '0.00', tolerance_prix_absolu_mad: '0.00',
      tolerance_quantite_pct: '0.00' } }))
    stockApi.updateAchatsParametres.mockClear()
    renderPage(<AchatsParametresPage />)
    const pct = await screen.findByLabelText('Écart de prix toléré (%)')
    await waitFor(() => expect(pct).toHaveValue(0))
    await user.clear(pct)
    await user.type(pct, '250')
    const mad = screen.getByLabelText('Écart de prix toléré (MAD)')
    await user.clear(mad)
    await user.type(mad, '-5')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByTestId('erreur-tolerance_prix_pct'))
      .toHaveTextContent('Le pourcentage doit être entre 0 et 100.')
    expect(screen.getByTestId('erreur-tolerance_prix_absolu_mad'))
      .toHaveTextContent('Le montant ne peut pas être négatif.')
    expect(pct).toHaveValue(250)
    expect(screen.getByText(/Écart de prix toléré \(%\) : Le pourcentage/)).toBeInTheDocument()
    expect(stockApi.updateAchatsParametres).not.toHaveBeenCalled()
  })
})

// TP-42 — rôle lecture : aucun bouton d’enregistrement et une phrase le dit.
describe('TP-42 AchatsParametresPage en lecture seule', () => {
  it('ne propose aucun bouton d’enregistrement', async () => {
    renderPage(<AchatsParametresPage />, LECTEUR)
    expect(await screen.findByRole('switch', { name: /RAS-TVA/i })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Enregistrer/ })).toBeNull()
    expect(screen.getByTestId('section-lecture-seule')).toBeInTheDocument()
  })
})
