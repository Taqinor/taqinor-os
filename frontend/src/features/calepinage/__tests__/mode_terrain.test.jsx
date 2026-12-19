import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import fs from 'node:fs'
import path from 'node:path'
import {
  espions, PAS_REPONSE_POSE, EMPRISE_REPONSE_POSE,
  verifierSectionEcrite, verifierLectureEnEchec, verifierSectionPousseeDansAtelier,
} from '../../../test/fixtures/calepinageApiMock'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { formatNumber } from '../../../lib/format'
import { SAISIE_SOL } from '../../../test/fixtures/saisiesSurfacePose'
import { champPoseMock } from '../../../test/fixtures/champPoseMock'
import { RACINE_FRONTEND, racineDepot } from '../../../test/fixtures/racineDepot'
import TracePlanPose from '../TracePlanPose'

/* ============================================================================
   CAL89 — LE MODE TERRAIN SE TRACE, SE CALCULE ET SE RECHARGE.
   ----------------------------------------------------------------------------
   Ce que ce fichier interdit :
     * qu'un PAS inter-rangées soit calculé côté client (il est MESURÉ sur les
       rangées que le moteur renvoie — CAL88 est la seule physique du pas) ;
     * qu'un TAUX D'OCCUPATION soit une saisie (c'est une SORTIE : emprises des
       tables RENDUES par le moteur ÷ surface du terrain saisie) ;
     * qu'un chiffre soit inventé quand une donnée manque (on rend `null`) ;
     * que le mode TOITURE bouge (la clé `poseSurfaces` est additive, `zones`
       n'est jamais touchée).
   ========================================================================== */

// ACAL345 — la doublure partagée de `calepinageApi` (document + `moteur.pose`).
const { layout, enregistrerLayoutCalepinage, enregistrerSectionLayout, pose } = espions
vi.mock('../../../api/calepinageApi', async () => (await import('../../../test/fixtures/calepinageApiMock')).apiDocument({ moteur: true }))

/* CALX50 — `@roofpro/scene3d` porte la couche WebGL (Three + MapLibre) : en CI
 * (job frontend-vitest-shard) seul `frontend/node_modules` est installé, donc
 * l'import dynamique que `ModeTerrain.jsx` fait de ce module échoue et l'écran
 * ne dessine rien (rouge mesuré sur PR #706, `cal-terrain-table` introuvable —
 * en local, la jonction vers `apps/web/node_modules` le fait résoudre, d'où le
 * vert local trompeur). On mocke ici SEULEMENT le placement
 * (`construireChampPose`) par la MÊME transformation géométrique pure que le
 * builder — x0/x1/y0/y1 moteur → centre + emprise, pas inter-rangées MESURÉ,
 * `nonMesure` — appliquée aux VRAIES tables/rangées de l'exemple de contrat
 * `pose.json` (`REPONSE` ci-dessus), donc les assertions existantes n'ont pas
 * besoin de changer. Le VRAI module reste exercé par ses propres tests
 * (`apps/web/src/scripts/roofPro11/*.test.ts`) — ici on ne teste QUE l'écran. */
const construireChampPose = vi.fn((plan, opts) => champPoseMock(plan, opts, {
  altitude: Number.isFinite(opts?.hauteurLibreM) ? opts.hauteurLibreM : 0, pente: 'siAbsente',
}))
// `useSurfacePose` déstructure LES DEUX placeurs : vitest lève sur un export absent de la
// doublure, donc l'autre placeur est déclaré `undefined` (= « absent », comme le vrai module
// le serait pour un nom inconnu) au lieu d'être omis.
vi.mock('@roofpro/scene3d', () => ({
  construireChampPose: (...args) => construireChampPose(...args),
  construireOmbriere: undefined,
}))

const { default: ModeTerrain } = await import('../ModeTerrain')
const {
  demandeMoteur, documentTerrain, planVue2D, vueDuChamp, AXE_AUTO, motifChampVide, motifRefus,
  alerteOmbrageMutuel, ligneEntraxeCalcule,
} = await import('../ModeTerrain.helpers')
const { pasMesure, tauxOccupation, empriseTablesM2, contourTerrain } = await import('../surfacePose')
const { formatCote } = await import('../plan2d')

/** La VRAIE réponse du moteur — l'exemple committé du contrat `pose.json`
 *  (PACT10/13 : un mock écrit à la main est une deuxième source de vérité,
 *  `scripts/check_api_shapes.py` le refuse). */
const REPONSE = exempleContrat('calepinage', 'pose')
const PAS_REPONSE = PAS_REPONSE_POSE
const EMPRISE_REPONSE = EMPRISE_REPONSE_POSE

/** ACAL345 — la saisie de référence partagée avec `surfacePose.test.mjs`. */
const SAISIE = SAISIE_SOL

beforeEach(() => {
  vi.clearAllMocks()
  layout.mockResolvedValue({ data: { roof_layout: { zones: [{ id: 'PAN-A' }] }, empreinte_document: 'E0' } })
  enregistrerLayoutCalepinage.mockResolvedValue({ data: {} })
  enregistrerSectionLayout.mockResolvedValue({ data: { empreinte_document: 'E1' } })
  pose.mockResolvedValue({ data: REPONSE })
})
afterEach(() => { cleanup() })

const monter = (props = {}) => render(
  <MemoryRouter><ModeTerrain calepinageId={7} {...props} /></MemoryRouter>,
)

