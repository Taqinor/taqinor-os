import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BulkActionBar } from './BulkActionBar'

/* D-CHL5-95 — une action groupée peut être éteinte, avec sa raison écrite dans la barre. */
const RAISON = 'La sélection contient un compte réservé.'
const action = (id, plus = {}) => ({ id, label: id, onClick: vi.fn(), ...plus })

describe('BulkActionBar — action éteinte', () => {
  it('bouton éteint : raison lisible une seule fois, les autres actions restent', async () => {
    const [un, deux, trois] = [action('un'), action('deux', { disabledReason: RAISON }), action('trois', { disabledReason: RAISON })]
    render(<BulkActionBar count={2} actions={[un, deux, trois]} />)
    for (const nom of ['deux', 'trois']) {
      expect(screen.getByRole('button', { name: nom })).toBeDisabled()
      expect(screen.getByRole('button', { name: nom })).toHaveAccessibleDescription(RAISON)
    }
    expect(screen.getAllByText(RAISON)).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: 'un' }))
    expect(un.onClick).toHaveBeenCalledTimes(1)
  })

  it('même règle dans le menu « Plus »', async () => {
    const quatre = action('quatre', { disabledReason: RAISON })
    render(<BulkActionBar count={1} actions={[action('un'), action('deux'), action('trois'), quatre]} />)
    expect(screen.getByText(RAISON)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Plus' }))
    expect(await screen.findByRole('menuitem', { name: 'quatre' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('sans raison : aucune phrase, rien d’éteint', () => {
    const { container } = render(<BulkActionBar count={1} actions={[action('un')]} />)
    expect(screen.getByRole('button', { name: 'un' })).toBeEnabled()
    expect(container.querySelector('p')).toBeNull()
  })
})
