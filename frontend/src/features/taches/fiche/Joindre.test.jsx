import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import Joindre from './Joindre'

const api = vi.hoisted(() => ({ lireFicheLiee: vi.fn() }))
vi.mock('../../../api/tachesApi', () => api)

/* TT-76 — appeler, écrire, se rendre sur place depuis la tâche, selon la fiche et les droits. */

const LEAD = { id: 9, telephone: '06 61 00 00 01', whatsapp: '', gps_lat: '33.57', gps_lng: '-7.58', relance_date: null }
const lien = (cible, id = 9) => ({ cible, id, etat: 'ok', libelle: 'X', url: '/x' })
const repondre = (fiches) => api.lireFicheLiee.mockImplementation((cible, id) => (
  fiches[`${cible}:${id}`] ? Promise.resolve({ data: fiches[`${cible}:${id}`] }) : Promise.reject(new Error('403'))))
const href = (nom) => screen.getByRole('link', { name: nom }).getAttribute('href')

afterEach(() => vi.clearAllMocks())

describe('TT-76 — Appeler · WhatsApp · Itinéraire', () => {
  it('un lead : les trois, en un toucher', async () => {
    repondre({ 'crm.lead:9': LEAD })
    render(<Joindre lien={lien('crm.lead')} />)
    await screen.findByRole('link', { name: 'Appeler' })
    expect(href('Appeler')).toBe('tel:0661000001')
    expect(href('WhatsApp')).toBe('https://wa.me/212661000001')
    expect(href('Itinéraire')).toBe('https://www.google.com/maps/dir/?api=1&destination=33.57,-7.58')
  })

  it('un devis passe par son lead ; un chantier sans lead par son client, avec SON lieu', async () => {
    repondre({
      'ventes.devis:4': { lead: 9, client: 2 }, 'crm.lead:9': LEAD,
      'installations.installation:7': { lead: null, client: 2, gps_lat: '34', gps_lng: '-6' },
      'crm.client:2': { id: 2, telephone: '0522000000' },
    })
    const { rerender } = render(<Joindre lien={lien('ventes.devis', 4)} />)
    await screen.findByRole('link', { name: 'Appeler' })
    expect(href('Appeler')).toBe('tel:0661000001')
    rerender(<Joindre lien={lien('installations.installation', 7)} />)
    await waitFor(() => expect(href('Appeler')).toBe('tel:0522000000'))
    expect(href('Itinéraire')).toContain('destination=34,-6')
  })

  it('numéro masqué, lecture refusée ou lien introuvable : aucun bouton, aucun message', async () => {
    repondre({ 'crm.lead:9': { id: 9, telephone: '•••', whatsapp: '•••', gps_lat: '•••', gps_lng: '•••' } })
    const { container, rerender } = render(<Joindre lien={lien('crm.lead')} />)
    await waitFor(() => expect(api.lireFicheLiee).toHaveBeenCalledTimes(1))
    rerender(<Joindre lien={lien('crm.client', 3)} />)
    await waitFor(() => expect(api.lireFicheLiee).toHaveBeenCalledTimes(2))
    await act(async () => {})
    expect(container).toBeEmptyDOMElement()
    rerender(<Joindre lien={{ ...lien('crm.lead'), etat: 'introuvable' }} />)
    expect(api.lireFicheLiee).toHaveBeenCalledTimes(2)
    expect(container).toBeEmptyDOMElement()
  })

  it('« ne plus contacter » : ni appel ni WhatsApp, et la raison', async () => {
    repondre({ 'crm.lead:9': { ...LEAD, ne_plus_contacter: true } })
    render(<Joindre lien={lien('crm.lead')} />)
    expect(await screen.findByText(/Ne plus contacter/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Appeler' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'WhatsApp' })).toBeNull()
  })

  it('au retour d\'un appel, « Noter l\'appel » ouvre le journal du lead', async () => {
    repondre({ 'crm.lead:9': LEAD })
    render(<Joindre lien={lien('crm.lead')} />)
    const appeler = await screen.findByRole('link', { name: 'Appeler' })
    expect(screen.queryByRole('button', { name: 'Noter l\'appel' })).toBeNull()
    appeler.addEventListener('click', (e) => e.preventDefault())
    fireEvent.click(appeler)
    fireEvent.focus(window)
    fireEvent.click(await screen.findByRole('button', { name: 'Noter l\'appel' }))
    expect(await screen.findByText('Journaliser un appel')).toBeInTheDocument()
  })
})