/* ── 1. LE PAS VIENT DU MOTEUR, JAMAIS D'UNE FORMULE LOCALE ────────────── */

describe('CAL89 — le pas inter-rangées est MESURÉ sur le plan du moteur', () => {
  it('le pas mesuré = l’écart entre les deux `y0` de l’exemple de contrat', () => {
    expect(pasMesure(REPONSE.plans[0].rangees)).toBeCloseTo(PAS_REPONSE, 9)
  })

  it('moins de deux rangées ⇒ null (non mesurable), jamais une valeur de repli', () => {
    expect(pasMesure([{ y0: 0 }])).toBeNull()
    expect(pasMesure([])).toBeNull()
    expect(pasMesure(undefined)).toBeNull()
  })

  it('aucune constante de pas, aucune trigonométrie dans l’écran — CAL88 est la seule physique', () => {
    const source = fs.readFileSync(
      path.join(RACINE_FRONTEND, 'src/features/calepinage/ModeTerrain.jsx'), 'utf8',
    )
    // Le fichier ne doit contenir AUCUNE trigonométrie de pas. ACAL609 : la latitude de l'épingle
    // PART au serveur (`sol.latitude_deg`) et l'entraxe revient du serveur — jamais calculé ici.
    expect(source).not.toMatch(/Math\.(tan|sin|cos|atan2?)\s*\(/)
    expect(source).not.toMatch(/déclinaison|declinaison|solstice/i)
  })
})

/* ── 2. LE TAUX D'OCCUPATION EST UNE SORTIE ────────────────────────────── */

describe('CAL89 — le taux d’occupation du sol est une SORTIE', () => {
  it('= emprises des tables du moteur ÷ surface du terrain saisie', () => {
    expect(empriseTablesM2(REPONSE.plans[0].tables)).toBeCloseTo(EMPRISE_REPONSE, 9)
    expect(tauxOccupation(REPONSE.plans[0].tables, 200)).toBeCloseTo(EMPRISE_REPONSE / 200, 9)
  })

  it('surface de terrain absente ⇒ null, jamais 0 « par défaut »', () => {
    expect(tauxOccupation(REPONSE.plans[0].tables, null)).toBeNull()
    expect(tauxOccupation(REPONSE.plans[0].tables, 0)).toBeNull()
    expect(tauxOccupation([], 200)).toBeNull()
  })
})

/* ── 3. LA DEMANDE ENVOYÉE AU MOTEUR ───────────────────────────────────── */

describe('CAL89 — la demande moteur ne contient que des saisies', () => {
  it('le contour métrique est celui des dimensions saisies', () => {
    expect(contourTerrain('20', '10')).toEqual([[0, 0], [20, 0], [20, 10], [0, 10]])
    expect(contourTerrain('', '10')).toBeNull()
    expect(contourTerrain('0', '10')).toBeNull()
  })

  it('sans allée imposée, `allee_m` n’est PAS envoyé (le moteur applique sa politique)', () => {
    const d = demandeMoteur(SAISIE)
    expect(d.parametres.allee_m).toBeUndefined()
    expect(d.surfaces[0].contour).toEqual([[0, 0], [20, 0], [20, 10], [0, 10]])
    expect(d.surfaces[0].azimut_deg).toBe(180)
    expect(d.kits[0].module_long_m).toBe(2.278)
    expect(d.kits[0].inclinaison_deg).toBe(25)
  })

  it('une allée imposée est transmise telle quelle', () => {
    expect(demandeMoteur({ ...SAISIE, alleeM: '3.5' }).parametres.allee_m).toBe(3.5)
  })

  it('dimensions incomplètes ⇒ aucune demande (rien n’est complété d’office)', () => {
    expect(demandeMoteur({ ...SAISIE, moduleLongM: '' })).toBeNull()
    expect(demandeMoteur({ ...SAISIE, largeurM: '' })).toBeNull()
  })
})

/* ── 4. LE DOCUMENT PERSISTÉ ───────────────────────────────────────────── */

describe('CAL89 — la surface persistée recopie le moteur sans le refaire', () => {
  it('porte le genre `sol`, la saisie, et un bloc `engine` entièrement serveur', () => {
    const s = documentTerrain(SAISIE, REPONSE)
    expect(s.kind).toBe('sol')
    expect(s.areaM2).toBe(200)
    expect(s.terrainSlopeDeg).toBe(3)
    expect(s.tiltDeg).toBe(25)
    expect(s.engine.modules).toBe(REPONSE.plans[0].modules)
    expect(s.engine.rowPitchM).toBeCloseTo(PAS_REPONSE, 9)
    expect(s.engine.tables).toHaveLength(REPONSE.plans[0].tables.length)
    expect(s.engine.groundCoverageRatio).toBeCloseTo(EMPRISE_REPONSE / 200, 9)
    expect(s.engine.versionMoteur).toBe(REPONSE.version_moteur)
  })

  it('est VALIDE au regard du contrat v2 partagé (roof_layout_v2.schema.json)', () => {
    const schemaPath = path.join(
      racineDepot(),
      'backend/django_core/apps/calepinage/contract_samples/roof_layout_v2.schema.json',
    )
    const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'))
    const def = schema.$defs.poseSurface
    // Le genre est bien déclaré, et chaque clé écrite par l'écran est décrite.
    expect(def.properties.kind.enum).toContain('sol')
    for (const cle of Object.keys(documentTerrain(SAISIE, REPONSE))) {
      expect(Object.keys(def.properties), `clé ${cle}`).toContain(cle)
    }
    const eng = schema.$defs.posePlanMoteur
    for (const cle of Object.keys(documentTerrain(SAISIE, REPONSE).engine)) {
      expect(Object.keys(eng.properties), `engine.${cle}`).toContain(cle)
    }
  })
})

/* ── 5. L'ÉCRAN : tracer, calculer, recharger — sans toucher la toiture ── */

describe('CAL89 — l’écran calcule, enregistre et recharge', () => {
  it('calcule via la porte moteur et affiche modules / pas / taux', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    for (const [cle, valeur] of Object.entries(SAISIE)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    expect(pose.mock.calls[0][0].demande.surfaces[0].contour).toHaveLength(4)
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-modules').textContent)
        .toContain(String(REPONSE.plans[0].modules))
    })
    // L'écran arrondit le pas au dixième, avec le formateur de la maison (T4-U4-019 : virgule, jamais « 2.5 »).
    expect(screen.getByTestId('cal-terrain-pas').textContent)
      .toContain(formatNumber(PAS_REPONSE, { maxDecimals: 1 }))
    expect(screen.getByTestId('cal-terrain-taux').textContent).toMatch(/^\d+,\d\s?%/)
    expect(screen.getByTestId('cal-terrain-taux').textContent).not.toMatch(/\d\.\d/)
  })

  it('l’enregistrement écrit SEULEMENT `poseSurfaces` par section (la toiture n’est pas envoyée)', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    for (const [cle, valeur] of Object.entries(SAISIE)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalled())
    verifierSectionEcrite({ id: 7, kind: 'sol' })
  })

  it('Lot 50 — une allée hors des bornes refusée par le serveur : SA phrase est affichée, jamais le champ', async () => {
    // Phrase servie par `services/bornes_saisie.py` (borne lue dans le schéma v2) ; aucune borne à la frappe ici.
    const phrase = 'L’allée entre rangées de la surface « Champ est » doit valoir 0 m ou plus : '
      + '-1 m n’est pas possible.'
    enregistrerSectionLayout.mockRejectedValueOnce({ response: { status: 400, data: { 'poseSurfaces.0.alleeM': phrase } } })
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    for (const [cle, valeur] of Object.entries(SAISIE)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(screen.getByTestId('cal-terrain-message').textContent).toBe(phrase))
    expect(screen.getByTestId('cal-terrain-message').textContent).not.toMatch(/alleeM|poseSurfaces/)
  })

  it('lecture en échec → Enregistrer désactivé, message affiché, aucun POST', async () => {
    await verifierLectureEnEchec({ monter, prefixe: 'cal-terrain' })
  })

  it('pousse la section écrite dans l’atelier vivant', async () => {
    const documentVivant = { empreinte: 'EATELIER', appliquerSection: vi.fn() }
    monter({ documentVivant })
    await waitFor(() => expect(layout).toHaveBeenCalled())
    for (const [cle, valeur] of Object.entries(SAISIE)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
    await verifierSectionPousseeDansAtelier({ documentVivant, prefixe: 'cal-terrain', kind: 'sol' })
  })

  it('RECHARGE un champ déjà enregistré : saisie et plan reviennent', async () => {
    layout.mockResolvedValue({
      data: {
        roof_layout: {
          zones: [{ id: 'PAN-A' }],
          poseSurfaces: [documentTerrain(SAISIE, REPONSE)],
        },
      },
    })
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-largeurM').value).toBe('20')
    })
    expect(screen.getByTestId('cal-terrain-tiltDeg').value).toBe('25')
    expect(screen.getByTestId('cal-terrain-modules').textContent)
      .toContain(String(REPONSE.plans[0].modules))
  })

  it('refuse de calculer sur une saisie incomplète, et le DIT', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-message').textContent).toMatch(/incomplètes/i)
    })
    expect(pose).not.toHaveBeenCalled()
  })
})

