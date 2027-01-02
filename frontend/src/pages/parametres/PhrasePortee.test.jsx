import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { BoutonEnregistrer, PhrasePortee } from './SectionEnregistrement'
import { PORTEE_REGLAGES } from './porteeReglages'

/* TP-40 — la portée d'un réglage, dite à côté du bouton. Chaque phrase est
   prouvée par le test serveur nommé dans `porteeReglages.js`. */
describe('PhrasePortee', () => {
  afterEach(cleanup)

  it('affiche toutes les phrases de la section', () => {
    render(<PhrasePortee section="societe" />)
    PORTEE_REGLAGES.societe.forEach((p) => expect(screen.getByText(p)).toBeInTheDocument())
  })

  it('une portée non établie n’affiche rien', () => {
    const { container } = render(<PhrasePortee section="stock" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('suit le bouton : absente en lecture seule', () => {
    const { rerender } = render(<BoutonEnregistrer portee="societe" />)
    expect(screen.getByTestId('portee-societe')).toBeInTheDocument()
    rerender(<BoutonEnregistrer portee="societe" lectureSeule />)
    expect(screen.queryByTestId('portee-societe')).toBeNull()
  })

  it('aucune phrase ne porte de tiret long', () => {
    expect(Object.values(PORTEE_REGLAGES).flat().filter((p) => p.includes('—'))).toEqual([])
  })
})
