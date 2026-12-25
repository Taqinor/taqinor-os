/* ACAL1422 — le cadrage à l'entrée d'étape se rejoue quand le tiroir (tablette, téléphone) se déplie ou se replie :
   la zone libre change (hauteurCouverteParTiroir lit le haut du tiroir), et la bulle de cause du glisse (ACAL551)
   lit les marges du DERNIER cadrage. Sans cela, l'une et l'autre gardaient l'ancienne zone. */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, renderHook, render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { exempleContrat } from '../../../../test/fixtures/contractSamples'

vi.mock('./cadrageZoneLibre', async (original) => ({ ...(await original()), cadrerDansZoneLibre: vi.fn() })) // le reste du module (seuils de la scène courte, Lot 48) reste vrai
vi.mock('../../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      resultat: vi.fn(), parcours: vi.fn(), get: vi.fn(), explications: vi.fn(), pertes: vi.fn(),
    },
    moteur: { resultat: vi.fn() },
    parametres: { get: vi.fn() },
  },
}))
vi.mock('../../../../hooks/useHasPermission', () => ({ useHasPermission: () => true }))

import { cadrerDansZoneLibre } from './cadrageZoneLibre'
import { usePlanALEntreeDEtape } from './usePlanALEntreeDEtape'
import calepinageApi from '../../../../api/calepinageApi'
import CoqueAtelier from './CoqueAtelier'
import { coqueSurRoute } from '../../__tests__/montageCoque'

const builder = { appliquerVue: vi.fn() }
const builderRef = { current: builder } // stable, comme le useRef de la coque
const rendre = (props) => renderHook((p) => usePlanALEntreeDEtape({
  builderRef, actif: true, cleEtape: 'toit', tiroir: true, deplie: false, builderApiCoque: builder, ...p,
}), { initialProps: props })
const laisserPasser = async (ms = 20) => {
  await vi.advanceTimersByTimeAsync(ms)
  await vi.advanceTimersByTimeAsync(20) // requestAnimationFrame (simulé à 16 ms)
}

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks() })
afterEach(() => { vi.useRealTimers() })

