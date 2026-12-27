/* ACAL589 — l'onglet « Plan » de « Ma journée » : réponses tirées du contrat
   COMMITTÉ `installations/calepinage_plan_pose.json` ; le cache de lecture est
   le VRAI `createReadCache` sur un magasin mémoire (IndexedDB absente ici). */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { exempleContrat } from '../../test/fixtures/contractSamples'

const api = vi.hoisted(() => ({ getPlanPose: vi.fn() }))
vi.mock('../../api/installationsApi', () => ({ default: api }))
vi.mock('../offlinesync/readCache', async (importOriginal) => {
  const vrai = await importOriginal()
  return { ...vrai, readCache: vrai.createReadCache() }
})

const { readCache } = await import('../offlinesync/readCache')
const { default: PlanPoseTerrain } = await import('./PlanPoseTerrain')

const PLAN = exempleContrat('installations', 'calepinage_plan_pose')
const SANS_PLAN = exempleContrat('installations', 'calepinage_plan_pose', 'exemple_sans_plan')

beforeEach(async () => { await readCache.vider() })
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks() })

describe('PlanPoseTerrain (ACAL589)', () => {
  it('en ligne : le SVG dans une <img> data:, jamais injecté dans le DOM', async () => {
    api.getPlanPose.mockResolvedValue({ data: PLAN })
    const { container } = render(<PlanPoseTerrain installationId={4} />)
    const image = await screen.findByTestId('plan-pose-image')
    expect(api.getPlanPose).toHaveBeenCalledWith(4)
    expect(image.getAttribute('src')).toBe(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent(PLAN.plan_pose_svg)}`)
    expect(container.querySelector('svg rect')).toBeNull()
    expect(screen.queryByTestId('bandeau-hors-ligne')).toBeNull()
  })

  it('réseau coupé ⇒ plan relu du cache avec sa mention d’âge', async () => {
    api.getPlanPose.mockResolvedValueOnce({ data: PLAN })
    render(<PlanPoseTerrain installationId={4} />)
    await screen.findByTestId('plan-pose-image')
    await vi.waitFor(async () => expect(await readCache.get('plan_pose', 4)).not.toBeNull())
    cleanup()

    api.getPlanPose.mockRejectedValueOnce(new Error('Network Error'))
    render(<PlanPoseTerrain installationId={4} />)
    expect(await screen.findByTestId('bandeau-hors-ligne'))
      .toHaveTextContent(/Données hors-ligne, dernière synchro à \d{2}:\d{2}/)
    expect(screen.getByTestId('plan-pose-image').getAttribute('src'))
      .toContain(encodeURIComponent(PLAN.plan_pose_svg))
  })

  it('lot 90 — la feuille garde sa taille (jamais ramenée au téléphone) et s’agrandit à deux doigts dans son cadre', async () => {
    api.getPlanPose.mockResolvedValue({ data: PLAN })
    render(<PlanPoseTerrain installationId={4} />)
    const image = await screen.findByTestId('plan-pose-image')
    Object.defineProperty(image, 'naturalWidth', { value: 1587 })
    fireEvent.load(image)
    expect(image.style.maxWidth).toBe('none')
    expect(image.style.width).toBe('1587px')
    const cadre = screen.getByTestId('plan-pose-cadre')
    const doigts = (d) => [{ clientX: 0, clientY: 0 }, { clientX: d, clientY: 0 }]
    fireEvent.touchStart(cadre, { touches: doigts(100) })
    // Le geste est retenu par le cadre : la page, elle, ne s'agrandit pas.
    expect(fireEvent.touchMove(cadre, { touches: doigts(200) })).toBe(false)
    expect(image.style.width).toBe('3174px')
    fireEvent.touchEnd(cadre, { touches: [] })
    fireEvent.click(screen.getByRole('button', { name: 'Réduire' }))
    expect(image.style.width).toBe('2116px')
  })

  it('lot 90 — en ligne mais sans réponse : le serveur n’a pas répondu, jamais « réseau coupé »', async () => {
    api.getPlanPose.mockRejectedValue(new Error('timeout'))
    render(<PlanPoseTerrain installationId={9} />)
    const message = await screen.findByTestId('plan-pose-indisponible')
    expect(message).toHaveTextContent('le serveur n’a pas répondu')
    expect(message).not.toHaveTextContent('réseau coupé')
  })

  it('lot 90 — un refus motivé dit SON motif', async () => {
    api.getPlanPose.mockRejectedValue({ response: { status: 403, data: { detail: 'Votre rôle ne permet pas de lire ce plan.' } } })
    render(<PlanPoseTerrain installationId={9} />)
    expect(await screen.findByTestId('plan-pose-indisponible')).toHaveTextContent('Votre rôle ne permet pas de lire ce plan.')
  })

  it('réseau coupé sans plan jamais ouvert : le dit, aucun plan inventé', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    api.getPlanPose.mockRejectedValue(new Error('Network Error'))
    render(<PlanPoseTerrain installationId={5} />)
    expect(await screen.findByTestId('plan-pose-indisponible')).toHaveTextContent('réseau coupé')
    expect(screen.queryByTestId('plan-pose-image')).toBeNull()
  })

  it.each([403, 404])('refus %i du serveur : accès ou chantier absent, jamais « réseau coupé » ni le plan gardé', async (status) => {
    await readCache.put('plan_pose', 7, PLAN)
    api.getPlanPose.mockRejectedValue({ response: { status } })
    render(<PlanPoseTerrain installationId={7} />)
    const message = await screen.findByTestId('plan-pose-indisponible')
    expect(message).toHaveTextContent('introuvable ou hors de vos accès')
    expect(message).not.toHaveTextContent('réseau coupé')
    expect(screen.queryByTestId('plan-pose-image')).toBeNull()
    expect(screen.queryByTestId('bandeau-hors-ligne')).toBeNull()
  })

  it('erreur 500 sans plan gardé : l’erreur du serveur, jamais « réseau coupé »', async () => {
    api.getPlanPose.mockRejectedValue({ response: { status: 500 } })
    render(<PlanPoseTerrain installationId={8} />)
    const message = await screen.findByTestId('plan-pose-indisponible')
    expect(message).toHaveTextContent('le serveur a répondu par une erreur')
    expect(message).not.toHaveTextContent('réseau coupé')
  })

  it('sans plan : le motif servi, tel quel', async () => {
    api.getPlanPose.mockResolvedValue({ data: SANS_PLAN })
    render(<PlanPoseTerrain installationId={6} />)
    expect(await screen.findByTestId('plan-pose-motif')).toHaveTextContent(SANS_PLAN.motif)
    expect(screen.queryByTestId('plan-pose-image')).toBeNull()
  })
})
