// Nouveau fichier car : seul test qui passe par le VRAI client HTTP (les écrans le simulent)
import { afterEach, describe, expect, it, vi } from 'vitest'
import api from '../../api/axios'
import installationsApi from '../../api/installationsApi'
import { toastError } from '../../lib/toast'

/* Verdict 3 (A3) — le refus d'un glisser s'affichait deux fois : le bandeau de l'écran
   et la bulle d'erreur commune, posée par-dessus son bouton « Fermer ». */
vi.mock('../../lib/toast', async (original) => ({ ...(await original()), toastError: vi.fn() }))

const adaptateur = api.defaults.adapter
afterEach(() => { api.defaults.adapter = adaptateur; vi.clearAllMocks() })

describe('deplacerChantier', () => {
  const refuser = (vu) => {
    api.defaults.adapter = (config) => {
      vu.push(config)
      return Promise.reject(Object.assign(new Error('409'), { config, response: { status: 409, data: { statut: ['Refusé.'] }, config, headers: {} } }))
    }
  }
  it('refus du serveur : rendu à l’écran, sans bulle d’erreur', async () => {
    const vu = []
    refuser(vu)
    await expect(installationsApi.deplacerChantier(7, 'planifie')).rejects.toMatchObject({ response: { status: 409 } })
    expect(vu[0]).toMatchObject({ method: 'patch', url: expect.stringMatching(/\/installations\/chantiers\/7\/$/) })
    expect(JSON.parse(vu[0].data)).toEqual({ statut: 'planifie' })
    expect(toastError).not.toHaveBeenCalled()
  })
  it('témoin : la même requête sans cette route garde la bulle commune', async () => {
    refuser([])
    await expect(installationsApi.updateInstallation(7, { statut: 'planifie' })).rejects.toBeTruthy()
    expect(toastError).toHaveBeenCalledTimes(1)
  })
})
