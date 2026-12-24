import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { espions, REPONSE_POSE, EMPRISE_REPONSE_POSE } from '../../test/fixtures/calepinageApiMock'
import { SAISIE_SOL } from '../../test/fixtures/saisiesSurfacePose'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import { creerChampSol, emettreSurfacesPose } from '@roofpro/poseSurfaces'

/* ENF15 — l'onglet « Terrain » (CALX1) est MONTÉ. Le détail (pas mesuré, dessin du
   champ, enregistrement) vit dans `__tests__/mode_terrain.test.jsx` ; ici, l'onglet
   tel que le rail le monte : saisie incomplète = aucune demande au moteur ; saisie
   complète = le compte de modules affiché est celui du moteur. */

// ACAL466 — `penteTerrain` s'ajoute à la doublure partagée (même forme que le contrat).
const { penteTerrain } = vi.hoisted(() => ({ penteTerrain: vi.fn() }))
vi.mock('../../api/calepinageApi', async () => {
  const doublure = (await import('../../test/fixtures/calepinageApiMock')).apiDocument({ moteur: true })
  doublure.default.calepinages.penteTerrain = (...a) => penteTerrain(...a)
  return doublure
})

const { default: ModeTerrain } = await import('./ModeTerrain')
const { default: calepinageApi } = await import('../../api/calepinageApi')
const { vueDuChamp, planVue2D, demandeMoteur, contourVersRangees } = await import('./ModeTerrain.helpers')
const { documentSurfacePose } = await import('./surfacePose')
const { construireChampPose } = await import('@roofpro/scene3d')

const enPoints = (sommets) => sommets.map((p) => p.join(',')).join(' ')
const monter = () => render(<MemoryRouter><ModeTerrain calepinageId={7} /></MemoryRouter>)

beforeEach(() => {
  vi.clearAllMocks()
  espions.layout.mockResolvedValue({ data: { roof_layout: { zones: [{ id: 'PAN-A' }] }, empreinte_document: 'E0' } })
  espions.pose.mockResolvedValue({ data: REPONSE_POSE })
})
afterEach(() => { cleanup() })

