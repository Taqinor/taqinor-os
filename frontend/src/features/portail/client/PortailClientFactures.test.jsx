import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import userEvent from '@testing-library/user-event'
import { exempleContrat, reponseContrat } from '../../../test/fixtures/contractSamples'

/* AUD137 — une facture ANNULÉE (ou déjà PAYÉE) n'affiche plus « reste dû » ni
   le bouton « Payer » : l'écran lit désormais `payable` (jamais `!payee`
   seul), champ posé par `apps.ventes.selectors.factures_du_client_portail`
   côté serveur. La charge de la liste vient du contrat COMMITTÉ
   (`apps/portail/contract_samples/mes_factures_liste.json`, PACT10) — jamais
   un `PAYLOAD` réécrit à la main ici : si le serveur change de forme, ce test
   casse tout seul.

   Le contrat porte exactement TROIS factures : FAC-2026-0101 (émise,
   payable), FAC-2026-0102 (annulée, non payable) et FAC-2026-0100 (payée,
   non payable) — d'où les décomptes globaux « exactement UN bouton Payer »
   plutôt qu'un scoping DOM par carte. */

vi.mock('../../../api/portailApi', () => ({
  default: { factures: { liste: vi.fn(), payer: vi.fn(), annoncerVirement: vi.fn(), pdfUrl: (id) => `/facture/${id}.pdf` } },
}))

import portailApi from '../../../api/portailApi'
import PortailClientFactures from './PortailClientFactures.jsx'

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderPage() {
  return render(
    <MemoryRouter>
      <ThemeProvider><PortailClientFactures /></ThemeProvider>
    </MemoryRouter>,
  )
}

describe('PortailClientFactures — AUD137', () => {
  it('les trois factures du contrat committé sont toutes affichées', async () => {
    portailApi.factures.liste.mockResolvedValue(
      reponseContrat('portail', 'mes_factures_liste'))
    renderPage()

    await screen.findByText('FAC-2026-0101')
    expect(screen.getByText('FAC-2026-0102')).toBeInTheDocument()
    expect(screen.getByText('FAC-2026-0100')).toBeInTheDocument()
  })

  it('seule la facture payable (émise) montre « reste dû » et « Payer » — '
     + "l'annulée et la payée n'affichent ni l'un ni l'autre", async () => {
    portailApi.factures.liste.mockResolvedValue(
      reponseContrat('portail', 'mes_factures_liste'))
    renderPage()

    await screen.findByText('FAC-2026-0101')
    // Une seule facture `payable: true` dans le contrat -> exactement un
    // bouton et une mention « reste dû », jamais trois.
    expect(screen.getAllByRole('button', { name: /payer/i })).toHaveLength(1)
    expect(screen.getAllByText(/reste dû/i)).toHaveLength(1)
    // L'émise et la payée se lisent ; l'annulée, non.
    expect(screen.getAllByRole('link', { name: /^Voir la facture/ }).map((a) => a.getAttribute('href')))
      .toEqual(['/facture/101.pdf', '/facture/100.pdf'])
  })

  it('en lecture seule, aucun bouton « Payer » : une phrase, et la facture se lit', async () => {
    portailApi.factures.liste.mockResolvedValue({ data: { ...exempleContrat('portail', 'mes_factures_liste'), peut_ecrire: false } })
    renderPage()
    expect(await screen.findByText(/Vous pouvez seulement consulter/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /payer/i })).toBeNull()
    expect(screen.getAllByRole('link', { name: /^Voir la facture/ })).toHaveLength(2)
  })

  it('PT-26 — « Payer » montre comment payer, dans la carte de la facture', async () => {
    portailApi.factures.liste.mockResolvedValue(
      reponseContrat('portail', 'mes_factures_liste'))
    portailApi.factures.payer.mockResolvedValue({
      data: {
        paiement_id: null, reference: 'FAC-2026-0101', statut: null,
        montant: '12000.00', paiement_en_ligne_actif: false,
        virement: { beneficiaire: 'Taqinor Solar', banque: 'Banque Une', rib: '011 780 0000' },
      },
    })
    renderPage()

    await screen.findByText('FAC-2026-0101')
    expect(screen.queryByText(/bientôt/)).toBeNull() // D-PP-2 : aucune carte promise
    screen.getByRole('button', { name: /payer/i }).click()
    const bloc = await screen.findByRole('status')
    expect(portailApi.factures.payer).toHaveBeenCalledWith(101)
    expect(bloc).toHaveTextContent(/Montant à virer : 12.000,00/)
    expect(bloc).toHaveTextContent('Taqinor Solar (Banque Une)')
    expect(bloc).toHaveTextContent('RIB : 011 780 0000')
    expect(bloc).toHaveTextContent('Référence à écrire sur le virement : FAC-2026-0101')
    expect(bloc).not.toHaveTextContent(/intention/)
  })

  it('PT-25 — « J’ai effectué le virement » : date, montant et reçu partent ; la page dit que la facture reste due', async () => {
    portailApi.factures.liste.mockResolvedValue(reponseContrat('portail', 'mes_factures_liste'))
    portailApi.factures.payer.mockResolvedValue({ data: { montant: '12000.00', reference: 'FAC-2026-0101', virement: { rib: '011' } } })
    portailApi.factures.annoncerVirement
      .mockRejectedValueOnce({ response: { status: 400, data: { date: 'Vérifiez la date du virement.' } } })
      .mockResolvedValueOnce({ data: exempleContrat('portail', 'mes_factures_virement') })
    renderPage()
    await userEvent.click(await screen.findByRole('button', { name: /payer/i }))
    await userEvent.click(await screen.findByRole('button', { name: /^J’ai effectué le virement de la facture / }))
    const recu = new File(['x'], 'recu.jpg', { type: 'image/jpeg' })
    await userEvent.upload(screen.getByLabelText(/reçu/), recu)
    await userEvent.click(screen.getByRole('button', { name: 'Prévenir le bureau' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Vérifiez la date du virement.')
    await userEvent.click(screen.getByRole('button', { name: 'Prévenir le bureau' }))
    expect(await screen.findByText('Virement en vérification')).toBeInTheDocument()
    expect(screen.getByText(/La facture reste due/)).toHaveTextContent('15/12/2026')
    expect(portailApi.factures.annoncerVirement).toHaveBeenLastCalledWith(
      101, { date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), montant: '12000.00', recu })
    expect(screen.queryByRole('button', { name: /payer/i })).toBeNull()
  })

  it('PT-26 — sans RIB renseigné, la page le dit', async () => {
    portailApi.factures.liste.mockResolvedValue(
      reponseContrat('portail', 'mes_factures_liste'))
    portailApi.factures.payer.mockResolvedValue({ data: { montant: '1', virement: { rib: '' } } })
    renderPage()
    ;(await screen.findByRole('button', { name: /payer/i })).click()
    expect(await screen.findByRole('status')).toHaveTextContent('Contactez-nous')
  })
})
