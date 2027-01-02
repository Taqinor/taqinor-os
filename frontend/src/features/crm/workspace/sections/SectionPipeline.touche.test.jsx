// Nouveau fichier car : remplace la ligne de touche par une doublure pour lire les propriétés reçues ; les autres
// SectionPipeline.* la montent en vrai.
// L5F-206 — fige les propriétés que `RelanceEtapeRow` reçoit depuis le Suivi
// commercial (SectionPipeline -> CadenceFrise), avant de sortir le bloc de
// cadence. La ligne de touche est simulée ; la frise est la vraie.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { exempleContrat } from '../../../../test/fixtures/contractSamples'
import { initState } from '../draftCore'
import SectionPipeline from './SectionPipeline'

const recu = vi.hoisted(() => ({ props: null }))

vi.mock('../../relances/RelanceEtapeRow', () => ({
  default: (props) => { recu.props = props; return <div data-testid="ligne-touche" /> },
}))
vi.mock('../../../../api/crmApi', async () => (await import('../../../../test/sectionPipelineMocks')).crmApiPipeline())
vi.mock('../../../../ui/confirm', async () => (await import('../../../../test/sectionPipelineMocks')).confirmToastMock())

import crmApi from '../../../../api/crmApi'

const ETAPE = exempleContrat('crm', 'relance_etape_v2').results[0]
const REF_DATA = { users: [], tagOptions: [], motifOptions: [] }

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  recu.props = null
})

describe('SectionPipeline — propriétés reçues par RelanceEtapeRow (L5F-206)', () => {
  it('reçoit exactement ces propriétés, et son geste recharge la frise et la fiche', async () => {
    const etape = { ...ETAPE, statut: 'a_faire', overdue: true, due_date: '2020-01-01' }
    crmApi.getRelanceEtapesLead.mockResolvedValue({ data: { count: 1, results: [etape] } })
    const onRelanceChanged = vi.fn()
    render(
      <SectionPipeline
        state={initState({ lead: { id: 77 }, mode: 'edit' })} setField={vi.fn()} errors={{}}
        refData={{ ...REF_DATA, onRelanceChanged }}
      />,
    )
    await screen.findByTestId('ligne-touche')

    expect(Object.keys(recu.props).sort()).toEqual([
      'busyId', 'compact', 'enAvance', 'etape', 'onFait', 'onOuvrirMessage', 'onPieceRecue',
      'onReporter', 'onSauter', 'onVisiteChanged', 'panneauAppelInitial',
    ])
    expect(recu.props).toMatchObject({
      etape, busyId: null, compact: true, enAvance: false, panneauAppelInitial: false,
    })

    const lectures = crmApi.getRelanceEtapesLead.mock.calls.length
    act(() => { recu.props.onVisiteChanged() })
    expect(onRelanceChanged).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(crmApi.getRelanceEtapesLead.mock.calls.length).toBeGreaterThan(lectures))
  })
})
