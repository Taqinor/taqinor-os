// Nouveau fichier car : monte RaisonFroidDialog seul : aucun fichier de test de ce dialogue n'existe.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import RaisonFroidDialog from '../RaisonFroidDialog'
import { RAISONS_FROID } from '../raisonsFroid'
import { SIGNED_STAGE } from '../stages'

afterEach(cleanup)

describe('Passage au Froid sans raison', () => {
  it('dit sous le champ ce qui manque, lié par aria-describedby, jusqu’au choix', () => {
    render(<RaisonFroidDialog lead={{ nom: 'Client Test' }} onFin={vi.fn()} />)
    const champ = screen.getByLabelText('Raison de mise au Froid')
    const bouton = screen.getByRole('button', { name: 'Mettre au Froid' })
    expect(bouton).toBeDisabled()
    expect(champ).toHaveAccessibleDescription('Choisissez une raison pour pouvoir mettre au Froid.')

    fireEvent.change(champ, { target: { value: RAISONS_FROID[0][0] } })
    expect(bouton).toBeEnabled()
    expect(champ).not.toHaveAccessibleDescription()
    expect(screen.queryByText(/Choisissez une raison/)).toBeNull()
  })

  it('un refus du serveur reste la description du champ', () => {
    render(<RaisonFroidDialog lead={{ nom: 'Client Test' }} refus="Refus du serveur." onFin={vi.fn()} />)
    expect(screen.getByLabelText('Raison de mise au Froid')).toHaveAccessibleDescription(/Refus du serveur\./)
  })

  it('lead signé : le refus et la marche à suivre à la place de la raison', () => {
    const onFin = vi.fn()
    render(<RaisonFroidDialog lead={{ nom: 'Client Test', stage: SIGNED_STAGE }} onFin={onFin} />)
    expect(screen.queryByLabelText('Raison de mise au Froid')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Mettre au Froid' })).toBeNull()
    expect(screen.getByRole('alert')).toHaveTextContent(/signée.*autre étape/)
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(onFin).toHaveBeenCalledWith(null)
  })
})
