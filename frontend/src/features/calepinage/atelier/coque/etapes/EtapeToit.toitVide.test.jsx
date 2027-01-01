/* Nouveau fichier car : EtapeToit.test.jsx dépasse 2 000 lignes (mur) ; ces tests du lot 69 (toit-vide-2) portent
   sur deux fonctions PURES et un crochet de EtapeToit.helpers.js, plus le cas « aucun toit tracé » de l'étape (déplacé de EtapeToit.test.jsx, mur des 2 000 lignes) : la garde « aucun toit »
   de la coque lit le document servi (documentServiVide) puis l'outil (useDocumentADeQuoiPoser). */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, renderHook, screen, cleanup, within, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import * as H from './EtapeToit.helpers'
import calepinageApi from '../../../../../api/calepinageApi'
import ToitTerrasse from './panneaux/ToitTerrasse'

const layout = vi.fn()
vi.mock('../../../../../api/calepinageApi', () => ({
  default: {
    calepinages: {
      layout: (...a) => layout(...a),
      designContext: vi.fn(async () => ({ data: { calepinage: { lead: 42 } } })),
      cibleFactures: vi.fn(async () => ({ data: { cible_factures: { panneaux: 11, kwc: 6.93, module_wc: 630 } } })),
      enregistrerSectionLayout: vi.fn(),
      releveVisite: vi.fn(async () => ({ data: null })),
      modulesDisponibles: vi.fn(), entreeElectrique: vi.fn(), resultat: vi.fn(), explications: vi.fn(), couverture: vi.fn(),
    },
    parametres: { suggestionPenteDisponible: vi.fn(async () => ({ data: { disponible: false } })) },
  },
}))
const { default: EtapeToit } = await import('./EtapeToit')
const { default: EtapePanneaux } = await import('./EtapePanneaux')
const { ContexteCoque } = await import('../contexteCoque')
const { REQUETE_TABLETTE } = await import('../useTablette')
const { oublierLecturesServies } = await import('./panneaux/lectures')

function SondeUrl() {
  return <span data-testid="sonde-url" hidden>{useLocation().search}</span>
}

/** Monte l'étape Toit dans une coque minimale : le bouton « Ajouter un pan » du constructeur (désactivé = aucun contour fermé). */
function rendre(props, avant) {
  const hote = document.createElement('div')
  hote.className = 'rp9-host cal-coque'
  hote.dataset.etape = 'toit'
  hote.innerHTML = '<button id="rp9-add-area">Ajouter un pan</button>'
  avant?.(hote)
  const surCarte = document.createElement('div')
  const panneau = document.createElement('div')
  const pied = document.createElement('div')
  hote.append(surCarte, panneau, pied)
  document.body.appendChild(hote)
  const coque = { noeuds: { surCarte, panneau: null, pied }, prendrePied: () => () => {} }
  return render(
    <MemoryRouter initialEntries={['/']}>
      <ContexteCoque.Provider value={coque}>
        <EtapeToit calepinageId={7} builderApi={{ panActifId: () => 'area-1', appliquerVue: vi.fn() }} documentVivant={null} {...props} />
        <SondeUrl />
      </ContexteCoque.Provider>
    </MemoryRouter>,
    { container: panneau },
  )
}
const PAN = { id: 'area-1', vertices: [[0, 0], [10, 0], [10, 6]] }
beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); document.body.innerHTML = ''; oublierLecturesServies() })