describe('usePlanALEntreeDEtape — la zone libre change avec le tiroir', () => {
  it('déplier le tiroir rejoue le cadrage (zone libre remesurée)', async () => {
    const { rerender } = rendre({})
    await laisserPasser()
    const avant = cadrerDansZoneLibre.mock.calls.length
    expect(avant).toBeGreaterThan(0)
    rerender({ deplie: true })
    await laisserPasser()
    expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(avant)
    const apresDeplie = cadrerDansZoneLibre.mock.calls.length
    rerender({ deplie: false }) // replier : la zone libre redevient l'autre
    await laisserPasser()
    expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(apresDeplie)
  })

  it('hors tiroir (bureau), « déplié » ne change rien : pas de cadrage en plus', async () => {
    const { rerender } = rendre({ tiroir: false })
    await laisserPasser()
    const avant = cadrerDansZoneLibre.mock.calls.length
    rerender({ tiroir: false, deplie: true })
    await laisserPasser()
    expect(cadrerDansZoneLibre.mock.calls.length).toBe(avant)
  })

  it('ACAL2093 — hors tiroir (tablette), replier puis rouvrir le panneau flottant rejoue le cadrage à chaque bascule', async () => {
    const { rerender } = rendre({ tiroir: false })
    await laisserPasser()
    const avant = cadrerDansZoneLibre.mock.calls.length
    rerender({ tiroir: false, replie: true })
    await laisserPasser()
    const apresRepli = cadrerDansZoneLibre.mock.calls.length
    expect(apresRepli).toBeGreaterThan(avant)
    rerender({ tiroir: false, replie: false })
    await laisserPasser()
    expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(apresRepli)
  })

  it('P101-04 — la tablette tournée (paysage → portrait) rejoue le cadrage dans la nouvelle zone libre', async () => {
    let tourner = null
    const mq = { matches: false, addEventListener: (_t, f) => { tourner = f }, removeEventListener() {} }
    window.matchMedia = () => mq
    try {
      rendre({ tiroir: false })
      await laisserPasser(9000) // la fenêtre d'entrée est passée
      const avant = cadrerDansZoneLibre.mock.calls.length
      mq.matches = true
      await act(async () => tourner())
      await laisserPasser()
      expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(avant)
    } finally { delete window.matchMedia }
  })

  it('une carte touchée par l’utilisateur n’est pas recadrée sous ses doigts', async () => {
    const carte = document.createElement('div')
    carte.id = 'rp9-map'
    document.body.appendChild(carte)
    try {
      const { rerender } = rendre({})
      carte.dispatchEvent(new Event('pointerdown'))
      await laisserPasser()
      expect(cadrerDansZoneLibre).not.toHaveBeenCalled()
      rerender({ deplie: true }) // un nouveau cycle : la carte est de nouveau libre, le tiroir vient de bouger
      await laisserPasser()
      expect(cadrerDansZoneLibre).toHaveBeenCalled()
    } finally { carte.remove() }
  })

  // ACAL1824 (garde K-COUCHE-FIXE, 1 440 × 900) — la puce de Panneaux se pose vers 600 ms, après le cadrage de 0 ms : sans
  // rejeu, le toit cadré restait dessous jusqu'à 1,5 s. Une pièce posée pendant la fenêtre d'entrée rejoue le cadrage ; après, non.
  it('ACAL1824 — une pièce posée sur la carte pendant l’entrée rejoue le cadrage, plus après la fenêtre', async () => {
    const surCarte = document.createElement('div')
    surCarte.className = 'cal-coque-sur-carte'
    document.body.appendChild(surCarte)
    try {
      rendre({})
      await laisserPasser()
      const avant = cadrerDansZoneLibre.mock.calls.length
      surCarte.appendChild(document.createElement('div')) // la puce paraît
      await laisserPasser()
      expect(cadrerDansZoneLibre.mock.calls.length).toBe(avant + 1)
      await vi.advanceTimersByTimeAsync(9000)
      const finFenetre = cadrerDansZoneLibre.mock.calls.length
      surCarte.appendChild(document.createElement('div'))
      await laisserPasser()
      expect(cadrerDansZoneLibre.mock.calls.length).toBe(finFenetre)
    } finally { surCarte.remove() }
  })
})

/* Lot 48 — la scène devient courte (un bandeau paraît) ou redevient normale : les pièces se replient ou se déplient, la zone
   libre change, le toit est recadré — y compris longtemps après la fenêtre d'entrée (un brouillon se trouve à tout moment). */
describe('usePlanALEntreeDEtape — la bascule de la scène courte rejoue le cadrage (Lot 48)', () => {
  it('data-scene-courte change sur la coque : le cadrage est rejoué, aussi après la fenêtre d’entrée ; plus une fois démonté', async () => {
    const coque = document.createElement('div')
    coque.className = 'cal-coque'
    coque.setAttribute('data-scene-courte', '0')
    document.body.appendChild(coque)
    try {
      const { unmount } = rendre({})
      await laisserPasser()
      await vi.advanceTimersByTimeAsync(9000)
      const avant = cadrerDansZoneLibre.mock.calls.length
      coque.setAttribute('data-scene-courte', '1')
      await laisserPasser()
      expect(cadrerDansZoneLibre.mock.calls.length).toBe(avant + 1)
      unmount()
      coque.setAttribute('data-scene-courte', '0')
      await laisserPasser()
      expect(cadrerDansZoneLibre.mock.calls.length).toBe(avant + 1)
    } finally { coque.remove() }
  })
})

/* Lot 49 — la zone libre publiée par le placement au téléphone (`data-pl-libre`) change : le toit est recadré dedans. */
describe('usePlanALEntreeDEtape — la zone libre du placement change, le cadrage est rejoué (Lot 49)', () => {
  it('data-pl-libre change sur la coque : un recadrage par changement, plus aucun une fois démonté', async () => {
    const coque = document.createElement('div')
    coque.className = 'cal-coque'
    coque.setAttribute('data-pl-libre', '122,318')
    document.body.appendChild(coque)
    try {
      const { unmount } = rendre({})
      await laisserPasser()
      await vi.advanceTimersByTimeAsync(9000)
      const avant = cadrerDansZoneLibre.mock.calls.length
      coque.setAttribute('data-pl-libre', '8,68')
      await laisserPasser()
      expect(cadrerDansZoneLibre.mock.calls.length).toBe(avant + 1)
      unmount()
      coque.setAttribute('data-pl-libre', '122,318')
      await laisserPasser()
      expect(cadrerDansZoneLibre.mock.calls.length).toBe(avant + 1)
    } finally { coque.remove() }
  })
})

