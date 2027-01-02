import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
// Exemple tenu par le serveur (tests_mise_en_route.py).
import contrat from '../../../../backend/django_core/apps/parametres/contract_samples/mise_en_route.json'
import manque from '../../../../backend/django_core/apps/parametres/contract_samples/reste_a_regler.json'
import parametresApi from '../../api/parametresApi'
import MiseEnRoute from './MiseEnRoute'
import AccueilReglages from './AccueilReglages'

const h = vi.hoisted(() => ({ admin: true }))
vi.mock('../../hooks/useHasPermission', () => ({
  useIsAdmin: () => h.admin, useIsAdminOrResponsable: () => false, useHasPermission: () => false,
}))
vi.mock('../../api/parametresApi', () => ({
  default: { getMiseEnRoute: vi.fn(), confirmerEtape: vi.fn(), getResteARegler: vi.fn() },
}))

const finie = { ...contrat.exemple, terminee: true }
const accueil = () => render(
  <AccueilReglages search="" setSearch={() => {}} resultats={[]} onOuvrir={() => {}} profile={{ id: 1 }} peutRegler />)

describe('Première mise en route', () => {
  beforeEach(() => {
    h.admin = true
    parametresApi.getMiseEnRoute.mockReset().mockResolvedValue({ data: contrat.exemple })
    parametresApi.confirmerEtape.mockReset()
    parametresApi.getResteARegler.mockReset().mockResolvedValue({ data: manque.exemple })
  })

  it('montre les huit étapes et ouvre le premier champ vide', async () => {
    const ouvrir = vi.fn()
    render(<MiseEnRoute onOuvrir={ouvrir} />)
    for (const e of contrat.exemple.etapes) {
      expect(await screen.findByText(`${e.numero}. ${e.titre}`)).toBeInTheDocument()
    }
    expect(screen.getByRole('status')).toHaveTextContent('Il reste 6 étapes.')
    fireEvent.click(screen.getByRole('button', { name: /^2\. Mentions légales/ }))
    expect(ouvrir).toHaveBeenCalledWith('societe', '#pe-ice')
    fireEvent.click(screen.getByRole('button', { name: /^7\. Textes/ }))
    expect(ouvrir).toHaveBeenLastCalledWith('messages', undefined)
  })

  it('un clic confirme la TVA, qui passe dans « Fait »', async () => {
    const etapes = contrat.exemple.etapes.map((e) => (
      e.cle === 'tva' ? { ...e, statut: 'confirmee', confirmer: '' } : e))
    parametresApi.confirmerEtape.mockResolvedValue({ data: { terminee: false, etapes } })
    render(<MiseEnRoute onOuvrir={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: "C'est bon : TVA" }))
    expect(await screen.findByText('Fait : TVA.')).toBeInTheDocument()
    expect(parametresApi.confirmerEtape).toHaveBeenCalledWith('tva')
    expect(screen.queryByText('4. TVA')).toBeNull()
  })

  it('une mention exigée passée reste affichée « À compléter », sans « Continuer sans »', async () => {
    const etapes = contrat.exemple.etapes.map((e) => (
      e.cle === 'mentions' ? { ...e, statut: 'a_completer', confirmer: '', detail: 'Il manque : RC.' }
        : e.statut === 'a_faire' ? { ...e, statut: 'remplie', confirmer: '' } : e))
    parametresApi.getMiseEnRoute.mockResolvedValue({ data: { terminee: false, etapes } })
    render(<MiseEnRoute onOuvrir={() => {}} />)
    expect(await screen.findByText('À compléter')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Il manque encore des mentions obligatoires.')
    expect(screen.getByRole('button', { name: /^2\. Mentions légales/ })).toHaveTextContent('Il manque : RC.')
    expect(screen.queryByText('Continuer sans')).toBeNull()
    expect(screen.queryByText('Il reste à régler')).toBeNull()
  })

  it('finie, elle laisse la place à « Il reste à régler »', async () => {
    parametresApi.getMiseEnRoute.mockResolvedValue({ data: finie })
    render(<MiseEnRoute onOuvrir={() => {}} />)
    expect(await screen.findByText('Il reste à régler')).toBeInTheDocument()
    expect(screen.queryByTestId('mise-en-route')).toBeNull()
  })

  it('le Directeur seul la voit ; les autres gardent « Il reste à régler »', async () => {
    const { unmount } = accueil()
    expect(await screen.findByTestId('mise-en-route')).toBeInTheDocument()
    unmount()
    parametresApi.getMiseEnRoute.mockClear()
    h.admin = false
    accueil()
    expect(await screen.findByText('Il reste à régler')).toBeInTheDocument()
    expect(parametresApi.getMiseEnRoute).not.toHaveBeenCalled()
  })

  it('dit l’échec de lecture et permet de réessayer', async () => {
    parametresApi.getMiseEnRoute.mockRejectedValueOnce(new Error('panne'))
    render(<MiseEnRoute onOuvrir={() => {}} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.getByTestId('mise-en-route')).toBeInTheDocument())
  })
})