describe('Lot 69 (toit-vide) — de quoi poser : un pan d’au moins 3 sommets ou une surface de pose', () => {
  it('documentADeQuoiPoser : pans (zones ou areas), surfaces de pose seules, et les documents vides', () => {
    expect(H.documentADeQuoiPoser({ zones: [PAN] })).toBe(true)
    expect(H.documentADeQuoiPoser({ areas: [PAN] })).toBe(true)
    expect(H.documentADeQuoiPoser({ zones: [], poseSurfaces: [{ id: 'sol-1' }] })).toBe(true)
    expect(H.documentADeQuoiPoser({ zones: [{ id: 'area-1', vertices: [[0, 0], [1, 1]] }] })).toBe(false)
    expect(H.documentADeQuoiPoser({ zones: [{ id: 'area-1', vertices: [] }], poseSurfaces: [] })).toBe(false)
    for (const vide of [null, undefined, {}, [], 'x', { result: { panels: 12 } }]) expect(H.documentADeQuoiPoser(vide)).toBe(false)
  })

  it('documentServiVide : dans le doute (pan de forme inconnue, contour partiel) le document servi n’est PAS vide', () => {
    for (const vide of [null, undefined, {}, { zones: [] }, { zones: [{ id: 'area-1', vertices: [] }], poseSurfaces: [] }]) {
      expect(H.documentServiVide(vide)).toBe(true)
    }
    expect(H.documentServiVide({ zones: [PAN] })).toBe(false)
    expect(H.documentServiVide({ zones: [], poseSurfaces: [{ id: 'sol-1' }] })).toBe(false)
    expect(H.documentServiVide({ version: 2, zones: [{ id: 'z1' }] })).toBe(false)
    expect(H.documentServiVide({ schema_version: 2, result: { panels: 12, kwc: 8.64 } })).toBe(false)
    expect(H.documentServiVide({ schema_version: 2, result: { panels: 0 } })).toBe(true)
    expect(H.documentServiVide({ zones: [{ id: 'area-1', vertices: [[0, 0], [1, 1]] }] })).toBe(false)
  })

  it('useDocumentADeQuoiPoser : inconnu sans outil ou sans serializeLayout, lu tout de suite à la réception de l’outil', () => {
    const vide = { serializeLayout: () => ({ zones: [{ vertices: [] }] }) }
    const plein = { serializeLayout: () => ({ zones: [PAN] }) }
    const { result, rerender } = renderHook(({ api }) => H.useDocumentADeQuoiPoser(api), { initialProps: { api: null } })
    expect(result.current).toBeNull()
    rerender({ api: {} })
    expect(result.current).toBeNull()
    rerender({ api: vide })
    expect(result.current).toBe(false)
    rerender({ api: plein })
    expect(result.current).toBe(true)
    rerender({ api: null })
    expect(result.current).toBeNull()
  })
})

describe('P99-02 — useCalepinageAuSol : le titre du panneau suit la surface sans relire l’outil pour rien', () => {
  afterEach(() => vi.useRealTimers())
  it('le servi avant l’hydratation, l’outil ensuite, puis plus rien sans geste ni pendant un glissé', () => {
    vi.useFakeTimers()
    const SOL = { zones: [], poseSurfaces: [{ id: 'sol-1', kind: 'sol' }] }
    const serializeLayout = vi.fn(() => ({ zones: [PAN] }))
    const api = { serializeLayout }
    const { result, rerender } = renderHook(({ actif }) => H.useCalepinageAuSol(api, actif, SOL), { initialProps: { actif: false } })
    act(() => { vi.advanceTimersByTime(6000) })
    expect(result.current).toBe(true)
    expect(serializeLayout).not.toHaveBeenCalled()
    rerender({ actif: true })
    act(() => { vi.advanceTimersByTime(6000) })
    expect(result.current).toBe(false)
    expect(serializeLayout).toHaveBeenCalledTimes(1)
    serializeLayout.mockReturnValue(SOL)
    fireEvent.pointerDown(document.body)
    fireEvent.pointerMove(document.body, { buttons: 1 })
    act(() => { vi.advanceTimersByTime(6000) })
    expect(serializeLayout).toHaveBeenCalledTimes(1)
    fireEvent.pointerUp(document.body)
    act(() => { vi.advanceTimersByTime(1500) })
    expect(result.current).toBe(true)
  })
})

describe('Lot 69 (toit-vide) — aucun toit tracé : rien à confirmer', () => {
  it('un pan par défaut du document servi, sans contour fermé dans l’outil : pas de « Toit plat à confirmer », la phrase de départ', async () => {
    const PLAT = { id: 'area-1', label: 'Pan 1', roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180 }
    layout.mockResolvedValue({ data: { roof_layout: { zones: [PLAT] }, empreinte_document: 'jeton-1' } })
    rendre({}, (hote) => { hote.querySelector('#rp9-add-area').disabled = true })
    const carte = screen.getByTestId('cal-toit-pente-carte')
    await waitFor(() => expect(layout).toHaveBeenCalled())
    expect(within(carte).getByText(/Tracez d’abord le contour du toit/)).toBeInTheDocument()
    expect(within(carte).queryByText('Toit plat')).toBeNull()
    expect(screen.queryByTestId('cal-toit-pente-confirmer')).toBeNull()
  })
})

describe('Lot 73 (sol-phrase) — Guidé, champ au sol : le réglage du terrain se trouve d’ici', () => {
  const SOL = { id: 'sol-1', kind: 'sol', label: 'Champ au sol 1' }
  const servir = (poseSurfaces) => layout.mockResolvedValue({
    data: { roof_layout: { zones: [], poseSurfaces }, empreinte_document: 'jeton-1' },
  })
  it('la phrase et le bouton « Ouvrir l’onglet Terrain » sont là pour un champ au sol, et le bouton pose ?onglet=terrain', async () => {
    servir([SOL])
    rendre({})
    const note = await screen.findByTestId('cal-toit-champ-sol')
    expect(note).toHaveTextContent('Champ au sol : ses dimensions se règlent dans l’onglet « Terrain »')
    fireEvent.click(screen.getByTestId('cal-toit-champ-sol-ouvrir'))
    expect(screen.getByTestId('sonde-url')).toHaveTextContent('onglet=terrain')
  })
  it('rien pour une ombrière seule ni pour un toit', async () => {
    servir([{ id: 'omb-1', kind: 'ombriere' }])
    rendre({})
    await waitFor(() => expect(layout).toHaveBeenCalled())
    await screen.findByTestId('cal-toit-pente-carte')
    expect(screen.queryByTestId('cal-toit-champ-sol')).toBeNull()
  })
})

