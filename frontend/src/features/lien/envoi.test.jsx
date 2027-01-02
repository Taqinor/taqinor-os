import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../../api/axios'
import { EnvoiAvecPhoto } from '../installations/client/PanneClient'
import VirementEffectue from '../portail/client/VirementEffectue'
import DevisDossier from '../portail/dossier/DevisDossier'
import SuiviClient from '../installations/client/SuiviClient'
import portailApi from '../../api/portailApi'
import installationsApi from '../../api/installationsApi'
import { photoReduite, refusDe, SANS_REPONSE } from './envoi'

vi.mock('../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn(() => Promise.resolve({ data: {} })) } }))

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.clearAllMocks())

/* RES-1 — la page rechargée (onglet fermé par le téléphone pendant la photo) : chaque
   formulaire se rouvre avec ce qui était écrit ; annuler ou envoyer l'efface. */
describe('brouillon des gestes du client', () => {
  const recharger = (ui) => { const { unmount } = render(ui); return () => { unmount(); render(ui) } }

  it('message : gardé, puis effacé une fois envoyé', async () => {
    const onEnvoyer = vi.fn(() => Promise.resolve())
    const ui = <EnvoiAvecPhoto champ="texte" question="Votre message" bouton="Envoyer" brouillon="reponse:a" onEnvoyer={onEnvoyer} />
    const relire = recharger(ui)
    fireEvent.change(screen.getByLabelText('Votre message'), { target: { value: 'Voyant rouge' } })
    relire()
    expect(screen.getByLabelText('Votre message')).toHaveValue('Voyant rouge')
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    await waitFor(() => expect(screen.getByLabelText('Votre message')).toHaveValue(''))
    expect(onEnvoyer.mock.calls[0][0].get('texte')).toBe('Voyant rouge')
    expect(sessionStorage).toHaveLength(0)
  })

  it('virement : se rouvre, et annuler l’oublie', () => {
    const ui = <VirementEffectue facture={{ id: 1, reference: 'FAC-1', montant_du: '1200.00' }} onAnnonce={() => {}} />
    const relire = recharger(ui)
    fireEvent.click(screen.getByRole('button', { name: /effectué le virement/ }))
    fireEvent.change(screen.getByLabelText('Montant viré (MAD)'), { target: { value: '900' } })
    relire()
    expect(screen.getByLabelText('Montant viré (MAD)')).toHaveValue('900')
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    fireEvent.click(screen.getByRole('button', { name: /effectué le virement/ }))
    expect(screen.getByLabelText('Montant viré (MAD)')).toHaveValue('1200,00')
  })

  it('devis : la raison et les mots reviennent, sauf si la réponse est déjà donnée', () => {
    const devis = { id: 2, reference: 'DEV-2', statut: 'envoye', url: null, repondable: true, reponse: null }
    const relire = recharger(<DevisDossier token="a" devis={[devis]} onRepondu={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Refuser' }))
    fireEvent.click(screen.getByLabelText('Le prix'))
    fireEvent.change(screen.getByLabelText(/Un mot de plus/), { target: { value: 'Trop cher' } })
    relire()
    expect(screen.getByLabelText('Le prix')).toBeChecked()
    expect(screen.getByLabelText(/Un mot de plus/)).toHaveValue('Trop cher')
    render(<DevisDossier token="a" devis={[{ ...devis, reponse: { type: 'refuser', le: '2027-01-02' } }]} onRepondu={() => {}} />)
    expect(screen.getAllByLabelText('Le prix')).toHaveLength(1)
  })

  it('date de pose proposée', () => {
    const suivi = { etape_courante: 3, etapes: [], pose: { date_debut: '2099-01-10', a_venir: true,
      confirmation_client: { etat: 'a_confirmer', date: '2099-01-10' } } }
    const relire = recharger(<MemoryRouter><SuiviClient suivi={suivi} onRepondre={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /Proposer une/ }))
    fireEvent.change(screen.getByLabelText(/Quel jour/), { target: { value: '2099-01-12' } })
    relire()
    expect(screen.getByLabelText(/Quel jour/)).toHaveValue('2099-01-12')
  })
})

describe('envoi', () => {
  it('sans réponse, dit qu’on ne sait pas et que renvoyer est sans risque', async () => {
    const onEnvoyer = vi.fn(() => Promise.reject(new Error('Network Error')))
    render(<EnvoiAvecPhoto champ="texte" question="Votre message" bouton="Envoyer" brouillon="x" onEnvoyer={onEnvoyer} />)
    fireEvent.change(screen.getByLabelText('Votre message'), { target: { value: 'Voyant' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(await screen.findByText(SANS_REPONSE)).toHaveAttribute('role', 'alert')
    expect(screen.getByLabelText('Votre message')).toHaveValue('Voyant')
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeEnabled()
  })

  it('trie les refus : champ du serveur, trop d’essais, souci de notre côté', () => {
    const e = (status, data) => ({ response: { status, data } })
    expect(refusDe(e(400, { date: ['Trop tard'] }), ['date'], 'souci')).toEqual({ date: ['Trop tard'] })
    expect(refusDe(e(409, { detail: 'Déjà fait' }), ['date'], 'souci')).toEqual({ detail: 'Déjà fait' })
    expect(refusDe(e(429, { detail: 'Request was throttled.' }), ['date'], 'souci').detail).toMatch(/Trop d'essais/)
    expect(refusDe(e(502, '<html>'), ['date'], 'souci')).toEqual({ echec: true, detail: 'souci' })
  })

  /* RES-5 — une photo sur une connexion lente demande plus que les 20 s habituelles. */
  it('les trois envois avec fichier ont deux minutes', () => {
    portailApi.dossier.annoncerVirement('a', 1, { date: 'd', montant: '1', recu: null })
    portailApi.factures.annoncerVirement(1, { date: 'd', montant: '1', recu: null })
    installationsApi.signalerPannePublique('a', new FormData())
    expect(api.post.mock.calls.map((c) => c[2].timeout)).toEqual([120000, 120000, 120000])
  })

  it('une photo que le téléphone n’arrive pas à réduire part telle quelle', async () => {
    vi.useFakeTimers()
    const url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x') // jsdom ne finit jamais de la lire
    const grande = new File([new Uint8Array(500000)], 'p.jpg', { type: 'image/jpeg' })
    const attente = photoReduite(grande)
    await vi.advanceTimersByTimeAsync(8000)
    expect(await attente).toBe(grande)
    url.mockRestore()
    vi.useRealTimers()
  })
})
