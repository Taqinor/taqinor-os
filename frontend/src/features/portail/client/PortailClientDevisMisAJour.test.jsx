import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'
import { formatDate } from '../../../lib/format'

/* QJR565 — un devis corrigé après envoi dit « Document mis à jour le … » sur
   le portail client, comme la page proposition. La liste vient du contrat
   COMMITTÉ `apps/portail/contract_samples/mes_devis_liste.json` (QJR514) —
   jamais un mock écrit à la main. Le contrat porte DEUX devis : un envoyé
   corrigé (mis_a_jour_le daté) et un accepté jamais corrigé (null). */

vi.mock('../../../api/portailApi', () => ({
  default: { devis: { liste: vi.fn(), accepter: vi.fn(), repondre: vi.fn(), pdfUrl: (id) => `/pdf/${id}` } },
}))

import portailApi from '../../../api/portailApi'
import PortailClientDevis from './PortailClientDevis.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderPage() {
  return render(
    <MemoryRouter>
      <ThemeProvider><PortailClientDevis /></ThemeProvider>
    </MemoryRouter>,
  )
}

describe('PortailClientDevis — QJR565 « Document mis à jour le »', () => {
  it('le devis corrigé affiche sa date de mise à jour, l’autre non', async () => {
    portailApi.devis.liste.mockResolvedValue(reponseContrat('portail', 'mes_devis_liste'))
    const [corrige, intact] = exempleContrat('portail', 'mes_devis_liste').results
    renderPage()
    await screen.findByText(corrige.reference)
    expect(screen.getByTestId(`devis-mis-a-jour-${corrige.id}`).textContent)
      .toBe(`Document mis à jour le ${formatDate(corrige.mis_a_jour_le)}`)
    expect(screen.queryByTestId(`devis-mis-a-jour-${intact.id}`)).toBeNull()
  })
})

describe('PortailClientDevis — ERR-PORTAIL-ACCEPTER-DEVIS-REFUSE', () => {
  it('« Accepter » seulement quand le serveur sert acceptable (jamais sur un Refusé)', async () => {
    portailApi.devis.liste.mockResolvedValue(reponseContrat('portail', 'mes_devis_liste'))
    const lignes = exempleContrat('portail', 'mes_devis_liste').results
    const refuse = lignes.find((l) => l.statut === 'refuse')
    expect(refuse).toBeTruthy()
    renderPage()
    await screen.findByText(refuse.reference)
    expect(screen.getAllByRole('button', { name: 'Accepter' }))
      .toHaveLength(lignes.filter((l) => l.acceptable).length)
  })
})

describe('PortailClientDevis — PT-33 « Demander une modification »', () => {
  it('le client demande un changement, ses mots partent, et la carte dit que c’est reçu', async () => {
    portailApi.devis.liste.mockResolvedValue(reponseContrat('portail', 'mes_devis_liste'))
    portailApi.devis.repondre.mockResolvedValue({ data: { reponse: { type: 'modifier', le: '2027-01-02' } } })
    const lignes = exempleContrat('portail', 'mes_devis_liste').results
    const ouvert = lignes.find((l) => l.repondable)
    renderPage()
    await screen.findByText(ouvert.reference)
    const boutons = screen.getAllByRole('button', { name: 'Demander une modification' })
    expect(boutons).toHaveLength(lignes.filter((l) => l.repondable).length)
    await userEvent.click(boutons[0])
    await userEvent.type(await screen.findByRole('textbox', { name: /Que voulez-vous changer/ }), 'Six panneaux')
    await userEvent.click(screen.getByRole('button', { name: 'Envoyer ma demande' }))
    const dite = await screen.findByText(/Vous avez demandé une modification le 02\/01\/2027/)
    await waitFor(() => expect(dite).toHaveFocus())
    expect(portailApi.devis.repondre).toHaveBeenCalledWith(ouvert.id, { type: 'modifier', motif: '', texte: 'Six panneaux' })
  })
})

describe('PortailClientDevis — refusé puis accepté', () => {
  it('un devis que le client a refusé ne promet plus de visite', async () => {
    const attente = exempleContrat('portail', 'mes_devis_liste').results.find((l) => l.motif_non_acceptable === 'visite_avant_signature')
    portailApi.devis.liste.mockResolvedValue({ data: { results: [{ ...attente, reponse: { type: 'refuser', le: '2027-01-02' } }] } })
    renderPage()
    expect(await screen.findByText(/Vous avez refusé ce devis/)).toBeInTheDocument()
    expect(screen.queryByTestId(`devis-visite-avant-signature-${attente.id}`)).toBeNull()
  })

  it('la carte d’un devis accepté ne dit plus « vous avez refusé »', async () => {
    const accepte = exempleContrat('portail', 'mes_devis_liste').results.find((l) => l.statut === 'accepte')
    portailApi.devis.liste.mockResolvedValue({ data: { results: [{ ...accepte, reponse: { type: 'refuser', le: '2027-01-02' } }] } })
    renderPage()
    await screen.findByText(accepte.reference)
    expect(screen.queryByText(/Vous avez refusé/)).toBeNull()
  })
})

describe('PortailClientDevis — T2-05 visite d’abord', () => {
  it('un devis envoyé non final dit pourquoi il n’a pas de bouton « Accepter »', async () => {
    portailApi.devis.liste.mockResolvedValue(reponseContrat('portail', 'mes_devis_liste'))
    const lignes = exempleContrat('portail', 'mes_devis_liste').results
    const attente = lignes.find((l) => l.motif_non_acceptable === 'visite_avant_signature')
    expect(attente).toBeTruthy()
    expect(attente.acceptable).toBe(false)
    renderPage()
    await screen.findByText(attente.reference)
    expect(screen.getByTestId(`devis-visite-avant-signature-${attente.id}`).textContent).toBe(
      'La signature se fera sur le devis final, après la visite technique. '
      + 'Votre conseiller vous contacte pour la planifier.')
    // Ni sur un devis acceptable, ni sur un refusé / accepté (motif null).
    for (const l of lignes.filter((x) => x.id !== attente.id)) {
      expect(screen.queryByTestId(`devis-visite-avant-signature-${l.id}`)).toBeNull()
    }
  })
})