/* ── 6bis. CALX50 — LE CHAMP EST DESSINÉ, PAS SEULEMENT COMPTÉ ─────────── */

const remplir = (valeurs = SAISIE) => {
  for (const [cle, valeur] of Object.entries(valeurs)) {
    const champ = screen.queryByTestId(`cal-terrain-${cle}`)
    if (champ) fireEvent.change(champ, { target: { value: valeur } })
  }
}

describe('CALX50 — la mise en page du champ ne décide d’aucune géométrie', () => {
  const VUE = planVue2D({
    contourM: [[0, 0], [20, 0], [20, 10], [0, 10]],
    tables: [
      { cx: 2, cy: 1.5, largeurM: 2, profondeurM: 1 },
      { cx: 6, cy: 5.5, largeurM: 2, profondeurM: 1 },
    ],
    rangees: [{ y0: 1 }, { y0: 5 }],
    pasM: 4,
    compteModules: 12,
  })
  const longueur = (c) => Math.hypot(c.to[0] - c.from[0], c.to[1] - c.from[1])

  it('place le contour, une forme par table et une ligne par rangée', () => {
    expect(VUE.contour).toHaveLength(4)
    expect(VUE.tables).toHaveLength(2)
    expect(VUE.tables[0]).toHaveLength(4)
    expect(VUE.rangees).toHaveLength(2)
  })

  it('garde la MÊME échelle sur les deux axes (une cote reste lisible à la règle)', () => {
    expect(VUE.cotes[0].lengthM).toBeCloseTo(20, 9)
    expect(VUE.cotes[1].lengthM).toBeCloseTo(10, 9)
    expect(longueur(VUE.cotes[0]) / longueur(VUE.cotes[1])).toBeCloseTo(2, 9)
  })

  it('le trait de cote du pas mesure EXACTEMENT le pas reçu, pas un écart voisin', () => {
    expect(VUE.cotePas.lengthM).toBe(4)
    expect(longueur(VUE.cotePas)).toBeCloseTo(4 * VUE.pxParM, 9)
  })

  it('le compte est celui du moteur, RECOPIÉ — jamais le nombre de formes', () => {
    expect(VUE.compteModules).toBe(12)
    expect(VUE.tables).toHaveLength(2)
  })

  it('moins de trois sommets ⇒ rien n’est dessiné (jamais un champ supposé)', () => {
    expect(planVue2D({ contourM: [[0, 0], [1, 0]] })).toBeNull()
    expect(planVue2D({ contourM: null })).toBeNull()
    expect(planVue2D()).toBeNull()
  })

  it('sans rangée mesurable, aucun trait de pas n’est tracé', () => {
    const v = planVue2D({
      contourM: [[0, 0], [20, 0], [20, 10], [0, 10]],
      tables: [{ cx: 2, cy: 1.5, largeurM: 2, profondeurM: 1 }],
      rangees: [{ y0: 1 }],
      pasM: null,
    })
    expect(v.cotePas).toBeNull()
  })
})