describe('P99-02 — Guidé, ni contour ni champ : l’entrée « champ au sol » est à l’étape 1', () => {
  it('le bouton pose ?onglet=terrain', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [] }, empreinte_document: 'jeton-1' } })
    rendre({}, (hote) => { hote.querySelector('#rp9-add-area').disabled = true })
    fireEvent.click(await screen.findByTestId('cal-toit-entree-terrain-ouvrir'))
    expect(screen.getByTestId('sonde-url')).toHaveTextContent('onglet=terrain')
  })
  it('un champ au sol posé : plus de « contour du toit » ni de double entrée', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [], poseSurfaces: [{ id: 'sol-1', kind: 'sol' }] }, empreinte_document: 'jeton-1' } })
    rendre({})
    await screen.findByTestId('cal-toit-champ-sol')
    expect(screen.queryByText(/contour du toit/)).toBeNull()
    expect(screen.queryByTestId('cal-toit-entree-terrain')).toBeNull()
  })
})

describe('Lot 73 (sol-guide-2) — champ au sol sans toit : « Créer le toit » n’est plus le premier geste', () => {
  const SOL = { id: 'sol-1', kind: 'sol', label: 'Champ au sol 1' }
  const servir = (poseSurfaces) => layout.mockResolvedValue({
    data: { roof_layout: { zones: [], poseSurfaces }, empreinte_document: 'jeton-1' },
  })
  const formulaireDeCreation = (hote) => {
    hote.insertAdjacentHTML('beforeend', '<form id="rp9-toit-cotes"><input name="longueur" value=""><input name="largeur" value=""></form>')
  }
  it('le formulaire de création est replié derrière la phrase, et reste possible', async () => {
    servir([SOL])
    rendre({}, formulaireDeCreation)
    const repli = await screen.findByTestId('cal-toit-creer-replie')
    expect(repli).toHaveTextContent('Ce calepinage est un champ au sol. Ajouter aussi un toit ?')
    expect(repli.open).toBe(false)
    expect(within(repli).getByText('Créer le toit')).toBeInTheDocument()
    repli.open = true
    expect(repli.open).toBe(true)
  })
  it('sans champ au sol, le formulaire de création reste le geste principal (aucun repli)', async () => {
    servir([])
    rendre({}, formulaireDeCreation)
    await waitFor(() => expect(layout).toHaveBeenCalled())
    await screen.findByTestId('cal-toit-pente-carte')
    expect(screen.queryByTestId('cal-toit-creer-replie')).toBeNull()
    expect(screen.getByText('Créer le toit')).toBeInTheDocument()
  })
})

describe('Lot 69 (toit neuf) — un tracé refusé (plus de 10 hectares, carte non zoomée)', () => {
  const REFUS = 'refusée — le tracé dépasse 10 hectares : ses points ne sont pas des positions sur la carte. Redessinez le contour du toit (« Effacer », puis tracez-le sur la carte).'
  const STATUT = 'Tracé trop grand : plus de 10 hectares — zoomez sur le toit et retracez-le.'
  const PLAT = { id: 'area-1', label: 'Pan 1', roofType: 'flat', pitchDeg: 0, facingAzimuthDeg: 180 }
  const refuse = (hote) => {
    hote.insertAdjacentHTML('beforeend', `<p id="rp9-status">${STATUT}</p><span id="rp9-area-value">${REFUS}</span>`)
  }
  it('traceHorsEchelle reconnaît le refus du script (statut « Tracé trop grand » ou surface « refusée »)', () => {
    const racine = document.createElement('div')
    racine.innerHTML = `<p id="rp9-status">${STATUT}</p>`
    expect(H.traceHorsEchelle(racine, REFUS)).toBe(true)
    expect(H.traceHorsEchelle(racine, '~120 m²')).toBe(true)
    racine.innerHTML = '<p id="rp9-status">Coin 1 placé</p>'
    expect(H.traceHorsEchelle(racine, '~120 m²')).toBe(false)
  })
  it('le refus tient en une consigne courte : ni le long texte de surface, ni « Toit plat — À confirmer »', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [PLAT] }, empreinte_document: 'jeton-1' } })
    rendre({}, refuse)
    await waitFor(() => expect(layout).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByText('Tracé à vérifier')).toBeInTheDocument())
    const bulle = screen.getByText('Tracé à vérifier').parentElement.textContent
    expect(bulle).toContain('zoomez sur le toit')
    expect(bulle.length).toBeLessThan(140)
    expect(screen.queryByTestId('cal-sur-carte-resume')).toBeNull() // la puce n'imprime pas le long refus de surface
    expect(screen.queryByText('À confirmer')).toBeNull()
    expect(screen.queryByTestId('cal-toit-pente-confirmer')).toBeNull()
  })
})