describe('ModeTerrain — onglet monté', () => {
  it('saisie incomplète : rien n’est envoyé au moteur, le refus est dit', async () => {
    monter()
    await waitFor(() => expect(espions.layout).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    expect(espions.pose).not.toHaveBeenCalled()
    expect(await screen.findByTestId('cal-terrain-message')).toHaveTextContent(/incomplètes/)
  })

  it('saisie complète : le compte de modules affiché est celui du moteur', async () => {
    monter()
    await waitFor(() => expect(espions.layout).toHaveBeenCalled())
    for (const [cle, valeur] of Object.entries(SAISIE_SOL)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    const modules = await screen.findByTestId('cal-terrain-modules')
    expect(modules).toHaveTextContent(String(REPONSE_POSE.plans[0].modules))
  })
})

describe('ModeTerrain — largeur de l’onglet (ACAL1511)', () => {
  it('les chiffres et les champs se rangent selon la largeur de l’onglet, pas de la fenêtre', async () => {
    monter()
    await waitFor(() => expect(espions.layout).toHaveBeenCalled())
    for (const [cle, valeur] of Object.entries(SAISIE_SOL)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    const modules = await screen.findByTestId('cal-terrain-modules')
    const grille = modules.parentElement
    expect(grille.className).not.toMatch(/(^|\s)sm:grid-cols-5/)
    expect(grille.className).toMatch(/@3xl:grid-cols-5/)
    expect(screen.getByTestId('cal-terrain')).toHaveClass('@container')
    expect(screen.getByTestId('cal-terrain-largeurM').closest('div').className).not.toMatch(/(^|\s)sm:grid-cols-3/)
  })
})

describe('ModeTerrain — libellés courts (ACAL1511)', () => {
  it('chaque libellé de champ tient sur une ligne ; l’aide est en texte secondaire sous le champ', async () => {
    monter()
    await waitFor(() => expect(espions.layout).toHaveBeenCalled())
    for (const cle of Object.keys(SAISIE_SOL)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (!champ) continue
      const libelle = champ.closest('label').querySelector('span')
      expect(libelle.textContent.length).toBeLessThanOrEqual(40)
      expect(libelle.textContent).not.toMatch(/vide =|180 = sud/)
    }
    expect(screen.getByTestId('cal-terrain-alleeM').closest('label').querySelector('span').textContent).toBe('Allée entre rangées (m)')
    expect(screen.getByTestId('cal-terrain-alleeM-aide').textContent).toMatch(/calculée contre l’ombre d’hiver/)
    expect(screen.getByTestId('cal-terrain-alleeM')).toHaveAttribute('aria-describedby', 'cal-terrain-alleeM-aide')
    expect(screen.getByTestId('cal-terrain-rowAzimuthDeg-aide').textContent).toMatch(/180/)
  })
})

describe('ModeTerrain — pente du relief (ACAL466, contrat calepinage_pente_terrain.json)', () => {
  const contrat = (cle) => exempleContrat('calepinage', 'calepinage_pente_terrain', cle)
  const SURFACE = { id: 'TERRAIN', kind: 'sol', vertices: [[-7.59, 33.57], [-7.58, 33.57], [-7.58, 33.56]] }

  beforeEach(() => {
    espions.layout.mockResolvedValue({
      data: { roof_layout: { zones: [{ id: 'PAN-A' }], poseSurfaces: [SURFACE] }, empreinte_document: 'E0' },
    })
  })

  it('lit le relief, affiche pente, source et attribution, et « Utiliser » remplit le champ saisi', async () => {
    penteTerrain.mockResolvedValue({ data: contrat('exemple') })
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal-terrain-relief-lire'))
    expect(await screen.findByTestId('cal-terrain-relief-pente')).toHaveTextContent(`${contrat('exemple').pente_deg} °`)
    expect(penteTerrain).toHaveBeenCalledWith(7, 'TERRAIN')
    expect(screen.getByTestId('cal-terrain-relief-source')).toHaveTextContent(contrat('exemple').source)
    expect(screen.getByTestId('cal-terrain-relief-attribution')).toHaveTextContent(contrat('exemple').attribution)
    expect(screen.queryByTestId('cal-terrain-relief-ancrage')).toBeNull()
    expect(screen.getByTestId('cal-terrain-penteTerrainDeg').value).toBe('')
    fireEvent.click(screen.getByTestId('cal-terrain-relief-utiliser'))
    expect(screen.getByTestId('cal-terrain-penteTerrainDeg').value).toBe(String(contrat('exemple').pente_deg))
  })

  it('relief illisible : le motif est dit, aucune pente n’est proposée ni écrite', async () => {
    penteTerrain.mockResolvedValue({ data: contrat('exemple_sans_pente') })
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal-terrain-relief-lire'))
    expect(await screen.findByTestId('cal-terrain-relief-motif')).toHaveTextContent(contrat('exemple_sans_pente').motif)
    expect(screen.queryByTestId('cal-terrain-relief-utiliser')).toBeNull()
    expect(screen.getByTestId('cal-terrain-penteTerrainDeg').value).toBe('')
  })

  it('champ non enregistré : la lecture est désactivée et le dit', async () => {
    espions.layout.mockResolvedValue({ data: { roof_layout: { zones: [{ id: 'PAN-A' }] }, empreinte_document: 'E0' } })
    monter()
    await waitFor(() => expect(espions.layout).toHaveBeenCalled())
    expect(screen.getByTestId('cal-terrain-relief-lire')).toBeDisabled()
    expect(screen.getByTestId('cal-terrain-relief-aide')).toBeInTheDocument()
  })

  it('contour saisi en mètres : le serveur dit que le relief est lu autour de l’épingle', async () => {
    penteTerrain.mockResolvedValue({ data: { ...contrat('exemple'), ancrage: 'epingle_du_site' } })
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal-terrain-relief-lire'))
    expect(await screen.findByTestId('cal-terrain-relief-ancrage')).toHaveTextContent(/épingle du site/)
  })
})

describe('ModeTerrain — champ enregistré depuis un contour tracé (ACAL1425)', () => {
  const TRACE = {
    kind: 'sol', id: 'sol-1', label: 'Champ au sol 1', areaM2: 183.4,
    vertices: [[-7.59, 33.57], [-7.58, 33.57], [-7.58, 33.56], [-7.585, 33.555], [-7.59, 33.56]],
    contourM: [[0, 0], [20, 0], [20, 9], [10, 12], [0, 9]],
    engine: { modules: 50, tables: [] },
  }

  it('la surface tracée est reconnue : relief actif, surface dite, largeur × profondeur sans objet', async () => {
    espions.layout.mockResolvedValue({
      data: { roof_layout: { zones: [{ id: 'PAN-A' }], poseSurfaces: [TRACE] }, empreinte_document: 'E0' },
    })
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    expect(screen.queryByTestId('cal-terrain-relief-aide')).toBeNull()
    const mention = await screen.findByTestId('cal-terrain-contour-trace')
    expect(mention).toHaveTextContent('Champ enregistré — contour tracé, 183 m²')
    expect(mention).toHaveTextContent('ne s’appliquent pas')
  })

  it('ACAL1425 — le champ tracé s’affiche avec ses 50 modules, et l’onglet ne réécrit pas le contour (ni au montage, ni au relief)', async () => {
    const vertices = JSON.parse(JSON.stringify(TRACE.vertices))
    espions.layout.mockResolvedValue({
      data: {
        roof_layout: { zones: [{ id: 'PAN-A' }], poseSurfaces: [{ ...TRACE, engine: { modules: 50, tables: REPONSE_POSE.plans[0].tables } }] },
        empreinte_document: 'E0',
      },
    })
    penteTerrain.mockResolvedValue({ data: {} })
    monter()
    const mention = await screen.findByTestId('cal-terrain-contour-trace')
    expect(mention).toHaveTextContent('183 m²')
    await waitFor(() => expect(screen.getByTestId('cal-terrain-modules')).toHaveTextContent('50'))
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal-terrain-relief-lire'))
    await waitFor(() => expect(penteTerrain).toHaveBeenCalled())
    expect(espions.enregistrerLayoutCalepinage).not.toHaveBeenCalled()
    expect(espions.enregistrerSectionLayout).not.toHaveBeenCalled()
    expect(TRACE.vertices).toEqual(vertices)
  })

  // ACAL2073 — décision du 15/12/2026 « Garder le contour » : sur un champ TRACÉ, le calcul se fait DANS le contour
  // tracé (le moteur reçoit ce polygone, jamais le rectangle largeur × profondeur) et « Enregistrer » conserve ce
  // contour avec sa vraie surface (`contourM`, `vertices`, `areaM2`). Remplace l'ancien constat « taux du rectangle ».
  const TRACE_400 = { ...TRACE, id: 'TERRAIN', areaM2: 400, engine: undefined }
  const documentAvec = (surfaces) => ({
    data: { roof_layout: { zones: [{ id: 'PAN-A' }], poseSurfaces: surfaces }, empreinte_document: 'E0' },
  })
  const saisirSol = () => {
    for (const [cle, valeur] of Object.entries(SAISIE_SOL)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
  }

  it('champ tracé + « Calculer » puis « Enregistrer » : le moteur pose dans le contour tracé, la surface enregistrée le garde, et se relit identique (ACAL2073)', async () => {
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    espions.layout.mockResolvedValue(documentAvec([TRACE_400]))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    saisirSol()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    const { demande } = espions.pose.mock.calls[0][0]
    expect(demande.contour).toEqual(TRACE.contourM)
    expect(demande.surfaces[0].contour).toEqual(TRACE.contourM)
    // Le plan est posé dans le contour tracé : le taux se divise par SA surface, et aucune mention « rectangle saisi ».
    const format = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    const taux = await screen.findByTestId('cal-terrain-taux')
    await waitFor(() => expect(taux).toHaveTextContent(`${format.format((EMPRISE_REPONSE_POSE / 400) * 100)} %`))
    expect(screen.queryByTestId('cal-terrain-calcul-rectangle')).toBeNull()

    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const ecrite = espions.enregistrerSectionLayout.mock.calls[0][1].valeur
    expect(ecrite).toHaveLength(1)
    expect(ecrite[0].contourM).toEqual(TRACE.contourM)
    expect(ecrite[0].vertices).toEqual(TRACE.vertices)
    expect(ecrite[0].areaM2).toBe(400)
    expect(ecrite[0].engine.modules).toBe(REPONSE_POSE.plans[0].modules)
    expect(ecrite[0].engine.groundCoverageRatio).toBeCloseTo(EMPRISE_REPONSE_POSE / 400, 10)

    // Relire / rouvrir puis enregistrer sans rien toucher ⇒ la MÊME surface.
    cleanup()
    espions.enregistrerSectionLayout.mockClear()
    espions.layout.mockResolvedValue(documentAvec(ecrite))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    await waitFor(() => expect(screen.getByTestId('cal-terrain-enregistrer')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(espions.enregistrerSectionLayout.mock.calls[0][1].valeur).toEqual(ecrite)
  })

  it('champ tel que le TRACEUR de la carte l’écrit (`creerChampSol` → `emettreSurfacesPose`) : calculé et enregistré dans son contour (ACAL2073)', async () => {
    // Le traceur écrit TOUJOURS `vertices` (lng/lat) ET `contourM` (mètres ENU centrés sur le centroïde) : le cas normal.
    const verdict = creerChampSol({
      id: 'TERRAIN',
      vertices: [[-7.5900, 33.5700], [-7.5895, 33.5700], [-7.5895, 33.5697], [-7.5897, 33.5695], [-7.5900, 33.5697]],
    })
    expect(verdict.ok).toBe(true)
    const [tracee] = emettreSurfacesPose([verdict.surface]).poseSurfaces
    expect(tracee.contourM.length).toBe(5)
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    espions.layout.mockResolvedValue(documentAvec([tracee]))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    saisirSol()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    expect(espions.pose.mock.calls[0][0].demande.contour).toEqual(tracee.contourM)
    expect(screen.queryByTestId('cal-terrain-message')?.textContent ?? '').not.toMatch(/contour tracé/)
    await screen.findByTestId('cal-terrain-modules')
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const [ecrite] = espions.enregistrerSectionLayout.mock.calls[0][1].valeur
    expect(ecrite.contourM).toEqual(tracee.contourM)
    expect(ecrite.vertices).toEqual(tracee.vertices)
    expect(ecrite.areaM2).toBe(tracee.areaM2)
  })

  it('champ tracé rechargé : « Utiliser cette pente » puis « Enregistrer » garde le contour tracé (ACAL1425, ACAL2073)', async () => {
    penteTerrain.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_pente_terrain', 'exemple') })
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    espions.layout.mockResolvedValue(documentAvec([{ ...TRACE_400, engine: { modules: 50, tables: REPONSE_POSE.plans[0].tables } }]))
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal-terrain-relief-lire'))
    fireEvent.click(await screen.findByTestId('cal-terrain-relief-utiliser'))
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const [ecrite] = espions.enregistrerSectionLayout.mock.calls[0][1].valeur
    expect(ecrite.terrainSlopeDeg).toBe(Number(exempleContrat('calepinage', 'calepinage_pente_terrain', 'exemple').pente_deg))
    expect(ecrite.contourM).toEqual(TRACE.contourM)
    expect(ecrite.vertices).toEqual(TRACE.vertices)
    expect(ecrite.areaM2).toBe(400)
  })

  it('champ tracé dont le contour en mètres est illisible : le calcul est refusé, dit en clair, rien n’est envoyé (ACAL2073)', async () => {
    espions.layout.mockResolvedValue(documentAvec([{ ...TRACE_400, contourM: [] }]))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    saisirSol()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    expect(await screen.findByTestId('cal-terrain-message')).toHaveTextContent(/contour tracé/)
    expect(espions.pose).not.toHaveBeenCalled()
  })

  // Suite d'ACAL2073 (rejeu, calepinages 2095 et 2065) — saisir 18 × 9 sous un champ TRACÉ faisait passer la pose de 13 à
  // 9 modules, enregistrée, sous la phrase « Largeur et profondeur ne s'appliquent pas à un contour tracé ». Ces deux champs
  // ne changent rien quand un contour est tracé : désactivés et ignorés ; le plan relu reste, s'enregistre identique.
  it('champ tracé : largeur 18 × profondeur 9 ne changent rien, la pose reste de 13 modules, enregistrée identique (ACAL2073)', async () => {
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    const tables = REPONSE_POSE.plans[0].tables
    espions.layout.mockResolvedValue(documentAvec([{ ...TRACE_400, engine: { modules: 13, tables } }]))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    await waitFor(() => expect(screen.getByTestId('cal-terrain-modules')).toHaveTextContent('13'))
    const largeur = screen.getByTestId('cal-terrain-largeurM')
    const profondeur = screen.getByTestId('cal-terrain-profondeurM')
    expect(largeur).toBeDisabled()
    expect(profondeur).toBeDisabled()
    fireEvent.change(largeur, { target: { value: '18' } })
    fireEvent.change(profondeur, { target: { value: '9' } })
    expect(screen.getByTestId('cal-terrain-modules')).toHaveTextContent('13')
    expect(screen.queryByText(/recalculez le plan/)).toBeNull()
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const [ecrite] = espions.enregistrerSectionLayout.mock.calls[0][1].valeur
    expect(ecrite.engine.modules).toBe(13)
    expect(ecrite.contourM).toEqual(TRACE.contourM)
    expect(ecrite.areaM2).toBe(400)
    expect(espions.pose).not.toHaveBeenCalled()
  })

  // ACAL2073 (D-ACAL-292) — un contour tracé ILLISIBLE (moins de trois sommets, côtés qui se croisent, aire nulle) est
  // refusé en mots qui nomment le contour ; largeur × profondeur saisis, il ne retombe JAMAIS sur ce rectangle : aucune
  // demande au moteur, et « Enregistrer » n'écrit rien.
  it.each([
    ['moins de trois sommets', { vertices: TRACE.vertices.slice(0, 2), contourM: [[0, 0], [20, 0]] },
      'Le contour tracé de ce champ a moins de trois sommets lisibles'],
    ['côtés qui se croisent', { vertices: TRACE.vertices.slice(0, 4), contourM: [[0, 0], [20, 0], [0, 10], [20, 10]] },
      'Les côtés du contour tracé de ce champ se croisent'],
    ['aire nulle', { vertices: TRACE.vertices.slice(0, 3), contourM: [[0, 0], [10, 0], [20, 0]] },
      'Le contour tracé de ce champ n’a aucune surface'],
  ])('contour tracé illisible (%s) : refus dit en clair, ni rectangle ni demande au moteur, rien d’enregistré (ACAL2073)', async (_cas, contour, phrase) => {
    espions.layout.mockResolvedValue(documentAvec([{ ...TRACE_400, ...contour }]))
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    saisirSol()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    const message = await screen.findByTestId('cal-terrain-message')
    expect(message.textContent.startsWith(phrase)).toBe(true)
    expect(message).toHaveTextContent('rien n’est envoyé au moteur')
    expect(message.textContent).not.toMatch(/contourM|vertices|Error/)
    expect(espions.pose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    expect(espions.enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('contour tracé lisible, concave ou stocké en anneau fermé : jamais refusé, le moteur pose dans ce contour (ACAL2073)', async () => {
    const enL = [[0, 0], [30, 0], [30, 10], [10, 10], [10, 25], [0, 25]]
    for (const contourM of [enL, [...enL, [0, 0]]]) {
      cleanup()
      espions.pose.mockClear()
      espions.layout.mockResolvedValue(documentAvec([{ ...TRACE_400, vertices: TRACE.vertices.slice(0, 4), contourM }]))
      monter()
      await screen.findByTestId('cal-terrain-contour-trace')
      saisirSol()
      fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
      await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
      expect(espions.pose.mock.calls[0][0].demande.contour).toEqual(contourM)
      expect(screen.queryByTestId('cal-terrain-message')?.textContent ?? '').not.toMatch(/contour tracé/)
    }
  })

  it('champ tracé en partie sur un pan : « Calculer » interdit la partie commune au moteur et le dit (P102-01)', async () => {
    const verdict = creerChampSol({ id: 'TERRAIN', vertices: [[-7.59, 33.57], [-7.5895, 33.57], [-7.5895, 33.5697], [-7.59, 33.5697]] })
    const { data } = documentAvec(emettreSurfacesPose([verdict.surface]).poseSurfaces)
    data.roof_layout.zones = [{ id: 'PAN-A', vertices: [[-7.58975, 33.5701], [-7.589, 33.5701], [-7.589, 33.5696], [-7.58975, 33.5696]] }]
    espions.layout.mockResolvedValue({ data })
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    saisirSol()
    expect(screen.queryByText(/reste vide/)).toBeNull()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    const { zones, contour } = espions.pose.mock.calls[0][0].demande
    const points = zones.flatMap((z) => z.sommets)
    expect(zones.every((z) => z.nature === 'INTERDITE' && z.retrait_m === 0)).toBe(true)
    // le pan couvre la moitié est du champ : du milieu (0) à son bord est
    expect(Math.min(...points.map((p) => p[0]))).toBeCloseTo(0, 2)
    expect(Math.max(...points.map((p) => p[0]))).toBeCloseTo(Math.max(...contour.map((p) => p[0])), 2)
    expect(await screen.findByText('La partie commune avec le pan « Zone 1 » reste vide : un même endroit ne porte qu’un panneau.')).toBeInTheDocument()
  })

  // J1 (critique lot 25) — un contour tracé est en repère est/nord, et le moteur pose ses rangées le long de x
  // (`SurfacePolygone`). Le contour part donc TOURNÉ selon l'azimut saisi (`versRepereRangees`, la rotation du
  // constructeur) ; plein sud = l'identité, au bit près. Le contour ENREGISTRÉ reste l'original, au bit près.
  const CHAMP_40_10 = {
    ...TRACE_400, vertices: TRACE.vertices.slice(0, 4), contourM: [[-20, -5], [20, -5], [20, 5], [-20, 5]],
  }
  const etendue = (points, i) => Math.max(...points.map((p) => p[i])) - Math.min(...points.map((p) => p[i]))
  it.each([
    [180, 40, 10], [90, 10, 40], [270, 10, 40], [135, 50 / Math.SQRT2, 50 / Math.SQRT2],
  ])('champ tracé 40 m (est) × 10 m (nord), azimut %i° : rangées de %f m le long de x, %f m pour les empiler (J1)', async (az, rangee, profondeur) => {
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    espions.layout.mockResolvedValue(documentAvec([CHAMP_40_10]))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    saisirSol()
    fireEvent.change(screen.getByTestId('cal-terrain-rowAzimuthDeg'), { target: { value: String(az) } })
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    const { demande } = espions.pose.mock.calls[0][0]
    expect(etendue(demande.contour, 0)).toBeCloseTo(rangee, 9)
    expect(etendue(demande.contour, 1)).toBeCloseTo(profondeur, 9)
    expect(demande.surfaces[0].contour).toEqual(demande.contour)
    expect(demande.surfaces[0].azimut_deg).toBe(az)
    // Plein sud : EXACTEMENT la demande d'avant (le contour tracé tel quel).
    if (az === 180) expect(demande.contour).toEqual(CHAMP_40_10.contourM)
    // Visée est (90°) : x court vers le NORD — le coin nord-est (20, 5) a x = 5.
    if (az === 90) expect(demande.contour[2][0]).toBeCloseTo(5, 9)
    await screen.findByTestId('cal-terrain-modules')
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const [ecrite] = espions.enregistrerSectionLayout.mock.calls[0][1].valeur
    expect(ecrite.contourM).toEqual(CHAMP_40_10.contourM)
    expect(ecrite.vertices).toEqual(CHAMP_40_10.vertices)
    // Lot 25 — le marqueur dit que les tables sont dans le repère des rangées : écrit SEULEMENT si la demande a tourné.
    if (az === 180) expect('repereTables' in ecrite.engine).toBe(false)
    else expect(ecrite.engine.repereTables).toBe('rangees')
  })

  // Lot 25 (critique finale) — l'azimut change PENDANT le calcul : la réponse en retard (tables et marqueur de 90°)
  // n'est pas gardée sous l'azimut 270° ; rien à enregistrer tant que le plan n'est pas recalculé.
  it('azimut changé pendant le calcul : la réponse en retard est écartée, le plan est à recalculer', async () => {
    espions.layout.mockResolvedValue(documentAvec([CHAMP_40_10]))
    let rendre
    espions.pose.mockReturnValue(new Promise((resolve) => { rendre = resolve }))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    saisirSol()
    fireEvent.change(screen.getByTestId('cal-terrain-rowAzimuthDeg'), { target: { value: '90' } })
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    fireEvent.change(screen.getByTestId('cal-terrain-rowAzimuthDeg'), { target: { value: '270' } })
    rendre({ data: REPONSE_POSE })
    expect(await screen.findByText(/Une entrée du moteur a changé/)).toBeInTheDocument()
    expect(screen.queryByTestId('cal-terrain-modules')).toBeNull()
  })

  it('azimut non saisi (lot 25) : contour tel quel, AUCUN marqueur, aucune clé vide', async () => {
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    espions.layout.mockResolvedValue(documentAvec([CHAMP_40_10]))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    saisirSol()
    fireEvent.change(screen.getByTestId('cal-terrain-rowAzimuthDeg'), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    expect(espions.pose.mock.calls[0][0].demande.contour).toEqual(CHAMP_40_10.contourM)
    await screen.findByTestId('cal-terrain-modules')
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const [ecrite] = espions.enregistrerSectionLayout.mock.calls[0][1].valeur
    expect(Object.keys(ecrite.engine)).not.toContain('repereTables')
  })

  // Lot 25 — plein sud : la demande, le document enregistré et le dessin sont ceux d'AVANT, au bit près (les valeurs
  // attendues sont produites sans aucune rotation : rectangle de convenance au contour remplacé, réponse non marquée).
  it('plein sud (180°), champ tracé 40 × 10 m : demande, document et dessin identiques au bit près à avant (lot 25)', async () => {
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    espions.layout.mockResolvedValue(documentAvec([CHAMP_40_10]))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    saisirSol()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    const saisie = { ...SAISIE_SOL, label: CHAMP_40_10.label }
    const sansRotation = demandeMoteur(saisie)
    expect(espions.pose.mock.calls[0][0].demande).toStrictEqual({
      ...sansRotation, contour: CHAMP_40_10.contourM,
      surfaces: [{ ...sansRotation.surfaces[0], contour: CHAMP_40_10.contourM }],
    })
    await screen.findByTestId('cal-terrain-modules')
    const champ = construireChampPose(REPONSE_POSE.plans[0], { tiltDeg: 25, penteTerrainDeg: 3, aireTerrainM2: 400 })
    const avant = planVue2D({ contourM: CHAMP_40_10.contourM, tables: champ.tables, compteModules: champ.modules })
    expect(screen.getByTestId('cal-terrain-contour').getAttribute('points')).toBe(enPoints(avant.contour))
    expect(screen.getAllByTestId('cal-terrain-table').map((t) => t.getAttribute('points'))).toEqual(avant.tables.map(enPoints))
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const [ecrite] = espions.enregistrerSectionLayout.mock.calls[0][1].valeur
    const document = documentSurfacePose(saisie, REPONSE_POSE, 'sol', CHAMP_40_10)
    expect(ecrite).toStrictEqual(document)
    expect(JSON.stringify(ecrite)).toBe(JSON.stringify(document))
  })

  // Lot 25 — un champ ENREGISTRÉ avant le lot : tables posées dans le contour NON tourné, aucun marqueur.
  const ANCIEN_90 = documentSurfacePose({ ...SAISIE_SOL, rowAzimuthDeg: '90' }, REPONSE_POSE, 'sol', CHAMP_40_10)
  it('ancien champ tracé à 90° sans marqueur : dessin d’avant, phrase « à recalculer », réenregistré tel quel (lot 25)', async () => {
    expect('repereTables' in ANCIEN_90.engine).toBe(false)
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    espions.layout.mockResolvedValue(documentAvec([ANCIEN_90]))
    monter()
    const phrase = await screen.findByTestId('cal-terrain-a-recalculer')
    expect(phrase).toHaveTextContent('Ce champ a été calculé avant que son tracé soit orienté selon ses rangées : '
      + 'recalculez-le pour que les tables suivent le tracé.')
    // Le dessin d'avant le lot 25 : contour et tables tels quels, aucun retour vers la carte.
    const champ = construireChampPose({ tables: ANCIEN_90.engine.tables }, { tiltDeg: 25, penteTerrainDeg: 3, aireTerrainM2: 400 })
    const avant = planVue2D({ contourM: CHAMP_40_10.contourM, tables: champ.tables })
    expect(screen.getByTestId('cal-terrain-contour').getAttribute('points')).toBe(enPoints(avant.contour))
    expect(screen.getAllByTestId('cal-terrain-table').map((t) => t.getAttribute('points'))).toEqual(avant.tables.map(enPoints))
    // Rouvrir puis réenregistrer sans recalculer : la MÊME surface, toujours sans marqueur.
    await waitFor(() => expect(screen.getByTestId('cal-terrain-enregistrer')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(espions.enregistrerSectionLayout.mock.calls[0][1].valeur).toStrictEqual([ANCIEN_90])
    // « Recalculer » : la phrase disparaît, l'enregistrement pose le marqueur.
    espions.enregistrerSectionLayout.mockClear()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.queryByTestId('cal-terrain-a-recalculer')).toBeNull())
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(espions.enregistrerSectionLayout.mock.calls[0][1].valeur[0].engine.repereTables).toBe('rangees')
  })

  it('champ marqué rouvert puis réenregistré : le marqueur est gardé, aucune phrase (lot 25)', async () => {
    const marque = { ...ANCIEN_90, engine: { ...ANCIEN_90.engine, repereTables: 'rangees' } }
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    espions.layout.mockResolvedValue(documentAvec([marque]))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    await waitFor(() => expect(screen.getByTestId('cal-terrain-enregistrer')).not.toBeDisabled())
    expect(screen.queryByTestId('cal-terrain-a-recalculer')).toBeNull()
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(espions.enregistrerSectionLayout.mock.calls[0][1].valeur).toStrictEqual([marque])
  })

  // Lot 25 — azimuts 90/270/135 : le moteur pose ses tables DANS le contour tourné (repère des rangées) ; à l'écran,
  // chaque coin de table dessiné tombe dans le contour dessiné.
  const dansConvexe = (poly, [x, y]) => {
    const signes = poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length]
      return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])
    })
    return signes.every((v) => v >= -1e-6) || signes.every((v) => v <= 1e-6)
  }
  const tablesDans = (contour) => {
    const xs = contour.map((p) => p[0])
    const ys = contour.map((p) => p[1])
    const tables = []
    for (let x = Math.min(...xs); x + 4 <= Math.max(...xs); x += 5) {
      for (let y = Math.min(...ys); y + 2 <= Math.max(...ys); y += 3) {
        const t = { x0: x, y0: y, x1: x + 4, y1: y + 2 }
        if ([[t.x0, t.y0], [t.x1, t.y0], [t.x1, t.y1], [t.x0, t.y1]].every((p) => dansConvexe(contour, p))) tables.push(t)
      }
    }
    return tables
  }
  const points = (el) => el.getAttribute('points').split(' ').map((c) => c.split(',').map(Number))
  it.each([90, 270, 135])('azimut %i° avec marqueur : chaque coin de table dessiné tombe dans le contour dessiné (lot 25)', async (az) => {
    const tables = tablesDans(contourVersRangees(CHAMP_40_10.contourM, { rowAzimuthDeg: String(az) }))
    expect(tables.length).toBeGreaterThan(3)
    espions.pose.mockResolvedValue({ data: { ...REPONSE_POSE, plans: [{ ...REPONSE_POSE.plans[0], modules: tables.length * 2, tables }] } })
    espions.layout.mockResolvedValue(documentAvec([CHAMP_40_10]))
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    saisirSol()
    fireEvent.change(screen.getByTestId('cal-terrain-rowAzimuthDeg'), { target: { value: String(az) } })
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    const dessinees = await screen.findAllByTestId('cal-terrain-table')
    expect(dessinees).toHaveLength(tables.length)
    const contour = points(screen.getByTestId('cal-terrain-contour'))
    for (const t of dessinees) for (const coin of points(t)) expect(dansConvexe(contour, coin)).toBe(true)
    expect(screen.queryByTestId('cal-terrain-a-recalculer')).toBeNull()
  })

  it('dessin (J1) : les tables d’un plan MARQUÉ reviennent dans le repère de la carte ; sans marqueur, rien ne tourne', () => {
    const champ = { tables: [{ cx: 0, cy: 0, largeurM: 4, profondeurM: 1 }], pasInterRangeeM: null, modules: 1 }
    const vue = vueDuChamp(champ, { rangees: [] }, { rowAzimuthDeg: '90' }, CHAMP_40_10.contourM, 'rangees')
    // Une table de 4 m le long d'une rangée nord-sud se dessine DEBOUT ; le champ, lui, reste 40 m est × 10 m nord.
    expect(etendue(vue.tables[0], 1)).toBeCloseTo(4 * etendue(vue.tables[0], 0), 6)
    expect(etendue(vue.contour, 0)).toBeCloseTo(4 * etendue(vue.contour, 1), 6)
    const avant = planVue2D({ contourM: CHAMP_40_10.contourM, tables: champ.tables, compteModules: 1 })
    // Sans marqueur (ancien champ) : le dessin d'avant le lot 25, au bit près.
    expect(vueDuChamp(champ, { rangees: [] }, { rowAzimuthDeg: '90' }, CHAMP_40_10.contourM)).toStrictEqual(avant)
    // Plein sud, marqué ou non : le dessin d'avant, au bit près.
    for (const repere of [null, 'rangees']) {
      expect(vueDuChamp(champ, { rangees: [] }, { rowAzimuthDeg: '180' }, CHAMP_40_10.contourM, repere)).toStrictEqual(avant)
    }
  })

  it('champ NON tracé : le calcul et l’enregistrement restent ceux du rectangle largeur × profondeur (ACAL2073)', async () => {
    espions.enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
    monter()
    await waitFor(() => expect(espions.layout).toHaveBeenCalled())
    saisirSol()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    const rectangle = [[0, 0], [20, 0], [20, 10], [0, 10]]
    expect(espions.pose.mock.calls[0][0].demande.contour).toEqual(rectangle)
    await screen.findByTestId('cal-terrain-modules')
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(espions.enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const [ecrite] = espions.enregistrerSectionLayout.mock.calls[0][1].valeur
    expect(ecrite.contourM).toEqual(rectangle)
    expect(ecrite.areaM2).toBe(200)
    expect(Object.hasOwn(ecrite, 'vertices')).toBe(false)
  })

  it('champ tracé rechargé (sans largeur × profondeur) : le taux se calcule sur la surface tracée (ACAL1425)', async () => {
    espions.layout.mockResolvedValue({
      data: {
        roof_layout: {
          zones: [{ id: 'PAN-A' }],
          poseSurfaces: [{ ...TRACE, areaM2: 400, engine: { modules: 50, tables: REPONSE_POSE.plans[0].tables } }],
        },
        empreinte_document: 'E0',
      },
    })
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    const attendu = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      .format((EMPRISE_REPONSE_POSE / 400) * 100)
    await waitFor(() => expect(screen.getByTestId('cal-terrain-taux')).toHaveTextContent(`${attendu} %`))
    expect(screen.getByTestId('cal-terrain-taux')).not.toHaveTextContent('non calculable')
    // Le plan vient du contour tracé : aucune mention « rectangle saisi ».
    expect(screen.queryByTestId('cal-terrain-calcul-rectangle')).toBeNull()
  })

  it('un champ saisi au rectangle ne porte pas la mention du contour tracé', async () => {
    espions.layout.mockResolvedValue({
      data: {
        roof_layout: {
          zones: [{ id: 'PAN-A' }],
          // Un rectangle saisi n'écrit pas `vertices` (marqueur du tracé sur la carte).
          poseSurfaces: [{ ...TRACE, vertices: undefined, id: 'TERRAIN', contourM: [[0, 0], [30, 0], [30, 22], [0, 22]] }],
        },
        empreinte_document: 'E0',
      },
    })
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    expect(screen.queryByTestId('cal-terrain-contour-trace')).toBeNull()
  })

  it('un contour tracé à QUATRE coins porte la mention ; un rectangle stocké en anneau fermé de 5 points ne l’a pas', async () => {
    const quatre = { ...TRACE, vertices: TRACE.vertices.slice(0, 4), contourM: [[0, 0], [20, 0], [20, 9], [0, 9]] }
    espions.layout.mockResolvedValue({ data: { roof_layout: { zones: [{ id: 'PAN-A' }], poseSurfaces: [quatre] }, empreinte_document: 'E0' } })
    monter()
    expect(await screen.findByTestId('cal-terrain-contour-trace')).toHaveTextContent('contour tracé')
    cleanup()
    const anneau = { ...TRACE, vertices: undefined, contourM: [[0, 0], [30, 0], [30, 22], [0, 22], [0, 0]] }
    espions.layout.mockResolvedValue({ data: { roof_layout: { zones: [{ id: 'PAN-A' }], poseSurfaces: [anneau] }, empreinte_document: 'E0' } })
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    expect(screen.queryByTestId('cal-terrain-contour-trace')).toBeNull()
  })
})

describe('ModeTerrain — la virgule décimale française (R56 n° 2)', () => {
  const saisir = (cle, valeur) => fireEvent.change(screen.getByTestId(`cal-terrain-${cle}`), { target: { value: valeur } })
  const saisirTout = async () => {
    monter()
    await waitFor(() => expect(espions.layout).toHaveBeenCalled())
    for (const [cle, valeur] of Object.entries(SAISIE_SOL)) {
      if (screen.queryByTestId(`cal-terrain-${cle}`)) saisir(cle, valeur)
    }
  }

  it('« 2,384 » et « 1,303 » tapés à la française partent au moteur en 2,384 et 1,303 (jamais 2384)', async () => {
    await saisirTout()
    saisir('moduleLongM', '2,384')
    saisir('moduleCourtM', '1,303')
    saisir('largeurM', '1 250,5')
    // Le champ montre ce qui est tapé, sans le réécrire.
    expect(screen.getByTestId('cal-terrain-moduleLongM').value).toBe('2,384')
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    const { demande } = espions.pose.mock.calls[0][0]
    expect(demande.kits[0].module_long_m).toBe(2.384)
    expect(demande.kits[0].module_court_m).toBe(1.303)
    expect(demande.contour.map((p) => p[0])).toContain(1250.5)
  })

  it('le point décimal reste lu comme un point (« 2.384 » vaut 2,384) et un entier reste entier', async () => {
    await saisirTout()
    saisir('moduleLongM', '2.384')
    saisir('modulesParTable', '12')
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(espions.pose).toHaveBeenCalledTimes(1))
    const { demande } = espions.pose.mock.calls[0][0]
    expect(demande.kits[0].module_long_m).toBe(2.384)
    // Douze modules côte à côte sur la rangée, un seul dans la pente (jamais une table de douze modules de haut).
    expect(demande.kits[0].modules_par_rang).toBe(12)
    expect(demande.kits[0].modules_par_table).toBe(1)
  })

  it('un texte illisible est dit sous le champ fautif ; un champ vidé reste vide', async () => {
    await saisirTout()
    saisir('moduleLongM', '2,3x')
    expect(screen.getByTestId('cal-terrain-moduleLongM').closest('label').querySelector('[data-champ-illisible]')).not.toBeNull()
    saisir('alleeM', '')
    expect(screen.getByTestId('cal-terrain-alleeM').value).toBe('')
  })
})

describe('R26-9 — arrivée par le lien d’un refus : la surface NOMMÉE est choisie, son orientation mise en évidence', () => {
  it('`?surface=` choisit ce champ (pas le premier) ; `?champ=` donne le focus marqué à « Orientation des rangées »', async () => {
    espions.layout.mockResolvedValue({ data: { roof_layout: { zones: [{ id: 'PAN-A' }], poseSurfaces: [
      { id: 'TERRAIN', kind: 'sol', label: 'Champ au sol 1', tiltDeg: 20, rowAzimuthDeg: 180 },
      { id: 'TERRAIN-2', kind: 'sol', label: 'Champ au sol 2', tiltDeg: 25 },
    ] }, empreinte_document: 'E0' } })
    render(
      <MemoryRouter initialEntries={['/calepinage/7?onglet=terrain&surface=TERRAIN-2&champ=cal-terrain-rowAzimuthDeg']}>
        <ModeTerrain calepinageId={7} />
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByTestId('cal-terrain-tiltDeg').value).toBe('25'))
    const orientation = screen.getByTestId('cal-terrain-rowAzimuthDeg')
    expect(orientation.value).toBe('')
    await waitFor(() => expect(document.activeElement).toBe(orientation))
    expect(orientation).toHaveAttribute('data-champ-vise')
  })
})

describe('ModeTerrain — P99-04 : le module vient du panneau retenu', () => {
  it('champ neuf : grand côté, petit côté et puissance sont ceux de la fiche', async () => {
    espions.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [{ id: 'PAN-A', geometry: { moduleId: 'produit-1' } }] }, empreinte_document: 'E0' } })
    calepinageApi.calepinages.modulesDisponibles = vi.fn(async () => ({ data: { modules: [
      { module: { id: 'produit-1', pmaxWc: 715, longueurMm: 2384, largeurMm: 1303 } }] } }))
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-puissanceWc')).toHaveValue('715'))
    expect(screen.getByTestId('cal-terrain-moduleLongM').value).toMatch(/^2[.,]384$/)
    expect(screen.getByTestId('cal-terrain-moduleCourtM').value).toMatch(/^1[.,]303$/)
    expect(screen.getByTestId('cal-terrain-rowAzimuthDeg')).toHaveValue('')
  })

  it('champ au sol seul (aucun pan de toit) : la fiche de `module_de_depart` remplit les trois cases', async () => {
    espions.layout.mockResolvedValue({ data: { roof_layout: { zones: [] }, empreinte_document: 'E0' } })
    calepinageApi.calepinages.modulesDisponibles = vi.fn(async () => ({ data: {
      modules: [
        { module: { id: 'produit-1', produitId: 1, pmaxWc: 550, longueurMm: 2278, largeurMm: 1134 } },
        { module: { id: 'produit-2', produitId: 2, pmaxWc: 715, longueurMm: 2384, largeurMm: 1303 } }],
      module_de_depart: { produitId: 2, origine: 'catalogue', explication: null },
    } }))
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-puissanceWc')).toHaveValue('715'))
    expect(screen.getByTestId('cal-terrain-moduleLongM').value).toMatch(/^2[.,]384$/)
    expect(screen.getByTestId('cal-terrain-moduleCourtM').value).toMatch(/^1[.,]303$/)
  })
})

describe('Lot 69 — relecture du relief en échec', () => {
  it('la lecture précédente reste, dite « pas à jour », avec « Réessayer »', async () => {
    const lecture = exempleContrat('calepinage', 'calepinage_pente_terrain')
    penteTerrain.mockResolvedValueOnce({ data: lecture })
    penteTerrain.mockRejectedValueOnce(new Error('500'))
    penteTerrain.mockResolvedValue({ data: lecture })
    espions.layout.mockResolvedValue({ data: {
      roof_layout: { zones: [{ id: 'PAN-A' }], poseSurfaces: [{ id: 'TERRAIN', kind: 'sol', vertices: [[-7.59, 33.57], [-7.58, 33.57], [-7.58, 33.56]] }] },
      empreinte_document: 'E0',
    } })
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-relief-lire')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal-terrain-relief-lire'))
    await screen.findByTestId('cal-terrain-relief-pente')
    fireEvent.click(screen.getByTestId('cal-terrain-relief-lire'))
    const avis = await screen.findByTestId('cal-terrain-relief-refus')
    expect(avis).toHaveTextContent('pas à jour')
    expect(screen.getByTestId('cal-terrain-relief-pente')).toHaveTextContent(`${lecture.pente_deg} °`)
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(screen.queryByTestId('cal-terrain-relief-refus')).toBeNull())
    expect(penteTerrain).toHaveBeenCalledTimes(3)
  })
})
