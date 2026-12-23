import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react'
import L from 'leaflet'
import { MemoryRouter } from 'react-router-dom'

/* ============================================================================
   CAL53 — LES MATHS DE CALAGE, PUIS L'ÉCRAN QUI LES CONSOMME.
   ----------------------------------------------------------------------------
   La tâche exige un « test unitaire des maths de calage » : la moitié haute
   de ce fichier appelle `positionsInitiales`/`coinsDepuisMarqueurs` sans
   monter Leaflet (même dérogation fast-refresh que `PlanImporteCalage.jsx`,
   CAL63, dont ce fichier reprend le patron de test). La moitié basse tient
   les promesses de l'écran : la photo calée est visible, le calage relu
   TEL QUEL à la réouverture (jamais recalculé), et persisté par un appel
   dédié qui ne touche QUE la colonne `calage` — la bascule photo terrain
   existante n'est jamais mentionnée ni importée ici.

   Leaflet est MOQUÉ (jsdom ne fournit ni tuiles ni géométrie de carte) : le
   double retient les positions posées par `L.marker(pos, …)` et les rend via
   `getLatLng()`, exactement ce dont `coinsDepuisMarqueurs` a besoin — le test
   vérifie donc un aller-retour réel, pas une coquille vide. */

const photos = vi.fn()
const get = vi.fn()
const calerPhoto = vi.fn()
const layout = vi.fn()
const enregistrerSectionLayout = vi.fn()
// Rendu hors Provider : le droit d'écrire les réglages de la société (ACAL893) est accordé.
vi.mock('../commun/useReglagesSociete', () => ({ usePeutReglerSociete: () => true }))
vi.mock('../../../hooks/useHasPermission', () => ({ useIsAdmin: () => false, useCanListAssignableUsers: () => true })) // hors Provider (ACAL2107)

vi.mock('../../../api/calepinageApi', async () => (await import('../../../test/fixtures/calepinageApiMock'))
  .apiCalepinages({ photos, get, calerPhoto, layout, enregistrerSectionLayout }, {
    // CAL70 — `AtelierPanneaux` (monté ici pour le test d'atteignabilité)
    // porte aussi `PanneauAllees`, qui lit les réglages société au montage.
    parametres: { get: vi.fn().mockResolvedValue({ data: { degagements: {} } }) },
    moteur: { calculer: vi.fn() },
  }))

vi.mock('leaflet', async () => (await import('./leafletFauxMock')).leafletFauxMock())

vi.mock('leaflet/dist/leaflet.css', () => ({}))

const { default: PhotoSiteCalage } = await import('../PhotoSiteCalage')
const { positionsInitiales, coinsDepuisMarqueurs } = await import('../PhotoSiteCalage.helpers')
const projectionPhoto = await import('../commun/projectionPhoto')

beforeEach(() => {
  vi.clearAllMocks()
  layout.mockResolvedValue({ data: { roof_layout: { zones: [] }, empreinte_document: 'E0' } })
  enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
})
afterEach(() => { cleanup() })

/* ── 1. LES MATHS, PURES ──────────────────────────────────────────────── */

describe('CAL53 — positionsInitiales : relecture EXACTE, jamais recalculée', () => {
  it('un calage déjà enregistré est rendu TEL QUEL, sans y toucher', () => {
    const coins = [[33.1, -7.1], [33.2, -7.1], [33.2, -7.2], [33.1, -7.2]]
    expect(positionsInitiales({ coins }, [33.15, -7.15])).toEqual(coins)
  })

  it('sans calage existant, un petit carré autour du centre donné', () => {
    const positions = positionsInitiales(null, [10, 20])
    expect(positions).toHaveLength(4)
    for (const [lat, lng] of positions) {
      expect(lat).toBeCloseTo(10, 2)
      expect(lng).toBeCloseTo(20, 2)
    }
  })

  it('un calage à trois coins (forme invalide) retombe sur le défaut', () => {
    const positions = positionsInitiales({ coins: [[1, 1], [2, 2]] }, [5, 5])
    expect(positions).toHaveLength(4)
    expect(positions[0][0]).toBeCloseTo(5, 2)
  })

  it('sans centre connu, replie sur le Maroc — jamais [0,0]', () => {
    const positions = positionsInitiales(null, null)
    expect(positions[0][0]).toBeCloseTo(31.7917, 2)
  })
})