describe('Lot 73 (sol-guide-2) — étape Panneaux d’un champ au sol', () => {
  const SOL = { kind: 'sol', id: 'sol-1', engine: { modules: 408 }, moduleWc: 715 }
  function rendrePanneaux(layout) {
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    return render(
      <MemoryRouter>
        <ContexteCoque.Provider value={{ noeuds: { surCarte }, prendrePied: () => () => {} }}>
          <EtapePanneaux calepinageId={7} builderApi={{ serializeLayout: () => layout }} />
          <SondeUrl />
        </ContexteCoque.Provider>
      </MemoryRouter>,
    )
  }
  beforeEach(() => {
    const c = calepinageApi.calepinages
    c.designContext.mockResolvedValue({ data: { calepinage: { lead: 42 }, consommation_lead: { facture_mensuelle_mad: 900, motif: '' } } })
    c.cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 5, kwc: 3.58, module_wc: 715 } } })
    c.modulesDisponibles.mockResolvedValue({ data: { modules: [] } })
    c.entreeElectrique.mockResolvedValue({ data: { materiel: { module: null, modules_par_pan: [] } } })
    c.resultat.mockResolvedValue({ data: { statut: 'absent' } })
    c.explications.mockResolvedValue({ data: { entrees: [] } })
    c.couverture.mockResolvedValue({ data: null })
  })
  it('pas de « Couvrir la facture » : la phrase du champ et le bouton vers l’onglet « Terrain »', async () => {
    rendrePanneaux({ zones: [], poseSurfaces: [SOL] })
    const note = await screen.findByTestId('cal-panneaux-champ-sol')
    expect(note).toHaveTextContent('Champ au sol : 408 panneaux posés par l’onglet « Terrain ».')
    expect(screen.queryByTestId('cal-panneaux-option-facture')).toBeNull()
    expect(screen.queryByText('Couvrir la facture')).toBeNull()
    fireEvent.click(screen.getByTestId('cal-panneaux-champ-sol-ouvrir'))
    expect(screen.getByTestId('sonde-url')).toHaveTextContent('onglet=terrain')
  })
  it('un toit tracé en plus du champ : la carte « Couvrir la facture » reste', async () => {
    rendrePanneaux({ zones: [{ id: 'z1', vertices: [[0, 0], [10, 0], [10, 6]], geometry: { count: 5, kwc: 3.58 } }], poseSurfaces: [SOL] })
    expect(await screen.findByTestId('cal-panneaux-option-facture')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-panneaux-champ-sol')).toBeNull()
  })
  // M1 — à la réouverture l'outil se place sur le pan enregistré comme actif : vide, alors que la pose est sur l'autre.
  describe('pan ouvert vide, la pose est sur un autre pan', () => {
    const T = [[0, 0], [10, 0], [10, 6]]
    const Z1 = { id: 'a1', label: 'Zone 1', vertices: T, geometry: { count: 8, kwc: 5.72, panels: Array.from({ length: 8 }, () => ({})), moduleId: 'p-715' } }
    const Z2 = { id: 'a2', label: 'Zone 2', vertices: T, geometry: { count: 0, kwc: 0, panels: [] } }
    function outilVide() {
      const outil = document.createElement('div')
      outil.innerHTML = `<input id="rp9-need-input" value="5"><p id="rp9-need-note" data-tiennent="0">5 demandés — Aucun module : le retrait vide ce pan. On pose 0.</p>
        <span id="rp9-reco-panels">0 × 715 W</span><span id="rp9-reco-kwc">0 kWc</span>
        <select id="rp9-pan-module-select"><option value="" selected>Module par défaut</option><option value="p-715">Panneau 715</option></select>`
      document.body.appendChild(outil)
    }
    beforeEach(() => {
      outilVide()
      calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: { modules: [{ module: { id: 'p-715', libelle: 'Panneau 715' } }] } })
    })
    it('lot 93 — d’autres pans portent des panneaux : les chiffres du pan ouvert disent « ce pan » ; un seul pan posé : rien', async () => {
      document.getElementById('rp9-need-note').dataset.tiennent = '15'
      document.getElementById('rp9-need-note').textContent = '15 tiennent sur ce toit.'
      document.getElementById('rp9-need-input').value = '4'
      document.getElementById('rp9-reco-panels').textContent = '4 × 715 W'
      document.getElementById('rp9-reco-kwc').textContent = '2,86 kWc'
      calepinageApi.calepinages.cibleFactures.mockResolvedValue({ data: { cible_factures: { panneaux: 33, kwc: 23.595, module_wc: 715 }, refus: '' } })
      rendrePanneaux({ activeAreaId: 'a2', zones: [Z1, { ...Z2, geometry: { count: 4, kwc: 2.86 } }] })
      const max = await screen.findByTestId('cal-panneaux-option-max')
      await waitFor(() => expect(max).toHaveTextContent(/15 panneaux · 10,73 kWc · ce pan/))
      // E2 (ACAL1917) — la carte de la facture aussi : 15 tiennent ici sur les 33 de la cible ; F3 — les mêmes kWc que « Le plus ».
      await waitFor(() => expect(screen.getByTestId('cal-panneaux-option-facture')).toHaveTextContent(/15 panneaux · 10,73 kWc · ce pan · 33 cible/))
      expect(document.querySelector('[data-zone="pose-actuelle"]')).toHaveTextContent('Pose actuelle : 4 panneaux · ce pan')
      cleanup()
      rendrePanneaux({ activeAreaId: 'a2', zones: [{ ...Z1, geometry: { count: 0, kwc: 0, panels: [] } }, { ...Z2, geometry: { count: 4, kwc: 2.86 } }] })
      expect(await screen.findByTestId('cal-panneaux-option-max')).toHaveTextContent(/15 panneaux/)
      expect(screen.getByTestId('cal-panneaux-option-max')).not.toHaveTextContent('ce pan')
    })
    it('les phrases nomment le pan ouvert et disent où est la pose', async () => {
      rendrePanneaux({ activeAreaId: 'a2', zones: [Z1, Z2] })
      const max = await screen.findByTestId('cal-panneaux-option-max')
      await waitFor(() => expect(max).toHaveTextContent('Sur le pan Zone 2 : aucun panneau ne tient : le retrait vide ce pan · 8 panneaux posés sur Zone 1'))
      expect(document.body).not.toHaveTextContent(/ne tient sur ce toit/)
      const module = screen.getByTestId('cal-panneaux-module')
      await waitFor(() => expect(module).toHaveTextContent('8 panneaux sur Zone 1 : Panneau 715'))
      expect(module).toHaveTextContent('Aucun panneau choisi sur le pan Zone 2')
      expect(module).not.toHaveTextContent('720')
    })
    // R104-2 — des panneaux POSÉS sans module écrit sur le pan : la carte dit le module de la pose, jamais « 720 Wc » par défaut.
    const POSES = { id: 'a2', label: 'Zone 2', vertices: T, geometry: { count: 5, kwc: 3.58 } }
    it.each([
      ['servi pour ce pan', 'Zone 2', 'Panneau 715', '715 Wc'],
      ['servi pour un autre pan seulement', 'Zone 1', 'Modèle des panneaux posés non choisi', '5 panneaux posés'],
    ])('panneaux posés, module %s', async (_cas, pan, nom, ligne) => {
      document.getElementById('rp9-reco-panels').textContent = '5 × 720 W'
      calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: { modules: [{ module: { id: 'produit-9', libelle: 'Panneau 715', pmaxWc: 715 } }] } })
      calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { materiel: { modules_par_pan: [{ pan, designation: 'Panneau 715', produit_id: 9 }] } } })
      rendrePanneaux({ activeAreaId: 'a2', zones: [Z1, POSES] })
      const module = screen.getByTestId('cal-panneaux-module')
      await waitFor(() => expect(module.querySelector('.cal-pan-module-nom')?.textContent).toBe(nom))
      expect(module.querySelector('.cal-pan-module-ligne')?.textContent).toBe(ligne)
      expect(module).not.toHaveTextContent(/720|Module par défaut|Aucun panneau choisi/)
    })
    it('un seul pan tracé : « ce toit » reste la phrase', async () => {
      rendrePanneaux({ activeAreaId: 'a2', zones: [Z2] })
      const max = await screen.findByTestId('cal-panneaux-option-max')
      await waitFor(() => expect(max).toHaveTextContent('Aucun panneau ne tient sur ce toit : le retrait vide ce pan'))
      expect(max).not.toHaveTextContent('posés sur')
    })
  })
})

