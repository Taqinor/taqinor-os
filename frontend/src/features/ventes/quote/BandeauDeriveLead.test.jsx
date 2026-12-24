// QJR589 (contrat QJR505 `devis_reappliquer_lead.json`) — la bannière de
// dérive lead → devis : libellés français, deux gestes qui la résolvent, et
// « Réviser » seulement sur un devis figé. La réponse simulée est l'exemple
// COMMITTÉ du contrat (PACT10).
//
// Run : npx vitest run src/features/ventes/quote/BandeauDeriveLead.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { exempleContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/ventesApi', () => ({
  default: {
    reappliquerLeadDevis: vi.fn(),
    acquitterDeriveDevis: vi.fn(),
  },
}))

import ventesApi from '../../../api/ventesApi'
import BandeauDeriveLead from './BandeauDeriveLead'

const REPRIS = exempleContrat('ventes', 'devis_reappliquer_lead')
const GARDE = exempleContrat('ventes', 'devis_reappliquer_lead', 'exemple_garder')

beforeEach(() => {
  vi.clearAllMocks()
  ventesApi.reappliquerLeadDevis.mockResolvedValue({ data: REPRIS })
  ventesApi.acquitterDeriveDevis.mockResolvedValue({ data: GARDE })
})

describe('QJR589 — bannière de dérive lead → devis', () => {
  it('nomme les champs en français et propose les deux gestes', () => {
    render(<BandeauDeriveLead devisId={413} statut="brouillon"
                              champs={['facture_hiver', 'ville_reference']} />)
    const bandeau = screen.getByTestId('lead-valeurs-modifiees')
    expect(bandeau.textContent).toMatch(/facture d’hiver, ville de rattachement/)
    expect(screen.getByRole('button', { name: 'Reprendre les valeurs du lead' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Garder les valeurs du devis' })).toBeTruthy()
  })

  it('« Reprendre » appelle reappliquer-lead puis masque la bannière', async () => {
    const onResolu = vi.fn()
    render(<BandeauDeriveLead devisId={413} statut="envoye" champs={['facture_hiver']}
                              onResolu={onResolu} />)
    expect(screen.getByTestId('lead-valeurs-modifiees').textContent)
      .toMatch(/le client verra la version corrigée/)
    await userEvent.click(screen.getByRole('button', { name: 'Reprendre les valeurs du lead' }))
    await waitFor(() => expect(ventesApi.reappliquerLeadDevis).toHaveBeenCalledWith(413))
    expect(onResolu).toHaveBeenCalledWith(REPRIS)
    expect(screen.queryByTestId('lead-valeurs-modifiees')).toBeNull()
    expect(ventesApi.acquitterDeriveDevis).not.toHaveBeenCalled()
  })

  it('longueur de câble inhabituelle : les deux totaux sont montrés, rien ne se passe sans confirmation', async () => {
    const refus = exempleContrat('ventes', 'devis_reappliquer_lead', 'exemple_409_total')
    const dialogue = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    ventesApi.reappliquerLeadDevis.mockImplementation((id, corps) => (corps
      ? Promise.resolve({ data: REPRIS }) : Promise.reject({ response: { status: 409, data: refus } })))
    const onResolu = vi.fn()
    render(<BandeauDeriveLead devisId={413} statut="brouillon" champs={['facture_hiver']} onResolu={onResolu} />)
    const reprendre = () => screen.getByRole('button', { name: 'Reprendre les valeurs du lead' })
    await userEvent.click(reprendre())
    const texte = String(dialogue.mock.calls[0][0]).replace(/\s/g, ' ')
    expect(texte).toMatch(/Total actuel : 66 900,00 MAD TTC\. Nouveau total : 111 800,00 MAD TTC\./)
    expect(ventesApi.reappliquerLeadDevis).toHaveBeenCalledTimes(1)
    expect(onResolu).not.toHaveBeenCalled()
    await userEvent.click(reprendre())
    await waitFor(() => expect(onResolu).toHaveBeenCalledWith(REPRIS))
    expect(ventesApi.reappliquerLeadDevis).toHaveBeenLastCalledWith(413, { total_confirme: refus.nouveau_total_ttc })
  })

  it('« Garder » appelle acquitter-derive', async () => {
    render(<BandeauDeriveLead devisId={413} statut="brouillon" champs={['facture_hiver']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Garder les valeurs du devis' }))
    await waitFor(() => expect(ventesApi.acquitterDeriveDevis).toHaveBeenCalledWith(413))
    expect(screen.queryByTestId('lead-valeurs-modifiees')).toBeNull()
  })

  it('accepté : lien « Réviser », aucun des deux gestes', async () => {
    const onReviser = vi.fn()
    render(<BandeauDeriveLead devisId={414} statut="accepte" champs={['facture_hiver']}
                              onReviser={onReviser} />)
    expect(screen.queryByRole('button', { name: /Reprendre les valeurs du lead/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Garder les valeurs du devis/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Réviser' }))
    expect(onReviser).toHaveBeenCalled()
  })

  it('un échec serveur est dit, la bannière reste', async () => {
    ventesApi.reappliquerLeadDevis.mockRejectedValue({
      response: { status: 409, data: exempleContrat('ventes', 'devis_reappliquer_lead', 'exemple_409') },
    })
    render(<BandeauDeriveLead devisId={413} statut="brouillon" champs={['facture_hiver']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Reprendre les valeurs du lead' }))
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByTestId('lead-valeurs-modifiees')).toBeTruthy()
  })

  // R46-2 / ACAL2133 (rejeu 11) — la reprise répondait 200, puis l'alerte « La réponse n'est pas arrivée… » venait
  // d'un APERÇU (POST sans écriture) resté en vol pendant que le serveur recalculait : il ne se dit plus écriture expirée.
  it('R46-2 / ACAL2133 — un aperçu expiré pendant la reprise ne dit pas « La réponse n’est pas arrivée »', async () => {
    const axios = (await vi.importActual('../../../api/axios')).default
    const { toast } = await import('sonner')
    const alerte = vi.spyOn(toast, 'error')
    const adaptateur = axios.defaults.adapter
    axios.defaults.adapter = (config) => Promise.reject(Object.assign(new Error('timeout of 20000ms exceeded'),
      { code: 'ECONNABORTED', config, isAxiosError: true }))
    const vrai = (await vi.importActual('../../../api/ventesApi')).default
    for (const apercu of ['apercuConception', 'economieCiPreview', 'economiePompagePreview', 'etudeCiPreview']) {
      await expect(vrai[apercu]({})).rejects.toMatchObject({ code: 'ECONNABORTED' })
    }
    axios.defaults.adapter = adaptateur
    expect(alerte.mock.calls.flat().join(' ')).not.toMatch(/La réponse n'est pas arrivée/)
    alerte.mockRestore()
  })

  // R45-5 / ACAL1228 (rejeu 10) — la reprise recalcule le devis : le timeout global de 20 s l'avortait (toast « la réponse
  // n'est pas arrivée », bandeau maintenu). Elle a le délai des recalculs de devis et montre son état pendant l'attente.
  it('R45-5 / ACAL1228 — « Reprendre » a le délai d’un recalcul de devis et se dit « en cours » pendant l’attente', async () => {
    const axios = (await vi.importActual('../../../api/axios')).default
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: REPRIS })
    const vrai = (await vi.importActual('../../../api/ventesApi')).default
    await vrai.reappliquerLeadDevis(413)
    expect(post).toHaveBeenCalledWith('/ventes/devis/413/reappliquer-lead/', {}, expect.objectContaining({ timeout: 120000 }))
    post.mockRestore()

    let repondre
    ventesApi.reappliquerLeadDevis.mockReturnValue(new Promise((r) => { repondre = r }))
    render(<BandeauDeriveLead devisId={413} statut="brouillon" champs={['facture_hiver']} />)
    await userEvent.click(screen.getByRole('button', { name: 'Reprendre les valeurs du lead' }))
    const enCours = await screen.findByRole('button', { name: 'Reprise des valeurs du lead en cours…' })
    expect(enCours).toBeDisabled()
    expect(enCours).toHaveAttribute('aria-busy', 'true')
    repondre({ data: REPRIS })
    await waitFor(() => expect(screen.queryByTestId('lead-valeurs-modifiees')).toBeNull())
  })

  it('aucune dérive → rien', () => {
    const { container } = render(<BandeauDeriveLead devisId={413} statut="brouillon" champs={[]} />)
    expect(container.textContent).toBe('')
  })
})