describe('ENF19 — vueDuChamp : la mise en page du champ PLACÉ par le service', () => {
  const DIMENSIONS = { largeurM: '20', profondeurM: '10' }
  const CHAMP = {
    tables: [{ cx: 2, cy: 1.5, largeurM: 2, profondeurM: 1 }],
    pasInterRangeeM: 4,
    modules: 12,
  }

  it('pas de champ posé ⇒ rien n’est dessiné (jamais un champ supposé)', () => {
    expect(vueDuChamp(null, { rangees: [{ y0: 1 }] }, DIMENSIONS)).toBeNull()
  })

  it('le contour vient de la saisie, tables/pas/compte du champ, rangées du plan', () => {
    const vue = vueDuChamp(CHAMP, { rangees: [{ y0: 1 }, { y0: 5 }] }, DIMENSIONS)
    expect(vue.contour).toHaveLength(4)
    expect(vue.tables).toHaveLength(1)
    expect(vue.rangees).toHaveLength(2)
    expect(vue.cotePas.lengthM).toBe(4)
    expect(vue.compteModules).toBe(12)
  })

  it('dimensions du terrain incomplètes ⇒ pas de contour, donc rien à dessiner', () => {
    expect(vueDuChamp(CHAMP, { rangees: [] }, { largeurM: '', profondeurM: '10' })).toBeNull()
  })
})

describe('CALX50 — l’écran dessine le champ rendu par le moteur', () => {
  it('une forme par table du moteur, une ligne par rangée, et le pas MESURÉ coté', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    remplir()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    await waitFor(() => {
      expect(screen.getAllByTestId('cal-terrain-table'))
        .toHaveLength(REPONSE.plans[0].tables.length)
    })
    expect(screen.getAllByTestId('cal-terrain-rangee'))
      .toHaveLength(REPONSE.plans[0].rangees.length)
    // Le pas dessiné est celui qui est MESURÉ sur les rangées du moteur : la
    // même valeur que la tuile chiffrée, pas une seconde formule.
    expect(screen.getByTestId('cal-terrain-cote-pas').textContent)
      .toBe(formatCote(PAS_REPONSE))
  })

  it('le compte affiché reste celui du moteur, jamais le nombre de tables dessinées', async () => {
    // L'exemple de contrat pose 12 modules sur 2 tables : les deux nombres
    // diffèrent, donc un recomptage se verrait.
    expect(REPONSE.plans[0].modules).not.toBe(REPONSE.plans[0].tables.length)
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    remplir()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-emprise').textContent)
        .toMatch(new RegExp(`${REPONSE.plans[0].modules} module`))
    })
    expect(screen.getByTestId('cal-terrain-emprise').textContent)
      .toMatch(new RegExp(`${REPONSE.plans[0].tables.length} table`))
  })

  it('pente non renseignée ⇒ « terrain rendu horizontal » est affiché tel quel', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    remplir({ ...SAISIE, penteTerrainDeg: '' })
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-nonmesure').textContent)
        .toMatch(/terrain rendu horizontal/i)
    })
  })

  it('pente renseignée ⇒ la mention disparaît (rien n’est dit qui ne soit vrai)', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    remplir()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    await waitFor(() => {
      expect(screen.getAllByTestId('cal-terrain-table').length).toBeGreaterThan(0)
    })
    expect(screen.queryByTestId('cal-terrain-nonmesure')).toBeNull()
  })
})

/* ── 6. L'ÉCRAN EST ATTEIGNABLE ────────────────────────────────────────── */

describe('CAL89 — la route est déclarée dans le module', () => {
  it('`/calepinage/:id/terrain` existe et monte ModeTerrain', async () => {
    const config = (await import('../module.config')).default
    const route = config.routes.find((r) => r.path === '/calepinage/:id/terrain')
    expect(route).toBeTruthy()
    expect(route.component).toBeTruthy()
    expect(route.roles).toContain('normal')
  })
})

