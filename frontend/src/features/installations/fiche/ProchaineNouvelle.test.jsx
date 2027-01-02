import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import api from '../../../api/installationsApi'
import ProchaineNouvelle from './ProchaineNouvelle'

vi.mock('../../../api/installationsApi', () => ({ default: { getProchaineNouvelle: vi.fn(), fixerProchaineNouvelle: vi.fn() } }))
const contrat = (nom) => exempleContrat('installations', 'chantier_prochaine_nouvelle', nom)

describe('PT-12 — la prochaine nouvelle annoncée au client', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sans date, le bureau en annonce une : elle part telle que saisie, la réponse servie s’affiche', async () => {
    api.getProchaineNouvelle.mockResolvedValue({ data: contrat('exemple_sans_date') })
    api.fixerProchaineNouvelle.mockResolvedValue({ data: contrat('exemple') })
    render(<ProchaineNouvelle id={7} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Annoncer une date' }))
    fireEvent.change(screen.getByLabelText('Prochaine nouvelle le'), { target: { value: '2026-12-16' } })
    await userEvent.click(screen.getByRole('button', { name: 'Annoncer au client' }))
    expect(api.fixerProchaineNouvelle).toHaveBeenCalledWith(7, '2026-12-16')
    expect(await screen.findByText(/Prochaine nouvelle le mercredi 16 décembre ». Salma Idrissi/)).toBeInTheDocument()
  })

  it('une date se retire ; un refus du serveur est dit en mots', async () => {
    api.getProchaineNouvelle.mockResolvedValue({ data: contrat('exemple') })
    api.fixerProchaineNouvelle.mockRejectedValueOnce({ response: { status: 400, data: { date: 'Choisissez un jour à venir.' } } })
      .mockResolvedValueOnce({ data: contrat('exemple_sans_date') })
    render(<ProchaineNouvelle id={7} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Changer la date' }))
    await userEvent.click(screen.getByRole('button', { name: 'Ne plus annoncer de date' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Choisissez un jour à venir.')
    await userEvent.click(screen.getByRole('button', { name: 'Ne plus annoncer de date' }))
    expect(api.fixerProchaineNouvelle).toHaveBeenLastCalledWith(7, null)
    expect(await screen.findByText(/Aucune date de prochaine nouvelle/)).toBeInTheDocument()
  })

  it('lecture refusée, ou rien à lire sans droit de fixer : aucune ligne', async () => {
    api.getProchaineNouvelle.mockResolvedValue({ data: { ...contrat('exemple_sans_date'), peut_fixer: false } })
    const { container } = render(<ProchaineNouvelle id={7} />)
    await waitFor(() => expect(api.getProchaineNouvelle).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
})
