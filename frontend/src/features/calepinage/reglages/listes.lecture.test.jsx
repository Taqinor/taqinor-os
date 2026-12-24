/* Lot 69 — Gabarits et Systèmes de fixation : une relecture en échec garde la liste, dite « pas à jour ». */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'

const api = { gabarits: vi.fn(), fixation: vi.fn(), modifier: vi.fn() }
vi.mock('../../../api/calepinageApi', () => ({
  default: {
    gabarits: { liste: (...a) => api.gabarits(...a), modifier: (...a) => api.modifier(...a) },
    systemesFixation: { liste: (...a) => api.fixation(...a), modifier: (...a) => api.modifier(...a) },
  },
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

const { default: ReglagesGabarits } = await import('./ReglagesGabarits')
const { default: ReglagesFixation } = await import('./ReglagesFixation')

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe.each([
  ['Gabarits', ReglagesGabarits, 'gabarits', 'gabarits_dossier_reglementaire', 'acal242-liste'],
  ['Fixation', ReglagesFixation, 'fixation', 'calepinage_systemes_fixation', 'acal559-liste'],
])('%s — lecture en échec', (_, Ecran, cle, contrat, liste) => {
  const donnees = () => ({ data: exempleContrat('calepinage', contrat) })

  it('première lecture ratée : « Réessayer », jamais « Aucun »', async () => {
    api[cle].mockRejectedValueOnce(new Error('x')).mockResolvedValue(donnees())
    render(<ConfirmProvider><Ecran /></ConfirmProvider>)
    const bouton = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.queryByText(/^Aucun (gabarit déposé|système de fixation)/)).toBeNull()
    fireEvent.click(bouton)
    expect(await screen.findByTestId(liste)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('relecture ratée après un geste : la liste reste, dite « pas à jour »', async () => {
    api[cle].mockResolvedValueOnce(donnees()).mockRejectedValue(new Error('x'))
    api.modifier.mockResolvedValue({ data: {} })
    render(<ConfirmProvider><Ecran /></ConfirmProvider>)
    await screen.findByTestId(liste)
    fireEvent.click(screen.getAllByRole('button', { name: /Désactiver|Activer|Réactiver/ })[0])
    await waitFor(() => expect(screen.getByText(/pas à jour/)).toBeInTheDocument())
    expect(screen.getByTestId(liste)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeInTheDocument()
  })
})