/* ── ERR-QAH-CALEPINAGE-SOL-AXE-NORD-SUD ──────────────────────────────────── */

describe('ERR-QAH-CALEPINAGE-SOL-AXE-NORD-SUD — l’axe n’est plus codé en dur', () => {
  it('la demande envoie `AUTO` (le serveur dérive l’axe), jamais NORD_SUD figé', () => {
    for (const modulesParTable of ['1', '2', '12']) {
      const d = demandeMoteur({ ...SAISIE, modulesParTable })
      expect(d.parametres.axe_rangee).toBe(AXE_AUTO)
      expect(d.surfaces[0].axe_rangee).toBe(AXE_AUTO)
    }
  })

  it('un plan à 0 module est DIT, jamais affiché comme un optimum silencieux', () => {
    expect(motifChampVide({ plans: [{ modules: 0, tables: [] }] })).toMatch(/aucune table ne tient/i)
    expect(motifChampVide(REPONSE)).toBeNull()
    expect(motifChampVide(null)).toBeNull()
  })

  it('le motif français du 400 moteur (`demande`/`calepinage`) est affiché', () => {
    expect(motifRefus({ demande: ['Axe refusé.'] })).toBe('Axe refusé.')
    expect(motifRefus({ calepinage: ['Incohérent.'], controle: 'x' })).toBe('Incohérent.')
    expect(motifRefus({ detail: 'Non.' })).toBe('Non.')
    expect(motifRefus(undefined)).toBeNull()
  })

  it('l’écran affiche le message quand le moteur ne pose aucun module', async () => {
    pose.mockResolvedValue({ data: { ...REPONSE, plans: [{ ...REPONSE.plans[0], modules: 0, tables: [], rangees: [] }] } })
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    remplir({ ...SAISIE, modulesParTable: '12' })
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-message').textContent).toMatch(/aucune table ne tient/i)
    })
  })
})

/* ── ERR-QAH-CALEPINAGE-SOL-MODULE-NON-PERSISTE ───────────────────────────── */

describe('ERR-QAH-CALEPINAGE-SOL-MODULE-NON-PERSISTE — la saisie module survit au rechargement', () => {
  it('la surface persistée porte les dimensions, la puissance et les modules par table', () => {
    const s = documentTerrain(SAISIE, REPONSE)
    expect(s.moduleLongM).toBe(2.278)
    expect(s.moduleCourtM).toBe(1.134)
    expect(s.moduleWc).toBe(720)
    expect(s.modulesParTable).toBe(2)
  })

  it('une saisie module absente est persistée `null`, jamais 0', () => {
    const s = documentTerrain({ ...SAISIE, puissanceWc: '', modulesParTable: '' }, REPONSE)
    expect(s.moduleWc).toBeNull()
    expect(s.modulesParTable).toBeNull()
  })

  it('RECHARGE : les quatre champs module reviennent remplis', async () => {
    layout.mockResolvedValue({
      data: { roof_layout: { zones: [], poseSurfaces: [documentTerrain(SAISIE, REPONSE)] } },
    })
    monter()
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-moduleLongM').value).toBe('2.278')
    })
    expect(screen.getByTestId('cal-terrain-moduleCourtM').value).toBe('1.134')
    expect(screen.getByTestId('cal-terrain-puissanceWc').value).toBe('720')
    expect(screen.getByTestId('cal-terrain-modulesParTable').value).toBe('2')
  })
})

/* ── ACAL25 — invalidation du plan, surfaces remplacées par id, suppression ── */

