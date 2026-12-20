import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

/* ============================================================================
   CALX121 — LE PANNEAU « COUPE ».
   ----------------------------------------------------------------------------
   CE QUE CE TEST TIENT :
     * le document `roof_layout` est lu via `GET .../layout/` (MÊME source que
       `CourseSoleil.jsx`), jamais `builderApi` ;
     * un pan sans géométrie posée (moins de deux rangées) affiche « non
       calculée » avec le motif exact — jamais un dessin inventé ;
     * un pan sans géométrie du tout affiche l'état vide, jamais la coupe ;
     * une géométrie complète dessine le SVG et publie les cinq valeurs
       (inclinaison, pas, hauteur hors-tout, rayon solaire, longueur d'ombre).
   ========================================================================== */

const layout = vi.fn()
const explications = vi.fn()
vi.mock('../../../api/calepinageApi', () => ({
  default: { calepinages: { layout: (...a) => layout(...a), explications: (...a) => explications(...a) } },
}))

const { default: OngletCoupeRangees } = await import('./OngletCoupeRangees')

const rendre = () => render(
  <MemoryRouter><OngletCoupeRangees calepinageId={1} /></MemoryRouter>,
)

/** Trois panneaux d'une même rangée, à `cy` fixe (mêmes coordonnées que le
 *  document `roof_layout`, ENU mètres). */
function rangee(cy) {
  return [-1, 0, 1].map((cx) => ({ cx, cy }))
}

/** Le catalogue `modules[]` du document : le module posé sur le pan `z1`. */
const MODULES = [{
  id: 'm1', produitId: 1, libelle: 'Module d’essai 550 Wc', longueurMm: 2279, largeurMm: 1134,
  epaisseurMm: 30, poidsKg: 28, pmaxWc: 550, source: 'fiche produit',
}]

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup() })

/** Deux rangées posées sur `z1` (pas de 2,5 m) : la coupe est calculable. */
const servirGeometrieComplete = () => layout.mockResolvedValue({
  data: {
    roof_layout: {
      activeAreaId: 'z1',
      pin: { lat: 33.5, lng: -7.6 },
      modules: MODULES,
      zones: [{
        id: 'z1',
        geometry: {
          moduleId: 'm1',
          tiltDeg: 13,
          flush: false,
          azimuthDeg: 180,
          panels: [...rangee(0), ...rangee(-2.5)],
        },
      }],
    },
  },
})

describe('CALX121 — géométrie complète : la coupe est dessinée', () => {
  it('publie les cinq valeurs lues de la géométrie déjà posée', async () => {
    servirGeometrieComplete()
    rendre()

    expect(await screen.findByTestId('cal-coupe-svg')).toBeInTheDocument()
    expect(screen.getByTestId('cal-coupe-inclinaison')).toHaveTextContent('13')
    expect(screen.getByTestId('cal-coupe-pas')).toHaveTextContent('2,5')
    expect(screen.getByTestId('cal-coupe-hauteur')).toBeInTheDocument()
    expect(screen.getByTestId('cal-coupe-rayon-solaire-valeur')).toBeInTheDocument()
    expect(screen.getByTestId('cal-coupe-longueur-ombre')).toBeInTheDocument()
    // Deux rangées dessinées, à l'échelle du pas mesuré.
    expect(screen.getByTestId('cal-coupe-rangee-0')).toBeInTheDocument()
    expect(screen.getByTestId('cal-coupe-rangee-1')).toBeInTheDocument()
  })

  it('le schéma écrit « pas 2,50 m » à la française, comme la grille', async () => {
    servirGeometrieComplete()
    rendre()
    expect(await screen.findByTestId('cal-coupe-cote-pas')).toHaveTextContent(/^pas 2,50 m$/)
    expect(screen.getByTestId('cal-coupe-svg').getAttribute('aria-label')).toMatch(/pas 2,50 m$/)
    expect(screen.getByTestId('cal-coupe-svg').textContent).toMatch(/ombre \d+,\d{2} m/)
  })

  it('n’avertit pas d’un ombrage entre rangées quand le pas mesuré l’évite', async () => {
    layout.mockResolvedValue({
      data: {
        roof_layout: {
          activeAreaId: 'z1',
          pin: { lat: 33.5, lng: -7.6 },
          modules: MODULES,
          zones: [{
            id: 'z1',
            geometry: {
              moduleId: 'm1',
              tiltDeg: 13,
              flush: false,
              azimuthDeg: 180,
              // Pas large : bien au-delà de l'empreinte + l'ombre de conception.
              panels: [...rangee(0), ...rangee(-4)],
            },
          }],
        },
      },
    })
    rendre()
    await screen.findByTestId('cal-coupe-svg')
    expect(screen.queryByTestId('cal-coupe-alerte-ombrage')).not.toBeInTheDocument()
  })
})