describe('CAL53 — coinsDepuisMarqueurs : l’ordre de pose est préservé', () => {
  it('rend les 4 [lat, lng] dans l’ordre des marqueurs', () => {
    const marqueurs = [
      { getLatLng: () => ({ lat: 1, lng: 2 }) },
      { getLatLng: () => ({ lat: 3, lng: 4 }) },
      { getLatLng: () => ({ lat: 5, lng: 6 }) },
      { getLatLng: () => ({ lat: 7, lng: 8 }) },
    ]
    expect(coinsDepuisMarqueurs(marqueurs)).toEqual([[1, 2], [3, 4], [5, 6], [7, 8]])
  })
})

/* ── 2. L'ÉCRAN : sélection, drapage, persistance, relecture ───────────── */

const PHOTO_NON_CALEE = {
  id: 1, genre: 'drone', legende: 'Vol du matin', filename: 'vol.png',
  url: 'https://minio/photo-1.png', calage: null,
}
const PHOTO_CALEE = {
  id: 2, genre: 'oblique', legende: '', filename: 'oblique.png',
  url: 'https://minio/photo-2.png',
  calage: { coins: [[33.1, -7.1], [33.2, -7.1], [33.2, -7.2], [33.1, -7.2]] },
}

const rendre = (props = {}) => render(
  <MemoryRouter initialEntries={['/calepinage/9/photos']}>
    <PhotoSiteCalage calepinageId={9} {...props} />
  </MemoryRouter>,
)

describe('CAL53 — l’écran affiche, cale et persiste', () => {
  it('sans aucune photo de site, le DIT au lieu d’une carte vide', async () => {
    photos.mockResolvedValue({ data: { photos: [] } })
    get.mockResolvedValue({ data: { contexte_geographique: null } })
    rendre()
    expect(await screen.findByTestId('cal-photo-calage-vide')).toBeInTheDocument()
  })

  it('choisit la première photo par défaut et affiche la carte', async () => {
    photos.mockResolvedValue({ data: { photos: [PHOTO_NON_CALEE, PHOTO_CALEE] } })
    get.mockResolvedValue({
      data: { contexte_geographique: { pin: { lat: 33.15, lng: -7.15 }, outline: null } },
    })
    rendre()
    expect(await screen.findByTestId('cal-photo-calage-carte')).toBeInTheDocument()
    expect(screen.getByTestId('cal-photo-calage-enregistrer')).toBeInTheDocument()
    // La photo déjà calée propose de plus l'effacement — la première (non
    // calée) ne le propose pas.
    expect(screen.queryByTestId('cal-photo-calage-effacer')).toBeNull()
  })

  it('enregistre le calage courant, EXACTEMENT les 4 coins posés', async () => {
    photos.mockResolvedValue({ data: { photos: [PHOTO_NON_CALEE] } })
    get.mockResolvedValue({ data: { contexte_geographique: null } })
    calerPhoto.mockResolvedValue({ data: {} })
    // ACAL203 — une photo non calée ne s'enregistre qu'après un geste réel : on retient
    // le gestionnaire de fin de glisser de chaque poignée posée.
    const gestionnaires = []
    const base = L.marker.getMockImplementation()
    L.marker.mockImplementation((pos) => {
      const poignee = base(pos)
      const surEvenement = poignee.on
      poignee.on = (evt, fn) => { gestionnaires.push([evt, fn]); return surEvenement(evt, fn) }
      return poignee
    })
    rendre()
    await screen.findByTestId('cal-photo-calage-carte')
    L.marker.mockImplementation(base)
    act(() => { gestionnaires.find(([evt]) => evt === 'dragend')[1]() })

    fireEvent.click(screen.getByTestId('cal-photo-calage-enregistrer'))
    await waitFor(() => expect(calerPhoto).toHaveBeenCalledTimes(1))
    const [calepinageId, photoId, coins] = calerPhoto.mock.calls[0]
    expect(calepinageId).toBe(9)
    expect(photoId).toBe(1)
    expect(coins).toHaveLength(4)
    expect(await screen.findByTestId('cal-photo-calage-message'))
      .toHaveTextContent('Calage enregistré')
  })

  it('efface le calage d’une photo déjà calée — coins envoyés à null', async () => {
    photos.mockResolvedValue({ data: { photos: [PHOTO_CALEE] } })
    get.mockResolvedValue({ data: { contexte_geographique: null } })
    calerPhoto.mockResolvedValue({ data: {} })
    rendre()
    await screen.findByTestId('cal-photo-calage-carte')

    fireEvent.click(screen.getByTestId('cal-photo-calage-effacer'))
    await waitFor(() => expect(calerPhoto).toHaveBeenCalledTimes(1))
    const [, , coins] = calerPhoto.mock.calls[0]
    expect(coins).toBeNull()
    expect(await screen.findByTestId('cal-photo-calage-message'))
      .toHaveTextContent('Calage effacé')
  })
})

