// AVIS44 — annotation des photos de visite : géométrie pure (mêmes fractions
// que le serveur), couche rendue par-dessus la photo, éditeur qui envoie la
// couche entière (jamais l'image) et lecture seule sans outil.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const { annoterVisitePhoto } = vi.hoisted(() => ({ annoterVisitePhoto: vi.fn() }))
vi.mock('../../api/visitesApi', () => ({
  default: { annoterVisitePhoto: (...a) => annoterVisitePhoto(...a) },
}))

import { PhotoAnnotee, PhotoAnnotationEditeur } from './PhotoAnnotation'
import {
  pointNormalise, formeTerminee, pointeFleche, COULEURS_ANNOTATION, OUTILS_ANNOTATION,
} from './annotationPhoto'

const ANNOTATION = {
  version: 1,
  formes: [
    { type: 'fleche', couleur: 'rouge', points: [[0.1, 0.1], [0.5, 0.5]] },
    { type: 'texte', couleur: 'noir', points: [[0.2, 0.8]], texte: 'Fissure' },
  ],
}
const PHOTO = { id: 7, url: '/p.jpg', filename: 'toit.jpg', annotation: ANNOTATION }

beforeEach(() => annoterVisitePhoto.mockReset())
afterEach(cleanup)

describe('géométrie de l’annotation', () => {
  it('ramène un point du pointeur en fractions bornées de l’image', () => {
    const rect = { left: 10, top: 20, width: 200, height: 100 }
    expect(pointNormalise(110, 70, rect)).toEqual([0.5, 0.5])
    expect(pointNormalise(-50, 500, rect)).toEqual([0, 1])
  })

  it('ignore les formes vides, garde les deux bouts d’une flèche', () => {
    expect(formeTerminee({ type: 'fleche', points: [[0.2, 0.2], [0.2, 0.2]] })).toBeNull()
    expect(formeTerminee({ type: 'trait', points: [[0.2, 0.2]] })).toBeNull()
    expect(formeTerminee({ type: 'texte', points: [[0.2, 0.2]], texte: '  ' })).toBeNull()
    expect(formeTerminee({ type: 'fleche', points: [[0.1, 0.1], [0.3, 0.3], [0.6, 0.6]] }).points)
      .toEqual([[0.1, 0.1], [0.6, 0.6]])
    expect(formeTerminee({ type: 'texte', points: [[0.2, 0.2]], texte: ' Ici ' }).texte).toBe('Ici')
  })

  it('pointe de flèche symétrique autour de l’axe', () => {
    const [g, d] = pointeFleche([0, 0], [100, 0], 10)
    expect(g[0]).toBeCloseTo(d[0])
    expect(g[1]).toBeCloseTo(-d[1])
    expect(g[0]).toBeLessThan(100)
  })

  it('palette et outils nommés (jamais une couleur seule)', () => {
    expect(COULEURS_ANNOTATION.map((c) => c.code)).toEqual(['rouge', 'jaune', 'blanc', 'noir', 'bleu'])
    expect(OUTILS_ANNOTATION.map((o) => o.code)).toEqual(['fleche', 'cercle', 'trait', 'texte'])
    COULEURS_ANNOTATION.forEach((c) => expect(c.libelle).toBeTruthy())
  })
})

describe('PhotoAnnotee', () => {
  it('pose la couche par-dessus la photo une fois l’image chargée', () => {
    render(<PhotoAnnotee photo={PHOTO} />)
    expect(screen.queryByTestId('couche-annotation')).toBeNull()
    fireEvent.load(screen.getByAltText('toit.jpg'))
    const couche = screen.getByTestId('couche-annotation')
    expect(couche.querySelector('line')).not.toBeNull()
    expect(couche.textContent).toContain('Fissure')
  })

  it('aucune couche pour une photo sans annotation', () => {
    render(<PhotoAnnotee photo={{ ...PHOTO, annotation: null }} />)
    fireEvent.load(screen.getByAltText('toit.jpg'))
    expect(screen.queryByTestId('couche-annotation')).toBeNull()
  })
})

describe('PhotoAnnotationEditeur', () => {
  it('« Tout effacer » puis enregistrer envoie une couche vide, jamais l’image', async () => {
    annoterVisitePhoto.mockResolvedValue({ data: { id: 3 } })
    const onEnregistre = vi.fn()
    render(
      <PhotoAnnotationEditeur
        visiteId={3} photo={PHOTO} titre="Toiture" onFermer={vi.fn()} onEnregistre={onEnregistre}
      />,
    )
    const enregistrer = screen.getByRole('button', { name: 'Enregistrer l’annotation' })
    expect(enregistrer).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: /Tout effacer/ }))
    await userEvent.click(enregistrer)
    expect(annoterVisitePhoto).toHaveBeenCalledWith(3, 7, [])
    expect(onEnregistre).toHaveBeenCalledWith({ id: 3 })
  })

  it('« Annuler le dernier » retire la dernière forme seulement', async () => {
    annoterVisitePhoto.mockResolvedValue({ data: {} })
    render(<PhotoAnnotationEditeur visiteId={3} photo={PHOTO} titre="Toiture" onFermer={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: /Annuler le dernier/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Enregistrer l’annotation' }))
    expect(annoterVisitePhoto).toHaveBeenCalledWith(3, 7, [ANNOTATION.formes[0]])
  })

  it('outils et couleurs nommés, pressés un à la fois', async () => {
    render(<PhotoAnnotationEditeur visiteId={3} photo={PHOTO} titre="Toiture" onFermer={vi.fn()} />)
    const cercle = screen.getByRole('button', { name: /Cercle/ })
    await userEvent.click(cercle)
    expect(cercle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Flèche/ })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: /Jaune/ })).toBeInTheDocument()
  })

  it('« Supprimer » vit en haut, avant la photo, loin de « Fermer » (T17)', async () => {
    const onSupprimer = vi.fn()
    render(
      <PhotoAnnotationEditeur
        visiteId={3} photo={PHOTO} titre="Toiture" onFermer={vi.fn()} onSupprimer={onSupprimer}
      />,
    )
    const supprimer = screen.getByRole('button', { name: 'Supprimer la photo toit.jpg' })
    const zone = screen.getByTestId('zone-annotation')
    const fermer = screen.getByRole('button', { name: 'Fermer' })
    expect(supprimer.compareDocumentPosition(zone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(zone.compareDocumentPosition(fermer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(supprimer).not.toHaveFocus()
    await userEvent.click(supprimer)
    expect(onSupprimer).toHaveBeenCalledTimes(1)
  })

  it('lecture seule : la photo et sa couche, aucun outil ni enregistrement', () => {
    render(<PhotoAnnotationEditeur visiteId={3} photo={PHOTO} titre="Toiture" lectureSeule onFermer={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /Flèche/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Enregistrer l’annotation' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Fermer' })).toBeInTheDocument()
  })
})
