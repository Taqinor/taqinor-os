import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { reponseLayoutSite } from '../../../test/fixtures/calepinageApiMock'

/* ============================================================================
   CAL96 — LA COURSE DU SOLEIL, PAR PAN.
   ----------------------------------------------------------------------------
   Le diagramme se lit pour le pan SÉLECTIONNÉ ; les obstructions proches (CAL94
   — obstacles de toiture à hauteur saisie CAL66 + environnement CAL67, les
   deux seules sources qui voyagent dans le document) apparaissent aux BONS
   azimuts ; aucune donnée météo n'est inventée.
   ========================================================================== */

const layout = vi.fn()
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { layout: (...a) => layout(...a) } },
}))

const { default: CourseSoleil } = await import('../CourseSoleil')
const { azimutHauteur, obstructionsDesObstacles, obstructionsDeLEnvironnement, centroideDuContour } = await import('../obstructionMath')

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

const rendre = (props = {}) => render(
  <MemoryRouter><CourseSoleil calepinageId={7} {...props} /></MemoryRouter>,
)

/* ── 1. La géométrie pure des obstructions ──────────────────────────────── */

describe('CAL96 — obstructionMath (moteur pur)', () => {
  it('obstructionsDeLEnvironnement : chaque objet sans nom porte son vrai type (jamais « Bâtiment » pour un poteau)', () => {
    const origine = { lng: -7.6, lat: 33.6 }
    const objet = (kind) => ({ kind, centerLng: -7.598, centerLat: 33.6, heightM: 30 })
    const noms = ['poteau', 'arbre', 'batiment', 'ligne'].map((k) => obstructionsDeLEnvironnement(origine, [objet(k)], 3)[0].label)
    expect(noms).toEqual(['Poteau', 'Arbre', 'Bâtiment voisin', 'Haie ou mur'])
    expect(obstructionsDeLEnvironnement(origine, [{ ...objet('poteau'), label: 'Mât 1' }], 3)[0].label).toBe('Mât 1')
  })

  it('azimutHauteur : un point plein Est donne un azimut ≈ 90°', () => {
    // ~1 km à l'est, à la même latitude.
    const pos = azimutHauteur(-7.6, 33.5, -7.6 + 0.01, 33.5, 10)
    expect(pos.azimuthDeg).toBeGreaterThan(80)
    expect(pos.azimuthDeg).toBeLessThan(100)
  })

  it('un obstacle sans hauteur saisie est écarté (il ne projette rien)', () => {
    const origine = { lng: -7.6, lat: 33.5 }
    const obstacles = [{ centerLng: -7.599, centerLat: 33.5, type: 'cheminee' }]
    expect(obstructionsDesObstacles(origine, obstacles)).toEqual([])
  })

  it('un obstacle avec hauteur saisie donne UNE obstruction, azimut/hauteur finis', () => {
    const origine = { lng: -7.6, lat: 33.5 }
    const obstacles = [{ centerLng: -7.599, centerLat: 33.5, type: 'cheminee', heightM: 1.2 }]
    const res = obstructionsDesObstacles(origine, obstacles)
    expect(res).toHaveLength(1)
    expect(Number.isFinite(res[0].azimuthDeg)).toBe(true)
    expect(Number.isFinite(res[0].elevationDeg)).toBe(true)
    expect(res[0].label).toBe('Cheminée')
  })

  it('centroideDuContour : moyenne des sommets', () => {
    const c = centroideDuContour([[0, 0], [2, 0], [2, 2], [0, 2]])
    expect(c).toEqual({ lng: 1, lat: 1 })
  })

  it('sans origine exploitable, aucune obstruction', () => {
    expect(obstructionsDesObstacles(null, [{ centerLng: 1, centerLat: 1, heightM: 2 }])).toEqual([])
  })
})

/* ── 2. L'écran ────────────────────────────────────────────────────────── */

const ZONE = {
  id: 'z1', label: 'Pan Sud',
  vertices: [[-7.601, 33.599], [-7.599, 33.599], [-7.599, 33.601], [-7.601, 33.601]],
  obstacles: [
    { id: 'o1', centerLng: -7.598, centerLat: 33.6, type: 'cheminee', heightM: 1.5 }, // à l'Est, hauteur saisie
    { id: 'o2', centerLng: -7.6005, centerLat: 33.6002, type: 'antenne' }, // sans hauteur — écarté
  ],
}

