import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import InterventionLecteurSon from './InterventionLecteurSon'

afterEach(cleanup)

describe('P410-01 — jamais de lecteur muet', () => {
  it('le son refusé est remplacé par une phrase ; un autre son redonne un lecteur', () => {
    const { container, rerender } = render(<InterventionLecteurSon src="/a.webm" />)
    fireEvent.error(container.querySelector('audio'))
    expect(screen.getByText('Enregistrement impossible à lire ici.')).toBeInTheDocument()
    expect(container.querySelector('audio')).toBeNull()
    rerender(<InterventionLecteurSon src="/b.webm" />)
    expect(container.querySelector('audio')).not.toBeNull()
  })
})
