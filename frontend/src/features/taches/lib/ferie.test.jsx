import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import SelecteurQuand from '../ui/SelecteurQuand'
import { oublierFeries } from './ferie'

const api = vi.hoisted(() => ({ lireAgenda: vi.fn() }))
vi.mock('../../../api/tachesApi', async (importOriginal) => ({ ...(await importOriginal()), ...api }))

describe('PT-7 — « lun. 11 · férié » sur « La semaine prochaine »', () => {
  const jour = (ferie) => ({ data: { jours: [{ jour: '2027-01-11', ouvre: !ferie, ferie }] } })
  const onChoisir = vi.fn()
  const monter = () => render(<SelecteurQuand valeur={{ jour_prevu: null }} aujourdhui="2027-01-05" onChoisir={onChoisir} />)
  const tuile = () => screen.getByRole('radio', { name: /^La semaine prochaine/ })
  beforeEach(() => { oublierFeries(); vi.clearAllMocks() })

  it('le dit avant de choisir ; le jour reste choisissable ; lu une seule fois', async () => {
    api.lireAgenda.mockResolvedValue(jour(true))
    const { unmount } = monter()
    await waitFor(() => expect(tuile()).toHaveTextContent('lun. 11 · férié'))
    expect(api.lireAgenda).toHaveBeenCalledWith({ du: '2027-01-11', au: '2027-01-11' })
    fireEvent.click(tuile())
    expect(onChoisir).toHaveBeenCalledWith(expect.objectContaining({ jour_prevu: '2027-01-11' }))
    unmount()
    monter()
    await waitFor(() => expect(tuile()).toHaveTextContent('· férié'))
    expect(api.lireAgenda).toHaveBeenCalledTimes(1)
  })

  it('un jour ordinaire, ou une lecture en échec, ne dit rien', async () => {
    api.lireAgenda.mockRejectedValueOnce(new Error('réseau'))
    const { unmount } = monter()
    await waitFor(() => expect(api.lireAgenda).toHaveBeenCalledTimes(1))
    expect(tuile()).not.toHaveTextContent('férié')
    unmount()
    api.lireAgenda.mockResolvedValue(jour(false)) // l'échec n'est pas gardé : on redemande
    monter()
    await waitFor(() => expect(api.lireAgenda).toHaveBeenCalledTimes(2))
    expect(tuile()).not.toHaveTextContent('férié')
  })
})