describe('ACAL67 — la photo calée devient le fond de l’atelier (underlay, par section)', () => {
  const monter = async (props = {}) => {
    photos.mockResolvedValue({ data: { photos: [PHOTO_CALEE] } })
    get.mockResolvedValue({ data: { contexte_geographique: null } })
    rendre(props)
    await screen.findByTestId('cal-photo-calage-carte')
  }

  it('Utiliser comme fond → POST layout/section/ cle underlay kind photo', async () => {
    await monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Utiliser comme fond de l’atelier' }))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout).toHaveBeenCalledWith(9, {
      cle: 'underlay',
      valeur: { kind: 'photo', photoSiteId: 2, opacite: 0.6 },
      base_empreinte: 'E0',
    })
    expect(await screen.findByTestId('cal-photo-calage-message'))
      .toHaveTextContent('posée comme fond de l’atelier')
  })

  it('pousse le fond dans l’atelier vivant, avec le jeton rendu', async () => {
    const documentVivant = { empreinte: 'EATELIER', appliquerSection: vi.fn() }
    await monter({ documentVivant })
    fireEvent.click(await screen.findByRole('button', { name: 'Utiliser comme fond de l’atelier' }))
    await waitFor(() => expect(documentVivant.appliquerSection).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout.mock.calls[0][1].base_empreinte).toBe('EATELIER')
    expect(documentVivant.appliquerSection).toHaveBeenCalledWith(
      'underlay', { kind: 'photo', photoSiteId: 2, opacite: 0.6 }, 'E1')
  })

  it('une photo NON calée ne propose pas de fond (son calage fait foi, D-ACAL-20)', async () => {
    photos.mockResolvedValue({ data: { photos: [PHOTO_NON_CALEE] } })
    get.mockResolvedValue({ data: { contexte_geographique: null } })
    rendre()
    await screen.findByTestId('cal-photo-calage-carte')
    expect(screen.queryByRole('button', { name: 'Utiliser comme fond de l’atelier' })).toBeNull()
  })

  it('Retirer → valeur null ; le bouton n’existe que pour un fond photo', async () => {
    layout.mockResolvedValue({
      data: {
        roof_layout: { underlay: { kind: 'photo', photoSiteId: 2, opacite: 0.6 } },
        empreinte_document: 'E0',
      },
    })
    await monter()
    // Cette photo EST déjà le fond : plus de « Utiliser », mais « Retirer ».
    expect(await screen.findByRole('button', { name: 'Retirer le fond' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Utiliser comme fond de l’atelier' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le fond' }))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    expect(enregistrerSectionLayout).toHaveBeenCalledWith(9, {
      cle: 'underlay', valeur: null, base_empreinte: 'E0',
    })
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Retirer le fond' })).toBeNull()
    })
    expect(await screen.findByRole('button', { name: 'Utiliser comme fond de l’atelier' })).toBeInTheDocument()
  })

  it('pas de « Retirer » quand le fond est un plan importé', async () => {
    layout.mockResolvedValue({
      data: { roof_layout: { underlay: { kind: 'plan', attachmentId: 4 } }, empreinte_document: 'E0' },
    })
    await monter()
    expect(screen.queryByRole('button', { name: 'Retirer le fond' })).toBeNull()
  })

  it('document illisible : aucun écrit, boutons désactivés', async () => {
    layout.mockRejectedValue(new Error('500'))
    await monter()
    const bouton = await screen.findByRole('button', { name: 'Utiliser comme fond de l’atelier' })
    expect(bouton).toBeDisabled()
    fireEvent.click(bouton)
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('jeton périmé (409) : message, document relu', async () => {
    enregistrerSectionLayout.mockRejectedValue({ response: { status: 409, data: { code: 'document_modifie' } } })
    await monter()
    fireEvent.click(await screen.findByRole('button', { name: 'Utiliser comme fond de l’atelier' }))
    expect(await screen.findByTestId('cal-photo-calage-message')).toHaveTextContent('changé ailleurs')
    await waitFor(() => expect(layout).toHaveBeenCalledTimes(2))
  })
})