describe('CAL96 — l’écran', () => {
  it('sans repère GPS (pin), aucune course n’est tracée — le dit explicitement', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { activeAreaId: 'z1', zones: [ZONE] } } })
    rendre()
    await screen.findByTestId('cal-course-soleil')
    expect(screen.getByTestId('cal-sundiagram')).toBeInTheDocument()
    expect(screen.getByText(/Latitude du site inconnue/)).toBeInTheDocument()
  })

  it('la graduation « 90° » garde une marge au-dessus : son texte n’est pas rogné par le haut du cadre', async () => {
    layout.mockResolvedValue(reponseLayoutSite([ZONE]))
    rendre()
    await screen.findByTestId('cal-course-soleil')
    const g90 = screen.getByTestId('cal-sundiagram').querySelectorAll('text')
    const t90 = [...g90].find((t) => t.textContent === '90°')
    const t0 = [...g90].find((t) => t.textContent === '0°')
    // la ligne de base du « 90° » laisse la hauteur d'une police au-dessus d'elle
    expect(Number(t90.getAttribute('y')) - Number(t90.getAttribute('font-size'))).toBeGreaterThanOrEqual(0)
    expect(Number(t0.getAttribute('y'))).toBeGreaterThan(Number(t90.getAttribute('y')))
  })

  it('avec repère GPS, la course est tracée et les obstructions apparaissent', async () => {
    layout.mockResolvedValue(reponseLayoutSite([ZONE]))
    rendre()
    await screen.findByTestId('cal-course-soleil')
    expect(screen.queryByText(/Latitude du site inconnue/)).not.toBeInTheDocument()
    // Un seul obstacle porte une hauteur saisie ⇒ UNE obstruction surimprimée.
    expect(screen.getAllByTestId('cal-sundiagram-obstruction')).toHaveLength(1)
  })

  it('aucune obstruction à hauteur saisie ⇒ le dit explicitement, rien d’inventé', async () => {
    layout.mockResolvedValue(reponseLayoutSite([{ ...ZONE, obstacles: [] }]))
    rendre()
    await screen.findByTestId('cal-course-soleil')
    expect(screen.queryByTestId('cal-sundiagram-obstruction')).not.toBeInTheDocument()
    expect(screen.getByText(/Aucune obstruction proche/)).toBeInTheDocument()
  })

  it('plusieurs pans : un sélecteur change le pan affiché', async () => {
    const zoneNord = { ...ZONE, id: 'z2', label: 'Pan Nord', obstacles: [] }
    layout.mockResolvedValue(reponseLayoutSite([ZONE, zoneNord]))
    rendre()
    await screen.findByTestId('cal-course-soleil')
    expect(screen.getAllByTestId('cal-sundiagram-obstruction')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Pan'), { target: { value: 'z2' } })
    expect(screen.queryByTestId('cal-sundiagram-obstruction')).not.toBeInTheDocument()
  })

  it('sans aucun pan tracé, le dit clairement (pas de diagramme vide muet)', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [] } } })
    rendre()
    await screen.findByTestId('cal-course-soleil')
    expect(screen.getByText(/Aucun pan tracé/)).toBeInTheDocument()
  })

  it('l’horizon lointain (CAL93) est surimprimé quand le document en porte un', async () => {
    layout.mockResolvedValue(reponseLayoutSite([ZONE], {
      horizonProfile: {
        source: 'saisie',
        points: [{ azimuthDeg: 90, heightDeg: 8 }, { azimuthDeg: 270, heightDeg: 5 }],
        hauteurMaxDeg: 8,
      },
    }))
    rendre()
    await screen.findByTestId('cal-course-soleil')
    expect(screen.queryByText(/Aucun horizon lointain saisi/)).not.toBeInTheDocument()
  })
})

/* ── 3. CALX52 / ACAL74 — la hauteur de toit : celle du bâtiment du document ── */

const MENTION_HYPOTHESE = 'hauteur de toit supposée à 6 m (2 étages × 3 m), '
  + 'non mesurée'

// Un objet d'ENVIRONNEMENT (CAL67, référencé au sol) : sa hauteur EFFECTIVE
// dépend de `roofHeightM` — contrairement à un obstacle de toiture (CAL66),
// qui est pris tel quel. C'est le cas qui rend la hauteur de toit observable.
const ZONE_AVEC_ENVIRONNEMENT = {
  ...ZONE,
  obstacles: [],
}
const ENVIRONNEMENT = [
  { label: 'Arbre voisin', kind: 'arbre', centerLng: -7.598, centerLat: 33.6, heightM: 10 },
]

const rendreAvecEnvironnement = ({ buildings, buildingId } = {}) => {
  layout.mockResolvedValue(reponseLayoutSite(
    [{ ...ZONE_AVEC_ENVIRONNEMENT, ...(buildingId ? { buildingId } : {}) }],
    { environment: ENVIRONNEMENT, ...(buildings ? { buildings } : {}) },
  ))
  return rendre()
}

