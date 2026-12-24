import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CONTRAT from '../../../../backend/django_core/apps/installations/contract_samples/intervention_serials_attendus.json'

/* Verdict du tour 2 — panneaux de saisie : un onglet n'est jamais vide, et sur
   un toit sans réseau on saisit toujours. */

const file = vi.hoisted(() => ({ ops: [] }))
const outbox = vi.hoisted(() => ({ notifier: null }))
vi.mock('./offline/fieldOutbox', () => ({
  FIELD_OPS: {
    SERIAL: 'intervention.serial', COCHER_SAFETY: 'intervention.cocher_safety',
    CONSOMMATION_LIGNE: 'intervention.consommation_ligne',
  },
  BINARY_OPS: {},
  fieldOutbox: { pending: () => Promise.resolve([...file.ops]) },
  binaryOutbox: { pending: () => Promise.resolve([]) },
  queuePhoto: vi.fn(() => Promise.resolve('photo-1')),
  withOfflineFallback: async (onlineCall, opType, payload) => {
    try {
      return { queued: false, data: await onlineCall('cle-1') }
    } catch (err) {
      if (err?.response) throw err
      file.ops.push({ op_type: opType, payload })
      outbox.notifier()
      return { queued: true }
    }
  },
}))

const api = vi.hoisted(() => ({
  getSerials: vi.fn(), getSerialsAttendus: vi.fn(), ajouterSerial: vi.fn(),
  getSafety: vi.fn(), cocherSafety: vi.fn(), signerSafety: vi.fn(),
  getFiche: vi.fn(), getConsommation: vi.fn(), modifierLigneConsommation: vi.fn(),
}))
vi.mock('../../api/installationsApi', () => ({ default: api }))
vi.mock('../../pages/preferences/prefs', () => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.prefsMock())
))
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../ui', (importOriginal) => (
  import('./InterventionCapturePanels.testkit.js').then((m) => m.uiMock(importOriginal, toasts))
))

import { notifyOfflineOutboxChange } from '../../lib/offlineOutbox'
import { readCache } from '../offlinesync/readCache'
import { FichePanel, SerialsPanel, SafetyPanel, ConsommationPanel } from './InterventionCapturePanels'

const INTERVENTION = { id: 12 }
const reseau = () => Promise.reject(new Error('Network Error'))
const refus = (status) => Promise.reject(Object.assign(new Error('refus'), { response: { status, data: {} } }))
const viderLaFile = () => act(async () => { file.ops = []; notifyOfflineOutboxChange() })
const saisirNumero = async (numero) => {
  const user = userEvent.setup()
  await user.type(await screen.findByPlaceholderText('Composant (onduleur, panneau…)'), 'Onduleur')
  await user.type(screen.getByLabelText('N° de série'), numero)
  return user
}