describe('ACAL25 — le plan calculé ne survit pas à une entrée changée', () => {
  const remplirTerrain = () => {
    for (const [cle, valeur] of Object.entries(SAISIE)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
  }

  it('changer la largeur après Calculer désactive Enregistrer (« recalculez le plan »)', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    remplirTerrain()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByTestId('cal-terrain-enregistrer')).not.toBeDisabled())
    fireEvent.change(screen.getByTestId('cal-terrain-largeurM'), { target: { value: '80' } })
    expect(screen.getByTestId('cal-terrain-enregistrer')).toBeDisabled()
    expect(screen.getByTestId('cal-terrain-message').textContent).toMatch(/recalculez/i)
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    expect(enregistrerSectionLayout).not.toHaveBeenCalled()
  })

  it('l’allée change aussi le plan : même invalidation', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    remplirTerrain()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByTestId('cal-terrain-enregistrer')).not.toBeDisabled())
    fireEvent.change(screen.getByTestId('cal-terrain-alleeM'), { target: { value: '0' } })
    expect(screen.getByTestId('cal-terrain-enregistrer')).toBeDisabled()
  })

  it('la pente du terrain n’entre pas dans le moteur : le plan reste valable', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    remplirTerrain()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByTestId('cal-terrain-enregistrer')).not.toBeDisabled())
    fireEvent.change(screen.getByTestId('cal-terrain-penteTerrainDeg'), { target: { value: '5' } })
    expect(screen.getByTestId('cal-terrain-enregistrer')).not.toBeDisabled()
  })

  it('le module et l’allée sont persistés puis relus (allée 0 conservée)', async () => {
    const s = documentTerrain({ ...SAISIE, alleeM: '0' }, REPONSE)
    expect(s.alleeM).toBe(0)
    layout.mockResolvedValue({
      data: { roof_layout: { zones: [], poseSurfaces: [s] }, empreinte_document: 'E0' },
    })
    monter()
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-alleeM').value).toBe('0')
    })
    expect(screen.getByTestId('cal-terrain-puissanceWc').value).toBe('720')
  })

  it('plan relu : le pas mesuré à l’enregistrement est affiché, et l’écran ne dit PAS « moins de deux rangées »', async () => {
    // Un plan RELU n'a plus ses rangées : le pas revient de `engine.rowPitchM`. Le placeur, lui, ne voit que
    // le plan sans rangées et publie « pas non mesurable » : deux phrases contradictoires sur le même champ.
    const s = documentTerrain(SAISIE, REPONSE)
    expect(s.engine.rowPitchM).toBeCloseTo(PAS_REPONSE, 9)
    layout.mockResolvedValue({
      data: { roof_layout: { zones: [], poseSurfaces: [s] }, empreinte_document: 'E0' },
    })
    monter()
    await waitFor(() => expect(screen.getByTestId('cal-terrain-pas').textContent).toMatch(/\d/))
    expect(screen.getByTestId('cal-terrain-pas').textContent).not.toContain('Pas non mesurable')
    expect(screen.queryByTestId('cal-terrain-nonmesure')?.textContent ?? '').not.toMatch(/pas inter-rangées non mesurable/)
  })

  it('enregistrer → rouvrir → enregistrer sans toucher ⇒ surface octet-identique', async () => {
    const premiere = documentTerrain({ ...SAISIE, alleeM: '0' }, REPONSE)
    layout.mockResolvedValue({
      data: { roof_layout: { zones: [], poseSurfaces: [premiere] }, empreinte_document: 'E0' },
    })
    monter()
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-alleeM').value).toBe('0')
    })
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const seconde = enregistrerSectionLayout.mock.calls[0][1].valeur[0]
    expect(JSON.stringify(seconde)).toBe(JSON.stringify(premiere))
  })

  it('deux surfaces sol : en enregistrer une conserve l’autre', async () => {
    const A = documentTerrain({ ...SAISIE, repere: 'S-A', label: 'Sol A' }, REPONSE)
    const B = documentTerrain({ ...SAISIE, repere: 'S-B', label: 'Sol B', tiltDeg: '30' }, REPONSE)
    layout.mockResolvedValue({
      data: { roof_layout: { zones: [], poseSurfaces: [A, B] }, empreinte_document: 'E0' },
    })
    monter()
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-puissanceWc').value).toBe('720')
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sol B' }))
    expect(screen.getByTestId('cal-terrain-tiltDeg').value).toBe('30')
    fireEvent.change(screen.getByTestId('cal-terrain-tiltDeg'), { target: { value: '32' } })
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByTestId('cal-terrain-enregistrer')).not.toBeDisabled())
    fireEvent.click(screen.getByTestId('cal-terrain-enregistrer'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const { valeur } = enregistrerSectionLayout.mock.calls[0][1]
    expect(valeur).toHaveLength(2)
    expect(valeur[0]).toEqual(A)
    expect(valeur[1].id).toBe('S-B')
    expect(valeur[1].tiltDeg).toBe(32)
  })

  it('« Supprimer cette surface » : la surface quitte poseSurfaces (écriture par section)', async () => {
    const A = documentTerrain({ ...SAISIE, repere: 'S-A' }, REPONSE)
    const B = documentTerrain({ ...SAISIE, repere: 'S-B' }, REPONSE)
    layout.mockResolvedValue({
      data: { roof_layout: { zones: [], poseSurfaces: [A, B] }, empreinte_document: 'E0' },
    })
    monter()
    await waitFor(() => {
      expect(screen.getByTestId('cal-terrain-puissanceWc').value).toBe('720')
    })
    fireEvent.click(screen.getByText('Supprimer cette surface'))
    await waitFor(() => expect(enregistrerSectionLayout).toHaveBeenCalledTimes(1))
    const corps = enregistrerSectionLayout.mock.calls[0][1]
    expect(corps.cle).toBe('poseSurfaces')
    expect(corps.valeur).toEqual([B])
  })
})

/* ── ACAL75 — la pente du terrain n'entre pas dans le calcul, et l'écran le dit ── */

describe('ACAL75 — champ pente du terrain grisé avec la mention', () => {
  it('champ pente du terrain grisé avec la mention', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    const champ = screen.getByTestId('cal-terrain-penteTerrainDeg')
    expect(champ.closest('label').className).toContain('opacity-60')
    const mention = document.getElementById(champ.getAttribute('aria-describedby'))
    expect(mention).toHaveTextContent('non prise en compte par le calcul — terrain supposé plat')
    // Les autres champs, eux, comptent : ni grisés ni décrits comme ignorés.
    expect(screen.getByTestId('cal-terrain-tiltDeg').closest('label').className)
      .not.toContain('opacity-60')
  })

  it('la valeur reste saisissable et persistée (rendu 3D), mais n’entre jamais dans la demande', async () => {
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    for (const [cle, valeur] of Object.entries({ ...SAISIE, penteTerrainDeg: '15' })) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
    expect(screen.getByTestId('cal-terrain-penteTerrainDeg').value).toBe('15')
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    expect(pose.mock.calls[0][0].demande.surfaces[0].pente_deg).toBe(0)
    expect(documentTerrain({ ...SAISIE, penteTerrainDeg: '15' }, REPONSE).terrainSlopeDeg).toBe(15)
  })

  it('le champ terrain ne force PAS d’allée : vide ⇒ politique du moteur (aucun allee_m)', () => {
    expect(demandeMoteur({ ...SAISIE, alleeM: '' }).parametres.allee_m).toBeUndefined()
    expect(demandeMoteur({ ...SAISIE, alleeM: '0' }).parametres.allee_m).toBe(0)
  })
})

