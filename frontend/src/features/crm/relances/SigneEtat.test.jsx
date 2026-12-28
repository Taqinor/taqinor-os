// Nouveau fichier car : le signe d'état est propre au suivi et n'avait pas de fichier de test à lui.
import { describe, it, expect, afterEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import SigneEtat from './SigneEtat'

afterEach(cleanup)

describe('Signe d’état', () => {
  it.each([
    ['regler', 'à régler'],
    ['surveiller', 'à surveiller'],
    ['ok', 'tout va bien'],
  ])('%s : toujours avec le mot, et sa propre forme', (etat, mot) => {
    render(<SigneEtat etat={etat} />)
    expect(screen.getByText(mot)).toHaveClass(`cs-signe--${etat}`)
  })

  it('un texte précis remplace le mot ; un état inconnu n’écrit rien', () => {
    render(<SigneEtat etat="regler">3 points à voir</SigneEtat>)
    expect(screen.getByText('3 points à voir')).toHaveClass('cs-signe--regler')
    cleanup()
    const { container } = render(<SigneEtat etat="toString" />)
    expect(container).toBeEmptyDOMElement()
  })
})
