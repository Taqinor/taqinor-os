import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'

/* WIR232/ZMFG8/XMFG10 — vue unifiée Ajout/Retrait/Recyclage des pièces du
   ticket (getTicketPiecesUnifiees enfin consommé) + formulaire « Retirer une
   pièce » traçable (destination/opération/n° série), distinct du bouton
   « Retirer » existant (qui supprime la consommation sans laisser de trace).
   WIR233 — section Instructions éditable.
   Patron TicketDetailFacturation.test.jsx (savApi + api + installationsApi
   mockés, Provider redux minimal). */

const { getTicketPiecesUnifiees, retirerTicketPiece, updateTicketSpy } = vi.hoisted(() => ({
  getTicketPiecesUnifiees: vi.fn(() => Promise.resolve({
    data: { lignes: [], sous_totaux: { ajout: 0, retrait: 0, recyclage: 0 } },
  })),
  retirerTicketPiece: vi.fn(() => Promise.resolve({
    data: { id: 55, produit: 3, quantite: '1', destination: 'stock_occasion', restockee: true },
  })),
  updateTicketSpy: vi.fn(({ id, data }) => {
    const action = { type: 'sav/updateTicket/noop' }
    action.unwrap = () => Promise.resolve({ id, ...data })
    return action
  }),
}))

vi.mock('../../features/sav/store/ticketsSlice', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, updateTicket: (...a) => updateTicketSpy(...a) }
})

vi.mock('../../api/savApi', async () => (await import('./__tests__/ticketDetailTestKit')).savApiDetailMock({
  getTicketPiecesUnifiees: (...a) => getTicketPiecesUnifiees(...a),
  retirerTicketPiece: (...a) => retirerTicketPiece(...a),
}))

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn((url) => {
      if (url === '/stock/produits/') {
        return Promise.resolve({ data: [{ id: 3, nom: 'Onduleur HS', sku: 'OND-HS' }] })
      }
      return Promise.resolve({ data: [] })
    }),
  },
}))

vi.mock('../../api/installationsApi', async () => (await import('./__tests__/ticketDetailTestKit')).installationsApiVideMock())

vi.mock('../../utils/downloadBlob', async (importOriginal) => ({ ...(await importOriginal()), downloadBlob: vi.fn() }))

import savApi from '../../api/savApi'
import { downloadBlob } from '../../utils/downloadBlob'
import GardeAppareil from '../../components/sav/GardeAppareil'
import { TicketDetail } from '../../components/sav/TicketDetail'
import { renderTicketDetail } from './__tests__/ticketDetailTestKit'

afterEach(() => { cleanup(); vi.clearAllMocks() })

const renderDetail = (ticket, opts) => renderTicketDetail(TicketDetail, ticket, opts)

const baseTicket = {
  id: 1, reference: 'SAV-1', statut: 'en_cours', type: 'correctif',
  priorite: 'normale', sous_garantie: 'non', sous_garantie_effectif: 'non',
  couverture: 'a_determiner', devis_id_ext: null, facture_id_ext: null,
  instructions: '',
}

