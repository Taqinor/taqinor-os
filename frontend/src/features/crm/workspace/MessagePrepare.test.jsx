// Nouveau fichier car : MessagePrepare est un composant neuf ; API, messages d'erreur et prise en main y sont simulés
// pour tout le fichier.
// L5F-235 — « Message préparé, relu avant l'ouverture ».
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react'

vi.mock('../../../api/crmApi', () => ({
  default: {
    getMessageTemplates: vi.fn(),
    renderMessageTemplate: vi.fn(),
    journaliserDiscussionOuverte: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))
vi.mock('../../../lib/toast', async (orig) => ({ ...(await orig()), toastError: vi.fn() }))
vi.mock('../../onboarding/priseEnMain/priseEnMainApi', async (orig) => ({
  ...(await orig()), signalerWhatsAppExemple: vi.fn(() => Promise.resolve()),
}))

import crmApi from '../../../api/crmApi'
import { toastError } from '../../../lib/toast'
import { signalerWhatsAppExemple } from '../../onboarding/priseEnMain/priseEnMainApi'
import MessagePrepare from './MessagePrepare'

const MODELES = [
  { id: 3, nom: 'Après la visite', corps: 'Bonjour {prenom}', langue: 'fr', archived: false },
  { id: 4, nom: 'Après la visite', corps: 'Salam {prenom}', langue: 'darija', archived: false },
  { id: 5, nom: 'Devis envoyé', corps: 'Votre devis : {lien}', langue: 'fr', archived: false },
  { id: 6, nom: 'Ancien', corps: 'x', langue: 'fr', archived: true },
]
const ouvrirFenetre = vi.fn()

beforeEach(() => {
  crmApi.getMessageTemplates.mockResolvedValue({ data: { results: MODELES } })
  crmApi.renderMessageTemplate.mockResolvedValue({ data: { texte: 'Bonjour Yasmine, texte du serveur' } })
  vi.stubGlobal('open', ouvrirFenetre)
})
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals() })

const rendre = (props = {}) => render(
  <MessagePrepare
    open onOpenChange={() => {}} leadId={7} prenom="Yasmine" ville="Casablanca"
    waPhone="212600000001" {...props}
  />,
)
const choisir = async (nom) => fireEvent.click(await screen.findByRole('button', { name: nom }))

describe('L5F-235 Message préparé', () => {
  it('les noms viennent de getMessageTemplates ; la langue départage deux noms égaux ; archivés exclus', async () => {
    rendre()
    expect(await screen.findByRole('button', { name: 'Après la visite (français)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Après la visite (darija)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Devis envoyé' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ancien/ })).toBeNull()
  })

  it('2 clics jusqu’à WhatsApp : texte rendu par le serveur, modifiable, puis journal', async () => {
    const fermer = vi.fn()
    rendre({ onOpenChange: fermer })
    await choisir('Après la visite (français)')
    const zone = await screen.findByRole('textbox', { name: 'Message' })
    expect(zone).toHaveValue('Bonjour Yasmine, texte du serveur')
    expect(crmApi.renderMessageTemplate).toHaveBeenCalledWith(3, { prenom: 'Yasmine', ville: 'Casablanca', lead_id: 7 })
    expect(ouvrirFenetre).not.toHaveBeenCalled()
    fireEvent.change(zone, { target: { value: 'Relu et corrigé' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir WhatsApp' }))
    expect(ouvrirFenetre.mock.calls[0][0]).toBe('https://wa.me/212600000001?text=Relu%20et%20corrig%C3%A9')
    await waitFor(() => expect(crmApi.journaliserDiscussionOuverte).toHaveBeenCalledWith(7, 3))
    expect(crmApi.journaliserDiscussionOuverte).toHaveBeenCalledTimes(1)
    expect(fermer).toHaveBeenCalledWith(false)
  })

  it('journal en échec : dit à l’écran', async () => {
    crmApi.journaliserDiscussionOuverte.mockRejectedValueOnce(new Error('403'))
    rendre()
    await choisir('Devis envoyé')
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir WhatsApp' }))
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('WhatsApp ouvert, mais pas noté au journal.'))
  })

  it('un modèle avec {lien} : le dire ; revenir à la liste', async () => {
    rendre()
    await choisir('Devis envoyé')
    expect(await screen.findByText(/il n’est pas ajouté ici/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Autre modèle' }))
    expect(await screen.findByRole('button', { name: 'Devis envoyé' })).toBeInTheDocument()
  })

  it('lead qui refuse le contact : « Ouvrir WhatsApp » n’ouvre rien', async () => {
    rendre({ refus: 'Lead perdu : pas de message WhatsApp.' })
    await choisir('Devis envoyé')
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir WhatsApp' }))
    expect(ouvrirFenetre).not.toHaveBeenCalled()
    expect(crmApi.journaliserDiscussionOuverte).not.toHaveBeenCalled()
  })

  it('lead d’exemple : le signal de la prise en main, pas le journal réel', async () => {
    rendre({ exemple: true })
    await choisir('Devis envoyé')
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir WhatsApp' }))
    expect(signalerWhatsAppExemple).toHaveBeenCalledWith(7)
    expect(crmApi.journaliserDiscussionOuverte).not.toHaveBeenCalled()
  })

  it('aucun modèle : « Ouvrir WhatsApp sans texte », et l’écran dit que rien n’est noté', async () => {
    crmApi.getMessageTemplates.mockResolvedValueOnce({ data: [] })
    const fermer = vi.fn()
    rendre({ onOpenChange: fermer })
    expect(await screen.findByText(/rien n’est noté au journal/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir WhatsApp sans texte' }))
    expect(ouvrirFenetre.mock.calls[0][0]).toBe('https://wa.me/212600000001')
    expect(crmApi.journaliserDiscussionOuverte).not.toHaveBeenCalled()
    expect(fermer).toHaveBeenCalledWith(false)
  })

  it('aucun modèle, puis lecture en échec avec « Réessayer »', async () => {
    crmApi.getMessageTemplates.mockResolvedValueOnce({ data: [] })
    rendre()
    expect(await screen.findByText(/Aucun modèle de message/)).toBeInTheDocument()
    cleanup()
    crmApi.getMessageTemplates.mockRejectedValueOnce(new Error('boom'))
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('button', { name: 'Devis envoyé' })).toBeInTheDocument()
  })
})