describe('CAL53 — l’écran est ATTEIGNABLE', () => {
  it('le module déclare la route `/calepinage/:id/photos` avec ses rôles', async () => {
    const { default: config } = await import('../module.config.jsx')
    const route = config.routes.find((r) => r.path === '/calepinage/:id/photos')
    expect(route, 'route de calage des photos absente du module').toBeTruthy()
    expect(Array.isArray(route.roles) && route.roles.length > 0).toBe(true)
  })

  it('l’atelier propose un lien vers l’écran (CAL37)', async () => {
    const { default: AtelierPanneaux } = await import('../AtelierPanneaux')
    render(
      <MemoryRouter>
        <AtelierPanneaux calepinageId={9} contexte={{}} builderApi={{}} />
      </MemoryRouter>,
    )
    expect(await screen.findByTestId('cal-lien-photos-calage'))
      .toHaveAttribute('href', '/calepinage/9?onglet=photos')
  })
})

describe('ACAL529 — « Voir sur la photo » : les modules projetés par l’homographie du calage', () => {
  const { versPixelsPhoto } = projectionPhoto
  const COINS = PHOTO_CALEE.calage.coins // [lat, lng] : NO, NE, SE, SO
  const L_IMG = 800
  const H_IMG = 600

  it('les 4 coins de calage tombent sur les 4 coins de l’image à 1 pixel près ; le centre au centre', () => {
    const px = versPixelsPhoto(COINS, L_IMG, H_IMG)
    const attendus = [[0, 0], [L_IMG, 0], [L_IMG, H_IMG], [0, H_IMG]]
    COINS.forEach(([lat, lng], i) => {
      const [x, y] = px(lng, lat)
      expect(Math.abs(x - attendus[i][0])).toBeLessThan(1)
      expect(Math.abs(y - attendus[i][1])).toBeLessThan(1)
    })
    const [cx, cy] = px(-7.15, 33.15)
    expect(Math.abs(cx - L_IMG / 2)).toBeLessThan(1)
    expect(Math.abs(cy - H_IMG / 2)).toBeLessThan(1)
  })

  it('latitude et longitude inversées : le coin NO ne tombe plus sur le pixel (0, 0)', () => {
    const px = versPixelsPhoto(COINS, L_IMG, H_IMG)
    const [x, y] = px(33.1, -7.1) // lat/lng permutés
    expect(Math.hypot(x, y)).toBeGreaterThan(1)
  })

  it('sans calage : pas de bouton, la page dit de caler d’abord', async () => {
    photos.mockResolvedValue({ data: { photos: [PHOTO_NON_CALEE] } })
    get.mockResolvedValue({ data: { contexte_geographique: null } })
    rendre()
    await screen.findByTestId('cal-photo-calage-carte')
    expect(screen.queryByTestId('cal-photo-sur-photo-bouton')).toBeNull()
    expect(screen.getByTestId('cal-photo-sur-photo-sans-calage')).toHaveTextContent('Calez d’abord la photo sur la carte.')
  })

  it('calée mais sans module : « Aucun module posé à projeter. », pas de bouton', async () => {
    photos.mockResolvedValue({ data: { photos: [PHOTO_CALEE] } })
    get.mockResolvedValue({ data: { contexte_geographique: null } })
    rendre()
    expect(await screen.findByTestId('cal-photo-sur-photo-vide')).toHaveTextContent('Aucun module posé à projeter.')
    expect(screen.queryByTestId('cal-photo-sur-photo-bouton')).toBeNull()
  })

  it('calée, modules posés mais panneau absent du catalogue : le motif, pas « Aucun module posé »', async () => {
    layout.mockResolvedValue({
      data: {
        roof_layout: { zones: [{ id: 'z1', geometry: { origin: [-7.15, 33.15], panels: [{ cx: 0, cy: 0 }], moduleId: 'produit-1165', tiltDeg: 0, azimuthDeg: 0 } }], modules: [] },
        empreinte_document: 'E0',
      },
    })
    photos.mockResolvedValue({ data: { photos: [PHOTO_CALEE] } })
    get.mockResolvedValue({ data: { contexte_geographique: null } })
    rendre()
    const phrase = await screen.findByTestId('cal-photo-sur-photo-vide')
    expect(phrase).toHaveTextContent("panneau posé n'est plus au catalogue")
    expect(phrase).toHaveTextContent('Panneaux')
    expect(phrase).not.toHaveTextContent('Aucun module posé')
    expect(phrase).not.toHaveTextContent('produit-1165')
    expect(screen.queryByTestId('cal-photo-sur-photo-bouton')).toBeNull()
  })

  it('calée avec des modules : le bouton ouvre la vue et la phrase « toit plat »', async () => {
    layout.mockResolvedValue({
      data: {
        roof_layout: { zones: [{ id: 'z1', geometry: { origin: [-7.15, 33.15], panels: [{ cx: 0, cy: 0 }], moduleId: null, tiltDeg: 0, azimuthDeg: 0 } }] },
        empreinte_document: 'E0',
      },
    })
    photos.mockResolvedValue({ data: { photos: [PHOTO_CALEE] } })
    get.mockResolvedValue({ data: { contexte_geographique: null } })
    rendre()
    fireEvent.click(await screen.findByTestId('cal-photo-sur-photo-bouton'))
    expect(screen.getByText('Les modules sont projetés comme si le toit était plat.')).toBeInTheDocument()
    expect(screen.getByTestId('cal-photo-sur-photo-telecharger')).toBeInTheDocument()
  })
})

