import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

import { reponseContrat } from '../test/fixtures/contractSamples'
import { SelectReaffectation } from './kanbanAffectation'

afterEach(cleanup)

describe('réaffectation d’un technicien : le nom, jamais l’identifiant de connexion (D-CHL5-25)', () => {
  const sami = reponseContrat('crm', 'assignable_users').data
  it.each([['nom servi', sami, sami.nom], ['aucun nom servi', { id: 7, username: 'compte.sept' }, 'un membre de l\'équipe']])('%s', (_, user, attendu) => {
    render(<SelectReaffectation valeur={user.id} users={[user]} label="Technicien" onChange={vi.fn()} />)
    expect(screen.getByRole('combobox', { name: 'Technicien' })).toHaveTextContent(attendu)
    expect(document.body).not.toHaveTextContent(user.username)
  })
})
