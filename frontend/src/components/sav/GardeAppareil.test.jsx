import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

// D19 / XS-F22 — appareil du client emporté puis rendu, deux reçus.
vi.mock('../../api/savApi', () => ({
  default: {
    getGardeAppareil: vi.fn(),
    prendreAppareil: vi.fn(),
    rendreAppareil: vi.fn(),
    recuGardePdf: vi.fn(() => Promise.resolve({ data: new Blob() })),
  },
}))
vi.mock('../../utils/downloadBlob', () => ({ downloadBlob: vi.fn() }))

import savApi from '../../api/savApi'
import { downloadBlob } from '../../utils/downloadBlob'
import GardeAppareil from './GardeAppareil'

const garde = (plus = {}) => ({
  numero: 1, designation: 'Onduleur 5 kW', serie: 'SN-9', etat: '',
  pris_le: '2026-03-01T10:00:00Z', pris_par: 'Sami', rendu_le: null,
  rendu_par: '', jours: 7, ...plus,
})
const etat = (gardes, appareil = null) => ({
  data: { chez_nous: gardes.some((g) => !g.rendu_le), appareil, gardes },
})

describe('GardeAppareil', () => {
  beforeEach(() => vi.clearAllMocks())

  it('sans équipement lié : saisit l\'appareil puis l\'emporte', async () => {
    savApi.getGardeAppareil.mockResolvedValue(etat([]))
    savApi.prendreAppareil.mockResolvedValue(etat([garde()]))
    const user = userEvent.setup()
    render(<GardeAppareil ticketId={5} peutGerer />)
    await user.type(await screen.findByLabelText('Quel appareil ?'), 'Onduleur 5 kW')
    await user.click(screen.getByRole('button', { name: 'Emporter l\'appareil' }))
    expect(savApi.prendreAppareil).toHaveBeenCalledWith(
      5, { designation: 'Onduleur 5 kW', serie: '', etat: '' })
  })

  it('chez nous : jours gardés, reçu de prise, puis rendre', async () => {
    savApi.getGardeAppareil
      .mockResolvedValueOnce(etat([garde()]))
      .mockResolvedValue(etat([garde({ rendu_le: '2026-03-08T10:00:00Z' })]))
    savApi.rendreAppareil.mockResolvedValue({})
    const user = userEvent.setup()
    render(<GardeAppareil ticketId={5} peutGerer />)
    expect(await screen.findByText('Chez nous depuis 7 jours')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reçu de retour' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reçu de prise' }))
    expect(savApi.recuGardePdf).toHaveBeenCalledWith(5, 1, 'prise')
    expect(downloadBlob).toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Rendre l\'appareil' }))
    expect(savApi.rendreAppareil).toHaveBeenCalledWith(5)
    expect(await screen.findByText('Gardé 7 jours')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reçu de retour' })).toBeInTheDocument()
  })

  it('lecture seule : aucun geste proposé', async () => {
    savApi.getGardeAppareil.mockResolvedValue(etat([garde()]))
    render(<GardeAppareil ticketId={5} peutGerer={false} />)
    await screen.findByText('Chez nous depuis 7 jours')
    expect(screen.queryByRole('button', { name: /Rendre|Emporter/ })).not.toBeInTheDocument()
  })
})
