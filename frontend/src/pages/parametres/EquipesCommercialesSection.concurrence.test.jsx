import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'

/* Réglages d'attribution : l'équipe est relue avant d'écrire. */

vi.mock('../../api/crmApi', () => ({
  default: {
    getEquipes: vi.fn(), saveReglagesDispatch: vi.fn(async () => ({ data: {} })),
    getReglesAttribution: vi.fn(async () => ({ data: [] })),
  },
}))

import crmApi from '../../api/crmApi'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import EquipesCommercialesSection from './EquipesCommercialesSection'

const EQUIPE = { id: 4, nom: 'Sud', membres: [9], membres_detail: [{ id: 9, username: 'karim' }], responsable: null, confirmation_responsable: true, delai_attribution_minutes: 10 }
let servie = EQUIPE

beforeEach(() => {
  servie = EQUIPE
  crmApi.getEquipes.mockImplementation(async () => ({ data: [servie] }))
  crmApi.saveReglagesDispatch.mockClear()
})
afterEach(() => cleanup())

const monter = async () => {
  render(
    <MemoryRouter><ThemeProvider><ConfirmProvider>
      <EquipesCommercialesSection />
    </ConfirmProvider></ThemeProvider></MemoryRouter>,
  )
  return screen.findByLabelText(/Délai avant attribution/)
}
const saisir = (champ, valeur) => {
  fireEvent.change(champ, { target: { value: valeur } })
  fireEvent.blur(champ, { target: { value: valeur } })
}

describe('EquipesCommercialesSection — réglages d’attribution', () => {
  it('délai changé entre-temps : demande quoi garder, dans les deux sens', async () => {
    const delai = await monter()
    servie = { ...EQUIPE, delai_attribution_minutes: 45 }
    saisir(delai, '30')
    fireEvent.click(await screen.findByRole('button', { name: 'Ne pas enregistrer' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Garder ma version' })).toBeNull())
    expect(crmApi.saveReglagesDispatch).not.toHaveBeenCalled()

    saisir(delai, '30')
    fireEvent.click(await screen.findByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(crmApi.saveReglagesDispatch)
      .toHaveBeenCalledWith(4, { delai_minutes: 30 }))
  })

  it('un délai impossible se dit sous le champ et ne part pas', async () => {
    const delai = await monter()
    saisir(delai, '900')
    expect(await screen.findByTestId('erreur-delai_minutes')).toHaveTextContent('Un nombre entre 1 et 480.')
    expect(crmApi.saveReglagesDispatch).not.toHaveBeenCalled()
  })

  it('un réglage refusé se lit sous ce réglage, pas en tête de carte', async () => {
    await monter()
    crmApi.saveReglagesDispatch.mockRejectedValueOnce({
      response: { status: 400, data: { commercial_par_defaut: ['Ce compte est inactif.'] } },
    })
    fireEvent.change(screen.getByLabelText('Commercial par défaut'), { target: { value: '9' } })
    expect(await screen.findByTestId('erreur-commercial_par_defaut')).toHaveTextContent('Ce compte est inactif.')
    expect(screen.getAllByText('Ce compte est inactif.')).toHaveLength(1)
  })
})
