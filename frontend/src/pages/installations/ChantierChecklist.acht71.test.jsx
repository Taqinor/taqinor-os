// ACHT71 — l'op hors-ligne `chantier.cocher_checklist` porte la série saisie
// (forme du contrat ACHT40) ; une erreur de chargement n'est pas une liste
// vide. Le test IMPORTE le contrat partagé et relit l'op dans la VRAIE file
// `fieldOutbox` (aucun mock de la file).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { documentContrat } from '../../test/fixtures/contractSamples'

const { apiChecklist } = vi.hoisted(() => ({
  apiChecklist: { cocherChecklistMuet: vi.fn(), getChecklist: vi.fn() },
}))
vi.mock('../preferences/prefs', () => ({
  compressPhotoForUpload: vi.fn((f) => Promise.resolve(f)),
}))
vi.mock('../../api/installationsApi', () => ({ default: apiChecklist }))
vi.mock('../../api/recordsApi', () => ({ default: { envoyer: vi.fn(), uploadAttachment: vi.fn() } }))
vi.mock('../../features/pwa/CameraCapture', () => ({ default: () => null }))
vi.mock('../../components/ProduitPicker', () => ({
  default: ({ onChange }) => (
    <button type="button" onClick={() => onChange(87)}>Choisir le produit</button>
  ),
}))
const toasts = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../ui', async (importActual) => {
  const actual = await importActual()
  return { ...actual, toast: toasts }
})

import ChantierChecklist from './ChantierChecklist'
import { fieldOutbox } from '../../features/installations/offline/fieldOutbox'
import { readCache } from '../../features/offlinesync/readCache'

const CONTRAT = documentContrat('installations', 'field_sync_cocher_checklist')
const [OP_SERIE, OP_SANS_SERIE] = CONTRAT.requete.ops

const item = (cle, libelle, capture_serie) => ({
  id: 1, cle, libelle, ordre: 1, capture_serie, photo_obligatoire: false,
  fait: false, fait_par_nom: null, fait_le: null, photos_count: 0,
})

const rendre = () => render(
  <MemoryRouter><ChantierChecklist installationId={88} produits={[]} /></MemoryRouter>,
)

beforeEach(async () => {
  vi.clearAllMocks()
  await fieldOutbox.clear()
  await readCache.vider()
  // Coupure réseau : pas de `response` sur l'erreur.
  apiChecklist.cocherChecklistMuet.mockRejectedValue(new Error('Network Error'))
})
afterEach(() => cleanup())

describe('ChantierChecklist — ACHT71', () => {
  it('hors-ligne, l’op filée porte la série saisie (forme du contrat)', async () => {
    apiChecklist.getChecklist.mockResolvedValue({
      data: { items: [item('pose_onduleur', 'Pose onduleur', true)], completion: 0 },
    })
    const user = userEvent.setup()
    rendre()
    await screen.findByText('Pose onduleur')
    await user.click(screen.getByRole('button', { name: 'Choisir le produit' }))
    await user.type(screen.getByPlaceholderText(/N° de série/),
      OP_SERIE.payload.equipements[0].numero_serie)
    await user.click(screen.getByRole('checkbox'))

    await waitFor(async () => expect(await fieldOutbox.pending()).toHaveLength(1))
    const [op] = await fieldOutbox.pending()
    expect(op.op_type).toBe(OP_SERIE.op_type)
    expect(op.payload).toEqual(OP_SERIE.payload)
    expect(toasts.success).toHaveBeenCalledWith(
      'Hors ligne — coché, série enregistrée à la synchro.')
  })

  it('hors-ligne sans série : equipements vide (forme du contrat)', async () => {
    installationsApi_item('pose_panneaux', 'Pose panneaux')
    const user = userEvent.setup()
    rendre()
    await screen.findByText('Pose panneaux')
    await user.click(screen.getByRole('checkbox'))
    await waitFor(async () => expect(await fieldOutbox.pending()).toHaveLength(1))
    const [op] = await fieldOutbox.pending()
    expect(op.payload).toEqual(OP_SANS_SERIE.payload)
  })

  it('un échec de chargement n’affiche pas « Aucune étape modèle »', async () => {
    apiChecklist.getChecklist.mockRejectedValueOnce(new Error('boom'))
    rendre()
    expect(await screen.findByText(/Checklist indisponible/)).toBeInTheDocument()
    expect(screen.queryByText(/Aucune étape modèle/)).toBeNull()
    expect(screen.getByRole('button', { name: 'réessayer' })).toBeInTheDocument()
  })
})

function installationsApi_item(cle, libelle) {
  apiChecklist.getChecklist.mockResolvedValue({
    data: { items: [item(cle, libelle, false)], completion: 0 },
  })
}

describe('ChantierChecklist — verdict P4 n°1 (G2)', () => {
  it('sans réseau, la copie gardée s’ouvre avec les coches en attente', async () => {
    const items = ['a', 'b', 'c', 'd'].map((c, i) => ({ ...item(c, `Point ${c}`, false), id: i, fait: i === 0 }))
    apiChecklist.getChecklist.mockResolvedValueOnce({ data: { items, completion: 25 } })
    const user = userEvent.setup()
    const { unmount } = rendre()
    await user.click(await screen.findByRole('checkbox', { name: 'Point b' }))
    await waitFor(async () => expect(await fieldOutbox.count()).toBe(1))
    expect(await screen.findByText(/50\s?%/)).toBeInTheDocument()
    unmount()

    apiChecklist.getChecklist.mockRejectedValue(new Error('Network Error'))
    rendre()
    expect(await screen.findByRole('checkbox', { name: 'Point b' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Point a' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Point c' })).not.toBeChecked()
    expect(screen.getByText(/50\s?%/)).toBeInTheDocument()
    expect(screen.getByText(/Copie gardée sur ce téléphone à \d\d:\d\d/)).toBeInTheDocument()
    expect(screen.queryByText(/Checklist indisponible/)).not.toBeInTheDocument()
  })

  it('un refus du serveur n’ouvre pas la copie', async () => {
    await readCache.put('checklist', 88, { items: [item('a', 'Point a', false)], completion: 0 })
    apiChecklist.getChecklist.mockRejectedValue({ response: { status: 403 } })
    rendre()
    expect(await screen.findByText(/Checklist indisponible/)).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })
})
