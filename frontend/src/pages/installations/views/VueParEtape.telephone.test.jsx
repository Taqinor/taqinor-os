import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// Tour 3 — « Mes chantiers » au téléphone ne s'ouvre plus sur des colonnes vides.
vi.mock('../../../hooks/useEstTelephone', () => ({ default: vi.fn(() => true) }))
import useEstTelephone from '../../../hooks/useEstTelephone'
import { VueParEtape } from './KanbanView'

const POSE = { id: 1, reference: 'CH-1', client_nom: 'Usine Atlas', statut: 'en_cours' }
const monter = (props) => render(<MemoryRouter><VueParEtape onOpen={vi.fn()} onChangeStatus={vi.fn()} {...props} /></MemoryRouter>)
// Chaque colonne à 200 px de la précédente : jsdom ne met rien en page.
const poser = () => vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
  const i = this.classList.contains('cte-col') ? [...this.parentElement.children].indexOf(this) : 0
  return { left: i * 200, right: 0, top: 0, bottom: 0, width: 0, height: 0 }
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); useEstTelephone.mockReturnValue(true) })

describe('VueParEtape au téléphone', () => {
  it('s’ouvre sur la première étape qui a un chantier ; au bureau, rien ne bouge', () => {
    poser()
    const { container } = monter({ items: [POSE] })
    const board = container.querySelector('.cte-board')
    const rang = [...board.children].indexOf(container.querySelector('#cte-col-en_cours'))
    expect(rang).toBeGreaterThan(0)
    expect(board.scrollLeft).toBe(rang * 200)
    cleanup()
    useEstTelephone.mockReturnValue(false)
    expect(monter({ items: [POSE] }).container.querySelector('.cte-board').scrollLeft).toBe(0)
  })

  it('rien de confié : la phrase, une seule fois', () => {
    const texte = 'Aucun chantier ne vous est confié pour le moment.'
    monter({ items: [], aucun: texte, restreint: true })
    expect(screen.getAllByRole('status').filter((e) => e.textContent.startsWith('Aucun chantier'))).toHaveLength(1)
    expect(screen.getByText(texte)).toBeInTheDocument()
  })
})
