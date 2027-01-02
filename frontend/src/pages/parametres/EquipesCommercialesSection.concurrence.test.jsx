import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'

/* Réglages d'attribution : l'équipe est relue avant d'écrire. */

vi.mock('../../api/crmApi', () => ({
  default: { getEquipes: vi.fn(), saveReglagesDispatch: vi.fn(async () => ({ data: {} })) },
}))
vi.mock('./ReglesAttributionEditor', () => ({
  default: ({ equipe, onSaveReglages }) => (
    <button type="button" onClick={() => onSaveReglages(equipe, { delai_minutes: 30 })}>Régler</button>
  ),
}))

import crmApi from '../../api/crmApi'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../design/ThemeProvider'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import EquipesCommercialesSection from './EquipesCommercialesSection'

const EQUIPE = { id: 4, nom: 'Sud', membres: [], responsable: null, delai_attribution_minutes: 10 }
let servie = EQUIPE

beforeEach(() => {
  servie = EQUIPE
  crmApi.getEquipes.mockImplementation(async () => ({ data: [servie] }))
  crmApi.saveReglagesDispatch.mockClear()
})
afterEach(() => cleanup())

describe('EquipesCommercialesSection — écritures concurrentes', () => {
  it('délai changé entre-temps : demande quoi garder, dans les deux sens', async () => {
    render(
      <MemoryRouter><ThemeProvider><ConfirmProvider>
        <EquipesCommercialesSection />
      </ConfirmProvider></ThemeProvider></MemoryRouter>,
    )
    const regler = await screen.findByRole('button', { name: 'Régler' })
    servie = { ...EQUIPE, delai_attribution_minutes: 45 }

    fireEvent.click(regler)
    fireEvent.click(await screen.findByRole('button', { name: 'Ne pas enregistrer' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Garder ma version' })).toBeNull())
    expect(crmApi.saveReglagesDispatch).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Régler' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(crmApi.saveReglagesDispatch)
      .toHaveBeenCalledWith(4, { delai_minutes: 30 }))
  })
})