beforeEach(async () => {
  await readCache.vider()
  file.ops = []
  outbox.notifier = notifyOfflineOutboxChange
  for (const f of Object.values(api)) f.mockImplementation(reseau)
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('FichePanel — jamais un onglet vide', () => {
  const PHRASE = 'Aucune fiche à remplir pour ce type d\'intervention.'

  it.each([['aucun gabarit', null], ['gabarit sans champ', { id: 1, valeurs: [] }]])('%s', async (_, data) => {
    api.getFiche.mockResolvedValue({ data })
    render(<FichePanel intervention={INTERVENTION} />)
    expect(await screen.findByText(PHRASE)).toBeInTheDocument()
  })

  it('lecture ratée : le dit, avec Réessayer', async () => {
    render(<FichePanel intervention={INTERVENTION} />)
    expect(await screen.findByText('Fiche non chargée.')).toBeInTheDocument()
    expect(screen.queryByText(PHRASE)).toBeNull()
    api.getFiche.mockResolvedValue({ data: null })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText(PHRASE)).toBeInTheDocument()
  })
})

describe('SerialsPanel — sans réseau', () => {
  // Une première ouverture avec réseau garde la copie, comme sur le téléphone ; puis le réseau tombe.
  const garderPuisCouper = async (lignes, attendus) => {
    api.getSerials.mockResolvedValue({ data: lignes })
    api.getSerialsAttendus.mockResolvedValue({ data: attendus })
    const { unmount } = render(<SerialsPanel intervention={INTERVENTION} />)
    await screen.findByText(lignes[0].numero_serie)
    await waitFor(async () => expect((await readCache.get('series', 12))?.data?.attendus).toEqual(attendus))
    unmount()
    api.getSerials.mockImplementation(reseau)
    api.getSerialsAttendus.mockImplementation(reseau)
  }

  it('sans copie : le formulaire reste, la saisie est « à envoyer » puis devient un relevé', async () => {
    render(<SerialsPanel intervention={INTERVENTION} />)
    const user = await saisirNumero('SN-9')
    expect(screen.getByText('Numéros de série non chargés.')).toBeInTheDocument()
    expect(screen.queryByText('Aucun relevé.')).toBeNull()
    await user.click(screen.getByRole('button', { name: /Ajouter le relevé/ }))
    expect(await screen.findByTestId('serie-a-envoyer')).toHaveTextContent('SN-9')
    expect(screen.getByTestId('serie-a-envoyer')).toHaveTextContent('à envoyer')

    await user.type(screen.getByLabelText('N° de série'), 'sn-9')
    expect(screen.getByText(/existe déjà sur ce chantier/)).toBeInTheDocument()

    api.getSerials.mockResolvedValue({ data: [{ id: 1, numero_serie: 'SN-9', designation: 'Onduleur' }] })
    await viderLaFile()
    expect(await screen.findByRole('button', { name: 'Supprimer le numéro SN-9' })).toBeInTheDocument()
    expect(screen.queryByTestId('serie-a-envoyer')).toBeNull()
    expect(screen.queryByText('Numéros de série non chargés.')).toBeNull()
  })

  it('avec copie : la liste gardée et la liste des composants servent', async () => {
    await garderPuisCouper([{ id: 3, numero_serie: 'GARDE-1', designation: 'Onduleur' }], CONTRAT.exemple)
    render(<SerialsPanel intervention={INTERVENTION} />)
    expect(await screen.findByText('GARDE-1')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Composant' })).toBeInTheDocument()
    expect(screen.getByText(/liste gardée sur le téléphone le/)).toBeInTheDocument()
  })

  it.each([403, 404])('refus %i : pas de formulaire, même avec une copie', async (status) => {
    await garderPuisCouper([{ id: 3, numero_serie: 'GARDE-1' }], CONTRAT.exemple)
    api.getSerials.mockImplementation(() => refus(status))
    render(<SerialsPanel intervention={INTERVENTION} />)
    expect(await screen.findByText('Numéros de série non chargés.')).toBeInTheDocument()
    expect(screen.queryByLabelText('N° de série')).toBeNull()
    expect(screen.queryByText('GARDE-1')).toBeNull()
  })
})

describe('SafetyPanel — sans réseau', () => {
  const CONSIGNES = { signe: false, items: [{ cle: 'a', libelle: 'Harnais', coche: false }] }

  it('la copie s’affiche, la coche gardée reste visible, la signature est dite non gardée', async () => {
    await readCache.put('securite', 12, CONSIGNES)
    render(<SafetyPanel intervention={INTERVENTION} />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('checkbox'))
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked())
    expect(screen.getByRole('status')).toHaveTextContent('La signature, elle, n\'est pas gardée')
    expect(screen.getByRole('button', { name: 'Signer les consignes' })).toBeDisabled()

    api.getSafety.mockResolvedValue({ data: { ...CONSIGNES, items: [{ ...CONSIGNES.items[0], coche: true }] } })
    await viderLaFile()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Signer les consignes' })).toBeEnabled())
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('refus 403 : la copie ne le couvre pas', async () => {
    await readCache.put('securite', 12, CONSIGNES)
    api.getSafety.mockImplementation(() => refus(403))
    render(<SafetyPanel intervention={INTERVENTION} />)
    expect(await screen.findByText('Consignes indisponibles.')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })
})

describe('ConsommationPanel — quantités pré-remplies', () => {
  const ligne = (extra) => ({
    id: 5, produit: 34, designation: 'Panneau', quantite_prevue: '10', quantite_utilisee: '10',
    variance: 0, justification: '', justification_requise: false, hors_nomenclature: false, ...extra,
  })
  // Le contrat : 2 numéros du produit 34 relevés sur l'intervention 12.
  const monter = (valide = false) => {
    api.getConsommation.mockResolvedValue({ data: { valide, lignes: [ligne()] } })
    api.getSerialsAttendus.mockResolvedValue({ data: CONTRAT.exemple })
    api.modifierLigneConsommation.mockResolvedValue({ data: {} })
    render(<ConsommationPanel intervention={INTERVENTION} />)
  }

  it('le dit, propose le nombre relevé, et n’envoie rien sans le geste', async () => {
    monter()
    expect(await screen.findByRole('note')).toHaveTextContent('pré-remplies avec le prévu')
    expect(await screen.findByText('2 numéros relevés')).toBeInTheDocument()
    expect(api.modifierLigneConsommation).not.toHaveBeenCalled()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reprendre 2 pour Panneau' }))
    await waitFor(() => expect(api.modifierLigneConsommation).toHaveBeenCalledWith(
      12, { ligne: 5, quantite_utilisee: '2' }))
    expect(screen.getByLabelText('Utilisé : Panneau')).toHaveValue(2)
    expect(screen.queryByText('2 numéros relevés')).toBeNull()
  })

  it('consommation validée : ni avertissement ni proposition', async () => {
    monter(true)
    expect(await screen.findByText('Validée — stock mis à jour')).toBeInTheDocument()
    expect(screen.queryByRole('note')).toBeNull()
    expect(screen.queryByText(/relevés/)).toBeNull()
  })
})