describe('P89-9 — tablette : les commandes secondaires de l’étape Panneaux sont derrière un « Plus » nommé', () => {
  it('sens de pose, « ? » de la carte et gestes du toit terrasse repliés, aucun n’est perdu', async () => {
    const avant = window.matchMedia
    window.matchMedia = (q) => ({ matches: q === REQUETE_TABLETTE, media: q, addEventListener: () => {}, removeEventListener: () => {} })
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: { modules: [] } })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { materiel: { module: null, modules_par_pan: [] } } })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: { statut: 'absent' } })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: ['toit.reco_panneaux', 'toit.reco_puissance']
      .map((cle) => ({ cle, phrase: 'Lu sur la pose.' })) } })
    document.body.innerHTML = '<input id="rp9-need-input" value="12"><p id="rp9-reco-panels">12 × 580 W</p><p id="rp9-reco-kwc">6,96 kWc</p>'
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    const documentOutil = { activeAreaId: 'z1', zones: [{ id: 'z1', roofType: 'flat', geometry: { count: 12, tiltDeg: 15 } }] }
    try {
      render(
        <MemoryRouter>
          <ContexteCoque.Provider value={{ noeuds: { surCarte }, prendrePied: () => () => {} }}>
            <EtapePanneaux calepinageId={7} documentVivant={documentOutil}
              builderApi={{ serializeLayout: () => documentOutil }} />
          </ContexteCoque.Provider>
        </MemoryRouter>,
      )
      const toit = within(await screen.findByTestId('cal-panneaux-toit-terrasse'))
      expect(toit.queryByRole('button', { name: 'Modifier' })).toBeNull()
      fireEvent.click(toit.getByText('Plus : réglages du toit'))
      expect(toit.getByRole('button', { name: 'Masse et lestage' })).toBeInTheDocument()
      const puce = within(within(surCarte).getByTestId('cal-sur-carte-resume'))
      expect(screen.queryByTestId('cal-panneaux-sens-pose')).toBeNull()
      expect(puce.queryAllByRole('button', { name: 'Pourquoi ce chiffre ?' })).toHaveLength(0)
      // L93K (ACAL1835) — sans avis à dire, aucune commande sur la bande : l'origine des chiffres est dans le même « Plus ».
      expect(surCarte.querySelector('.cal-pan-puce-sources')).toBeNull()
      fireEvent.click(screen.getByText('Plus : sens de pose, disposition, chiffres'))
      const disposition = within(screen.getByTestId('cal-panneaux-disposition'))
      expect(disposition.getAllByRole('button', { name: 'Pourquoi ce chiffre ?' }).length).toBeGreaterThan(1)
      expect(disposition.getByTestId('cal-panneaux-sens-pose')).toHaveTextContent('Paysage')
      expect(disposition.getByRole('button', { name: 'Retirer un panneau' })).toBeInTheDocument()
    } finally { window.matchMedia = avant }
  })
})

