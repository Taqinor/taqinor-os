import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/installationsApi', () => ({ default: { planifierPose: vi.fn() } }))

import installationsApi from '../../../api/installationsApi'
import ReplanifierTelephone from './ReplanifierTelephone'

describe('ReplanifierTelephone', () => {
  it('une date passée se refuse en clair, sans le nom technique du champ', async () => {
    installationsApi.planifierPose.mockRejectedValue({ response: { status: 409, data: exempleContrat('installations', 'chantier_planifier_pose', 'exemple_409_date_passee') } })
    render(<ReplanifierTelephone id={12} journee={{ date_prevue: '2026-12-29' }} onFait={() => {}} onFermer={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer la date' }))
    const refus = await screen.findByRole('alert')
    expect(refus).toHaveTextContent("La date est passée ; choisissez aujourd'hui ou plus tard.")
    expect(refus).not.toHaveTextContent(/date_pose/)
  })
})
