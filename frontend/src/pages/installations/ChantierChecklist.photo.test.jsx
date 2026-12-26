// Revue chantier 26/10/2026 — la checklist chantier ne cache plus les refus
// du serveur (409 « Photo requise ») et annonce l'étape à photo obligatoire
// avant même le clic (case désactivée, « Photo requise »).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { installationsApiMock, toasts } = vi.hoisted(() => ({
  installationsApiMock: { getChecklist: vi.fn(), cocherChecklistMuet: vi.fn(), getSafety: vi.fn() },
  toasts: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('../../api/installationsApi', () => ({ default: installationsApiMock }))
vi.mock('../../api/recordsApi', () => import('./ChantierChecklist.testkit.js').then((m) => m.recordsApiMock()))
vi.mock('../preferences/prefs', () => import('./ChantierChecklist.testkit.js').then((m) => m.prefsMock()))
vi.mock('../../features/installations/offline/fieldOutbox', () => (
  import('./ChantierChecklist.testkit.js').then((m) => m.fieldOutboxMock('chantier.cocher_checklist'))
))
vi.mock('../../features/pwa/CameraCapture', () => ({ default: () => null }))
vi.mock('../../components/ProduitPicker', () => ({ default: () => null }))
vi.mock('../../ui', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, toast: { ...actual.toast, success: toasts.success, error: toasts.error } }
})

vi.mock('../../lib/toast', async (vrai) => ({ ...(await vrai()), toastError: toasts.error }))

import ChantierChecklist from './ChantierChecklist'

const item = (over) => ({
  id: 1, cle: 'pose', libelle: 'Pose des panneaux', ordre: 1,
  capture_serie: false, photo_obligatoire: false, fait: false,
  fait_par_nom: null, fait_le: null, photos_count: 0, ...over,
})

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => cleanup())

describe('ChantierChecklist — erreurs serveur et photo requise', () => {
  it('un refus serveur est affiché (toast + sous l’étape), plus avalé', async () => {
    const user = userEvent.setup()
    installationsApiMock.getChecklist.mockResolvedValue({
      data: { items: [item({})], completion: 0 },
    })
    const detail = 'Photo requise pour l’étape « Pose des panneaux » : ajoutez une photo.'
    installationsApiMock.cocherChecklistMuet.mockRejectedValue({
      response: { status: 409, data: { detail, cle: 'pose' } },
    })
    render(<ChantierChecklist installationId={42} produits={[]} />)
    await screen.findByText('Pose des panneaux')
    await user.click(screen.getByRole('checkbox'))
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith(detail, { id: 'checklist:42:pose' }))
    expect((await screen.findByRole('alert')).textContent).toBe(detail)
  })

  it('étape à photo obligatoire sans photo : case désactivée, « Photo requise »', async () => {
    installationsApiMock.getChecklist.mockResolvedValue({
      data: { items: [item({ photo_obligatoire: true })], completion: 0 },
    })
    render(<ChantierChecklist installationId={42} produits={[]} />)
    expect(await screen.findByText('Photo requise')).toBeInTheDocument()
    expect(screen.getByRole('checkbox')).toBeDisabled()
  })

  it('avec une photo, l’étape obligatoire redevient cochable', async () => {
    installationsApiMock.getChecklist.mockResolvedValue({
      data: { items: [item({ photo_obligatoire: true, photos_count: 1 })], completion: 0 },
    })
    render(<ChantierChecklist installationId={42} produits={[]} />)
    await screen.findByText('Pose des panneaux')
    expect(screen.queryByText('Photo requise')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox')).not.toBeDisabled()
  })
})

describe('ChantierChecklist — droit de cocher servi par le serveur', () => {
  const afficher = async (installation) => {
    installationsApiMock.getChecklist.mockResolvedValue({ data: { completion: 50, items: [
      item({ capture_serie: true }),
      item({ id: 2, cle: 'depot', libelle: 'Départ dépôt', fait: true, fait_par_nom: 'Karim' }),
    ] } })
    render(<ChantierChecklist installationId={42} installation={installation} produits={[]} />)
    await screen.findByText('Pose des panneaux')
  }

  it('droit fermé : ni case ni saisie de série ; l’état des étapes reste lisible', async () => {
    await afficher({ id: 42, ecritures: { cocher_checklist: false } })
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.queryByPlaceholderText('N° de série (optionnel)')).toBeNull()
    expect(screen.getByRole('img', { name: 'Étape faite' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Étape à faire' })).toBeInTheDocument()
    expect(screen.getByText('par Karim')).toBeInTheDocument()
  })

  it.each([
    ['ouvert', { id: 42, ecritures: { cocher_checklist: true } }],
    ['non servi', { id: 42 }],
  ])('droit %s : cases et saisie de série présentes', async (_cas, installation) => {
    await afficher(installation)
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    expect(screen.getByPlaceholderText('N° de série (optionnel)')).toBeInTheDocument()
  })
})

describe('ChantierChecklist — droit de photographier une étape servi par le serveur', () => {
  const afficher = async (ecritures) => {
    installationsApiMock.getChecklist.mockResolvedValue({
      data: { items: [item({ photos_count: 2 })], completion: 0 },
    })
    render(<ChantierChecklist installationId={42} installation={{ id: 42, ecritures }} produits={[]} />)
    await screen.findByText('Pose des panneaux')
    return screen.queryByRole('button', { name: 'Photos — Pose des panneaux' })
  }

  it.each([
    ['rattacher la photo à l’étape', { checklist_photo: false, joindre: true }],
    ['déposer le fichier', { checklist_photo: true, joindre: false }],
  ])('sans le droit de %s : aucun bouton photo, le nombre de photos reste lisible', async (_cas, ecritures) => {
    expect(await afficher(ecritures)).toBeNull()
    expect(screen.getByText('2 photos')).toBeInTheDocument()
  })

  it.each([
    ['ouverts', { checklist_photo: true, joindre: true }],
    ['non servis', undefined],
  ])('droits %s : bouton photo présent', async (_cas, ecritures) => {
    expect(await afficher(ecritures)).toBeInTheDocument()
  })
})

describe('ChantierChecklist — photo d’étape et sécurité (D-CHL5-75)', () => {
  const PHRASE = 'Photo possible une fois la sécurité signée.'
  beforeEach(() => {
    installationsApiMock.getChecklist.mockResolvedValue({ data: { items: [item({})], completion: 0 } })
    installationsApiMock.getSafety.mockResolvedValue({ data: { signe: false, items: [] } })
  })

  it('pendant une intervention non signée : la photo attend, la coche non', async () => {
    render(<ChantierChecklist installationId={42} intervention={{ id: 7 }} />)
    expect(await screen.findByText(PHRASE)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Photos — Pose des panneaux' })).toBeDisabled()
    expect(screen.getByRole('checkbox')).toBeEnabled()
  })

  it('depuis la fiche du bureau : la photo est libre', async () => {
    render(<ChantierChecklist installationId={42} />)
    expect(await screen.findByRole('button', { name: 'Photos — Pose des panneaux' })).toBeEnabled()
    expect(installationsApiMock.getSafety).not.toHaveBeenCalled()
  })
})
