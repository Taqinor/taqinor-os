import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContexteCoque } from '../../../features/installations/coque/contexteCoque'
import VueEtatChantiers from './VueEtatChantiers'

afterEach(cleanup)

// Tour 5 (C5-7) — dans le cadre du module, un nombre ne reste jamais seul.
describe('VueEtatChantiers · titre du Commercial', () => {
  it.each([[0, '0 chantier'], [1, '1 chantier'], [2, '2 chantiers']])('%i : « %s »', (n, texte) => {
    const items = Array.from({ length: n }, (_, i) => ({ id: i + 1, reference: `CH-${i}`, client_nom: 'X', statut_display: 'Signé' }))
    render(<ContexteCoque.Provider value={{ plein: true }}><VueEtatChantiers items={items} onOpen={vi.fn()} /></ContexteCoque.Provider>)
    expect(screen.getByText(texte)).not.toHaveClass('sr-only')
  })
})
