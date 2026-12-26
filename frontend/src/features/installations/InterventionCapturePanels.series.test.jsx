import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/* ACHT1984 — « Consommé » : la quantité des panneaux et des onduleurs vient des
   numéros de série relevés. Elle se lit avec sa provenance, elle ne se tape pas. */

const api = vi.hoisted(() => ({
  getConsommation: vi.fn(), modifierLigneConsommation: vi.fn(), ajouterLigneConsommation: vi.fn(),
  validerConsommation: vi.fn(), getSerialsAttendus: vi.fn(),
}))
vi.mock('../../api/installationsApi', () => ({ default: api }))
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const outbox = vi.hoisted(() => ({
  withOfflineFallback: vi.fn(), queuePhoto: vi.fn(), pending: vi.fn(),
  FIELD_OPS: { SERIAL: 'intervention.serial', CONSOMMATION_LIGNE: 'intervention.consommation_ligne' },
}))
vi.mock('./offline/fieldOutbox', () => (
  import('./InterventionCapturePanels.testkit.js').then((m) => ({
    ...m.fieldOutboxMock(outbox), BINARY_OPS: {},
    fieldOutbox: { pending: outbox.pending }, binaryOutbox: { pending: () => Promise.resolve([]) },
  }))
))
vi.mock('../../ui', (importOriginal) => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.uiMock(importOriginal, toasts))
))

import { ConsommationPanel } from './InterventionCapturePanels'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

const ligne = (champs) => ({
  id: 5, produit: 7, designation: 'Panneau 710 W', quantite_prevue: '216.00', quantite_utilisee: '96.00',
  quantite_source: 'series', variance: -120, justification: '', justification_requise: false,
  hors_nomenclature: false, ...champs,
})
const cable = ligne({ id: 6, produit: 8, designation: 'Câble', quantite_prevue: '50.00', quantite_utilisee: '50.00', quantite_source: 'saisie', variance: 0 })
const servir = (...lignes) => ({ data: { valide: false, lignes, sorties_prevues: lignes.map((l) => ({ ligne: l.id, quantite: l.quantite_utilisee })) } })
const ouvrir = () => render(<ConfirmProvider><ConsommationPanel intervention={{ id: 42, reference: 'INT-42' }} /></ConfirmProvider>)

beforeEach(() => { outbox.pending.mockResolvedValue([]); api.getSerialsAttendus.mockResolvedValue({ data: { produits: [] } }) })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('ConsommationPanel : quantité comptée sur les séries', () => {
  it('dit le compte et sa provenance, sans champ ni justification à remplir', async () => {
    api.getConsommation.mockResolvedValue(servir(ligne(), cable))
    ouvrir()
    expect(await screen.findByText(/Compté sur les numéros de série relevés/)).toBeInTheDocument()
    expect(screen.getByText(/Utilisé : 96\./)).toBeInTheDocument()
    expect(screen.queryByLabelText('Utilisé : Panneau 710 W')).toBeNull()
    expect(screen.queryByPlaceholderText("Justification de l'écart")).toBeNull()
    expect(screen.getByLabelText('Utilisé : Câble')).toHaveValue(50)
  })

  it('une ligne sans numéro garde son champ ; un dépassement se justifie', async () => {
    api.getConsommation.mockResolvedValue(servir(
      ligne({ quantite_source: 'saisie', quantite_utilisee: '0.00' }),
      ligne({ id: 9, designation: 'Onduleur', quantite_prevue: '2.00', quantite_utilisee: '3.00', variance: 1, justification_requise: true })))
    ouvrir()
    expect(await screen.findByLabelText('Utilisé : Panneau 710 W')).toHaveValue(0)
    expect(screen.queryByLabelText('Utilisé : Onduleur')).toBeNull()
    expect(screen.getByText(/Justifier l'écart/)).toBeInTheDocument()
  })

  it('la confirmation annonce le compte du moment', async () => {
    api.getConsommation.mockResolvedValueOnce(servir(ligne())).mockResolvedValue(servir(ligne({ quantite_utilisee: '97.00' })))
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: /^Valider/ }))
    expect(await screen.findByText(/Sortiront du stock : 97 × Panneau 710 W/)).toBeInTheDocument()
  })

  it('des numéros relevés depuis l’ouverture remplacent la quantité affichée avant la confirmation', async () => {
    api.getConsommation.mockResolvedValueOnce(servir(ligne({ quantite_source: 'saisie', quantite_utilisee: '0.00' })))
      .mockResolvedValue(servir(ligne()))
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: /^Valider/ }))
    expect(await screen.findByText(/Sortiront du stock : 96 × Panneau 710 W/)).toBeInTheDocument()
  })

  it('des numéros encore en file : la validation attend leur envoi', async () => {
    outbox.pending.mockResolvedValue([{ op_type: 'intervention.serial', client_op_id: 'x', payload: { intervention: 42, produit: 7, numero_serie: 'P-97' } }])
    api.getConsommation.mockResolvedValue(servir(ligne()))
    ouvrir()
    await waitFor(() => expect(outbox.pending).toHaveBeenCalled())
    fireEvent.click(await screen.findByRole('button', { name: /^Valider/ }))
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(expect.stringMatching(/attendent encore le réseau/)))
    expect(api.validerConsommation).not.toHaveBeenCalled()
  })

  it('compte illisible : rien ne se valide', async () => {
    api.getConsommation.mockResolvedValueOnce(servir(ligne())).mockRejectedValue(new Error('réseau'))
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: /^Valider/ }))
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(expect.stringMatching(/n’ont pas pu être relues/)))
    expect(api.validerConsommation).not.toHaveBeenCalled()
  })

  it('un appareil sans numéro lisible s’ajoute à la main, avec une justification obligatoire', async () => {
    api.getConsommation.mockResolvedValueOnce(servir(ligne(), cable)).mockResolvedValue(servir(ligne(), cable,
      ligne({ id: 11, quantite_prevue: '0.00', quantite_utilisee: '2.00', quantite_source: 'saisie', variance: 2, justification: 'étiquette arrachée', hors_nomenclature: true })))
    api.ajouterLigneConsommation.mockResolvedValue({ data: {} })
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: 'Ajouter sans numéro : Panneau 710 W' }))
    expect(screen.queryByRole('button', { name: 'Ajouter sans numéro : Câble' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Quantité sans numéro'), { target: { value: '2' } })
    const ajouter = screen.getByRole('button', { name: 'Ajouter' })
    expect(ajouter).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Justification (obligatoire)'), { target: { value: 'étiquette arrachée' } })
    fireEvent.click(ajouter)
    await waitFor(() => expect(api.ajouterLigneConsommation).toHaveBeenCalledWith(42, {
      produit: 7, designation: 'Panneau 710 W', quantite_utilisee: '2', justification: 'étiquette arrachée' }))
    expect(await screen.findByText('sans numéro lisible')).toBeInTheDocument()
    expect(screen.queryByText('hors devis')).toBeNull()
  })
})
