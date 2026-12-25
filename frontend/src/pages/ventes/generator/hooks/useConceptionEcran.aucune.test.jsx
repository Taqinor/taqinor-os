// Nouveau fichier car : aucun module de test ne couvre le hook useConceptionEcran seul (les autres le montent via l'écran devis).
// Lead neuf : le serveur répond 200 `exemple_aucune` (contrat conception_lead.json) — rien de rangé, aperçu sur les seules colonnes.
import { describe, it, expect, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

import { documentContrat, exempleContrat } from '../../../../test/fixtures/contractSamples'

vi.mock('../../../../api/ventesApi', () => ({
  default: { getConceptionLead: vi.fn(), apercuConception: vi.fn(() => new Promise(() => {})) },
}))

import ventesApi from '../../../../api/ventesApi'
import { useConceptionEcran } from './useConceptionEcran'

describe('useConceptionEcran — lead sans conception (200 « aucune »)', () => {
  it('rien de rangé (servie nulle), aperçu demandé sur les seules colonnes du lead, un seul GET', async () => {
    ventesApi.getConceptionLead.mockResolvedValue({ data: exempleContrat('ventes', 'conception_lead', 'exemple_aucune') })
    const { result } = renderHook(() => useConceptionEcran({ leadId: 7, corps: null }))
    await waitFor(() => expect(ventesApi.apercuConception).toHaveBeenCalled())
    expect(ventesApi.getConceptionLead).toHaveBeenCalledTimes(1)
    expect(result.current.servie).toBeNull()
    expect(ventesApi.apercuConception.mock.calls[0][0]).toMatchObject({ lead: 7, entrees: {}, imposes: {} })
  })

  it('Lot 69 — calcul en file (200 « en_calcul ») : rien de rangé non plus, l’aperçu est demandé (jamais « N/A »)', async () => {
    ventesApi.getConceptionLead.mockResolvedValue({ data: exempleContrat('ventes', 'conception_lead', 'exemple_en_calcul') })
    const { result } = renderHook(() => useConceptionEcran({ leadId: 8, corps: null }))
    await waitFor(() => expect(ventesApi.apercuConception.mock.calls.map(([corps]) => corps?.lead)).toContain(8))
    expect(result.current.servie).toBeNull()
  })
})

describe('useConceptionEcran — délai après un changement de lead', () => {
  it('l’aperçu du lead précédent n’est jamais repris sous le suivant', async () => {
    const apercu = documentContrat('ventes', 'conception_lead').apercu.reponse
    ventesApi.getConceptionLead.mockResolvedValue({ data: exempleContrat('ventes', 'conception_lead', 'exemple_aucune') })
    ventesApi.apercuConception.mockResolvedValue({ data: apercu })
    const { result, rerender } = renderHook(({ leadId }) => useConceptionEcran({ leadId, corps: null }),
      { initialProps: { leadId: 7 } })
    await waitFor(() => expect(result.current.conception).not.toBeNull(), { timeout: 3000 })
    ventesApi.apercuConception.mockRejectedValue({ code: 'ECONNABORTED' })
    rerender({ leadId: 9 })
    await waitFor(() => expect(result.current.delai).toBe(true), { timeout: 3000 })
    expect(result.current.conception).toBeNull()
    expect(result.current.perimee).toBeNull()
  })
})

describe('useConceptionEcran — sans lead, changement de client', () => {
  it('l’étude du client précédent (autre ville) n’est plus « à jour »', async () => {
    const apercu = documentContrat('ventes', 'conception_lead').apercu.reponse
    ventesApi.apercuConception.mockResolvedValue({ data: apercu })
    const corps = (client) => ({ lead: null, client, entrees: { type_installation: 'residentiel', facture_hiver: 900 }, imposes: {} })
    const { result, rerender } = renderHook(({ client }) => useConceptionEcran({ leadId: null, corps: corps(client) }),
      { initialProps: { client: 1 } })
    await waitFor(() => expect(result.current.conception).not.toBeNull(), { timeout: 3000 })
    expect(result.current.aJour).toBe(true)
    ventesApi.apercuConception.mockImplementation(() => new Promise(() => {}))
    rerender({ client: 2 })
    expect(result.current.aJour).toBe(false)
  })
})
