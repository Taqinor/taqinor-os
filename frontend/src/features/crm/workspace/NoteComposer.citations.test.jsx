import { useState } from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import NoteComposer from './NoteComposer'

/* NT-03 — taper « @ » dans une note de lead propose les collègues qui peuvent ouvrir ce lead. */

const { apiPost, getAssignableUsers } = vi.hoisted(() => ({
  apiPost: vi.fn(() => Promise.resolve({ data: { id: 1 } })),
  getAssignableUsers: vi.fn(),
}))
vi.mock('../../../api/axios', () => ({ default: { get: vi.fn(), post: apiPost } }))
vi.mock('../../../api/crmApi', () => ({ default: { getAssignableUsers } }))

const COLLEGUES = [
  { id: 1, username: 'sara.k', nom: 'Sara Kabbaj', poste: 'Commerciale' },
  { id: 2, username: 'omar', nom: 'Omar Élalami', poste: null },
]

function Banc() {
  const [composer, setEtat] = useState({ note: '', file: null })
  return (
    <NoteComposer
      leadId={7}
      composer={composer}
      setComposer={(patch) => setEtat((c) => ({ ...c, ...patch }))}
      resetComposer={() => setEtat({ note: '', file: null })}
    />
  )
}

const champ = () => screen.getByPlaceholderText(/Écrire une note/)

beforeEach(() => { getAssignableUsers.mockResolvedValue({ data: COLLEGUES }) })
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('NT-03 — citer un collègue dans une note', () => {
  it('« @ » propose les collègues, le choix au clavier complète la note, qui part telle quelle', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.type(champ(), 'À voir avec @el')
    expect(await screen.findByRole('option', { name: /Omar Élalami/ })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: /Sara/ })).toBeNull()
    expect(getAssignableUsers).toHaveBeenCalledWith({ permission: 'crm_voir', lead: 7 })
    await user.keyboard('{Enter}')
    expect(champ()).toHaveValue('À voir avec @omar ')
    expect(screen.queryByRole('listbox')).toBeNull()
    await user.keyboard('merci{Control>}{Enter}{/Control}')
    await waitFor(() => expect(apiPost).toHaveBeenCalledWith(
      '/crm/leads/7/noter/', { body: 'À voir avec @omar merci' }))
  })

  it('un clic choisit ; la flèche change la ligne ; Échap ferme', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.type(champ(), '@')
    await user.click(await screen.findByRole('option', { name: /Sara Kabbaj/ }))
    expect(champ()).toHaveValue('@sara.k ')
    await user.type(champ(), '@{ArrowDown}{Enter}')
    expect(champ()).toHaveValue('@sara.k @omar ')
    await user.type(champ(), '@')
    expect(screen.getByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('une adresse de courriel n’ouvre rien et ne lit rien', async () => {
    const user = userEvent.setup()
    render(<Banc />)
    await user.type(champ(), 'client@exemple.ma')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(getAssignableUsers).not.toHaveBeenCalled()
  })

  it('une panne se dit', async () => {
    getAssignableUsers.mockRejectedValue(new Error('panne'))
    const user = userEvent.setup()
    render(<Banc />)
    await user.type(champ(), '@')
    expect(await screen.findByText(/n’ont pas pu être chargés/)).toBeInTheDocument()
  })
})