/* ACAL2088 / ACAL1422 — la COQUE branche le crochet sur l'état réel du tiroir : au téléphone, déplier la poignée
   rejoue le cadrage (sans `deplie` passé au crochet, la zone libre garderait l'ancienne mesure). */
describe('CoqueAtelier — la poignée du tiroir rejoue le cadrage (ACAL2088)', () => {
  beforeEach(() => {
    vi.useRealTimers()
    window.matchMedia = (q) => ({ matches: q === '(max-width: 639px)', media: q, addEventListener() {}, removeEventListener() {} })
    calepinageApi.calepinages.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    calepinageApi.calepinages.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
  })
  afterEach(() => { delete window.matchMedia })

  it('déplier la poignée du tiroir rappelle cadrerDansZoneLibre', async () => {
    render(
      <MemoryRouter initialEntries={['/calepinage/1']}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" ecranProps={{ builderApi: builder }} retour={{ to: '/calepinage', libelle: 'Calepinages' }}
            enregistrement={{ libelle: 'Enregistrer le calepinage', enregistreLe: null }} />
        )} /></Routes>
      </MemoryRouter>,
    )
    const panneau = () => document.querySelector('.cal-panneau-etape[data-tiroir="1"]')
    await waitFor(() => expect(panneau()).not.toBeNull())
    expect(panneau().getAttribute('data-deplie')).toBe('0')
    await new Promise((r) => setTimeout(r, 150)) // le cadrage d'entrée d'étape se pose et se calme
    const avant = cadrerDansZoneLibre.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Agrandir ou réduire le panneau du bas' }))
    await waitFor(() => expect(panneau().getAttribute('data-deplie')).toBe('1'))
    await waitFor(() => expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(avant))
  })
})

/* ACAL2093 — hors téléphone, le panneau flottant porte la poignée de son bord gauche (affichée à la seule taille tablette
   par la feuille 56) : un toucher le replie, un second le rouvre, `aria-expanded` suit, et la coque rejoue le cadrage. */
describe('CoqueAtelier — la poignée du bord gauche replie le panneau flottant (ACAL2093)', () => {
  beforeEach(() => {
    vi.useRealTimers()
    window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })
    calepinageApi.calepinages.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    calepinageApi.calepinages.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
  })
  afterEach(() => { delete window.matchMedia })

  it('replier puis rouvrir : état porté par le panneau, libellé et aria-expanded à jour, cadrage rejoué deux fois', async () => {
    render(
      <MemoryRouter initialEntries={['/calepinage/1']}>
        <Routes><Route path="/calepinage/:id" element={(
          <CoqueAtelier calepinageId={1} titre="Pose" ecranProps={{ builderApi: builder }} retour={{ to: '/calepinage', libelle: 'Calepinages' }}
            enregistrement={{ libelle: 'Enregistrer le calepinage', enregistreLe: null }} />
        )} /></Routes>
      </MemoryRouter>,
    )
    const panneau = () => document.querySelector('.cal-panneau-etape')
    const poignee = await screen.findByRole('button', { name: 'Replier le panneau de l\'étape' })
    expect(poignee).toHaveAttribute('aria-expanded', 'true')
    expect(poignee.parentElement).toBe(panneau())
    expect(panneau()).not.toHaveAttribute('data-tiroir')
    expect(panneau()).not.toHaveAttribute('data-replie')
    await new Promise((r) => setTimeout(r, 150)) // le cadrage d'entrée d'étape se pose et se calme
    const avant = cadrerDansZoneLibre.mock.calls.length
    fireEvent.click(poignee)
    await waitFor(() => expect(panneau()).toHaveAttribute('data-replie', '1'))
    expect(screen.getByRole('button', { name: 'Rouvrir le panneau de l\'étape' })).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(avant))
    await new Promise((r) => setTimeout(r, 150))
    const apresRepli = cadrerDansZoneLibre.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Rouvrir le panneau de l\'étape' }))
    await waitFor(() => expect(panneau()).not.toHaveAttribute('data-replie'))
    expect(screen.getByRole('button', { name: 'Replier le panneau de l\'étape' })).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => expect(cadrerDansZoneLibre.mock.calls.length).toBeGreaterThan(apresRepli))
  })
})

