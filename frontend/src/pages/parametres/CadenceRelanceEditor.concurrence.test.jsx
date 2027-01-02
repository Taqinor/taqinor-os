import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, act, cleanup, waitFor, fireEvent } from '@testing-library/react'

/* Deux personnes sur la même cadence : la ligne est relue avant d'écrire. */

vi.mock('../../api/parametresApi', () => ({
  default: {
    getMessages: vi.fn(async () => ({ data: [] })),
    getCadenceRelance: vi.fn(),
    updateCadenceRelanceEtape: vi.fn(async () => ({ data: {} })),
  },
}))

import parametresApi from '../../api/parametresApi'
import { ThemeProvider } from '../../design/ThemeProvider'
import { ConfirmProvider } from '../../providers/ConfirmProvider'
import CadenceRelanceEditor from './CadenceRelanceEditor'

const BARREAU = {
  id: 52, cadence: 'contact', ordre: 2, delai_jours: 0, delai_minutes: 3,
  heure_cible: null, canal: 'appel', libelle: 'Appel', template_cle: '',
  dimanche_ok: false, actif: true,
}
let servi = BARREAU

beforeEach(() => {
  servi = BARREAU
  parametresApi.getCadenceRelance.mockImplementation(async (cadence) => ({
    data: cadence === 'contact' ? [servi] : [],
  }))
  parametresApi.updateCadenceRelanceEtape.mockClear()
})
afterEach(() => cleanup())

describe('CadenceRelanceEditor — écritures concurrentes', () => {
  it('libellé changé entre-temps : demande quoi garder, dans les deux sens', async () => {
    await act(async () => {
      render(<ThemeProvider><ConfirmProvider><CadenceRelanceEditor /></ConfirmProvider></ThemeProvider>)
    })
    const champ = await screen.findByDisplayValue('Appel')
    servi = { ...BARREAU, libelle: 'Appel du collègue' }

    fireEvent.change(champ, { target: { value: 'Mon libellé' } })
    fireEvent.blur(champ)
    expect(await screen.findByText(/Appel du collègue/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ne pas enregistrer' }))
    await waitFor(() => expect(screen.queryByText(/Appel du collègue/)).toBeNull())
    expect(parametresApi.updateCadenceRelanceEtape).not.toHaveBeenCalled()
    expect(champ).toHaveValue('Mon libellé')

    fireEvent.blur(champ)
    fireEvent.click(await screen.findByRole('button', { name: 'Garder ma version' }))
    await waitFor(() => expect(parametresApi.updateCadenceRelanceEtape)
      .toHaveBeenCalledWith(52, { libelle: 'Mon libellé' }))
  })
})