const cyDuPremierMarqueur = () => screen.getAllByTestId('cal-sundiagram-obstruction')[0]
  .querySelector('circle').getAttribute('cy')

describe('CALX52 — l’hypothèse de hauteur de toit, quand le document n’a pas de hauteur', () => {
  it('la mention est présente au montage, avec le lien pour saisir la hauteur dans l’atelier', async () => {
    await rendreAvecEnvironnement()
    await screen.findByTestId('cal-course-soleil')

    expect(screen.getByTestId('cal-course-soleil-hauteur-toit-provenance'))
      .toHaveTextContent(MENTION_HYPOTHESE)
    expect(screen.getByTestId('cal-course-soleil-hauteur-toit-valeur'))
      .toHaveTextContent('6 m')
    expect(screen.getByRole('link', { name: 'Saisir la hauteur dans l’atelier (Bâtiment)' }))
      .toHaveAttribute('href', '/calepinage/7')
  })

  it('aucune obstruction proche n’est tracée sans que la hauteur employée soit lisible', async () => {
    await rendreAvecEnvironnement()
    await screen.findByTestId('cal-course-soleil')

    const marqueurs = screen.getAllByTestId('cal-sundiagram-obstruction')
    expect(marqueurs.length).toBeGreaterThan(0)
    const lignes = screen.getAllByTestId(/^cal-course-soleil-obstruction-hauteur-/)
    expect(lignes).toHaveLength(marqueurs.length)
    for (const ligne of lignes) {
      expect(ligne).toHaveTextContent(MENTION_HYPOTHESE)
    }
  })

  it('la saisie locale « hauteur de toit » n’existe plus (état d’écran perdu au rechargement)', async () => {
    await rendreAvecEnvironnement()
    await screen.findByTestId('cal-course-soleil')
    expect(screen.queryByTestId('cal-course-soleil-hauteur-toit-champ')).not.toBeInTheDocument()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
  })

  it('un bâtiment SANS hauteur (null) ou un pan sans bâtiment : l’hypothèse reste', async () => {
    await rendreAvecEnvironnement({ buildings: [{ id: 'b1', hauteurM: null, source: null }], buildingId: 'b1' })
    await screen.findByTestId('cal-course-soleil')
    expect(screen.getByTestId('cal-course-soleil-hauteur-toit-provenance'))
      .toHaveTextContent(MENTION_HYPOTHESE)
    cleanup()
    await rendreAvecEnvironnement({ buildings: [{ id: 'b1', hauteurM: 9, source: 'saisie' }] })
    await screen.findByTestId('cal-course-soleil')
    expect(screen.getByTestId('cal-course-soleil-hauteur-toit-provenance'))
      .toHaveTextContent(MENTION_HYPOTHESE)
  })

  it('la hauteur d’un AUTRE bâtiment ne s’applique pas au pan', async () => {
    await rendreAvecEnvironnement({
      buildings: [{ id: 'autre', hauteurM: 9, source: 'saisie' }], buildingId: 'b1',
    })
    await screen.findByTestId('cal-course-soleil')
    expect(screen.getByTestId('cal-course-soleil-hauteur-toit-valeur')).toHaveTextContent('6 m')
  })
})

describe('ACAL74 — la hauteur du bâtiment du pan, lue dans le document', () => {
  it('buildings[{hauteurM:9}] + zones[].buildingId → obstruction calculée à 9 m, provenance affichée', async () => {
    await rendreAvecEnvironnement()
    await screen.findByTestId('cal-course-soleil')
    const cyHypothese = cyDuPremierMarqueur()
    cleanup()

    await rendreAvecEnvironnement({
      buildings: [{ id: 'b1', label: 'Villa', hauteurM: 9, source: 'saisie' }], buildingId: 'b1',
    })
    await screen.findByTestId('cal-course-soleil')

    expect(screen.getByTestId('cal-course-soleil-hauteur-toit-valeur')).toHaveTextContent('9 m')
    expect(screen.getByTestId('cal-course-soleil-hauteur-toit-provenance'))
      .toHaveTextContent('hauteur du bâtiment : 9 m (saisie atelier)')
    expect(screen.queryByRole('link', { name: /Saisir la hauteur/ })).not.toBeInTheDocument()
    // L'objet d'environnement (10 m) est ramené au plan du champ : 10 − 9 = 1 m au lieu
    // de 10 − 6 = 4 m — le marqueur change de hauteur angulaire, par la MÊME formule.
    expect(cyDuPremierMarqueur()).not.toBe(cyHypothese)
    for (const ligne of screen.getAllByTestId(/^cal-course-soleil-obstruction-hauteur-/)) {
      expect(ligne).toHaveTextContent('hauteur du bâtiment : 9 m (saisie atelier)')
    }
  })

  it('une source libre (« lue sur le permis ») est affichée telle quelle', async () => {
    await rendreAvecEnvironnement({
      buildings: [{ id: 'b1', hauteurM: 7.5, source: 'lue sur le permis' }], buildingId: 'b1',
    })
    await screen.findByTestId('cal-course-soleil')
    expect(screen.getByTestId('cal-course-soleil-hauteur-toit-provenance'))
      .toHaveTextContent('hauteur du bâtiment : 7,5 m (lue sur le permis)')
  })

  it('lecture du document en échec : l’erreur est dite, aucune hauteur n’est inventée', async () => {
    layout.mockRejectedValue(new Error('500'))
    rendre()
    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger la conception')
    expect(screen.queryByTestId('cal-course-soleil-hauteur-toit-valeur')).not.toBeInTheDocument()
  })
})