/* ENF19 — le tracé partagé du terrain et de l'ombrière (`TracePlanPose`) : les
   `data-testid` restent ceux de CHAQUE écran (passés en `ids`), la cote du pas
   n'existe que si l'écran en fournit les identifiants, et la ligne d'emprise
   reprend le compte du SERVICE (`champ`), jamais le nombre de formes dessinées. */
describe('TracePlanPose (ENF19)', () => {
  afterEach(() => { cleanup() })

  const VUE_TRACE = planVue2D({
    contourM: [[0, 0], [30, 0], [30, 12], [0, 12]],
    tables: [
      { cx: 3, cy: 2, largeurM: 4, profondeurM: 2 },
      { cx: 9, cy: 7, largeurM: 4, profondeurM: 2 },
      { cx: 15, cy: 12, largeurM: 4, profondeurM: 2 },
    ],
    rangees: [{ y0: 2 }, { y0: 7 }, { y0: 12 }],
    pasM: 5,
    compteModules: 18,
  })
  const CHAMP_TRACE = { empriseTablesM2: 24, modules: 18 }
  const IDS_TRACE = {
    svg: 'x-svg', contour: 'x-contour', rangee: 'x-rangee', table: 'x-table', cote: 'x-cote', emprise: 'x-emprise',
  }
  const IDS_TRACE_PAS = { ...IDS_TRACE, traitPas: 'x-trait-pas', cotePas: 'x-cote-pas' }

  const monterTrace = (ids = IDS_TRACE, champ = CHAMP_TRACE) => render(
    <TracePlanPose vue={VUE_TRACE} champ={champ} ids={ids} nom="travée" titre="Ombrière en plan" />,
  )

  describe('TracePlanPose — le dessin du plan', () => {
    it('un contour, une ligne par rangée, une forme par table, une cote par côté', () => {
      monterTrace()
      expect(screen.getAllByTestId('x-contour')).toHaveLength(1)
      expect(screen.getAllByTestId('x-rangee')).toHaveLength(3)
      expect(screen.getAllByTestId('x-table')).toHaveLength(3)
      expect(screen.getAllByTestId('x-cote')).toHaveLength(4)
    })

    it('le texte alternatif nomme l’écran et compte les formes posées', () => {
      monterTrace()
      expect(screen.getByTestId('x-svg'))
        .toHaveAttribute('aria-label', 'Ombrière en plan — 3 travée(s) posée(s) par le moteur')
    })

    it('sans identifiants de pas, aucune cote de pas n’est tracée', () => {
      monterTrace()
      expect(screen.queryByTestId('x-trait-pas')).not.toBeInTheDocument()
      expect(screen.queryByTestId('x-cote-pas')).not.toBeInTheDocument()
    })

    it('avec les identifiants de pas, le pas MESURÉ est coté', () => {
      monterTrace(IDS_TRACE_PAS)
      expect(screen.getByTestId('x-trait-pas')).toBeInTheDocument()
      expect(screen.getByTestId('x-cote-pas').textContent).toBe(formatCote(5))
    })
  })

  describe('TracePlanPose — la ligne d’emprise', () => {
    it('reprend l’emprise et le compte de modules du service', () => {
      monterTrace()
      const ligne = screen.getByTestId('x-emprise')
      expect(ligne).toHaveTextContent(/3 travée\(s\) dessinée\(s\) — emprise/)
      expect(ligne).toHaveTextContent(/18 module\(s\) posé\(s\) par le moteur\./)
    })

    it('compte de modules absent : « — », jamais le nombre de formes', () => {
      monterTrace(IDS_TRACE, { empriseTablesM2: 24, modules: null })
      expect(screen.getByTestId('x-emprise')).toHaveTextContent(/— module\(s\) posé\(s\) par le moteur\./)
    })
  })
})

/* ── ACAL609 — la latitude part avec la pose ; l'entraxe calculé est dit ; l'allée trop serrée alerte ── */

