// TP-46 — « Dernière modification : qui, quand » : vraie ou absente.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../api/parametresApi', () => ({
  default: { getAuditDernieres: vi.fn() },
}))
const droits = vi.hoisted(() => ({ journal: true, palier: true }))
vi.mock('../../hooks/useHasPermission', () => ({
  useHasPermission: () => droits.journal,
  useIsAdminOrResponsable: () => droits.palier,
}))

import contrat from '../../../../backend/django_core/apps/parametres/contract_samples/journal_dernieres.json'
import parametresApi from '../../api/parametresApi'
import DerniereModification from './DerniereModification'

const ouvrir = (onglet) => render(
  <MemoryRouter><DerniereModification onglet={onglet} /></MemoryRouter>)

describe('DerniereModification (TP-46)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    droits.journal = true
    droits.palier = true
    parametresApi.getAuditDernieres.mockResolvedValue({ data: contrat.exemple })
  })

  it('dit qui et quand, avec le lien vers l’historique', async () => {
    ouvrir('societe')
    expect(await screen.findByText(/Dernière modification : Reda, /))
      .toBeInTheDocument()
    expect(screen.getByRole('link', { name: "Voir l'historique" }))
      .toHaveAttribute('href', '/parametres/journal?onglet=societe')
  })

  it('aucune trace pour cet écran : rien', async () => {
    const { container } = ouvrir('stock')
    await waitFor(() => expect(parametresApi.getAuditDernieres).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })

  it.each(['journal', 'palier'])('sans le droit (%s) : rien, sans lecture', (d) => {
    droits[d] = false
    const { container } = ouvrir('societe')
    expect(container).toBeEmptyDOMElement()
    expect(parametresApi.getAuditDernieres).not.toHaveBeenCalled()
  })
})