describe('TicketDetail — pièces du ticket, vue unifiée (WIR232)', () => {
  it('rend la vue unifiée à partir de getTicketPiecesUnifiees', async () => {
    getTicketPiecesUnifiees.mockResolvedValueOnce({
      data: {
        lignes: [
          { id: 10, operation: 'ajout', produit_id: 3, produit_nom: 'Onduleur HS', quantite: '1' },
          { id: 20, operation: 'retrait', produit_id: 3, produit_nom: 'Onduleur HS', quantite: '1', destination: 'rebut' },
        ],
        sous_totaux: { ajout: 1, retrait: 1, recyclage: 0 },
      },
    })
    renderDetail(baseTicket)
    await waitFor(() => expect(getTicketPiecesUnifiees).toHaveBeenCalledWith(1))
    const liste = await screen.findByTestId('pieces-unifiees-liste')
    expect(liste).toHaveTextContent('Ajout')
    expect(liste).toHaveTextContent('Retrait')
  })

  it('POST avec les champs exacts (produit/quantite/destination/operation/numero_serie) puis recharge', async () => {
    const user = userEvent.setup()
    renderDetail(baseTicket)
    await waitFor(() => expect(getTicketPiecesUnifiees).toHaveBeenCalled())

    await user.click(screen.getByRole('combobox', { name: 'Produit à retirer' }))
    await user.click(await screen.findByText('Onduleur HS (OND-HS)'))
    await user.click(screen.getByRole('combobox', { name: 'Destination' }))
    await user.click(await screen.findByText('Stock occasion'))

    getTicketPiecesUnifiees.mockClear()
    await user.click(screen.getByRole('button', { name: /Retirer une pièce/ }))

    await waitFor(() => expect(retirerTicketPiece).toHaveBeenCalledWith(1, expect.objectContaining({
      produit: '3', quantite: '1', destination: 'stock_occasion', operation: 'retrait',
    })))
    await waitFor(() => expect(getTicketPiecesUnifiees).toHaveBeenCalled())
  })

  it('400 FR affiché sans vider le formulaire', async () => {
    retirerTicketPiece.mockRejectedValueOnce({
      response: { data: { detail: 'Destination invalide.' } },
    })
    const user = userEvent.setup()
    renderDetail(baseTicket)
    await waitFor(() => expect(getTicketPiecesUnifiees).toHaveBeenCalled())

    await user.click(screen.getByRole('combobox', { name: 'Produit à retirer' }))
    await user.click(await screen.findByText('Onduleur HS (OND-HS)'))
    await user.click(screen.getByRole('button', { name: /Retirer une pièce/ }))

    expect(await screen.findByText('Destination invalide.')).toBeInTheDocument()
    // Le formulaire n'a PAS été vidé : le produit reste sélectionné (le
    // bouton resterait désactivé si `retirerForm.produit` avait été effacé).
    expect(screen.getByRole('button', { name: /Retirer une pièce/ })).toBeEnabled()
  })
})

describe('TicketDetail — Instructions (WIR233)', () => {
  it('édite les instructions et les enregistre avec le reste du ticket', async () => {
    const user = userEvent.setup()
    renderDetail(baseTicket)
    await screen.findByText('Ticket SAV — SAV-1', { exact: false })

    const zone = screen.getByLabelText("Instructions d'intervention")
    // `user.type` re-rend TOUT le détail du ticket à chaque frappe : 40
    // caractères coûtaient ~12 s isolé et dépassaient les 20 s de timeout dès
    // que la suite tourne en parallèle. Texte court + `delay: null` (aucune
    // temporisation entre frappes) : la saisie reste réelle, touche par touche.
    await user.type(zone, 'Couper le disjoncteur.', { delay: null })
    expect(zone).toHaveValue('Couper le disjoncteur.')
  }, 40000)

  const MASQUE = 'Prévoir la nacelle (montant réservé au bureau)'
  const RESERVE = "Ce texte contient un montant réservé au bureau : il n'a pas été modifié. Le reste est enregistré."
  const enregistrer = () => fireEvent.click(screen.getByRole('button', { name: 'Mettre à jour' }))

  it('un texte non touché ne part pas : seule la description changée est envoyée', async () => {
    renderDetail({ ...baseTicket, instructions: MASQUE, description: 'Onduleur HS' })
    fireEvent.change(await screen.findByDisplayValue('Onduleur HS'), { target: { value: 'Onduleur éteint' } })
    enregistrer()
    await waitFor(() => expect(updateTicketSpy).toHaveBeenCalledWith({ id: 1, data: { description: 'Onduleur éteint' } }))
    expect(screen.queryByText(RESERVE)).toBeNull()
  })

  it('texte laissé intact par le serveur : dit près du champ, valeur servie remise', async () => {
    const ticket = { ...baseTicket, instructions: MASQUE }
    updateTicketSpy.mockImplementationOnce(() => ({ type: 'noop', unwrap: () => Promise.resolve({
      ...ticket, champs_ignores: [{ champ: 'instructions', motif: 'montant_reserve_au_bureau' }] }) }))
    renderDetail(ticket)
    const zone = await screen.findByLabelText("Instructions d'intervention")
    fireEvent.change(zone, { target: { value: 'Texte réécrit' } })
    enregistrer()
    const avis = await screen.findByText(RESERVE)
    expect(zone.parentElement).toContainElement(avis)
    expect(zone).toHaveValue(MASQUE)
  })
})

