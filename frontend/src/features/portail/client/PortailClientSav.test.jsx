import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import {
  documentContrat, exempleContrat, reponseContrat,
} from '../../../test/fixtures/contractSamples'

/* ADOC136 — « Mes demandes SAV » : liste, création, fil client du ticket lié
   (contrats mes_demandes_sav_liste.json, mes_tickets_fil.json,
   mes_chantiers_liste.json). */

vi.mock('../../../api/portailApi', () => ({
  default: {
    demandesSav: { liste: vi.fn(), creer: vi.fn(), fil: vi.fn() },
    chantiers: { liste: vi.fn() },
  },
}))

import portailApi from '../../../api/portailApi'
import PortailClientSav from './PortailClientSav.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const contrat = documentContrat('portail', 'mes_demandes_sav_liste')
const [soumise, priseEnCharge] = exempleContrat('portail', 'mes_demandes_sav_liste').results

function renderPage() {
  return render(
    <MemoryRouter><ThemeProvider><PortailClientSav /></ThemeProvider></MemoryRouter>,
  )
}

function remplir() {
  fireEvent.change(screen.getByLabelText('Sujet'), { target: { value: soumise.sujet } })
  fireEvent.change(screen.getByLabelText('Description'), { target: { value: soumise.description } })
  fireEvent.change(screen.getByLabelText('Chantier concerné'),
    { target: { value: String(soumise.chantier_id) } })
}

