import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'

/* CAD111 — le message qui propose la visite laisse une TRACE et son lien wa.me
   est construit par le SERVEUR (E.164). Charges utiles = les exemples
   COMMITTÉS `apps/crm/contract_samples/lead_message_visite.json` (le rendu,
   liens compris) et `lead_message_visite_ouvert.json` (la trace) — jamais un
   objet retapé à la main (PACT10). */
import { exempleContrat } from '../../../test/fixtures/contractSamples'

const RENDU = exempleContrat('crm', 'lead_message_visite')
const RENDU_MASQUE = exempleContrat('crm', 'lead_message_visite', 'exemple_numero_masque')
const TRACE = exempleContrat('crm', 'lead_message_visite_ouvert')

vi.mock('../../../lib/toast', () => ({ toastSuccess: vi.fn() }))
vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../../api/crmApi', () => ({
  default: {
    getMessageVisite: vi.fn(),
    journaliserMessageVisiteOuvert: vi.fn(),
  },
}))

import crmApi from '../../../api/crmApi'
import api from '../../../api/axios'
import MessageVisiteDialog from './MessageVisiteDialog'

const LEAD = 1490

beforeEach(() => {
  crmApi.getMessageVisite.mockResolvedValue({ data: RENDU })
  crmApi.journaliserMessageVisiteOuvert.mockResolvedValue({ data: TRACE })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CAD111 — message de visite : trace + lien serveur', () => {
  it('l’ouverture écrit une trace au chatter, rattachée à la touche, APRÈS window.open', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    const onOpenChange = vi.fn()
    render(
      <MessageVisiteDialog leadId={LEAD} etapeId={TRACE.etape} open onOpenChange={onOpenChange} />,
    )
    await screen.findByText(RENDU.corps_fr)
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(openSpy).toHaveBeenCalledWith(RENDU.wa_url_fr, '_blank', 'noopener')
    await waitFor(() => expect(crmApi.journaliserMessageVisiteOuvert).toHaveBeenCalledWith(
      LEAD, { cle: 'visite_proposition', langue: 'fr', etape: TRACE.etape }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    openSpy.mockRestore()
  })

  it('le lien ouvert est celui du SERVEUR, en E.164 (jamais un « 06… » brut)', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    render(<MessageVisiteDialog leadId={LEAD} open onOpenChange={() => {}} />)
    await screen.findByText(RENDU.corps_fr)
    fireEvent.click(screen.getByRole('button', { name: 'Darija' }))
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    const url = openSpy.mock.calls[0][0]
    expect(url).toBe(RENDU.wa_url_darija)
    expect(url.startsWith('https://wa.me/212')).toBe(true)
    // Sans touche : la trace part sans `etape`, dans la langue ouverte.
    await waitFor(() => expect(crmApi.journaliserMessageVisiteOuvert).toHaveBeenCalledWith(
      LEAD, { cle: 'visite_proposition', langue: 'darija' }))
    openSpy.mockRestore()
  })

  it('un échec de la trace ne bloque jamais (WhatsApp est déjà ouvert)', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    crmApi.journaliserMessageVisiteOuvert.mockRejectedValue(new Error('réseau'))
    const onOpenChange = vi.fn()
    render(<MessageVisiteDialog leadId={LEAD} open onOpenChange={onOpenChange} />)
    await screen.findByText(RENDU.corps_fr)
    fireEvent.click(screen.getByRole('button', { name: /Ouvrir WhatsApp/ }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    await waitFor(() => expect(crmApi.journaliserMessageVisiteOuvert).toHaveBeenCalled())
    openSpy.mockRestore()
  })

  it('aucun numéro servi (absent ou masqué par les droits) : CTA désactivé', async () => {
    crmApi.getMessageVisite.mockResolvedValue({ data: RENDU_MASQUE })
    render(<MessageVisiteDialog leadId={LEAD} open onOpenChange={() => {}} />)
    await screen.findByText(RENDU_MASQUE.corps_fr)
    expect(screen.getByRole('button', { name: /Ouvrir WhatsApp/ })).toBeDisabled()
    expect(screen.getByText(/Aucun numéro WhatsApp exploitable/)).toBeInTheDocument()
  })
})

describe('ACVI44 — le refus du serveur est montré', () => {
  it('409 : la raison du serveur, jamais le message générique', async () => {
    crmApi.getMessageVisite.mockRejectedValue({
      response: { status: 409, data: { detail: 'Message refusé : ne plus contacter.' } },
    })
    render(<MessageVisiteDialog leadId={LEAD} open onOpenChange={() => {}} />)
    expect(await screen.findByText('Message refusé : ne plus contacter.')).toBeInTheDocument()
    expect(screen.queryByText('Message indisponible pour le moment.')).toBeNull()
  })

  it('panne réseau : le message générique reste', async () => {
    crmApi.getMessageVisite.mockRejectedValue(new Error('réseau'))
    render(<MessageVisiteDialog leadId={LEAD} open onOpenChange={() => {}} />)
    expect(await screen.findByText('Message indisponible pour le moment.')).toBeInTheDocument()
  })
})

describe('AVIS12 — messages client d’une visite (serveur d’abord)', () => {
  const m = (type, fr, darija) => ({
    type, corps_fr: fr, corps_darija: darija,
    wa_url_fr: `https://wa.me/212612345678?text=${encodeURIComponent(fr)}`,
    wa_url_darija: `https://wa.me/212612345678?text=${encodeURIComponent(darija)}`,
  })
  const LISTE = [
    m('confirmation', 'Bonjour, visite confirmée', 'مرحبا الزيارة مؤكدة'),
    m('rappel_veille', 'Rappel', 'تذكير'),
    m('en_route', 'En route', 'فالطريق'),
    m('compte_rendu', 'CR', 'ملخص'),
  ]
  const MESSAGES = { data: { messages: LISTE } }
  const PAR_TYPE = Object.fromEntries(LISTE.map((x) => [x.type, x]))

  it('lit le serveur, ouvre le lien puis journalise le type et la langue', async () => {
    api.get.mockResolvedValue(MESSAGES)
    api.post.mockResolvedValue({ data: {} })
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    render(<MessageVisiteDialog leadId={LEAD} visiteId={7} type="rappel_veille" open onOpenChange={() => {}} />)
    await screen.findByText('Rappel')
    expect(api.get).toHaveBeenCalledWith('/visites/visites/7/messages-client/')
    expect(crmApi.getMessageVisite).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Envoyer sur WhatsApp/ }))
    expect(openSpy).toHaveBeenCalledWith(PAR_TYPE.rappel_veille.wa_url_fr, '_blank', 'noopener')
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/visites/visites/7/messages-client/rappel_veille/journaliser/', { langue: 'fr' }))
    openSpy.mockRestore()
  })

  it('le darija ouvre le lien darija servi par le serveur', async () => {
    api.get.mockResolvedValue(MESSAGES)
    api.post.mockResolvedValue({ data: {} })
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => {})
    render(<MessageVisiteDialog leadId={LEAD} visiteId={7} type="en_route" open onOpenChange={() => {}} />)
    await screen.findByText('En route')
    fireEvent.click(screen.getByRole('button', { name: 'Darija' }))
    fireEvent.click(screen.getByRole('button', { name: /Envoyer sur WhatsApp/ }))
    expect(openSpy.mock.calls[0][0]).toBe(PAR_TYPE.en_route.wa_url_darija)
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/visites/visites/7/messages-client/en_route/journaliser/', { langue: 'darija' }))
    openSpy.mockRestore()
  })

  it('finale L5 (D1) — message périmé (date passée) : ni texte ni WhatsApp, le motif est dit', async () => {
    api.get.mockResolvedValue({ data: { messages: [{ ...PAR_TYPE.rappel_veille, perime: true }] } })
    render(<MessageVisiteDialog leadId={LEAD} visiteId={7} type="rappel_veille" open onOpenChange={() => {}} />)
    expect(await screen.findByText(/La date de cette visite est passée/)).toBeInTheDocument()
    expect(crmApi.getMessageVisite).not.toHaveBeenCalled()
    expect(screen.queryByText(PAR_TYPE.rappel_veille.corps_fr)).not.toBeInTheDocument()
  })

  it('404 du serveur : repli sur les textes locaux du lead', async () => {
    api.get.mockRejectedValue({ response: { status: 404 } })
    render(<MessageVisiteDialog leadId={LEAD} visiteId={7} open onOpenChange={() => {}} />)
    await screen.findByText(RENDU.corps_fr)
    expect(crmApi.getMessageVisite).toHaveBeenCalledWith(LEAD, 'visite_proposition')
  })
})

describe('L5S-212 — un seul doré dans la fenêtre : l’envoi', () => {
  it('la langue choisie se lit à son cadre, jamais en doré', async () => {
    render(<MessageVisiteDialog leadId={LEAD} open onOpenChange={() => {}} />)
    await screen.findByText(RENDU.corps_fr)
    const dores = () => [...document.querySelectorAll('button')]
      .filter((b) => /(^| )bg-primary( |$)/.test(b.className)).map((b) => b.textContent.trim())
    expect(dores()).toEqual(['Ouvrir WhatsApp'])
    fireEvent.click(screen.getByRole('button', { name: 'Darija' }))
    await screen.findByText(RENDU.corps_darija)
    expect(screen.getByRole('button', { name: 'Darija' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Darija' })).toHaveClass('border-foreground')
    expect(dores()).toEqual(['Ouvrir WhatsApp'])
  })
})
