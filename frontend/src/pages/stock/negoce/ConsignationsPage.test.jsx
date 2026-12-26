import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react'
import { makeAuthStore, renderStockPage } from '../stockPage.testHelpers'
import { documentContrat } from '../../../test/fixtures/contractSamples'

/* ============================================================================
   ASTK221 — écran « Consignation ». Réponses = contrat committé
   `negoce_consignation_rfa.json` (ASTK164) ; seul axios est mocké. Les clés
   facture_id / facture_reference viennent de `exemple_nouveau_astk198`.
   ========================================================================== */

vi.mock('../../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}))

import api from '../../../api/axios'
import ConsignationsPage from './ConsignationsPage'

const R = documentContrat('stock', 'negoce_consignation_rfa').routes
const LISTE = R.consignations.exemple
const DECL_FACTUREE = R.consignation_declarer_consommation.exemple_nouveau_astk198
const PARAMS = R.parametres_negoce.exemple

let etat
function brancher() {
  etat = LISTE
  api.get.mockImplementation((url) => {
    if (url === '/stock/consignations/') return Promise.resolve({ data: etat })
    if (url === '/stock/parametres-negoce/') return Promise.resolve({ data: PARAMS })
    if (url === '/crm/clients/') return Promise.resolve({ data: { results: [{ id: 12, nom: 'Client Alpha' }] } })
    if (url === '/stock/produits/') return Promise.resolve({ data: { results: [{ id: 88, nom: 'Onduleur 3 kW' }] } })
    return Promise.reject(new Error(`GET inattendu ${url}`))
  })
}

// ADRG34 — « Déclarer » suit `ventes_creer` : le store de test le porte par défaut.
// ADRG38 — « Réglages » suit `parametres_modifier` : porté par défaut aussi.
const monter = (permissions = ['stock_voir', 'stock_modifier', 'stock_mouvement', 'stock_magasin', 'ventes_creer', 'parametres_modifier']) =>
  renderStockPage(ConsignationsPage, makeAuthStore({ permissions }))

beforeEach(() => { vi.clearAllMocks(); brancher() })
afterEach(() => { cleanup() })

describe('ASTK221 — ConsignationsPage', () => {
  it('ADRG34 — sans `ventes_creer` : pas de « Déclarer la consommation »', async () => {
    monter(['stock_voir', 'stock_modifier', 'stock_mouvement'])
    expect((await screen.findAllByRole('button', { name: /Relevé PDF/ })).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Déclarer la consommation/i })).toBeNull()
  })

  it('sans `stock_magasin` : pas de « Créer le dépôt »', async () => {
    monter(['stock_voir', 'stock_modifier', 'stock_mouvement'])
    await screen.findAllByRole('button', { name: /Relevé PDF/ })
    expect(screen.queryByRole('button', { name: /Créer le dépôt/ })).toBeNull()
  })

  it('déclarer affiche la facture créée', async () => {
    api.post.mockImplementation(() => {
      etat = { ...LISTE, results: [{
        ...LISTE.results[0], quantite_consommee_declaree: 8, quantite_restante: 12,
        declarations: [...LISTE.results[0].declarations, DECL_FACTUREE],
      }] }
      return Promise.resolve({ data: DECL_FACTUREE })
    })
    monter()
    fireEvent.change(await screen.findByLabelText('Quantité consommée dépôt 6'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: /Déclarer la consommation/i }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/stock/consignations/6/declarer-consommation/', expect.objectContaining({ quantite: 2 })))
    const lien = await screen.findByRole('link', { name: /FAC-2026-10-0042/ })
    expect(lien).toHaveAttribute('href', '/ventes/factures?id=311')
    expect(screen.getByText(/Facturée/)).toBeInTheDocument()
  })

  it('ERR-ASTK221 — la liste relue sert facture_id/facture_reference (contrat) et le lien survit', async () => {
    const declListe = LISTE.results[0].declarations[0]
    expect(Object.keys(declListe)).toEqual(expect.arrayContaining(['facture_id', 'facture_reference']))
    etat = { ...LISTE, results: [{
      ...LISTE.results[0],
      declarations: [{ ...declListe, statut: 'facturee', facture_id: DECL_FACTUREE.facture_id,
        facture_reference: DECL_FACTUREE.facture_reference }],
    }] }
    monter()
    const lien = await screen.findByRole('link', { name: /FAC-2026-10-0042/ })
    expect(lien).toHaveAttribute('href', '/ventes/factures?id=311')
  })

  it('affiche le restant du dépôt relu du serveur', async () => {
    monter()
    expect(await screen.findByText(/restant 16/i)).toBeInTheDocument()
  })

  it('refuse une quantité décimale sous le champ', async () => {
    monter()
    fireEvent.change(await screen.findByLabelText('Quantité consommée dépôt 6'), { target: { value: '1.5' } })
    fireEvent.click(screen.getByRole('button', { name: /Déclarer la consommation/i }))
    expect(await screen.findByText(/nombre entier/i)).toBeInTheDocument()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('une consommation supérieure au restant affiche le 409 serveur', async () => {
    api.post.mockRejectedValue({
      response: { status: 409, data: R.consignation_declarer_consommation.exemple_erreur_409 },
    })
    monter()
    fireEvent.change(await screen.findByLabelText('Quantité consommée dépôt 6'), { target: { value: '99' } })
    fireEvent.click(screen.getByRole('button', { name: /Déclarer la consommation/i }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      R.consignation_declarer_consommation.exemple_erreur_409.detail)
  })

  it('crée un dépôt avec le corps attendu', async () => {
    api.post.mockResolvedValue({ data: R.consignations.exemple_element })
    monter()
    fireEvent.change(await screen.findByLabelText('Client'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('Produit'), { target: { value: '88' } })
    fireEvent.change(screen.getByLabelText('Quantité déposée'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: /Créer le dépôt/i }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/stock/consignations/', expect.objectContaining({
      client: 12, produit: 88, quantite_deposee: 4 })))
  })

  it('module consignation éteint : message serveur affiché', async () => {
    api.get.mockImplementation((url) => {
      if (url === '/stock/consignations/') {
        return Promise.reject({ response: { status: 403, data: R.consignations.exemple_erreur_403_module_eteint } })
      }
      return Promise.resolve({ data: { results: [] } })
    })
    monter()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      R.consignations.exemple_erreur_403_module_eteint.detail)
  })

  it('réglages : deux champs seulement', async () => {
    monter()
    fireEvent.click(await screen.findByRole('tab', { name: /Réglages/i }))
    const panneau = await screen.findByRole('tabpanel')
    expect(await within(panneau).findByLabelText('Consignation activée')).toBeChecked()
    expect(within(panneau).getByLabelText('Horizon ATP (jours)')).toHaveValue(30)
    expect(within(panneau).getAllByRole('checkbox').length + within(panneau).getAllByRole('spinbutton').length
      + within(panneau).queryAllByRole('textbox').length).toBe(2)
  })

  it('réglages : enregistre uniquement les deux champs', async () => {
    api.patch.mockResolvedValue({ data: PARAMS })
    monter()
    fireEvent.click(await screen.findByRole('tab', { name: /Réglages/i }))
    fireEvent.change(await screen.findByLabelText('Horizon ATP (jours)'), { target: { value: '45' } })
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer/i }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/stock/parametres-negoce/', {
      consignation_activee: true, atp_horizon_jours: 45 }))
  })

  it("ADRG38 — sans `parametres_modifier` : réglages en lecture seule, pas d'« Enregistrer »", async () => {
    monter(['stock_voir', 'stock_modifier', 'stock_mouvement', 'ventes_creer'])
    fireEvent.click(await screen.findByRole('tab', { name: /Réglages/i }))
    const panneau = await screen.findByRole('tabpanel')
    expect(await within(panneau).findByLabelText('Consignation activée')).toBeDisabled()
    expect(within(panneau).getByLabelText('Horizon ATP (jours)')).toBeDisabled()
    expect(within(panneau).queryByRole('button', { name: /Enregistrer/i })).toBeNull()
  })

  it('ADRG129 — « Exporter (Excel) » suit `stock_export` : Commercial responsable absent, Technicien responsable présent', async () => {
    monter(['stock_voir', 'ventes_creer'])
    expect((await screen.findAllByRole('button', { name: /Relevé PDF/ })).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: /Exporter \(Excel\)/ })).toBeNull()
    cleanup()
    monter(['stock_voir', 'stock_mouvement', 'stock_export'])
    expect(await screen.findByRole('button', { name: /Exporter \(Excel\)/ })).toBeInTheDocument()
  })
})
