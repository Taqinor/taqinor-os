import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { espions, REPONSE_POSE, EMPRISE_REPONSE_POSE } from '../../test/fixtures/calepinageApiMock'
import { SAISIE_SOL } from '../../test/fixtures/saisiesSurfacePose'
import { exempleContrat } from '../../test/fixtures/contractSamples'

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

  it('champ tracé + « Calculer » en largeur × profondeur : le taux est celui du RECTANGLE saisi, et l’écran le dit (ACAL1425)', async () => {
    // Le moteur pose dans 20 × 10 = 200 m² ; le contour tracé fait 400 m² : diviser par 400 serait un taux faux.
    espions.layout.mockResolvedValue({
      data: { roof_layout: { zones: [{ id: 'PAN-A' }], poseSurfaces: [{ ...TRACE, id: 'TERRAIN', areaM2: 400, engine: undefined }] }, empreinte_document: 'E0' },
    })
    monter()
    await screen.findByTestId('cal-terrain-contour-trace')
    for (const [cle, valeur] of Object.entries(SAISIE_SOL)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    const taux = await screen.findByTestId('cal-terrain-taux')
    const format = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    await waitFor(() => expect(taux).toHaveTextContent(`${format.format((EMPRISE_REPONSE_POSE / 200) * 100)} %`))
    expect(taux).not.toHaveTextContent(`${format.format((EMPRISE_REPONSE_POSE / 400) * 100)} %`)
    expect(screen.getByTestId('cal-terrain-calcul-rectangle')).toHaveTextContent('rectangle saisi')
    expect(screen.getByTestId('cal-terrain-calcul-rectangle')).toHaveTextContent('pas sur le contour tracé')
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
    expect(demande.kits[0].modules_par_table).toBe(12)
  })

  it('un texte illisible est dit sous le champ fautif ; un champ vidé reste vide', async () => {
    await saisirTout()
    saisir('moduleLongM', '2,3x')
    expect(screen.getByTestId('cal-terrain-moduleLongM').closest('label').querySelector('[data-champ-illisible]')).not.toBeNull()
    saisir('alleeM', '')
    expect(screen.getByTestId('cal-terrain-alleeM').value).toBe('')
  })
})
