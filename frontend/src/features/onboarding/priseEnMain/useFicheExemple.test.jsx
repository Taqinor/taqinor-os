import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, renderHook, screen, act, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import BandeauExemple from './BandeauExemple'
import useFicheExemple from './useFicheExemple'
import {
  ajouterMonNumero, creerFicheExemple, lireFicheExemple, retirerFicheExemple,
} from './priseEnMainApi'

vi.mock('./priseEnMainApi', () => ({
  lireFicheExemple: vi.fn(),
  creerFicheExemple: vi.fn(),
  retirerFicheExemple: vi.fn(),
  ajouterMonNumero: vi.fn(),
}))

const FICHE = {
  lead: 9, client: 4, etape: 31, nom: 'Exemple (votre fiche d’essai)',
  telephone: '+212600000000', avis: null,
}

beforeEach(() => { vi.clearAllMocks() })

describe('useFicheExemple', () => {
  it('sans accord : aucun appel', async () => {
    const { result } = renderHook(() => useFicheExemple(false))
    await act(async () => {})
    expect(lireFicheExemple).not.toHaveBeenCalled()
    expect(result.current.fiche).toBeUndefined()
  })

  it('lit, crée puis retire', async () => {
    lireFicheExemple.mockResolvedValue({ fiche: null })
    creerFicheExemple.mockResolvedValue({ fiche: FICHE })
    retirerFicheExemple.mockResolvedValue({})
    const { result } = renderHook(() => useFicheExemple(true))
    await waitFor(() => expect(result.current.fiche).toBeNull())
    await act(() => result.current.creer())
    expect(result.current.fiche).toEqual(FICHE)
    await act(() => result.current.retirer())
    expect(result.current.fiche).toBeNull()
  })

  it('A2-09 : une fiche retirée sur l’écran l’est aussi pour la carte', async () => {
    lireFicheExemple.mockResolvedValue({ fiche: FICHE })
    retirerFicheExemple.mockResolvedValue({})
    const carte = renderHook(() => useFicheExemple(true))
    const ecran = renderHook(() => useFicheExemple(true))
    await waitFor(() => expect(carte.result.current.fiche).toEqual(FICHE))
    await act(() => ecran.result.current.retirer())
    expect(carte.result.current.fiche).toBeNull()
    expect(lireFicheExemple).toHaveBeenCalledTimes(2)
  })

  it('route qui refuse : rien à proposer', async () => {
    lireFicheExemple.mockRejectedValue({ response: { status: 404 } })
    const { result } = renderHook(() => useFicheExemple(true))
    await act(async () => {})
    expect(result.current.fiche).toBeUndefined()
  })
})

describe('BandeauExemple', () => {
  it('A2-13 : ouverte par la file ou par son adresse, la fiche dit quand même que le numéro manque', async () => {
    lireFicheExemple.mockResolvedValue({ fiche: { ...FICHE, telephone: '', avis: 'Ajoutez votre numéro.' } })
    render(<MemoryRouter><BandeauExemple /></MemoryRouter>)
    expect(await screen.findByText('Ajoutez votre numéro.')).toBeTruthy()
  })

  it('A4-02 : le numéro manquant s’ajoute depuis la fiche même', async () => {
    lireFicheExemple.mockResolvedValue({ fiche: { ...FICHE, telephone: '', avis: 'Ajoutez votre numéro.' } })
    ajouterMonNumero.mockResolvedValue({})
    const recharger = vi.fn()
    render(<MemoryRouter><BandeauExemple onNumero={recharger} /></MemoryRouter>)
    const champ = await screen.findByLabelText('Mon numéro de téléphone')
    fireEvent.change(champ, { target: { value: '0600000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter mon numéro' }))
    await waitFor(() => expect(recharger).toHaveBeenCalled())
    expect(ajouterMonNumero).toHaveBeenCalledWith('0600000000')
  })

  it('A4-03 : le numéro enregistré dans « Mes préférences » est repris aussitôt', async () => {
    lireFicheExemple.mockResolvedValue({ fiche: { ...FICHE, telephone: '', avis: 'Ajoutez votre numéro.' } })
    const recharger = vi.fn()
    render(<MemoryRouter><BandeauExemple onNumero={recharger} /></MemoryRouter>)
    await screen.findByText('Ajoutez votre numéro.')
    // Le texte peut paraître avant que l'écoute soit posée : on redit l'événement jusqu'à ce qu'il soit entendu.
    await waitFor(() => {
      act(() => { window.dispatchEvent(new Event('pem:numero-enregistre')) })
      expect(recharger).toHaveBeenCalled()
    })
  })
})