const garde = (plus = {}) => ({
  numero: 1, designation: 'Onduleur 5 kW', serie: 'SN-9', etat: '',
  pris_le: '2026-03-01T10:00:00Z', pris_par: 'Sami', rendu_le: null,
  rendu_par: '', jours: 7, ...plus,
})
const etat = (gardes, appareil = null) => ({
  data: { chez_nous: gardes.some((g) => !g.rendu_le), appareil, gardes },
})

describe('GardeAppareil — D19 appareil emporté puis rendu', () => {
  beforeEach(() => {
    Object.assign(savApi, {
      getGardeAppareil: vi.fn(), prendreAppareil: vi.fn(), rendreAppareil: vi.fn(),
      recuGardePdf: vi.fn(() => Promise.resolve({ data: new Blob() })),
    })
  })

  it('sans équipement lié : saisit l\'appareil puis l\'emporte', async () => {
    savApi.getGardeAppareil.mockResolvedValue(etat([]))
    savApi.prendreAppareil.mockResolvedValue(etat([garde()]))
    const user = userEvent.setup()
    render(<GardeAppareil ticketId={5} peutGerer />)
    await user.type(await screen.findByLabelText('Quel appareil ?'), 'Onduleur 5 kW')
    await user.click(screen.getByRole('button', { name: 'Emporter l\'appareil' }))
    expect(savApi.prendreAppareil).toHaveBeenCalledWith(
      5, { designation: 'Onduleur 5 kW', serie: '', etat: '' })
  })

  it('chez nous : jours gardés, reçu de prise, puis rendre', async () => {
    savApi.getGardeAppareil
      .mockResolvedValueOnce(etat([garde()]))
      .mockResolvedValue(etat([garde({ rendu_le: '2026-03-08T10:00:00Z', etat_retour: 'Réparé' })]))
    savApi.rendreAppareil.mockResolvedValue({})
    const user = userEvent.setup()
    render(<GardeAppareil ticketId={5} peutGerer />)
    expect(await screen.findByText('Chez nous depuis 7 jours')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reçu de retour' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reçu de prise' }))
    expect(savApi.recuGardePdf).toHaveBeenCalledWith(5, 1, 'prise')
    expect(downloadBlob).toHaveBeenCalled()
    // D5 (revue écran) — le client signe ce reçu : l'état au retour est exigé.
    const rendre = screen.getByRole('button', { name: 'Rendre l\'appareil' })
    expect(rendre).toBeDisabled()
    await user.type(screen.getByLabelText('État au retour'), 'Réparé, boîtier propre')
    await user.click(rendre)
    expect(savApi.rendreAppareil).toHaveBeenCalledWith(5, { etat: 'Réparé, boîtier propre' })
    expect(await screen.findByText('Gardé 7 jours')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reçu de retour' })).toBeInTheDocument()
    expect(screen.getByText('État au retour : Réparé')).toBeInTheDocument()
  })

  it('lecture seule : aucun geste proposé', async () => {
    savApi.getGardeAppareil.mockResolvedValue(etat([garde()]))
    render(<GardeAppareil ticketId={5} peutGerer={false} />)
    await screen.findByText('Chez nous depuis 7 jours')
    expect(screen.queryByRole('button', { name: /Rendre|Emporter/ })).not.toBeInTheDocument()
  })
})
