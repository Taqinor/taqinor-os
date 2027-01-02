import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import CoordonneesSociete from './CoordonneesSociete'

afterEach(cleanup)

describe('PT-40 — qui envoie cette page', () => {
  it('nom, adresse et téléphone à toucher', () => {
    render(<CoordonneesSociete societe={{ nom: 'Soleil Atlas', adresse: '12, rue des Exemples', telephone: '+212 5 22 00 00 00' }} />)
    expect(screen.getByText('Soleil Atlas')).toBeInTheDocument()
    expect(screen.getByText('12, rue des Exemples')).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', 'tel:+212522000000')
  })

  it('une information non saisie ne laisse ni ligne ni lien vide ; sans rien, rien', () => {
    const { container, rerender } = render(<CoordonneesSociete societe={{ nom: 'Soleil Atlas', adresse: null, telephone: null }} />)
    expect(container.querySelectorAll('span')).toHaveLength(1)
    expect(screen.queryByRole('link')).toBeNull()
    for (const societe of [null, { nom: null }, {}]) {
      rerender(<CoordonneesSociete societe={societe} />)
      expect(container).toBeEmptyDOMElement()
    }
  })
})
