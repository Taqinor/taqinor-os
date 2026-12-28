// Nouveau fichier car : les signes communs de la maquette sont des composants neufs
// (features/crm/signes/), sans test existant à étendre.
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import PastilleRetard, { SEUIL_RETARD_FORT } from './PastilleRetard'

describe('PastilleRetard', () => {
  it.each([0, null, undefined])('ne montre rien à %s', (jours) => {
    const { container } = render(<PastilleRetard jours={jours} />)
    expect(container).toBeEmptyDOMElement()
  })

  it.each([
    [1, false, 'En retard de 1 jour ouvré'],
    [4, false, 'En retard de 4 jours ouvrés'],
    [5, true, 'En retard de 5 jours ouvrés'],
    [12, true, 'En retard de 12 jours ouvrés'],
  ])('%s jours : chiffre du serveur, soutenue = %s', (jours, fort, phrase) => {
    render(<PastilleRetard jours={jours} />)
    const pastille = screen.getByTitle(phrase)
    expect(screen.getByText(`${jours} j`)).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText(phrase)).toHaveClass('sr-only')
    expect(pastille.classList.contains('sg-jr-fort')).toBe(fort)
  })

  it('le seuil est de 5 jours ouvrés', () => {
    expect(SEUIL_RETARD_FORT).toBe(5)
  })
})
