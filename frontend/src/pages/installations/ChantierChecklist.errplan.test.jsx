// ERR117 — cocher une étape EN LIGNE ne doit ni vider la liste ni effacer le
// pourcentage : `withOfflineFallback` renvoie {queued:false, data:<réponse axios
// brute>} (donc les items sont sous `r.data.data`). Le wrapper est mocké ici
// avec sa VRAIE forme (contrairement à ChantierChecklist.ntmob11.test.jsx).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { installationsApiMock } = vi.hoisted(() => ({
  installationsApiMock: { getChecklist: vi.fn(), cocherChecklistMuet: vi.fn() },
}))
vi.mock('../../api/installationsApi', () => ({ default: installationsApiMock }))
vi.mock('../../api/recordsApi', () => import('./ChantierChecklist.testkit.js').then((m) => m.recordsApiMock()))
vi.mock('../preferences/prefs', () => import('./ChantierChecklist.testkit.js').then((m) => m.prefsMock()))
vi.mock('../../features/installations/offline/fieldOutbox', () => (
  import('./ChantierChecklist.testkit.js').then((m) => m.fieldOutboxMock('cocher_checklist'))
))
vi.mock('../../features/pwa/CameraCapture', () => ({ default: () => null }))

import ChantierChecklist from './ChantierChecklist'
import { readCache } from '../../features/offlinesync/readCache'

const item = (fait) => ({
  id: 1, cle: 'pose', libelle: 'Pose des panneaux', ordre: 1,
  capture_serie: false, photo_obligatoire: false, fait,
  fait_par_nom: null, fait_le: null, photos_count: 0,
})

beforeEach(async () => {
  vi.clearAllMocks()
  await readCache.vider()
  installationsApiMock.getChecklist.mockResolvedValue({
    data: { items: [item(false)], completion: 0 },
  })
  installationsApiMock.cocherChecklistMuet.mockResolvedValue({
    data: { items: [item(true)], completion: 100 },
  })
})
afterEach(() => cleanup())

describe('ChantierChecklist — ERR117', () => {
  it('cocher une étape en ligne garde la liste et met à jour le pourcentage', async () => {
    const user = userEvent.setup()
    render(<ChantierChecklist installationId={42} produits={[]} />)
    await screen.findByText('Pose des panneaux')
    await user.click(screen.getByRole('checkbox'))
    await waitFor(() => expect(installationsApiMock.cocherChecklistMuet).toHaveBeenCalled())
    expect(await screen.findByText('Pose des panneaux')).toBeInTheDocument()
    expect(screen.queryByText(/Aucune étape/)).not.toBeInTheDocument()
    expect(await screen.findByText(/100/)).toBeInTheDocument()
  })
  it('tour 6 — hors ligne : aucune lecture au réseau, donc pas de « Connexion perdue »', async () => {
    const reseau = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    render(<ChantierChecklist installationId={42} produits={[]} />)
    expect(await screen.findByRole('button', { name: /réessayer/ })).toBeInTheDocument()
    expect(installationsApiMock.getChecklist).not.toHaveBeenCalled()
    reseau.mockRestore()
  })
  it('tour 6 — coche refusée par le serveur : la case reste vide et le motif se lit', async () => {
    installationsApiMock.cocherChecklistMuet.mockRejectedValue({ response: { status: 500, data: { detail: 'Le serveur a refusé.' } } })
    render(<ChantierChecklist installationId={42} produits={[]} />)
    await userEvent.click(await screen.findByRole('checkbox'))
    expect((await screen.findAllByText(/Le serveur a refusé/)).length).toBeGreaterThan(0)
    expect(screen.getByRole('checkbox')).not.toBeChecked()
  })
})