describe('CAL96 — l’écran est ATTEIGNABLE', () => {
  it('le module déclare la route `/calepinage/:id/course-soleil` avec ses rôles', async () => {
    const { default: config } = await import('../module.config.jsx')
    const route = config.routes.find((r) => r.path === '/calepinage/:id/course-soleil')
    expect(route, 'route course-soleil absente du module').toBeTruthy()
    expect(Array.isArray(route.roles) && route.roles.length > 0).toBe(true)
  })
})

/* ── ACAL449 — la table d'ombrage servie teinte les cellules ─────────────── */

// Table servie : l'exemple COMMITTÉ d'ACAL389 (fragment roof_layout), jamais un mock à la main.
const { exempleContrat } = await import('../../../test/fixtures/contractSamples')
const TABLE_OMBRAGE = exempleContrat('calepinage', 'calepinage_table_ombrage').zones[0].geometry.shadeTable

describe('ACAL449 — la couche d’ombrage de la course du soleil', () => {
  it('la table d’ombrage servie teinte les cellules ; sans table, la ligne d’absence', async () => {
    layout.mockResolvedValue(reponseLayoutSite([{ ...ZONE, geometry: { shadeTable: TABLE_OMBRAGE } }]))
    rendre()
    await screen.findByTestId('cal-course-soleil')
    const cellules = screen.getAllByTestId('acal449-cellule')
    expect(cellules).toHaveLength(TABLE_OMBRAGE.azimutsDeg.length * TABLE_OMBRAGE.hauteursDeg.length)
    const teinte = (c) => Number(c.getAttribute('fill-opacity'))
    const libre = cellules.find((c) => c.getAttribute('data-facteur') === '1')
    const ombre = cellules.find((c) => c.getAttribute('data-facteur') === '0.8')
    expect(teinte(libre)).toBe(0)
    expect(teinte(ombre)).toBeGreaterThan(0)
    expect(screen.getByTestId('acal449-legende')).toHaveTextContent('0,8')
    expect(screen.queryByTestId('acal449-absente')).not.toBeInTheDocument()
    // la course, l'horizon et les obstructions restent dessinés dessus
    expect(screen.getAllByTestId('cal-sundiagram-obstruction')).toHaveLength(1)

    cleanup()
    layout.mockResolvedValue(reponseLayoutSite([ZONE]))
    rendre()
    await screen.findByTestId('cal-course-soleil')
    expect(screen.queryAllByTestId('acal449-cellule')).toHaveLength(0)
    expect(screen.getByTestId('acal449-absente'))
      .toHaveTextContent('table d’ombrage absente : rouvrez et enregistrez l’atelier')
  })
})

/* ── Lot 22 (restes-b 5) — aucun nom d'obstruction ne tombe sur une autre étiquette ni hors du cadre ── */

