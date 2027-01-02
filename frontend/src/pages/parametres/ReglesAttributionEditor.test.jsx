import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import ReglesAttributionEditor from './ReglesAttributionEditor'

const REGLE = { id: 1, villes: 'Rabat', membre: 4, actif: true, ordre: 0 }
const api = vi.hoisted(() => ({ getReglesAttribution: vi.fn(), saveRegleAttribution: vi.fn() }))
vi.mock('../../api/crmApi', () => ({ default: api }))
vi.mock('../../features/crm/useCanaux', () => ({ default: () => ({ options: [] }) }))

describe('règle d’attribution : bouton au changement, refus sous le champ, deux personnes', () => {
  it('joue les trois cas sur les villes', async () => {
    const user = userEvent.setup()
    let villes = 'Rabat'
    api.getReglesAttribution.mockImplementation(() => Promise.resolve({ data: [{ ...REGLE, villes }] }))
    api.saveRegleAttribution.mockResolvedValue({ data: {} })
    api.saveRegleAttribution.mockRejectedValueOnce({
      response: { status: 400, data: { villes: ['Ville inconnue.'] } } })
    render(
      <ConfirmProvider>
        <ReglesAttributionEditor
          equipe={{ id: 7, nom: 'Casa', confirmation_responsable: true, membres: [4] }}
          assignables={[{ id: 4, username: 'nadia' }]} onSaveReglages={vi.fn()} />
      </ConfirmProvider>,
    )
    const ligne = await screen.findByTestId('regle-attribution')
    const champ = within(ligne).getByDisplayValue('Rabat')
    const bouton = () => within(ligne).queryByRole('button', { name: 'Enregistrer' })
    expect(bouton()).toBeNull()
    await user.type(champ, 'x')
    await user.click(bouton())
    expect(await within(ligne).findByTestId('erreur-villes')).toHaveTextContent('Ville inconnue.')
    expect(champ).toHaveValue('Rabatx')

    villes = 'Salé'
    await new Promise((r) => setTimeout(r, 450)) // le bouton maison ignore un 2e clic
    await user.click(bouton())
    await user.click(await screen.findByRole('button', { name: 'Ne pas enregistrer' }))
    expect(api.saveRegleAttribution).toHaveBeenCalledTimes(1)
    await new Promise((r) => setTimeout(r, 450))
    await user.click(bouton())
    await user.click(await screen.findByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(api.saveRegleAttribution).toHaveBeenLastCalledWith(1, { villes: 'Rabatx' }))
  })
})
