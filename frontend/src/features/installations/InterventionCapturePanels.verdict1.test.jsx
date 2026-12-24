import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/* Verdict du tour 1 — panneaux de saisie : droit de valider, quantités, phrases
   d'attente, corbeilles tactiles, pannes d'un geste sans file hors ligne. */

const outbox = vi.hoisted(() => ({
  enqueue: vi.fn(() => Promise.resolve('op-1')),
  queuePhoto: vi.fn(() => Promise.resolve('photo-1')),
  FIELD_OPS: { CONSOMMATION_LIGNE: 'intervention.consommation_ligne' },
  withOfflineFallback: async (onlineCall, opType, payload) => {
    try {
      return { queued: false, data: await onlineCall() }
    } catch (err) {
      if (err?.response) throw err
      return { queued: true, clientOpId: await outbox.enqueue(opType, payload) }
    }
  },
}))
vi.mock('./offline/fieldOutbox', () => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.fieldOutboxMock(outbox))
))

const api = vi.hoisted(() => ({
  getSerials: vi.fn(),
  supprimerSerial: vi.fn(),
  getConsommation: vi.fn(),
  modifierLigneConsommation: vi.fn(),
  validerConsommation: vi.fn(),
  getMemos: vi.fn(),
  getReserves: vi.fn(),
  getToolReturn: vi.fn(),
  getSafety: vi.fn(),
  signerSafety: vi.fn(),
  getFiche: vi.fn(),
  renseignerFiche: vi.fn(),
}))
vi.mock('../../api/installationsApi', () => ({ default: api }))

vi.mock('../../pages/preferences/prefs', () => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.prefsMock())
))

const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../ui', (importOriginal) => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.uiMock(importOriginal, toasts))
))

import {
  SerialsPanel, ConsommationPanel, MemosPanel, ReservesPanel, ToolReturnPanel, SafetyPanel, FichePanel,
} from './InterventionCapturePanels'
import { readCache } from '../offlinesync/readCache'

beforeEach(() => readCache.vider())
import { ConfirmProvider } from '../../providers/ConfirmProvider'

const INTERVENTION = { id: 7 }
const PHRASE_BUREAU = 'La validation, qui sort le matériel du stock, se fait au bureau.'
const LIGNE = {
  variance: 0, justification: '', justification_requise: false, hors_nomenclature: false,
}
const CONSOMMATION = {
  valide: false,
  lignes: [
    { ...LIGNE, id: 1, designation: 'Panneau', quantite_prevue: '216.00', quantite_utilisee: '216.00' },
    { ...LIGNE, id: 2, designation: 'Rail', quantite_prevue: '2.50', quantite_utilisee: '2.50' },
  ],
}
const erreurReseau = () => Object.assign(new Error('Network Error'), { response: undefined })
const refus = (status, detail) => ({ response: { status, data: { detail } } })

