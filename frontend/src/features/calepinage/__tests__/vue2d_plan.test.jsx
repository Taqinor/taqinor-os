import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'

/* ============================================================================
   CAL104 — VUE 2D PLAN + PLEIN ÉCRAN.
   ----------------------------------------------------------------------------
   Ce que ce fichier prouve :
     * le plan affiche le MÊME compte de modules que la 3D — et, s'il diverge, il
       le DIT au lieu de choisir un chiffre ;
     * les COTES affichées sont les longueurs réelles reçues, pas des mesures
       refaites à l'écran ;
     * le plein écran est RÉVERSIBLE et ne démonte rien (donc ne perd ni
       sélection ni historique) ;
     * sans contour fermé, l'écran le dit au lieu de dessiner un plan inventé.
   ========================================================================== */

import Vue2DPlan from '../Vue2DPlan'
import { formatCote, milieu } from '../plan2d'
// CALX111 câblage — la mémoire de numérotation du builder, lue par la vue plan.
import { definirSaisie, poserPansCables, registreAtelier, reinitialiserNumerotation } from '@roofpro/numerotation'

/** Plan factice, tel que `projectPlanView` le rend (déjà projeté). */
const PLAN = {
  outline: [
    [0, 0],
    [100, 0],
    [100, 60],
    [0, 60],
  ],
  panels: [
    [
      [10, 10],
      [30, 10],
      [30, 40],
      [10, 40],
    ],
    [
      [40, 10],
      [60, 10],
      [60, 40],
      [40, 40],
    ],
  ],
  pxPerM: 10,
  spanEastWestM: 10,
  spanNorthSouthM: 6,
  cotes: [
    { lengthM: 10, from: [0, 0], to: [100, 0] },
    { lengthM: 6, from: [100, 0], to: [100, 60] },
    { lengthM: 10, from: [100, 60], to: [0, 60] },
    { lengthM: 6, from: [0, 60], to: [0, 0] },
  ],
  panelCount: 2,
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('CAL104 — cotes et compte', () => {
  it('une cote est formatée en mètres, jamais réinventée', () => {
    expect(formatCote(10)).toBe('10,00 m')
    expect(formatCote(6.125)).toBe('6,13 m')
    expect(formatCote(undefined)).toBe('—')
  })

  it('le milieu d’un segment porte l’étiquette', () => {
    expect(milieu([0, 0], [100, 60])).toEqual([50, 30])
  })

  it('le plan affiche le compte de modules et les quatre cotes reçus', () => {
    render(<Vue2DPlan plan={PLAN} compte3d={2} />)
    expect(screen.getByTestId('v2d-compte').textContent).toBe('2')
    expect(screen.getAllByTestId('v2d-module')).toHaveLength(2)
    expect(screen.getAllByTestId('v2d-cote').map((n) => n.textContent)).toEqual([
      '10,00 m',
      '6,00 m',
      '10,00 m',
      '6,00 m',
    ])
    expect(screen.queryByTestId('v2d-divergence')).toBeNull()
  })

  it('ACAL511 — pan `existant` : contour hachuré et légende ; pan ordinaire : aucun motif', () => {
    const { unmount } = render(<Vue2DPlan plan={{ ...PLAN, existant: true }} compte3d={2} />)
    expect(screen.getByTestId('plan-hachure')).toBeTruthy()
    expect(screen.getByTestId('v2d-contour').getAttribute('fill')).toBe('url(#plan-hachure-existant)')
    expect(screen.getByTestId('v2d-legende-existant').textContent).toBe('Modules déjà en place')
    unmount()
    render(<Vue2DPlan plan={PLAN} compte3d={2} />)
    expect(screen.queryByTestId('plan-hachure')).toBeNull()
    expect(screen.queryByTestId('v2d-legende-existant')).toBeNull()
    expect(screen.getByTestId('v2d-contour').getAttribute('fill')).toBe('none')
  })

  it('si la 3D affiche un AUTRE compte, l’écran le dit au lieu de trancher', () => {
    render(<Vue2DPlan plan={PLAN} compte3d={7} />)
    const note = screen.getByTestId('v2d-divergence')
    expect(note.textContent).toContain('7')
    // Le plan continue d'afficher SON compte, il n'invente pas celui de la 3D.
    expect(screen.getByTestId('v2d-compte').textContent).toBe('2')
  })

  it('sans contour fermé, rien n’est dessiné et l’écran le dit', () => {
    render(<Vue2DPlan plan={null} compte3d={0} />)
    expect(screen.getByTestId('v2d-vide')).toBeTruthy()
    expect(screen.queryByTestId('v2d-svg')).toBeNull()
  })
})

describe('CAL104 — plein écran réversible', () => {
  it('bascule et revient, sans jamais démonter la vue (ni sélection ni historique perdus)', async () => {
    const requestFullscreen = vi.fn().mockResolvedValue(undefined)
    const exitFullscreen = vi.fn().mockResolvedValue(undefined)
    render(<Vue2DPlan plan={PLAN} compte3d={2} />)
    const boite = screen.getByTestId('v2d-boite')
    boite.requestFullscreen = requestFullscreen
    document.exitFullscreen = exitFullscreen
    const svgAvant = screen.getByTestId('v2d-svg')

    await act(async () => {
      fireEvent.click(screen.getByTestId('v2d-plein-ecran'))
    })
    expect(requestFullscreen).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('v2d-boite').dataset.pleinEcran).toBe('1')

    await act(async () => {
      fireEvent.click(screen.getByTestId('v2d-plein-ecran'))
    })
    expect(screen.getByTestId('v2d-boite').dataset.pleinEcran).toBe('0')
    // MÊME nœud SVG du début à la fin : rien n'a été remonté.
    expect(screen.getByTestId('v2d-svg')).toBe(svgAvant)
  })

  it('navigateur sans API Fullscreen ⇒ repli plein cadre, toujours réversible', async () => {
    render(<Vue2DPlan plan={PLAN} compte3d={2} />)
    const boite = screen.getByTestId('v2d-boite')
    boite.requestFullscreen = undefined
    await act(async () => {
      fireEvent.click(screen.getByTestId('v2d-plein-ecran'))
    })
    expect(screen.getByTestId('v2d-boite').dataset.pleinEcran).toBe('1')
    await act(async () => {
      fireEvent.click(screen.getByTestId('v2d-plein-ecran'))
    })
    expect(screen.getByTestId('v2d-boite').dataset.pleinEcran).toBe('0')
  })
})