describe('étape Panneaux — toit terrasse', () => {
  const documentDe = (roofType, geometry) => ({ activeAreaId: 'a', zones: [{ id: 'a', roofType, geometry }] })
  const PLAT = { tiltDeg: 15, flush: false, count: 12 }
  const publier = () => {
    const pas = document.createElement('p')
    pas.id = 'rp9-row-pitch'
    pas.dataset.pasM = '2.154'
    const reculs = document.createElement('div')
    reculs.className = 'rp9-setbacks'
    Object.assign(reculs.dataset, { margeRetiree: 'non', reculLateralM: '0.5', reculExtremiteM: '0.5', reculAcrotereM: '0.8' })
    document.body.append(pas, reculs)
    return () => { pas.remove(); reculs.remove() }
  }

  it('montre les valeurs que la pose applique, et « Modifier » est là', () => {
    const retirer = publier()
    render(<MemoryRouter><ToitTerrasse documentOutil={documentDe('flat', PLAT)} /></MemoryRouter>)
    const bloc = screen.getByTestId('cal-panneaux-toit-terrasse')
    expect(bloc.textContent).toContain('Inclinaison des panneaux : 15°')
    expect(bloc.textContent).toContain('Espacement entre rangées : 2,15 m')
    expect(bloc.textContent).toContain('côtés 0,5 m · bouts 0,5 m · acrotère 0,8 m')
    expect(within(bloc).getByRole('button', { name: 'Modifier' })).toBeTruthy()
    retirer()
  })

  it('n’écrit aucune valeur non publiée, et rien pour un toit en pente', () => {
    const { rerender } = render(<MemoryRouter><ToitTerrasse documentOutil={documentDe('flat', PLAT)} /></MemoryRouter>)
    const bloc = screen.getByTestId('cal-panneaux-toit-terrasse')
    expect(bloc.textContent).not.toContain('Espacement')
    expect(bloc.textContent).not.toContain('Marge')
    rerender(<MemoryRouter><ToitTerrasse documentOutil={documentDe('pitched', { ...PLAT, flush: true })} /></MemoryRouter>)
    expect(screen.queryByTestId('cal-panneaux-toit-terrasse')).toBeNull()
  })

  it.each([
    ['flat', PLAT, 'côtés 0,5 m · bouts 0,5 m · acrotère 0,8 m'],
    ['pitched', { ...PLAT, flush: true }, 'côtés 0,5 m · bouts 0,5 m'],
  ])('GUIDE-RIVE — toit %s : la marge gardée et la pleine rive sont dites en clair', (roofType, geometry, marges) => {
    const retirer = publier()
    const element = () => <MemoryRouter><ToitTerrasse documentOutil={documentDe(roofType, { ...geometry })} /></MemoryRouter>
    const { rerender, container } = render(element())
    expect(container.textContent).toContain(`Marge gardée : ${marges}`)
    if (roofType === 'pitched') expect(container.textContent).not.toContain('acrotère')
    Object.assign(document.querySelector('.rp9-setbacks').dataset,
      { margeRetiree: 'oui', reculLateralM: '0', reculExtremiteM: '0', reculAcrotereM: '0' })
    rerender(element())
    expect(container.textContent).toContain('Pleine rive : les panneaux vont jusqu’au bord du toit.')
    retirer()
  })
})