describe('PortailClientSav — ADOC136', () => {
  it('question J — la panne signalée par le lien se lit ici et mène à son suivi', async () => {
    const [panne] = exempleContrat('portail', 'mes_demandes_sav_liste').pannes
    portailApi.demandesSav.liste.mockResolvedValue({ data: { results: [], pannes: [panne, { ...panne, ticket_id: 62, reference: 'SAV-LU', jeton: null },
      { ...panne, ticket_id: 63, reference: 'SAV-CLOS', statut: 'cloture', ouverte: false }] } })
    portailApi.chantiers.liste.mockResolvedValue({ data: { results: [] } })
    renderPage()
    expect(await screen.findByRole('link', { name: `Lire le suivi et répondre : ${panne.reference}` }))
      .toHaveAttribute('href', `/suivi/${panne.jeton}`)
    expect(screen.getAllByText(panne.description)).toHaveLength(3)
    expect(screen.getByRole('link', { name: 'Lire le suivi : SAV-CLOS' })).toBeTruthy()
    expect(screen.getAllByRole('link')).toHaveLength(2)
    expect(screen.queryByText('Aucune demande')).toBeNull()
  })

  it('crée une demande sur son chantier : la liste rechargée la montre « Soumise »', async () => {
    let creee = false
    portailApi.demandesSav.liste.mockImplementation(() => Promise.resolve({
      data: { results: creee ? [soumise, priseEnCharge] : [priseEnCharge] },
    }))
    portailApi.demandesSav.creer.mockImplementation((corps) => {
      creee = true
      return Promise.resolve({ data: { ...contrat.creation.reponses['201'], sujet: corps.sujet } })
    })
    portailApi.chantiers.liste.mockResolvedValue(reponseContrat('portail', 'mes_chantiers_liste'))
    renderPage()
    await screen.findByText(priseEnCharge.sujet)
    expect(screen.queryByText(soumise.sujet, { selector: 'p' })).toBeNull()
    await screen.findByRole('option', { name: 'CH-2026-0012' })
    remplir()
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer la demande' }))
    await waitFor(() => expect(portailApi.demandesSav.creer).toHaveBeenCalledWith(
      contrat.creation.exemple_corps,
    ))
    expect(await screen.findByText(soumise.sujet, { selector: 'p' })).toBeTruthy()
    expect(screen.getByText('Soumise')).toBeTruthy()
  })

  it('relecture rejetée après création : message et liste gardés', async () => {
    portailApi.demandesSav.liste
      .mockResolvedValueOnce({ data: { results: [soumise, priseEnCharge] } })
      .mockRejectedValueOnce({ response: { status: 502, data: {} } })
    portailApi.demandesSav.creer.mockResolvedValue({ data: contrat.creation.reponses['201'] })
    portailApi.chantiers.liste.mockResolvedValue(reponseContrat('portail', 'mes_chantiers_liste'))
    renderPage()
    await screen.findByText(priseEnCharge.sujet)
    fireEvent.change(screen.getByLabelText('Sujet'), { target: { value: 'Onduleur muet' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer la demande' }))
    expect(await screen.findByText(/Liste pas à jour/)).toBeTruthy()
    // D-PP-27 : aucune promesse de délai.
    expect(screen.getByText('Demande envoyée. Vous la suivez dans la liste ci-dessous.')).toBeTruthy()
    expect(screen.getByText(soumise.sujet, { selector: 'p' })).toBeTruthy()
    expect(screen.getByText(priseEnCharge.sujet)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Envoyer la demande' })).toBeTruthy()
    expect(screen.queryByText('Demandes indisponibles')).toBeNull()
    expect(portailApi.demandesSav.creer).toHaveBeenCalledTimes(1)
  })

  it('premier chargement rejeté : « Demandes indisponibles »', async () => {
    portailApi.demandesSav.liste.mockRejectedValue({ response: { status: 502, data: {} } })
    portailApi.chantiers.liste.mockResolvedValue(reponseContrat('portail', 'mes_chantiers_liste'))
    renderPage()
    expect(await screen.findByText('Demandes indisponibles')).toBeTruthy()
  })

  it('un compte lecture seule voit le refus du serveur', async () => {
    portailApi.demandesSav.liste.mockResolvedValue(reponseContrat('portail', 'mes_demandes_sav_liste'))
    portailApi.chantiers.liste.mockResolvedValue(reponseContrat('portail', 'mes_chantiers_liste'))
    portailApi.demandesSav.creer.mockRejectedValue({
      response: { status: 403, data: contrat.creation.reponses['403'] },
    })
    renderPage()
    await screen.findByText(priseEnCharge.sujet)
    fireEvent.change(screen.getByLabelText('Sujet'), { target: { value: 'X' } })
    fireEvent.click(screen.getByRole('button', { name: 'Envoyer la demande' }))
    expect(await screen.findByText(contrat.creation.reponses['403'].detail)).toBeTruthy()
  })

  it('C6 — un compte lecture seule n’a pas le formulaire mais une phrase', async () => {
    portailApi.demandesSav.liste.mockResolvedValue(
      reponseContrat('portail', 'mes_demandes_sav_liste', 'exemple_lecture_seule'))
    portailApi.chantiers.liste.mockResolvedValue(reponseContrat('portail', 'mes_chantiers_liste'))
    renderPage()
    expect(await screen.findByText(/Vous pouvez seulement consulter/)).toHaveTextContent('la personne qui vous a invité')
    expect(screen.queryByRole('button', { name: 'Envoyer la demande' })).toBeNull()
  })

  it('le fil de la demande liée à un ticket affiche les entrées client-visibles', async () => {
    portailApi.demandesSav.liste.mockResolvedValue(reponseContrat('portail', 'mes_demandes_sav_liste'))
    portailApi.chantiers.liste.mockResolvedValue(reponseContrat('portail', 'mes_chantiers_liste'))
    portailApi.demandesSav.fil.mockResolvedValue(reponseContrat('portail', 'mes_tickets_fil'))
    renderPage()
    await screen.findByText(priseEnCharge.sujet)
    // seule la demande prise en charge (ticket_id) offre le suivi
    expect(screen.getAllByRole('button', { name: /^Voir le suivi : / })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /^Voir le suivi : / }))
    expect(portailApi.demandesSav.fil).toHaveBeenCalledWith(priseEnCharge.id)
    for (const m of exempleContrat('portail', 'mes_tickets_fil').results) {
      expect(await screen.findByText(m.body)).toBeTruthy()
    }
  })
})