describe('Lot 22 restes-b 5 — les étiquettes du diagramme ne se chevauchent pas', () => {
  const OBSTRUCTIONS = [
    { label: 'Cheminée', azimuthDeg: 180, elevationDeg: 12 },
    { label: 'Cheminée Est', azimuthDeg: 183, elevationDeg: 13 }, // presque sur la précédente
    { label: 'Antenne parabolique', azimuthDeg: 181, elevationDeg: 11 },
    { label: 'Acrotère', azimuthDeg: 4, elevationDeg: 1 }, // sur la graduation 0° et la lettre N
    { label: 'Bâtiment voisin', azimuthDeg: 90, elevationDeg: 90 }, // en haut du cadre, sur la graduation 90°
    { label: 'Arbre', azimuthDeg: 360, elevationDeg: 40 }, // au bord droit
    { label: 'Mât de télécommunication', azimuthDeg: 270, elevationDeg: 0 }, // sur la lettre O
    { label: 'Pylône', azimuthDeg: 0, elevationDeg: 90 },
    { label: 'Pylône bis', azimuthDeg: 0, elevationDeg: 90 }, // exactement au même endroit
  ]
  const TAILLES = [['1440×900', 1408], ['390×844', 358]]

  const boitesPlacees = (places, obstructions) => places
    .map((p, i) => (p ? { nom: obstructions[i].label, boite: p.boite } : null))
    .filter(Boolean)

  it.each(TAILLES)('à %s : aucune paire d’étiquettes ne se chevauche et toutes restent dans le cadre', async (_t, rendue) => {
    const H = await import('../SunDiagram.helpers')
    const repere = H.repereRendu(rendue)
    const places = H.placerNomsObstructions(OBSTRUCTIONS, repere)
    const fixes = H.etiquettesFixes(repere).map((e) => ({ nom: e.texte, boite: e.boite }))
    const toutes = [...fixes, ...boitesPlacees(places, OBSTRUCTIONS)]
    for (let i = 0; i < toutes.length; i += 1) {
      for (let j = i + 1; j < toutes.length; j += 1) {
        expect(H.seChevauchent(toutes[i].boite, toutes[j].boite), `${toutes[i].nom} / ${toutes[j].nom}`).toBe(false)
      }
    }
    for (const { nom, boite } of boitesPlacees(places, OBSTRUCTIONS)) {
      expect(boite.x0, nom).toBeGreaterThanOrEqual(0)
      expect(boite.y0, nom).toBeGreaterThanOrEqual(0)
      expect(boite.x1, nom).toBeLessThanOrEqual(repere.largeur)
      expect(boite.y1, nom).toBeLessThanOrEqual(repere.hauteur)
    }
  })

  it('l’obstruction la plus haute garde son nom, une étiquette isolée ne bouge pas', async () => {
    const H = await import('../SunDiagram.helpers')
    const repere = H.repereRendu(1408)
    const places = H.placerNomsObstructions(OBSTRUCTIONS, repere)
    // la plus haute (90°) est servie la première : son nom est affiché
    expect(places[OBSTRUCTIONS.findIndex((o) => o.label === 'Pylône')]).not.toBeNull()
    // une obstruction seule : au-dessus du marqueur, centrée, exactement comme avant
    const seule = [{ label: 'Cheminée', azimuthDeg: 135, elevationDeg: 30 }]
    const [p] = H.placerNomsObstructions(seule, repere)
    expect(p).toMatchObject({ x: repere.xDe(135), y: repere.yDe(30) - 7, ancre: 'middle' })
  })

  it('une obstruction sans place libre garde son marqueur et son nom en infobulle, sans texte superposé', async () => {
    const H = await import('../SunDiagram.helpers')
    const repere = H.repereRendu(358)
    const entassees = Array.from({ length: 12 }, (_, i) => ({ label: `Obstacle numéro ${i + 1}`, azimuthDeg: 180, elevationDeg: 20 }))
    const places = H.placerNomsObstructions(entassees, repere)
    expect(places.filter((p) => p === null).length).toBeGreaterThan(0)
  })

  it('à l’écran (repère d’origine) : les textes réellement dessinés ne se chevauchent pas, chaque nom reste en infobulle', async () => {
    const H = await import('../SunDiagram.helpers')
    const { default: SunDiagram } = await import('../SunDiagram')
    const { container } = render(<SunDiagram latitudeDeg={33.5} obstructions={OBSTRUCTIONS} />)
    const groupes = container.querySelectorAll('[data-testid="cal-sundiagram-obstruction"]')
    expect(groupes).toHaveLength(OBSTRUCTIONS.length)
    groupes.forEach((g, i) => expect(g.querySelector('title')?.textContent).toBe(OBSTRUCTIONS[i].label))
    const boites = [...container.querySelectorAll('svg > text, svg > g > text')].map((t) => (
      H.boiteDeTexte(Number(t.getAttribute('x')), Number(t.getAttribute('y')), t.textContent, t.getAttribute('text-anchor') || 'start')
    ))
    expect(boites.length).toBeGreaterThan(9) // 5 lettres + 4 graduations + au moins un nom
    for (let i = 0; i < boites.length; i += 1) {
      for (let j = i + 1; j < boites.length; j += 1) expect(H.seChevauchent(boites[i], boites[j])).toBe(false)
    }
  })
})