/* ACAL2077 (R87 D9) — Guidé, étape Résultats : la VRAIE coque montée sur un résultat complet (contract_samples), sous les VRAIES
   feuilles 50-coque-atelier.css et 54-etape-resultats.css. jsdom ne mesure aucune hauteur et ignore les requêtes de conteneur :
   le bloc `@container (min-width: 861px)` est posé à plat, et la hauteur réellement occupée à 1440 × 900 reste à voir à l'écran.
   Ce qui se prouve ici : le graphique ET l'axe des douze mois sont montés DANS la colonne du milieu, que la feuille borne
   (300 à 448 px, cartes qui défilent seules) ; le détail des pertes, monté après elle, est replié. */
describe('ACAL2077 — Guidé, étape Résultats : graphique et axe des mois dans la colonne bornée, détail replié', () => {
  const styles = []
  // Amorçage du gros chunk paresseux de l'écran d'étape (même motif que ToitureDesign.cibleServie.test.jsx) : sa première
  // transformation ne compte plus dans l'attente de `cal-resultats-tuiles` ni dans le délai du test.
  beforeAll(() => import('../panneauxAtelier'), 240_000)
  beforeEach(() => {
    vi.useRealTimers()
    calepinageApi.calepinages.parcours.mockResolvedValue({ data: { etapes: [], manque: [] } })
    calepinageApi.calepinages.get.mockResolvedValue({ data: {} })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: exempleContrat('calepinage', 'calepinage_resultat', 'exemple') })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: [] } })
    calepinageApi.calepinages.pertes.mockResolvedValue({ data: { postes: [], catalogue: [] } })
    calepinageApi.parametres.get.mockResolvedValue({ data: {} })
    for (const nom of ['50-coque-atelier.css', '54-etape-resultats.css']) {
      const style = document.createElement('style')
      style.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/calepinage/${nom}`, 'utf8')
        .replace(/@container \(min-width: 861px\) \{([\s\S]*?)\n\}/, '$1')
      document.head.appendChild(style)
      styles.push(style)
    }
  })
  afterEach(() => { styles.splice(0).forEach((s) => s.remove()) })

  it('ACAL1832 — le milieu (de 260 à 448 px selon la fenêtre) porte le graphique et ses 12 mois ; ses cartes défilent seules ; le détail suit, replié', async () => {
    render(coqueSurRoute(CoqueAtelier, 'production'))
    await screen.findByTestId('cal-resultats-tuiles', {}, { timeout: 15_000 }) // l'écran d'étape arrive par import() paresseux
    const coque = screen.getByTestId('cal-coque')
    expect(coque).toHaveAttribute('data-expert', '0')
    expect(coque).toHaveAttribute('data-etape', 'resultats')
    const milieu = screen.getByTestId('cal-resultats-mois').closest('.cal-res-milieu')
    expect(milieu).not.toBeNull()
    // Lot 69 : 448 px (la maquette) quand la fenêtre le permet, jamais coupé quand elle est plus basse : la hauteur suit la
    // fenêtre (`clamp` dans la feuille ; jsdom ne le calcule pas, on prouve ses deux bornes) entre un plancher qui garde l'axe des mois (260 px : titre 38 + graphe 150 + noms des mois 20 + marges 52 ; un plancher de 340 repousserait le milieu sous le pied à 1440 × 900, où il reste 312 px) et le plafond de la maquette (448 px).
    const hauteur = getComputedStyle(milieu)
    expect(hauteur.minHeight).toBe('260px')
    expect(hauteur.maxHeight).toBe('448px')
    expect(milieu.querySelector('.cal-res-graphe')).not.toBeNull()
    expect(getComputedStyle(milieu.querySelector('.cal-res-graphe')).minHeight).toBe('150px')
    expect(milieu.querySelectorAll('.cal-res-mois-noms > span')).toHaveLength(12)
    const cartes = [...milieu.children]
    expect(cartes.map((c) => c.getAttribute('data-testid'))).toEqual(['cal-resultats-mois', 'cal-resultats-pertes'])
    for (const carte of cartes) {
      expect(getComputedStyle(carte).overflowY).toBe('auto')
      expect(getComputedStyle(carte).minHeight).toBe('0px')
    }
    const detail = screen.getByText('Détail des pertes et réglages').closest('details')
    expect(detail.open).toBe(false)
    expect(milieu.compareDocumentPosition(detail) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  }, 30_000)
})

// Lot 67 — Expert au téléphone, constructeur en flux : avec un bandeau, la carte commençait sous le tiroir à l'entrée de
// l'étape, et le toit cadré sur elle restait caché sous le tiroir et la barre des étapes.
describe('usePlanALEntreeDEtape — Expert au téléphone : la carte cachée sous le tiroir est amenée en vue', () => {
  const boite = (el, [haut, bas]) => { el.getBoundingClientRect = () => ({ top: haut, bottom: bas, left: 0, right: 390, width: 390, height: bas - haut }) }
  function monterCoque(carteHaut) {
    document.body.innerHTML = `<div class="cal-coque" data-expert="1"><header data-testid="cal-barre-projet"></header>
      <div class="centre" style="overflow-y: auto"><div id="rp9-map"></div></div>
      <aside id="rp9-studio-inspecteur" data-tiroir="1"></aside></div>`
    const centre = document.querySelector('.centre')
    let defilement = 0
    Object.defineProperty(centre, 'scrollTop', { get: () => defilement, set: (v) => { defilement = v } })
    Object.defineProperty(centre, 'scrollHeight', { value: 5000 })
    Object.defineProperty(centre, 'clientHeight', { value: 618 })
    boite(document.querySelector('[data-testid="cal-barre-projet"]'), [0, 226])
    boite(document.getElementById('rp9-studio-inspecteur'), [684, 780])
    boite(document.getElementById('rp9-map'), [carteHaut, carteHaut + 300])
    return () => defilement
  }
  afterEach(() => { document.body.innerHTML = '' })

  it('carte sous le tiroir (haut à 704 px) : le contenu défile de 478 px, une seule fois, puis le toit se cadre', async () => {
    const defilement = monterCoque(704)
    rendre({})
    await laisserPasser(9000)
    expect(defilement()).toBe(704 - 226)
    expect(cadrerDansZoneLibre).toHaveBeenCalled()
  })
  // Lot 69 (saut) — dossier sans toit : rien à voir sur la carte à l'ouverture, et l'étape Toit commence par l'adresse,
  // AU-DESSUS de la carte : défiler l'emportait hors de l'écran.
  describe('selon ce que l’outil a à montrer', () => {
    const PAN = { id: 'area-1', vertices: [[0, 0], [1, 0], [1, 1]] }
    afterEach(() => { delete builder.serializeLayout })

    it('aucun toit ni surface de pose : rien ne défile, le cadrage reste posé', async () => {
      builder.serializeLayout = () => ({ zones: [], poseSurfaces: [] })
      const defilement = monterCoque(704)
      rendre({})
      await laisserPasser(9000)
      expect(defilement()).toBe(0)
      expect(cadrerDansZoneLibre).toHaveBeenCalled()
    })
    it.each([['un pan tracé', { zones: [PAN] }], ['un champ au sol', { zones: [], poseSurfaces: [{ id: 'sol-1' }] }]])(
      '%s : la carte est amenée en vue', async (_nom, doc) => {
        builder.serializeLayout = () => doc
        const defilement = monterCoque(704)
        rendre({})
        await laisserPasser(9000)
        expect(defilement()).toBe(704 - 226)
      })
    it('le toit hydraté après le premier essai est amené en vue à un essai suivant', async () => {
      let doc = { zones: [] }
      builder.serializeLayout = () => doc
      const defilement = monterCoque(704)
      rendre({})
      await laisserPasser()
      expect(defilement()).toBe(0)
      doc = { zones: [PAN] }
      await laisserPasser(9000)
      expect(defilement()).toBe(704 - 226)
    })
    it('carte déjà visible : le document de l’outil n’est pas sérialisé (ACAL1347)', async () => {
      builder.serializeLayout = vi.fn(() => ({ zones: [PAN] }))
      monterCoque(566)
      rendre({})
      await laisserPasser(9000)
      expect(builder.serializeLayout).not.toHaveBeenCalled()
    })
    it('avant l’hydratation rien n’est sérialisé (ACAL311) ; hydraté, la carte est amenée en vue à un essai suivant', async () => {
      builder.serializeLayout = vi.fn(() => ({ zones: [PAN] }))
      const defilement = monterCoque(704)
      const { rerender } = rendre({ hydratee: false })
      await laisserPasser()
      expect(builder.serializeLayout).not.toHaveBeenCalled()
      expect(defilement()).toBe(0)
      rerender({ hydratee: true })
      await laisserPasser(9000)
      expect(defilement()).toBe(704 - 226)
    })
    it('un contour fermé dans l’outil suffit (même lecture que l’étape Toit)', async () => {
      builder.serializeLayout = () => ({ zones: [] })
      const defilement = monterCoque(704)
      document.querySelector('.centre').insertAdjacentHTML('beforeend', '<button id="rp9-add-area"></button>')
      rendre({})
      await laisserPasser(9000)
      expect(defilement()).toBe(704 - 226)
    })
  })

  it('carte déjà visible sur 118 px (haut à 566 px) : rien ne défile', async () => {
    const defilement = monterCoque(566)
    rendre({})
    await laisserPasser(9000)
    expect(defilement()).toBe(0)
  })

  // Lot 69 (saut) — le défilement arrivait 4 à 13 s après le chargement, sans geste : la page « défilait seule ».
  it.each([['pointerdown'], ['touchstart'], ['wheel'], ['keydown']])(
    'un geste n’importe où sur la page (%s) avant le défilement tardif l’annule ; le cadrage, lui, reste posé', async (geste) => {
      const defilement = monterCoque(704)
      rendre({})
      document.querySelector('header').dispatchEvent(new Event(geste, { bubbles: true }))
      await laisserPasser(9000)
      expect(defilement()).toBe(0)
      expect(cadrerDansZoneLibre).toHaveBeenCalled()
    })
  it('le geste reste retenu quand le tiroir bouge (même étape)', async () => {
    const defilement = monterCoque(704)
    const { rerender } = rendre({})
    fireEvent.pointerDown(document.querySelector('aside'))
    rerender({ deplie: true })
    await laisserPasser(9000)
    expect(defilement()).toBe(0)
  })
  it('choisir une AUTRE étape au rail est une nouvelle entrée : la carte est de nouveau amenée en vue', async () => {
    const defilement = monterCoque(704)
    const bouton = document.createElement('button')
    bouton.setAttribute('data-testid', 'cal-etape-panneaux')
    document.querySelector('header').appendChild(bouton)
    const { rerender } = rendre({})
    fireEvent.wheel(document.querySelector('header')) // un geste d'abord : l'étape choisie ensuite repart à neuf
    fireEvent.pointerDown(bouton)
    fireEvent.click(bouton)
    rerender({ cleEtape: 'panneaux' })
    await laisserPasser(9000)
    expect(defilement()).toBe(704 - 226)
  })
})

/* Lot 69, ACAL1807 et N4 — au téléphone, le toit d'abord. jsdom n'évalue pas les requêtes de largeur : on lit la feuille,
   on exige que TOUT y soit sous 600 px, puis on joue ses règles avec les vraies feuilles de la coque ; l'écran mesure. */
describe('Lot 69 — téléphone : carte de chiffres et bandeau de brouillon rendent la carte du toit', () => {
  afterEach(() => { document.head.querySelectorAll('style').forEach((s) => s.remove()); document.body.innerHTML = '' })
  const poser = (texte) => {
    const s = document.createElement('style')
    s.textContent = texte
    document.head.appendChild(s)
    return s
  }
  const jouer = () => {
    const lire = (f) => readFileSync(`${globalThis.process.cwd()}/src/${f}`, 'utf8')
    poser(lire('styles/calepinage/50-coque-atelier.css'))
    poser(lire('styles/calepinage/56-coque-responsive.css'))
    const feuille = poser(lire('styles/calepinage/59-coque-telephone.css'))
    const regles = Array.from(feuille.sheet.cssRules)
    expect(regles.map((r) => r.media?.mediaText)).toEqual(['(max-width: 600px)'])
    feuille.textContent = Array.from(regles[0].cssRules).map((r) => r.cssText).join('\n')
  }
  const vu = (s) => getComputedStyle(document.querySelector(s)).display
  const puce = (dedans) => `<div class="cal-coque" data-etape="panneaux" data-expert="0" data-pl="1">
    <aside><span class="cal-tiroir-resume">12 panneaux · 8,58 kWc</span></aside><div class="cal-coque-sur-carte">
    <div class="cal-pan-puce"><div class="cal-indicateur cal-pan-puce-garde" id="chiffre">12</div>${dedans}</div></div></div>`

  it('étape Panneaux : la carte qui ne ferait que répéter la poignée du tiroir n’est pas peinte', () => {
    jouer()
    document.body.innerHTML = puce('')
    expect(vu('.cal-pan-puce')).toBe('none')
  })

  it('une phrase reste lue sur la carte ; seuls les chiffres répétés la quittent', () => {
    jouer()
    document.body.innerHTML = puce('<p class="cal-pan-puce-phrase">Hors ligne.</p>')
    expect(vu('.cal-pan-puce')).not.toBe('none')
    expect(vu('.cal-pan-puce-phrase')).not.toBe('none')
    expect(vu('#chiffre')).toBe('none')
  })

  it('bandeau du brouillon : les deux actions et « Voir le détail » sur une seule rangée', () => {
    jouer()
    document.body.innerHTML = `<div class="cal-coque" data-pl="1"><div class="cal-coque-alertes" data-deplie="0">
      <div class="cal-coque-alertes-contenu"><div class="cal-brouillon-bandeau"><p class="cal-brouillon-titre">Brouillon</p>
      <button data-testid="cal-brouillon-detail-toggle" aria-expanded="false">Voir le détail</button>
      <div class="cal-brouillon-actions"><button class="cal-brouillon-bouton" id="a">Reprendre</button>
      <button class="cal-brouillon-bouton" id="b">Effacer</button></div></div></div></div></div>`
    const rangee = (s) => getComputedStyle(document.querySelector(s))
    for (const s of ['#a', '#b']) expect(rangee(s).gridRow || rangee(s).gridRowStart).toMatch(/^2/)
  })

  it('360 à 479 px, brouillon et autre alerte : « En savoir plus » ne remonte pas sur « Voir le détail »', () => {
    const lire = (f) => readFileSync(`${globalThis.process.cwd()}/src/${f}`, 'utf8')
    const aplatir = (f, media) => {
      const feuille = poser(lire(f))
      feuille.textContent = Array.from(feuille.sheet.cssRules).filter((r) => r.media?.mediaText === media)
        .flatMap((r) => Array.from(r.cssRules).map((x) => x.cssText)).join('\n')
    }
    // La feuille du téléphone est posée la PREMIÈRE : elle doit l'emporter par sa priorité, pas par l'ordre d'import.
    aplatir('styles/calepinage/59-coque-telephone.css', '(max-width: 600px)')
    aplatir('styles/calepinage/56-coque-responsive.css', '(min-width: 360px) and (max-width: 479px)')
    document.body.innerHTML = `<div class="cal-coque" data-pl="1"><div class="cal-coque-alertes" data-deplie="0">
      <div class="cal-coque-alertes-contenu"><div class="cal-brouillon-bandeau"><p class="cal-brouillon-titre">Brouillon</p>
      <button data-testid="cal-brouillon-detail-toggle" aria-expanded="false">Voir le détail</button></div>
      <p>Autre alerte</p></div><button class="cal-coque-alertes-plus">En savoir plus</button></div></div>`
    expect(getComputedStyle(document.querySelector('.cal-coque-alertes-plus')).marginTop).toBe('0px')
  })
})
