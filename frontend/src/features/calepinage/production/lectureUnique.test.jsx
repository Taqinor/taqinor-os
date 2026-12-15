/* ACAL2075 — à l'entrée en Expert, les trois lectures de `resultat/` de l'étape Résultats (onglet Production, bandeau de
   provenance, diagramme de pertes) passent par la lecture partagée : UNE requête pour les trois, pas trois. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      resultat: vi.fn(), exportCsv: vi.fn(), simuler: vi.fn(), diagrammeEnergie: vi.fn(), explications: vi.fn(),
    },
    moteur: { resultat: vi.fn() },
    parametres: { get: vi.fn(), update: vi.fn(), profilDepart: vi.fn() },
  },
}))
vi.mock('../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import calepinageApi from '../../../api/calepinageApi'
import PanneauProduction from './PanneauProduction'
import BandeauProvenanceProduction from './BandeauProvenanceProduction'
import DiagrammePertes from './DiagrammePertes'

beforeEach(() => {
  vi.clearAllMocks()
  calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
  calepinageApi.calepinages.exportCsv.mockResolvedValue({ data: '' })
  calepinageApi.parametres.get.mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup() })

describe('Lecture unique de resultat/ à l’entrée en Expert (ACAL2075)', () => {
  it('Production, bandeau de provenance et diagramme de pertes montés ensemble : une seule requête', async () => {
    calepinageApi.calepinages.resultat.mockResolvedValue(reponseContrat('calepinage', 'calepinage_resultat', 'exemple'))
    render(
      <MemoryRouter>
        <PanneauProduction calepinageId={7} />
        <BandeauProvenanceProduction calepinageId={7} />
        <DiagrammePertes calepinageId={7} />
      </MemoryRouter>,
    )
    await screen.findByTestId('calx65-bandeau')
    await waitFor(() => expect(screen.getByTestId('cal143-panneau')).toBeInTheDocument())
    expect(calepinageApi.calepinages.resultat).toHaveBeenCalledTimes(1)
  })
})
