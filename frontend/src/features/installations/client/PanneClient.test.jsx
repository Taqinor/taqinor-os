import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

import api from '../../../api/axios'
import PanneClient from './PanneClient'
import TicketSuiviPage from '../../../pages/sav/TicketSuiviPage'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const montrer = (suivi) => render(
  <MemoryRouter><PanneClient token="tok" suivi={suivi} /></MemoryRouter>)

describe('PT-35 — panne signalée par le client', () => {
  it('rien avant la mise en service ; puis le texte et la photo partent, et la page de suivi est donnée', async () => {
    const { container, rerender } = montrer({ panne_signalable: false, pannes: [] })
    expect(container).toBeEmptyDOMElement()
    rerender(<MemoryRouter><PanneClient token="tok" suivi={{ panne_signalable: true, pannes: [] }} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'Signaler un problème' }))
    fireEvent.change(screen.getByLabelText('Que se passe-t-il ?'), { target: { value: 'Voyant rouge' } })
    const photo = new File(['x'], 'p.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('Une photo (facultatif)'), { target: { files: [photo] } })

    api.post.mockRejectedValueOnce({ response: { status: 400, data: { photo: ['Format refusé.'] } } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Format refusé.')
    expect(screen.getByLabelText('Que se passe-t-il ?')).toHaveValue('Voyant rouge')

    api.post.mockResolvedValueOnce(reponseContrat('installations', 'chantier_panne_client'))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Votre demande est enregistrée')
    const [url, corps] = api.post.mock.calls[1]
    expect(url).toBe('/public/installations/intervention/tok/panne/')
    expect(corps.get('description')).toBe('Voyant rouge')
    expect(corps.get('photo').name).toBe('p.png')
    expect(screen.getByRole('link')).toHaveAttribute('href', `/suivi/${exempleContrat('installations', 'chantier_panne_client').jeton}`)
  })

  it('C11 — le message rouge s’en va dès que le champ est corrigé', () => {
    montrer({ panne_signalable: true, pannes: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Signaler un problème' }))
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Écrivez quelques mots.')
    fireEvent.change(screen.getByLabelText('Que se passe-t-il ?'), { target: { value: 'Voyant rouge' } })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('les demandes ouvertes mènent à leur page', () => {
    montrer({ panne_signalable: true, pannes: exempleContrat('installations', 'chantier_panne_client', 'exemple_pannes') })
    expect(screen.getByRole('link', { name: /SAV-2026-12-0042 · En cours/ })).toHaveAttribute('href', '/suivi/jeton-du-ticket')
  })

  it('sur la page du ticket : le fil se lit, et la réponse s’y ajoute', async () => {
    const r = reponseContrat('sav', 'ticket_suivi_public')
    api.get.mockResolvedValueOnce(r)
    render(
      <MemoryRouter initialEntries={['/suivi/tok']}>
        <Routes><Route path="/suivi/:token" element={<TicketSuiviPage />} /></Routes>
      </MemoryRouter>)
    expect(await screen.findByText(/Coupez le disjoncteur/)).toBeInTheDocument()
    api.post.mockResolvedValueOnce({ data: { messages: [...r.data.messages,
      { texte: "C'est fait.", le: '2026-10-08T10:00:00Z', du_client: true, auteur: null }] } })
    fireEvent.change(screen.getByLabelText('Votre message'), { target: { value: "C'est fait." } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }))
    expect(await screen.findByText("C'est fait.", { selector: 'span' })).toBeInTheDocument()
    expect(api.post.mock.calls[0][0]).toBe('/public/sav/ticket/tok/repondre/')
    expect(screen.getByLabelText('Votre message')).toHaveValue('')
  })
})