describe('CALX121 — géométrie insuffisante : état « non calculée », jamais un dessin inventé', () => {
  it('une seule rangée posée : le pas n’est pas mesurable', async () => {
    layout.mockResolvedValue({
      data: {
        roof_layout: {
          activeAreaId: 'z1',
          pin: { lat: 33.5, lng: -7.6 },
          zones: [{ id: 'z1', geometry: { tiltDeg: 13, flush: false, azimuthDeg: 180, panels: rangee(0) } }],
        },
      },
    })
    rendre()

    expect(await screen.findByTestId('cal-coupe-non-calculee')).toHaveTextContent('Moins de deux rangées')
    expect(screen.queryByTestId('cal-coupe-svg')).not.toBeInTheDocument()
  })

  it('aucun pan tracé : état vide, jamais « non calculée »', async () => {
    layout.mockResolvedValue({
      data: { roof_layout: { activeAreaId: null, pin: null, zones: [] } },
    })
    rendre()

    expect(await screen.findByTestId('cal-coupe-vide')).toBeInTheDocument()
    expect(screen.queryByTestId('cal-coupe-svg')).not.toBeInTheDocument()
    expect(screen.queryByTestId('cal-coupe-non-calculee')).not.toBeInTheDocument()
  })
})

describe('CALX121 — le serveur refuse la lecture', () => {
  it('affiche le message d’erreur, jamais une coupe muette', async () => {
    layout.mockRejectedValue(new Error('réseau'))
    rendre()

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger la conception.')
  })
})

