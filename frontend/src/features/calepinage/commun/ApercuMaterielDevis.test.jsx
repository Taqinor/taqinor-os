/* Rejeu 29 (d) — la raison du calibre de l'onduleur (`onduleur_raison`, contrat `calepinage_apercu_devis.json`) dite
   à côté de l'onduleur que le devis portera : la phrase servie telle quelle, rien quand le serveur n'en sert pas. */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/calepinageApi', () => ({ default: { calepinages: { apercuDevis: vi.fn() } } }))

import calepinageApi from '../../../api/calepinageApi'
import ApercuMaterielDevis from './ApercuMaterielDevis'

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('Rejeu 29 (d) — la raison du calibre de l’onduleur, servie par l’aperçu du devis', () => {
  it('dit la phrase servie à côté de l’onduleur de son option, rien sur une option sans raison', async () => {
    const apercu = exempleContrat('calepinage', 'calepinage_apercu_devis')
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: apercu })
    render(<ApercuMaterielDevis calepinageId={7} />)
    const raison = await screen.findByText(apercu.options[0].onduleur_raison)
    expect(raison).toHaveAttribute('data-zone', 'apercu-onduleur-raison')
    expect(raison).toHaveAttribute('role', 'status')
    const lignes = screen.getAllByRole('listitem')
    expect(within(lignes[0]).getByText(apercu.options[0].onduleur_raison)).toBeTruthy()
    expect(lignes.slice(1).every((li) => !li.querySelector('[data-zone="apercu-onduleur-raison"]'))).toBe(true)
  })

  it('aucune raison servie : aucune phrase', async () => {
    const apercu = exempleContrat('calepinage', 'calepinage_apercu_devis', 'exemple_brouillon')
    calepinageApi.calepinages.apercuDevis.mockResolvedValue({ data: apercu })
    const { container } = render(<ApercuMaterielDevis calepinageId={7} />)
    await screen.findByText('Le devis portera :')
    expect(container.querySelector('[data-zone="apercu-onduleur-raison"]')).toBeNull()
  })
})