describe('ACAL609 — espacement anti-ombrage du champ au sol', () => {
  const ANTI = exempleContrat('calepinage', 'pose', 'exemple_sol').anti_ombrage
  const REPONSE_SOL = exempleContrat('calepinage', 'pose', 'exemple_sol')
  const avecEpingle = () => layout.mockResolvedValue({
    data: { roof_layout: { zones: [{ id: 'PAN-A' }], pin: { lat: 30.4, lng: -7.6 } }, empreinte_document: 'E0' },
  })
  const saisir = async () => {
    await waitFor(() => expect(layout).toHaveBeenCalled())
    await screen.findByTestId('cal-terrain-largeurM')
    await waitFor(() => expect(screen.getByTestId('cal-terrain-calculer').disabled).toBe(false))
    for (const [cle, valeur] of Object.entries(SAISIE)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: valeur } })
    }
  }

  it('épingle ⇒ le corps porte `sol` HORS de `demande` ; `allee_m` reste absent', async () => {
    avecEpingle()
    pose.mockResolvedValue({ data: REPONSE_SOL })
    monter()
    await saisir()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    const corps = pose.mock.calls[0][0]
    expect(corps.sol).toEqual({ latitude_deg: 30.4 })
    expect(corps.demande.parametres).not.toHaveProperty('allee_m')
    expect(corps.demande).not.toHaveProperty('sol')
    expect((await screen.findByTestId('cal-terrain-entraxe-calcule')).textContent)
      .toBe('Entraxe calculé contre l’ombre d’hiver : 5,9 m (latitude 30,4°)')
    expect(screen.queryByTestId('cal-terrain-alerte-ombrage')).toBeNull()
  })

  it('sans épingle ⇒ aucun `sol` envoyé, et l’écran le dit', async () => {
    monter()
    await saisir()
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    await waitFor(() => expect(pose).toHaveBeenCalled())
    expect(pose.mock.calls[0][0]).not.toHaveProperty('sol')
    expect(screen.getByTestId('cal-terrain-epingle-absente').textContent)
      .toContain('Épingle du site absente : posez-la sur la carte pour calculer l’espacement anti-ombrage')
  })

  it('ALLEE_SAISIE sous le calculé ⇒ alerte nommant les deux entraxes ; égal ⇒ aucune alerte', () => {
    const serre = { ...ANTI, politique: 'ALLEE_SAISIE', entraxe_applique_m: 4.921 }
    expect(alerteOmbrageMutuel(serre)).toBe(
      'Rangées trop serrées : chaque rangée ombre la suivante à 10 h solaire au solstice d’hiver '
      + '(heure de dimensionnement du pas). Entraxe saisi 4,9 m, entraxe calculé 5,9 m (latitude 30,4°).')
    expect(alerteOmbrageMutuel({ ...serre, entraxe_applique_m: ANTI.entraxe_calcule_m })).toBeNull()
    expect(alerteOmbrageMutuel({ ...serre, entraxe_applique_m: 7 })).toBeNull()
    expect(alerteOmbrageMutuel(ANTI)).toBeNull()
    expect(alerteOmbrageMutuel(null)).toBeNull()
    expect(ligneEntraxeCalcule({ ...ANTI, politique: 'ALLEE_SAISIE' })).toBeNull()
  })

  it('l’écran montre l’alerte ; le bouton vide l’allée et relance le calcul', async () => {
    avecEpingle()
    const serre = { ...REPONSE_SOL, anti_ombrage: { ...ANTI, politique: 'ALLEE_SAISIE', entraxe_applique_m: 4.921 } }
    pose.mockResolvedValueOnce({ data: serre }).mockResolvedValue({ data: REPONSE_SOL })
    monter()
    await saisir()
    fireEvent.change(screen.getByTestId('cal-terrain-alleeM'), { target: { value: '0.6' } })
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    expect((await screen.findByTestId('cal-terrain-alerte-ombrage')).getAttribute('role')).toBe('alert')
    expect(pose.mock.calls[0][0].demande.parametres.allee_m).toBe(0.6)
    fireEvent.click(screen.getByTestId('cal-terrain-utiliser-entraxe'))
    await waitFor(() => expect(pose).toHaveBeenCalledTimes(2))
    expect(pose.mock.calls[1][0].demande.parametres).not.toHaveProperty('allee_m')
    expect(screen.getByTestId('cal-terrain-alleeM').value).toBe('')
    await waitFor(() => expect(screen.queryByTestId('cal-terrain-alerte-ombrage')).toBeNull())
  })
})

/* ── ACAL610 — le kWc du champ au sol est affiché ── */

describe('ACAL610 — puissance du champ au sol', () => {
  const calculer = async (reponse, puissance) => {
    pose.mockResolvedValue({ data: reponse })
    monter()
    await waitFor(() => expect(layout).toHaveBeenCalled())
    for (const [cle, valeur] of Object.entries(SAISIE)) {
      const champ = screen.queryByTestId(`cal-terrain-${cle}`)
      if (champ) fireEvent.change(champ, { target: { value: cle === 'puissanceWc' && puissance !== undefined ? puissance : valeur } })
    }
    fireEvent.click(screen.getByTestId('cal-terrain-calculer'))
    return screen.findByTestId('cal-terrain-kwc')
  }
  const plans = (modules) => [{ ...REPONSE.plans[0], modules }]

  it('`kwc` du moteur ⇒ la cellule le montre (124,96)', async () => {
    const cellule = await calculer({ ...REPONSE, kwc: 124.96, plans: plans(176) })
    expect(cellule.textContent).toContain('124,96')
    expect(cellule.textContent).toContain('Puissance du champ (modules posés × puissance saisie)')
  })

  it('`kwc` absent ⇒ modules × puissance saisie ÷ 1 000 (176 × 710 Wc = 124,96)', async () => {
    const { kwc: _omis, ...sansKwc } = REPONSE
    const cellule = await calculer({ ...sansKwc, plans: plans(176) }, '710')
    expect(cellule.textContent).toContain('124,96')
  })

  it('ni `kwc` ni puissance exploitable ⇒ « — » et « Puissance non calculable », jamais 0', async () => {
    const { kwc: _omis, ...sansKwc } = REPONSE
    const cellule = await calculer({ ...sansKwc, plans: plans(176) }, '0')
    expect(cellule.textContent).toContain('—')
    expect(cellule.textContent).toContain('Puissance non calculable')
    expect(cellule.textContent).not.toMatch(/(^|\s)0(\s|$)/)
  })
})