describe('ACAL897 — « Image pour le client » : titre et légende, sans repère interne ni chiffre', () => {
  const faux = () => {
    const appels = { texte: [], arc: 0, trace: 0 }
    const propres = {
      moveTo: () => { appels.trace += 1 }, lineTo: () => { appels.trace += 1 },
      arc: () => { appels.arc += 1 }, fillText: (t) => appels.texte.push(t),
    }
    // toute autre méthode 2D (clearRect, drawImage…) est un espion muet : le contexte n'est qu'un témoin
    const ctx = new Proxy({}, { get: (cible, nom) => propres[nom] ?? (cible[nom] ??= vi.fn()), set: (cible, nom, v) => { cible[nom] = v; return true } })
    return { appels, ctx, canvas: { getContext: () => ctx, width: 0, height: 0 }, image: { naturalWidth: 800, naturalHeight: 600 } }
  }
  const PANS = [{ quads: [[[-7.15, 33.15], [-7.14, 33.15], [-7.14, 33.16], [-7.15, 33.16]]] }]
  const COINS = PHOTO_CALEE.calage.coins

  it('mode client : titre et légende, aucun marqueur de coin, aucun chiffre ni symbole monétaire', () => {
    const { appels, canvas, image } = faux()
    projectionPhoto.dessinerSurPhoto(canvas, image, COINS, PANS, { client: true })
    expect(appels.texte).toEqual([
      'Vos panneaux sur la photo de votre toit',
      'Projection indicative : le toit est supposé plat.',
    ])
    expect(appels.arc).toBe(0)
    expect(appels.trace).toBe(4) // les 4 coins du module, rien d'autre
    for (const t of appels.texte) expect(t).not.toMatch(/\d|€|\$|MAD|DH|kWc/i)
  })

  it('mode interne (ACAL529) : aucun texte ajouté', () => {
    const { appels, canvas, image } = faux()
    projectionPhoto.dessinerSurPhoto(canvas, image, COINS, PANS)
    expect(appels.texte).toEqual([])
  })

  it('le bouton télécharge `<référence>-vos-panneaux.png` ; sans module ni calage, le bouton est absent', async () => {
    layout.mockResolvedValue({
      data: {
        roof_layout: { zones: [{ id: 'z1', geometry: { origin: [-7.15, 33.15], panels: [{ cx: 0, cy: 0 }], moduleId: null, tiltDeg: 0, azimuthDeg: 0 } }] },
        empreinte_document: 'E0',
      },
    })
    photos.mockResolvedValue({ data: { photos: [PHOTO_CALEE] } })
    get.mockResolvedValue({ data: { reference: 'CAL-2609-0001', contexte_geographique: null } })
    const { ctx, appels } = faux()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(new Blob(['png'])))
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800)
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(600)
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    const noms = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function suivre() { noms.push(this.download) })
    try {
      rendre()
      fireEvent.click(await screen.findByTestId('cal-photo-image-client'))
      expect(noms).toEqual(['CAL-2609-0001-vos-panneaux.png'])
      expect(appels.texte).toContain('Vos panneaux sur la photo de votre toit')
    } finally {
      vi.restoreAllMocks()
    }
    cleanup()
    photos.mockResolvedValue({ data: { photos: [PHOTO_NON_CALEE] } })
    rendre()
    await screen.findByTestId('cal-photo-calage-carte')
    expect(screen.queryByTestId('cal-photo-image-client')).toBeNull()
  })
})
