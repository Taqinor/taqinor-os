import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { screen, cleanup, fireEvent, waitFor } from '@testing-library/react'

/* PACT98 — Paiements de facture (portail) : rapprochement, jamais de bouton
   « Rejeter » (aucun service serveur ne pose le statut echoue). */

vi.mock('../../../api/portailApi', () => ({
  default: { admin: { virementsAnnonces: { liste: vi.fn() }, paiementsFacture: { liste: vi.fn(), rapprocher: vi.fn() } } },
}))

const droit = vi.hoisted(() => ({ encaisser: true }))
vi.mock('../../sav/useDroitMetier', () => ({ default: () => droit.encaisser }))

import portailApi from '../../../api/portailApi'
import PaiementsFacturePortailAdmin from './PaiementsFacturePortailAdmin'
import contrat from '../../../../../backend/django_core/apps/portail/contract_samples/virements_annonces.json'
import { enveloppe, pagine } from './paginationTest'
import { confirmer, renderPage } from './gestes.testHelpers'

beforeEach(() => { portailApi.admin.virementsAnnonces.liste.mockResolvedValue({ data: [] }) })
import bureau from '../../../../../backend/django_core/apps/portail/contract_samples/bureau_paiements_facture.json'

afterEach(() => { cleanup(); vi.clearAllMocks(); droit.encaisser = true })

const initie = {
  id: 5, facture_id: 3, facture_reference: 'FAC-3', montant: '900.00', methode: 'virement',
  statut: 'initie', reference: '', paye_le: null, date_creation: '2026-08-01T08:00:00Z',
}

describe('BUR-4, BUR-5 — les droits et les virements annoncés', () => {
  it("sans le droit d'encaisser : pas de bouton que le serveur refuserait, et la raison", async () => {
    droit.encaisser = false
    portailApi.admin.paiementsFacture.liste.mockResolvedValue({ data: enveloppe([initie]) })
    renderPage(<PaiementsFacturePortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('FAC-3').length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: /Rapprocher/ })).toBeNull()
    expect(screen.getByText(/demande le droit « Encaisser »/)).toBeInTheDocument()
  })

  it('un virement annoncé se lit ici, et mène à sa facture', async () => {
    portailApi.admin.paiementsFacture.liste.mockResolvedValue({ data: enveloppe([]) })
    portailApi.admin.virementsAnnonces.liste.mockResolvedValue({ data: [contrat.exemple] })
    renderPage(<PaiementsFacturePortailAdmin />)
    expect((await screen.findAllByText('À vérifier en banque')).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: 'FAC-202701-0004' })[0]).toHaveAttribute('href', '/ventes/factures?facture=12')
    expect(screen.getAllByText('02/01/2027').length).toBeGreaterThan(0)
  })
})

describe('PaiementsFacturePortailAdmin — PACT98', () => {
  it('charge par défaut la file « à rapprocher » (statut=initie)', async () => {
    portailApi.admin.paiementsFacture.liste.mockResolvedValue({ data: enveloppe([]) })
    renderPage(<PaiementsFacturePortailAdmin />)
    await waitFor(() => expect(portailApi.admin.paiementsFacture.liste)
      .toHaveBeenCalledWith({ statut: 'initie', page: 1, page_size: 200 }))
  })

  it('affiche le montant formaté et le statut', async () => {
    portailApi.admin.paiementsFacture.liste.mockResolvedValue({
      data: enveloppe([{
        id: 1, facture_id: 77, facture_reference: 'FAC-77', montant: '150.00', methode: 'virement',
        statut: 'initie', reference: '', paye_le: null, date_creation: '2026-08-01T08:00:00Z',
      }]),
    })
    renderPage(<PaiementsFacturePortailAdmin />)
    await waitFor(() => expect(
      screen.getAllByText('FAC-77').length).toBeGreaterThan(0))
    // Pas de séparateur de milliers en jeu ici (montant < 1000) : évite toute
    // dépendance à l'espace fine insécable rendue par Intl.NumberFormat('fr-FR').
    expect(screen.getAllByText('150,00 MAD').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Initié').length).toBeGreaterThan(0)
  })

  it('propose Rapprocher pour un paiement initié, jamais de bouton Rejeter', async () => {
    portailApi.admin.paiementsFacture.liste.mockResolvedValue({
      data: enveloppe([{
        id: 5, facture_id: 3, facture_reference: 'FAC-3', montant: '900.00', methode: 'virement',
        statut: 'initie', reference: '', paye_le: null, date_creation: '2026-08-01T08:00:00Z',
      }]),
    })
    portailApi.admin.paiementsFacture.rapprocher.mockResolvedValue({ data: {} })
    renderPage(<PaiementsFacturePortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('FAC-3').length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: /rejeter/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /Rapprocher/ }).at(-1))
    expect(await confirmer('Pas encore')).toHaveTextContent('FAC-3')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(portailApi.admin.paiementsFacture.rapprocher).not.toHaveBeenCalled()
    fireEvent.click(screen.getAllByRole('button', { name: /Rapprocher/ })[0])
    await confirmer('Le virement est reçu')
    await waitFor(() => expect(portailApi.admin.paiementsFacture.rapprocher).toHaveBeenCalledWith(5))
  })

  it("n'affiche aucune action pour un paiement déjà payé", async () => {
    portailApi.admin.paiementsFacture.liste.mockResolvedValue({
      data: enveloppe([{
        id: 9, facture_id: 4, facture_reference: 'FAC-4', montant: '400.00', methode: 'carte',
        statut: 'paye', reference: 'CMI-1', paye_le: '2026-08-01T10:00:00Z',
        date_creation: '2026-08-01T08:00:00Z',
      }]),
    })
    renderPage(<PaiementsFacturePortailAdmin />)
    await waitFor(() => expect(screen.getAllByText('FAC-4').length).toBeGreaterThan(0))
    expect(screen.queryByRole('button', { name: /Rapprocher/ })).not.toBeInTheDocument()
  })
})

describe('ADOC32 — toutes les pages (paiements)', () => {
  it('60 lignes sur deux pages', async () => {
    portailApi.admin.paiementsFacture.liste.mockImplementation(pagine(60, (n) => ({ id: n, facture_id: 1000 + n, montant: '150.00', methode: 'virement', statut: 'initie', reference: '', paye_le: null, date_creation: '2026-08-01T08:00:00Z' })))
    renderPage(<PaiementsFacturePortailAdmin />)
    expect((await screen.findAllByText('1–25 sur 60')).length).toBeGreaterThan(0)
    expect(portailApi.admin.paiementsFacture.liste).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }))
  })
})

describe('F12 — le client est nommé', () => {
  it('sur la ligne et dans la confirmation', async () => {
    portailApi.admin.paiementsFacture.liste.mockResolvedValue({ data: enveloppe([bureau.exemple]) })
    renderPage(<PaiementsFacturePortailAdmin />)
    expect((await screen.findAllByText('Nadia Alaoui')).length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByRole('button', { name: /Rapprocher/ })[0])
    expect(await confirmer('Pas encore')).toHaveTextContent('de Nadia Alaoui')
  })
})
