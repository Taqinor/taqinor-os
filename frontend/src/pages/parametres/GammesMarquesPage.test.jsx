import { describe, it, expect, vi, beforeAll } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'

beforeAll(polyfillResizeObserver)

function renderPage(ui) {
  return render(<MemoryRouter><ThemeProvider>{ui}</ThemeProvider></MemoryRouter>)
}

/* PVMRQ (fondateur 18/08/2026) — Paramètres → Gammes & marques
   (`ventes.ParametresGammes`, singleton SANS id dans l'URL — le PATCH ne
   prend jamais d'id, contrairement à `AchatsParametresPage`). Écran testé
   AVEC vitest — non exécuté dans cet environnement (junction node_modules
   vide) ; écrit pour suivre exactement le patron d'AchatsParametresPage.test.jsx. */

vi.mock('../../api/ventesApi', () => ({
  default: {
    getParametresGammes: vi.fn(() => Promise.resolve({
      data: {
        id: 3,
        deux_gammes: false,
        nom_essentielle: 'Essentielle',
        nom_premium: 'Premium',
        marques: {
          Essentielle: { panneau: 'Jinko' },
          Premium: {},
        },
      },
    })),
    updateParametresGammes: vi.fn((data) => Promise.resolve({
      data: { id: 3, ...data },
    })),
  },
}))

// ADRG13 — le droit `parametres_modifier` (useCanModifierParametres) gouverne l'édition.
const droit = vi.hoisted(() => ({ peut: true }))
vi.mock('../../features/parametres/useCanModifierParametres', () => ({
  default: () => droit.peut,
}))

import ventesApi from '../../api/ventesApi'
import GammesMarquesPage from './GammesMarquesPage'
import { polyfillResizeObserver } from '../../test/selectNatif'

describe('GammesMarquesPage (PVMRQ — Paramètres → Gammes & marques)', () => {
  it('charge le réglage existant : une seule colonne (Essentielle) visible quand deux_gammes est faux', async () => {
    renderPage(<GammesMarquesPage />)

    expect(await screen.findByText('Gammes & marques')).toBeInTheDocument()
    await waitFor(() => expect(ventesApi.getParametresGammes).toHaveBeenCalled())
    expect(screen.getByRole('switch', { name: /deux gammes/i })).not.toBeChecked()
    expect(screen.getByLabelText(/Marque Essentielle — Panneaux/i)).toHaveValue('Jinko')
    // Colonne Premium absente tant que deux_gammes est désactivé.
    expect(screen.queryByLabelText(/Marque Premium — Panneaux/i)).not.toBeInTheDocument()
  })

  it('activer « deux gammes » fait apparaître la colonne Premium', async () => {
    renderPage(<GammesMarquesPage />)
    await screen.findByText('Gammes & marques')

    const toggle = await screen.findByRole('switch', { name: /deux gammes/i })
    await userEvent.click(toggle)

    expect(await screen.findByLabelText(/Marque Premium — Panneaux/i)).toBeInTheDocument()
  })

  it('saisir une marque pour un rôle puis Enregistrer envoie le PATCH avec la bonne forme (slots fixes)', async () => {
    renderPage(<GammesMarquesPage />)
    await screen.findByText('Gammes & marques')

    const onduleurInput = await screen.findByLabelText(/Marque Essentielle — Onduleur Injection/i)
    await userEvent.type(onduleurInput, 'Huawei')
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer/i }))

    await waitFor(() => expect(ventesApi.updateParametresGammes).toHaveBeenCalledWith(
      {
        marques: expect.objectContaining({
          Essentielle: expect.objectContaining({
            panneau: 'Jinko', onduleur_reseau: 'Huawei',
          }),
        }),
      },
    ))
  })

  it('renommer le libellé Premium met à jour l\'en-tête de colonne (une fois deux gammes activé)', async () => {
    renderPage(<GammesMarquesPage />)
    await screen.findByText('Gammes & marques')

    await userEvent.click(await screen.findByRole('switch', { name: /deux gammes/i }))
    const nomPremiumInput = await screen.findByLabelText(/Libellé de la gamme Premium/i)
    await userEvent.clear(nomPremiumInput)
    await userEvent.type(nomPremiumInput, 'Luxe')

    expect(await screen.findByLabelText(/Marque Luxe — Panneaux/i)).toBeInTheDocument()
  })

  it('champ effacé = aucune préférence ; revenir au départ retire le bouton', async () => {
    ventesApi.updateParametresGammes.mockClear()
    renderPage(<GammesMarquesPage />)
    const onduleur = await screen.findByLabelText(/Marque Essentielle — Onduleur Injection/i)
    await userEvent.type(onduleur, 'X')
    await userEvent.clear(onduleur)
    expect(screen.queryByRole('button', { name: /Enregistrer/i })).toBeNull()

    await userEvent.clear(screen.getByLabelText(/Marque Essentielle — Panneaux/i))
    await userEvent.click(screen.getByRole('button', { name: /Enregistrer/i }))

    await waitFor(() => expect(ventesApi.updateParametresGammes).toHaveBeenCalledWith(
      { marques: { Essentielle: {}, Premium: {} } }))
  })
})

describe('AERR124 — lecture ratée : enregistrement bloqué', () => {
  it('« Réglages illisibles » + Réessayer, Enregistrer désactivé, aucun PATCH ; Réessayer réussi rend le bouton', async () => {
    ventesApi.getParametresGammes.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    ventesApi.updateParametresGammes.mockClear()
    renderPage(<GammesMarquesPage />)
    expect(await screen.findByText(/Réglages illisibles/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enregistrer' })).toBeNull()
    expect(ventesApi.updateParametresGammes).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByText(/Réglages illisibles/)).toBeNull())
    await userEvent.click(await screen.findByRole('switch', { name: /deux gammes/i }))
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled()
  })
})

describe('ADRG13 — sans parametres_modifier : lecture seule', () => {
  it('champs désactivés et aucun bouton « Enregistrer » ; avec le droit, enregistrement possible', async () => {
    droit.peut = false
    const { unmount } = renderPage(<GammesMarquesPage />)
    expect(await screen.findByLabelText(/Marque Essentielle — Panneaux/i)).toBeDisabled()
    expect(screen.getByRole('switch', { name: /deux gammes/i })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Enregistrer/i })).toBeNull()
    unmount()
    droit.peut = true
    renderPage(<GammesMarquesPage />)
    expect(await screen.findByLabelText(/Marque Essentielle — Panneaux/i)).toBeEnabled()
    await userEvent.click(screen.getByRole('switch', { name: /deux gammes/i }))
    expect(screen.getByRole('button', { name: /Enregistrer/i })).toBeEnabled()
  })
})