/* ============================================================================
   CALX111 câblage — les NUMÉROS de module du document s'affichent en vue plan.
   La décision reste PURE (`etiquettesPlan`) : ce fichier prouve seulement que la
   vue plan la CONSULTE, et qu'elle ne dessine rien sans elle.
   ========================================================================== */

/** Document tel que `serializeLayout` l'écrit une fois la numérotation en service. */
const DOCUMENT_NUMEROTE = {
  zones: [
    {
      id: 'area-1',
      geometry: {
        azimuthDeg: 180,
        numerotation: { depart: 1, sens: 'ligne' },
        panels: [
          { cx: 0, cy: 0, n: 1 },
          { cx: 2.4, cy: 0, n: 2 },
        ],
      },
    },
  ],
}

describe('CALX111 câblage — numéros de module en vue plan', () => {
  beforeEach(() => {
    reinitialiserNumerotation()
  })

  it('sans `panId`, le plan est celui d’aujourd’hui : aucune étiquette', () => {
    registreAtelier.absorberDocument(DOCUMENT_NUMEROTE)
    definirSaisie({ actif: true, depart: 1, sens: 'ligne' })
    render(<Vue2DPlan plan={PLAN} compte3d={2} />)
    expect(screen.queryAllByTestId('v2d-numero')).toHaveLength(0)
  })

  it('bascule « Numéroter » ÉTEINTE ⇒ aucune étiquette, même avec le pan désigné', () => {
    registreAtelier.absorberDocument(DOCUMENT_NUMEROTE)
    render(<Vue2DPlan plan={PLAN} compte3d={2} panId="area-1" />)
    expect(screen.queryAllByTestId('v2d-numero')).toHaveLength(0)
  })

  it('bascule allumée ⇒ chaque module porte le numéro que le DOCUMENT lui donne', () => {
    registreAtelier.absorberDocument(DOCUMENT_NUMEROTE)
    definirSaisie({ actif: true, depart: 1, sens: 'ligne' })
    render(<Vue2DPlan plan={PLAN} compte3d={2} panId="area-1" />)
    const numeros = screen.getAllByTestId('v2d-numero')
    expect(numeros.map((n) => n.textContent)).toEqual(['nº1', 'nº2'])
    // La position est le CENTRE du rectangle projeté (premier module : x 10→30, y 10→40).
    expect(numeros[0].getAttribute('x')).toBe('20')
    expect(numeros[0].getAttribute('y')).toBe('25')
  })

  it('pan câblé troué : le plan garde les numéros stockés, et la table lue après coup se voit au rendu suivant', () => {
    const troue = structuredClone(DOCUMENT_NUMEROTE)
    troue.zones[0].geometry.panels[1].n = 4
    registreAtelier.absorberDocument(troue)
    definirSaisie({ actif: true, depart: 1, sens: 'ligne' })
    const textes = () => screen.getAllByTestId('v2d-numero').map((n) => n.textContent)
    try {
      poserPansCables(new Set(['area-1']))
      const vue = render(<Vue2DPlan plan={PLAN} compte3d={2} panId="area-1" />)
      expect(textes()).toEqual(['nº1', 'nº4'])
      poserPansCables(new Set())
      vue.rerender(<Vue2DPlan plan={PLAN} compte3d={2} panId="area-1" />)
      expect(textes()).toEqual(['nº1', 'nº2'])
    } finally {
      poserPansCables(undefined)
    }
  })

  it('un pan que le document ne numérote pas ne reçoit aucune étiquette', () => {
    registreAtelier.absorberDocument(DOCUMENT_NUMEROTE)
    definirSaisie({ actif: true, depart: 1, sens: 'ligne' })
    render(<Vue2DPlan plan={PLAN} compte3d={2} panId="area-inconnue" />)
    expect(screen.queryAllByTestId('v2d-numero')).toHaveLength(0)
  })
})