// P99-05 — ici parce que EtapePanneaux.test.jsx est au mur des 2 000 lignes et que ce module monte déjà l'étape.
describe('P99-05 — pompage : ni carte « Couvrir la facture » ni facture à renseigner', () => {
  it('la carte facture est absente et la taille suit la pompe', async () => {
    calepinageApi.calepinages.modulesDisponibles.mockResolvedValue({ data: { modules: [] } })
    calepinageApi.calepinages.entreeElectrique.mockResolvedValue({ data: { materiel: { module: null, modules_par_pan: [] } } })
    calepinageApi.calepinages.resultat.mockResolvedValue({ data: { statut: 'absent' } })
    calepinageApi.calepinages.explications.mockResolvedValue({ data: { entrees: {} } })
    const surCarte = document.createElement('div')
    document.body.appendChild(surCarte)
    render(
      <MemoryRouter>
        <ContexteCoque.Provider value={{ noeuds: { surCarte }, prendrePied: () => () => {} }}>
          <EtapePanneaux calepinageId={7} contexte={{ calepinage: { lead: 40 }, devis_agricole_requis: true }} />
        </ContexteCoque.Provider>
      </MemoryRouter>,
    )
    expect(await screen.findByText(/puissance de la pompe/)).toBeInTheDocument()
    expect(screen.queryByTestId('cal-panneaux-option-facture')).toBeNull()
    expect(screen.queryByText('Renseigner la facture du lead')).toBeNull()
  })
})

// Lot 69 (guide) — M1 et M2 : ici parce que EtapeToit.test.jsx est au mur des 2 000 lignes.
describe('M1 (lot 69) — une cote au-delà de 1 000 m', () => {
  it('la phrase s’écrit sous le champ, rien ne part au script', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [] }, empreinte_document: 'jeton-1' } })
    const coter = vi.fn()
    rendre({}, (hote) => {
      hote.insertAdjacentHTML('beforeend', `<div id="rp9-pan-geometry"><input id="rp9-pan-largeur" value="8,6">
        <input id="rp9-pan-longueur" value="12,4"><button id="rp9-pan-coter">Appliquer les cotes</button></div>`)
    })
    document.getElementById('rp9-pan-coter').addEventListener('click', coter)
    await waitFor(() => expect(document.getElementById('cal-toit-longueur')).not.toBeNull())
    const champ = document.getElementById('cal-toit-longueur')
    fireEvent.change(champ, { target: { value: '5000' } })
    fireEvent.submit(champ.closest('form'))
    expect(screen.getByTestId('cal-toit-erreur-cote').textContent).toContain('Longueur : ')
    expect(champ.getAttribute('aria-invalid')).toBe('true')
    expect(champ.value).toBe('5000')
    expect(coter).not.toHaveBeenCalled()
  })
})

describe('M2 (lot 69) — une seule pente entre la carte et l’outil', () => {
  it('pente saisie dans l’outil, pas encore enregistrée : la carte la montre, pas celle du document', async () => {
    const zone = { id: 'area-1', label: 'Pan 1', roofType: 'pitched', pitchDeg: 22, facingAzimuthDeg: 180, vertices: [[0, 0], [10, 0], [10, 6]] }
    layout.mockResolvedValue({ data: { roof_layout: { zones: [zone] }, empreinte_document: 'jeton-1' } })
    rendre({ builderApi: { panActifId: () => 'area-1', appliquerVue: vi.fn(), serializeLayout: () => ({ zones: [{ ...zone, pitchDeg: 35 }] }) } })
    await waitFor(() => expect(screen.getByTestId('cal-toit-pente-carte').textContent).toContain('35°'))
    expect(screen.getByTestId('cal-toit-pente-carte').textContent).not.toContain('22°')
  })
})

