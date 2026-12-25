// Nouveau fichier car : composant neuf
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const api = vi.hoisted(() => ({
  getPhotosClientChantier: vi.fn(), relirePhotoClient: vi.fn(), getLienClientIntervention: vi.fn(),
  getInterventionPubliqueSilencieuse: vi.fn(), getLienWhatsappChantier: vi.fn(),
}))
vi.mock('../../../api/installationsApi', () => ({ default: api }))
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import PhotosDuClient from './PhotosDuClient'

/* ACHT1903 — la photo de `exemple_bureau` (intervention_photos_client.json). */
const CHOISIE = exempleContrat('installations', 'intervention_photos_client', 'exemple_bureau').photos[0]
const ACCEPTEE = { ...CHOISIE, etat: 'acceptee', relue_par: 'Salma Idrissi', relue_le: '2026-12-18T18:00:00+00:00' }
const servir = (photos, peut_relire = true) => api.getPhotosClientChantier
  .mockResolvedValue({ data: { installation: 12, peut_relire, photos } })
const WA = 'https://wa.me/212661223344?text=Bonjour'

beforeEach(() => {
  vi.resetAllMocks()
  api.getLienClientIntervention.mockResolvedValue({ data: { token: 'jeton', path: '/intervention/jeton', url: 'https://exemple.test/intervention/jeton' } })
  api.getInterventionPubliqueSilencieuse.mockResolvedValue({ data: {} })
  api.getLienWhatsappChantier.mockResolvedValue({ data: { wa_url: WA } })
  vi.spyOn(window, 'open').mockReturnValue(null)
})
afterEach(() => vi.restoreAllMocks())

describe('ACHT1903 — PhotosDuClient', () => {
  it('photo à relire : image, qui l’a choisie, Accepter ⇒ visible par le client', async () => {
    servir([CHOISIE])
    api.relirePhotoClient.mockResolvedValue({ data: ACCEPTEE })
    render(<PhotosDuClient id={12} />)
    expect(await screen.findByText('1 à relire')).toBeInTheDocument()
    expect(screen.getByRole('img')).toHaveAttribute('src', CHOISIE.url)
    expect(screen.queryByRole('button', { name: 'Prévenir le client' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /^Accepter : Photo du 18 déc\. choisie par Hamza Alami/ }))
    expect(api.relirePhotoClient).toHaveBeenCalledWith(12, 57, 'accepter')
    expect(await screen.findByText('1 visible par le client')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Accepter/ })).toBeNull()
    expect(window.open).not.toHaveBeenCalled()
  })

  it('Retirer une photo acceptée : décision envoyée, « retirée » dite, plus rien à annoncer', async () => {
    servir([ACCEPTEE])
    api.relirePhotoClient.mockResolvedValue({ data: { ...ACCEPTEE, etat: 'retiree' } })
    render(<PhotosDuClient id={12} />)
    await userEvent.click(await screen.findByRole('button', { name: /^Retirer/ }))
    expect(api.relirePhotoClient).toHaveBeenCalledWith(12, 57, 'retirer')
    expect(await screen.findByText('retirée')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Prévenir le client' })).toBeNull()
  })

  it('« Prévenir le client » : message relu d’abord, WhatsApp seulement au second geste, par le lien du serveur', async () => {
    servir([{ ...ACCEPTEE, id: 40, intervention: 20, jour: '2026-12-10' }, ACCEPTEE])
    render(<PhotosDuClient id={12} client="M. Youssef Bennani" />)
    await userEvent.click(await screen.findByRole('button', { name: 'Prévenir le client' }))
    const dialogue = await screen.findByRole('dialog')
    expect(within(dialogue).getByText('Prévenir M. Youssef Bennani')).toBeInTheDocument()
    expect(within(dialogue).getByText(/page de suivi : https:\/\/exemple\.test\/intervention\/jeton/)).toBeInTheDocument()
    expect(api.getLienClientIntervention).toHaveBeenCalledWith(31)
    expect(window.open).not.toHaveBeenCalled()
    await userEvent.click(within(dialogue).getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(window.open).toHaveBeenCalledWith(WA, '_blank', 'noopener')
  })

  it('lien de suivi expiré (404) : dit en clair, aucun message préparé', async () => {
    servir([ACCEPTEE])
    api.getInterventionPubliqueSilencieuse.mockRejectedValue({ response: { status: 404, data: { detail: 'Lien invalide ou expiré.' } } })
    render(<PhotosDuClient id={12} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Prévenir le client' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('a expiré')
    expect(api.getLienWhatsappChantier).not.toHaveBeenCalled()
  })

  it('client opposé au contact (409) : la phrase du serveur, pas de WhatsApp', async () => {
    servir([ACCEPTEE])
    api.getLienWhatsappChantier.mockRejectedValue({ response: { status: 409, data: { detail: 'Ce client ne souhaite plus être contacté.' } } })
    render(<PhotosDuClient id={12} />)
    await userEvent.click(await screen.findByRole('button', { name: 'Prévenir le client' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Ce client ne souhaite plus être contacté.')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('sans le droit de relire : photos et états, aucun geste', async () => {
    servir([CHOISIE, { ...ACCEPTEE, id: 58 }], false)
    render(<PhotosDuClient id={12} />)
    expect(await screen.findAllByRole('img')).toHaveLength(2)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('aucune photo proposée, ou lecture refusée : rien n’est rendu', async () => {
    servir([])
    const { container, unmount } = render(<PhotosDuClient id={12} />)
    await waitFor(() => expect(api.getPhotosClientChantier).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
    unmount()
    api.getPhotosClientChantier.mockRejectedValue({ response: { status: 403 } })
    const second = render(<PhotosDuClient id={12} />)
    await waitFor(() => expect(api.getPhotosClientChantier).toHaveBeenCalledTimes(2))
    expect(second.container).toBeEmptyDOMElement()
  })
})

describe('PhotosDuClient — prop actif', () => {
  it('faux : aucune lecture, rien ; vrai : lecture ; retour à faux : effacé', async () => {
    servir([CHOISIE])
    const { container, rerender } = render(<PhotosDuClient id={12} actif={false} />)
    await Promise.resolve()
    expect(api.getPhotosClientChantier).not.toHaveBeenCalled()
    expect(container).toBeEmptyDOMElement()
    rerender(<PhotosDuClient id={12} actif />)
    expect(await screen.findByText('1 à relire')).toBeInTheDocument()
    expect(api.getPhotosClientChantier).toHaveBeenCalledTimes(1)
    rerender(<PhotosDuClient id={12} actif={false} />)
    expect(container).toBeEmptyDOMElement()
    expect(api.getPhotosClientChantier).toHaveBeenCalledTimes(1)
  })

  it('P45-06 — photo refusée : dite en mots, sans lien vers un refus', async () => {
    servir([CHOISIE])
    render(<PhotosDuClient id={12} />)
    fireEvent.error(await screen.findByRole('img'))
    expect(screen.getByText('Photo non accessible')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('client opposé : « Prévenir le client » fermé d’entrée, motif à côté', async () => {
    servir([ACCEPTEE])
    render(<PhotosDuClient id={12} refusContact="Contact refusé : essai" />)
    expect(await screen.findByRole('button', { name: 'Prévenir le client' })).toBeDisabled()
    expect(screen.getByText('Contact refusé : essai')).toBeInTheDocument()
  })
})