describe('ACAL876 — le « ? » de la coupe des rangées', () => {
  it('inclinaison, pas, hauteur et longueur d’ombre portent un « ? » ; aucun chiffre de la coupe sans explication', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const userEvent = (await import('@testing-library/user-event')).default
    const { fichierContrat } = await import('../../../test/fixtures/contractSamples')
    const { chiffresSansGrandeur } = await import('../commun/useExplications')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    explications.mockResolvedValue({ data: { entrees: registre } })
    servirGeometrieComplete()
    rendre()
    await screen.findByTestId('cal-coupe-svg')

    for (const cle of ['inclinaison', 'pas_rangees', 'hauteur_hors_tout', 'longueur_ombre', 'rayon_solaire']) {
      expect(document.querySelector(`[data-grandeur="toit.${cle}"]`), cle).not.toBeNull()
    }
    expect(chiffresSansGrandeur(screen.getByTestId('cal-coupe-panel'))).toEqual([])
    await userEvent.click(document.querySelector('[data-grandeur="toit.pas_rangees"]'))
    expect(await screen.findByText(registre.find((e) => e.cle === 'toit.pas_rangees').phrase)).toBeInTheDocument()
  })

  it('ACAL876 — la bulle du pas dit la distance entre deux rangées, l’ombre et l’heure de conception servie', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const userEvent = (await import('@testing-library/user-event')).default
    const { fichierContrat } = await import('../../../test/fixtures/contractSamples')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    explications.mockResolvedValue({ data: { entrees: registre } })
    servirGeometrieComplete()
    rendre()
    await screen.findByTestId('cal-coupe-svg')
    await userEvent.click(document.querySelector('[data-grandeur="toit.pas_rangees"]'))
    const phrase = registre.find((e) => e.cle === 'toit.pas_rangees').phrase
    const affichee = await screen.findByText(phrase)
    const texte = affichee.textContent.toLowerCase()
    expect(texte).toContain('distance entre deux rangées')
    expect(texte).toContain("la rangée avant ne fasse pas d'ombre à celle de derrière")
    expect(texte).toContain("à l'heure de conception servie")
    expect(texte).not.toMatch(/\d/)
  })

  it('ACAL876 — la carte « Recommandation » porte un « ? » par grandeur ; la couverture dit production contre consommation', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const userEvent = (await import('@testing-library/user-event')).default
    const { fichierContrat } = await import('../../../test/fixtures/contractSamples')
    const { default: InspecteurBuilder } = await import('./InspecteurBuilder')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    explications.mockResolvedValue({ data: { entrees: registre } })
    const { container } = render(<MemoryRouter><InspecteurBuilder /></MemoryRouter>)
    const attendues = {
      'rp9-reco-kwc': 'toit.reco_puissance',
      'rp9-reco-panels': 'toit.reco_panneaux',
      'rp9-reco-prod': 'toit.reco_production',
      'rp9-reco-cover': 'toit.reco_couverture',
      'rp9-reco-savings': 'toit.reco_economies',
    }
    for (const [id, cle] of Object.entries(attendues)) {
      const ligne = container.querySelector(`[id="${id}"]`).parentElement
      await vi.waitFor(() => expect(ligne.querySelector(`[data-grandeur="${cle}"]`), id).not.toBeNull())
    }
    await userEvent.click(container.querySelector('[data-grandeur="toit.reco_couverture"]'))
    const phrase = registre.find((e) => e.cle === 'toit.reco_couverture').phrase
    const texte = (await screen.findByText(phrase)).textContent
    expect(texte).toMatch(/produite/)
    expect(texte).toMatch(/consommation/)
    expect(texte).not.toMatch(/\d/)
  })
  it('ACAL876 C8 — le panneau de pose rend un « ? » toit.pose_* à côté de chacun de ses quatre compteurs', async () => {
    const { readFileSync } = await import('node:fs')
    const { join } = await import('node:path')
    const userEvent = (await import('@testing-library/user-event')).default
    const { fichierContrat } = await import('../../../test/fixtures/contractSamples')
    const { default: BuilderPose } = await import('./BuilderPose')
    const registre = JSON.parse(readFileSync(
      join(fichierContrat('calepinage', 'x'), '..', '..', 'data', 'explications.json'), 'utf8')).entrees
    explications.mockResolvedValue({ data: { entrees: registre } })
    const { container } = render(<MemoryRouter><BuilderPose /></MemoryRouter>)
    const attendues = {
      'rp9-layout-count': 'toit.pose_panneaux',
      'rp9-layout-kwc': 'toit.pose_puissance',
      'rp9-layout-free': 'toit.pose_emplacements_libres',
      'rp9-layout-cover': 'toit.pose_couverture',
    }
    for (const [id, cle] of Object.entries(attendues)) {
      const ligne = container.querySelector(`[id="${id}"]`).parentElement
      await vi.waitFor(() => expect(ligne.querySelector(`[data-grandeur="${cle}"]`), id).not.toBeNull())
    }
    await userEvent.click(container.querySelector('[data-grandeur="toit.pose_couverture"]'))
    const phrase = registre.find((e) => e.cle === 'toit.pose_couverture').phrase
    // Lot 64 (rejeu) — le compteur s'appelle « Posés ÷ à poser » dans l'ERP : la bulle explique CE rapport, pas la couverture de la consommation.
    const texte = (await screen.findByText(phrase)).textContent
    expect(texte).toMatch(/posés/)
    expect(texte).toMatch(/à poser/)
    expect(texte).not.toMatch(/consommation/)
  })
})