describe('Y3 (lot 69) — une cote nulle ou négative se dit sous le champ, le bandeau le nomme', () => {
  it('-5 : rien ne part au script, le champ est marqué', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [] }, empreinte_document: 'jeton-1' } })
    const coter = vi.fn()
    rendre({}, (hote) => {
      hote.insertAdjacentHTML('beforeend', `<div id="rp9-pan-geometry"><input id="rp9-pan-largeur" value="8,6">
        <input id="rp9-pan-longueur" value="12,4"><button id="rp9-pan-coter">Appliquer les cotes</button></div>`)
    })
    document.getElementById('rp9-pan-coter').addEventListener('click', coter)
    await waitFor(() => expect(document.getElementById('cal-toit-longueur')).not.toBeNull())
    const champ = document.getElementById('cal-toit-longueur')
    fireEvent.change(champ, { target: { value: '-5' } })
    fireEvent.submit(champ.closest('form'))
    expect(screen.getByTestId('cal-toit-erreur-cote').textContent).toContain('Longueur : écrivez un nombre')
    expect(screen.getByText('À corriger dans Dimensions : Longueur.')).toBeInTheDocument()
    expect(champ.getAttribute('aria-invalid')).toBe('true')
    expect(coter).not.toHaveBeenCalled()
  })
})

describe('Y2 (lot 69) — « Créer le toit » avec des champs vides', () => {
  it('chaque champ vide dit qu’il est à remplir', async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [] }, empreinte_document: 'jeton-1' } })
    rendre({}, (hote) => {
      hote.insertAdjacentHTML('beforeend', '<form id="rp9-toit-cotes"><input name="longueur" value=""><input name="largeur" value=""></form>')
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Créer le toit' }))
    expect(screen.getAllByTestId('cal-toit-erreur-cote').map((n) => n.textContent))
      .toEqual(['Longueur : à remplir, en mètres.', 'Largeur : à remplir, en mètres.'])
    expect(screen.getByText('À corriger dans Dimensions : Longueur et Largeur.')).toBeInTheDocument()
  })
})

describe('Étape Toit — E110-1 : « En L » par les cotes, en Guidé', () => {
  // La rangée du script une fois « En L » choisie : ses deux champs de décroché ne sont plus `hidden` (la feuille de style
  // cache la rangée entière en Guidé — seul l'écran guidé peut les montrer).
  const enL = (hote) => {
    const champs = [['longueur'], ['largeur'], ['aile1', 'Décroché longueur (m)'], ['aile2', 'Décroché largeur (m)']]
    hote.insertAdjacentHTML('beforeend', `<form id="rp9-toit-cotes">${champs
      .map(([name, nom]) => `<input name="${name}" value=""${nom ? ` aria-label="${nom}"` : ''}>`).join('')}</form>`)
  }
  const monter = async () => {
    layout.mockResolvedValue({ data: { roof_layout: { zones: [] }, empreinte_document: 'jeton-1' } })
    rendre({}, enL)
    await screen.findByLabelText('Décroché longueur')
  }
  const saisir = (nom, value) => fireEvent.change(screen.getByLabelText(nom), { target: { value } })
  const envoyer = () => {
    const soumis = vi.fn((e) => e.preventDefault())
    document.getElementById('rp9-toit-cotes').addEventListener('submit', soumis)
    fireEvent.submit(screen.getByTestId('cal-toit-dimensions'))
    return soumis
  }

  it('14 × 12, décroché 6,37 × 5 : les quatre cotes partent dans le formulaire du script', async () => {
    await monter()
    saisir('Longueur', '14')
    saisir('Largeur', '12')
    saisir('Décroché longueur', '6,37')
    saisir('Décroché largeur', '5')
    expect(envoyer()).toHaveBeenCalledTimes(1)
    const form = document.getElementById('rp9-toit-cotes')
    expect(['longueur', 'largeur', 'aile1', 'aile2'].map((n) => form.querySelector(`[name=${n}]`).value)).toEqual(['14', '12', '6,37', '5'])
  })

  it('décroché vide ou plus grand que le toit : rien ne part, le champ fautif le dit', async () => {
    await monter()
    saisir('Longueur', '14')
    saisir('Largeur', '12')
    saisir('Décroché longueur', '20')
    expect(envoyer()).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Décroché longueur')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Décroché longueur')).toHaveAccessibleDescription(/plus petit que la longueur du toit/)
    expect(screen.getByLabelText('Décroché largeur')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Longueur')).not.toHaveAttribute('aria-invalid')
  })
})
