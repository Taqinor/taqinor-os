/* L5F-236 — le bandeau dit « Modifié » dès la frappe, puis « Enregistrement… », puis « ✓ Enregistré » après la réponse.
   Nouveau fichier car : aucun fichier de la fiche ne suit les trois états avec un serveur qui retient sa réponse. */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderLeadWorkspace, serveurFichesVersionnees } from '../../../test/leadWorkspaceHarness'
import { LEAD_A, installerHooksLeadWorkspace } from '../../../test/leadWorkspaceMocks'
import { screen, fireEvent, waitFor, act } from '@testing-library/react'
import crmApi from '../../../api/crmApi'
import { toast } from '../../../ui/Toaster'
import { toastError } from '../../../lib/toast'
import { voice } from '../../../lib/voice'

vi.mock('../../../pages/crm/leads/LeadDevisPanel', () => ({ default: () => null }))
vi.mock('../../../pages/crm/leads/SigneDialog', () => ({ default: () => null }))
vi.mock('./IdentityRail', () => ({ default: () => null }))
vi.mock('../../../api/crmApi', async () => (await import('../../../test/leadWorkspaceMocks')).crmApiSections())

installerHooksLeadWorkspace()
beforeEach(() => { sessionStorage.clear(); localStorage.clear(); toast.dismiss() })

const FICHE = { ...LEAD_A, ville: 'Fès', lock_version: 7 }
const etat = () => document.querySelector('.lw-bandeau-droite .lw-etat')

async function ouvrir() {
  renderLeadWorkspace({ lead: FICHE })
  await waitFor(() => expect(crmApi.getLead).toHaveBeenCalled())
  await act(async () => {})
}

describe('L5F-236 — l’état d’enregistrement dans le bandeau', () => {
  it('au repos, la fiche lue dit « ✓ Enregistré »', async () => {
    serveurFichesVersionnees(FICHE)
    await ouvrir()
    expect(etat()).toHaveTextContent('✓ Enregistré')
    expect(etat()).toHaveClass('lw-etat--enregistre')
  })

  it('« Modifié » dès la frappe, « Enregistrement… » à l’envoi, « ✓ Enregistré » seulement après la réponse', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    const laisserRepondre = serveur.retenirReponse()
    await ouvrir()
    vi.useFakeTimers()
    try {
      fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
      await act(() => vi.advanceTimersByTimeAsync(100))
      expect(etat()).toHaveTextContent('Modifié')
      expect(etat()).not.toHaveTextContent('Enregistr')
      await act(() => vi.advanceTimersByTimeAsync(1500))
      expect(etat()).toHaveTextContent('Enregistrement…')
      await act(() => vi.advanceTimersByTimeAsync(5000))
      expect(screen.queryByText('✓ Enregistré')).toBeNull()
      await act(async () => { laisserRepondre(); await vi.advanceTimersByTimeAsync(100) })
      expect(etat()).toHaveTextContent('✓ Enregistré')
    } finally {
      vi.useRealTimers()
    }
  })

  it('une fiche jamais relue ne se dit pas enregistrée', async () => {
    crmApi.getLead.mockRejectedValue({ response: { status: 503 } })
    renderLeadWorkspace({ lead: FICHE })
    await screen.findByText(/La fiche n’a pas pu être relue/)
    expect(screen.queryByText('✓ Enregistré')).toBeNull()
  })

  it('en échec : « Non enregistré » lisible, avec « Réessayer »', async () => {
    serveurFichesVersionnees(FICHE).horsLigne = false
    await ouvrir()
    crmApi.updateLead.mockRejectedValueOnce({ response: { status: 503 } })
    fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
    await waitFor(() => expect(etat()).toHaveTextContent('Non enregistré'), { timeout: 4000 })
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeEnabled()
  })

  it('en conflit : « Conflit à choisir » lisible, sans « Réessayer » à côté du bandeau qui fait choisir', async () => {
    const serveur = serveurFichesVersionnees(FICHE)
    await ouvrir()
    serveur.ecrireAilleurs({ ville: 'Agadir' })
    fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
    await waitFor(() => expect(etat()).toHaveTextContent('Conflit à choisir'), { timeout: 4000 })
    expect(screen.getByRole('button', { name: 'Garder la mienne' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull()
  })
})

// D6 / L5F-140 — les bulles d'erreur à l'écran.
const bulles = () => toast.getToasts().filter((b) => b.type === 'error').map((b) => b.title)

describe('D6 — une panne d’enregistrement ne dit qu’un message', () => {
  it('une seule bulle pendant la panne, aucune à côté de « ✓ Enregistré » au retour', async () => {
    serveurFichesVersionnees(FICHE)
    await ouvrir()
    // Comme l'intercepteur global (`api/axios.js`) : il dit la coupure avant de rejeter.
    crmApi.updateLead.mockImplementationOnce(() => {
      toastError(voice.networkError)
      return Promise.reject({ request: {} })
    })
    fireEvent.change(document.querySelector('#lf-ville'), { target: { value: 'Rabat' } })
    await waitFor(() => expect(etat()).toHaveTextContent('Non enregistré'), { timeout: 4000 })
    expect(bulles()).toEqual([voice.networkError])
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(etat()).toHaveTextContent('✓ Enregistré'), { timeout: 4000 })
    expect(bulles()).toEqual([])
    expect(document.querySelector('#lf-ville').value).toBe('Rabat')
  })
})