beforeEach(() => {
  api.getConsommation.mockResolvedValue({ data: CONSOMMATION })
  api.modifierLigneConsommation.mockResolvedValue({ data: {} })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

const bouton = () => screen.queryByRole('button', { name: /Valider la consommation/ })

describe('ConsommationPanel — droit de valider (ACHT1529)', () => {
  it('peut_valider faux : pas de bouton, la phrase à la place, la saisie reste ouverte', async () => {
    render(<ConsommationPanel intervention={{ id: 7, peut_valider: false }} />)
    expect(await screen.findByText(PHRASE_BUREAU)).toBeInTheDocument()
    expect(bouton()).toBeNull()
    expect(screen.getByDisplayValue('216')).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Ajouter la ligne' })).toBeEnabled()
  })

  it.each([[{ id: 7 }], [{ id: 7, peut_valider: true }]])('%o : bouton comme avant', async (intervention) => {
    render(<ConsommationPanel intervention={intervention} />)
    await screen.findByDisplayValue('216')
    expect(bouton()).toBeInTheDocument()
    expect(screen.queryByText(PHRASE_BUREAU)).toBeNull()
  })
})

describe('ConsommationPanel — quantités', () => {
  it('« Prévu », champ et confirmation sans zéros inutiles', async () => {
    const user = userEvent.setup()
    render(<ConfirmProvider><ConsommationPanel intervention={INTERVENTION} /></ConfirmProvider>)
    expect(await screen.findByText('Prévu : 216')).toBeInTheDocument()
    expect(screen.getByText('Prévu : 2,5')).toBeInTheDocument()
    expect(screen.getByDisplayValue('2.5')).toBeInTheDocument()
    await user.click(bouton())
    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('216 × Panneau, 2,5 × Rail')
  })

  it('quitter le champ sans changer la valeur n’envoie rien ; la changer envoie', async () => {
    const user = userEvent.setup()
    render(<ConsommationPanel intervention={INTERVENTION} />)
    const champ = await screen.findByDisplayValue('216')
    await user.click(champ)
    await user.tab()
    expect(api.modifierLigneConsommation).not.toHaveBeenCalled()
    await user.clear(champ)
    await user.type(champ, '210')
    await user.tab()
    await waitFor(() => expect(api.modifierLigneConsommation).toHaveBeenCalledWith(
      7, { ligne: 1, quantite_utilisee: '210' }))
  })

  it('hors ligne, revenir à la valeur d’origine est bien mis en file', async () => {
    const user = userEvent.setup()
    api.modifierLigneConsommation.mockRejectedValue(erreurReseau())
    render(<ConsommationPanel intervention={INTERVENTION} />)
    const champ = await screen.findByDisplayValue('216')
    for (const [saisie, envois] of [['210', 1], ['216', 2]]) {
      await user.clear(champ)
      await user.type(champ, saisie)
      await user.tab()
      await waitFor(() => expect(outbox.enqueue).toHaveBeenCalledTimes(envois))
    }
    expect(outbox.enqueue.mock.calls[1][1]).toEqual({ intervention: 7, ligne: 1, quantite_utilisee: '216' })
  })
})

describe('Phrases d’attente', () => {
  it.each([
    [SerialsPanel, 'getSerials', 'Chargement des numéros de série…'],
    [ConsommationPanel, 'getConsommation', 'Chargement du matériel consommé…'],
    [MemosPanel, 'getMemos', 'Chargement des mémos vocaux…'],
    [ReservesPanel, 'getReserves', 'Chargement des réserves…'],
    [ToolReturnPanel, 'getToolReturn', 'Chargement du retour d\'outillage…'],
    [SafetyPanel, 'getSafety', 'Chargement des consignes de sécurité…'],
    [FichePanel, 'getFiche', 'Chargement de la fiche…'],
  ])('%#. %s', (Panneau, lecture, phrase) => {
    api[lecture].mockReturnValue(new Promise(() => {}))
    const { container } = render(<Panneau intervention={INTERVENTION} />)
    expect(container.textContent.trim()).toBe(phrase)
  })
})

describe('Corbeilles et lien « plaque » — cibles tactiles', () => {
  const CIBLE = ['min-h-[44px]', 'min-w-[44px]', 'shrink-0']

  it('relevés : bouton de 44 px qui nomme le numéro, lien plaque en 13 px', async () => {
    api.getSerials.mockResolvedValue({ data: [
      { id: 1, numero_serie: 'XYZ-1', designation: 'Onduleur', plaque_url: '/p.jpg' },
      { id: 2, numero_serie: '', designation: 'Batterie' },
    ] })
    render(<SerialsPanel intervention={INTERVENTION} />)
    expect(await screen.findByRole('button', { name: 'Supprimer le numéro XYZ-1' })).toHaveClass(...CIBLE)
    expect(screen.getByRole('button', { name: 'Supprimer le relevé Batterie' })).toHaveClass(...CIBLE)
    expect(screen.getByRole('link', { name: 'plaque' })).toHaveClass('min-h-[44px]', 'text-[13px]')
  })

  it('mémos : même corbeille', async () => {
    api.getMemos.mockResolvedValue({ data: [{ id: 3, transcript: '', transcrit: false }] })
    render(<MemosPanel intervention={INTERVENTION} />)
    expect(await screen.findByRole('button', { name: 'Supprimer le mémo 1' })).toHaveClass(...CIBLE)
  })
})

describe('Gestes sans file hors ligne', () => {
  const signer = async () => {
    const user = userEvent.setup()
    api.getSafety.mockResolvedValue({ data: { signe: false, items: [{ cle: 'a', libelle: 'Harnais', coche: true }] } })
    render(<SafetyPanel intervention={INTERVENTION} />)
    await user.click(await screen.findByRole('button', { name: 'Signer les consignes' }))
    await waitFor(() => expect(api.signerSafety).toHaveBeenCalled())
  }

  it('signature sans réseau : ne promet pas que la saisie repartira', async () => {
    api.signerSafety.mockRejectedValue(erreurReseau())
    await signer()
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(
      'Consignes non signées : pas de réseau, ou serveur injoignable.'))
  })

  it('signature refusée : le toast global le dit seul, pas de doublon local', async () => {
    api.signerSafety.mockRejectedValue(refus(400, 'Déjà signées.'))
    await signer()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Signer les consignes' })).toBeEnabled())
    expect(toasts.error).not.toHaveBeenCalled()
  })

  it.each([
    [erreurReseau(), 'Valeur non enregistrée : pas de réseau, ou serveur injoignable.'],
    [refus(400, 'Attend un nombre.'), 'Attend un nombre.'],
  ])('fiche, échec %#', async (erreur, phrase) => {
    const user = userEvent.setup()
    api.getFiche.mockResolvedValue({ data: { id: 1, valeurs: [
      { id: 11, champ_libelle: 'Tension', champ_type: 'mesure', valeur: '' },
    ] } })
    api.renseignerFiche.mockRejectedValue(erreur)
    render(<FichePanel intervention={INTERVENTION} />)
    await user.type(await screen.findByLabelText('Tension'), '230')
    await user.tab()
    expect((await screen.findByRole('alert')).textContent).toBe(phrase)
    expect(screen.getByLabelText('Tension')).toHaveValue('230')
  })

  it('suppression d’un relevé sans réseau : phrase complète', async () => {
    const user = userEvent.setup()
    api.getSerials.mockResolvedValue({ data: [{ id: 1, numero_serie: 'XYZ-1' }] })
    api.supprimerSerial.mockRejectedValue(erreurReseau())
    render(<SerialsPanel intervention={INTERVENTION} />)
    await user.click(await screen.findByTitle('Supprimer'))
    await user.click(screen.getByRole('button', { name: 'Supprimer' }))
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(
      'Suppression non effectuée : pas de réseau, ou serveur injoignable.'))
  })
})
