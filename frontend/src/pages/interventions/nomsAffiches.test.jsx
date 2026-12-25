import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { Select, SelectContent, SelectTrigger, SelectValue } from '../../ui/Select'
import { ItemsUtilisateurs } from '../../ui/kanbanAffectation'
import { exempleContrat } from '../../test/fixtures/contractSamples'

afterEach(cleanup)

const choix = (users, value) => render(
  <Select value={value}>
    <SelectTrigger aria-label="Technicien"><SelectValue /></SelectTrigger>
    <SelectContent><ItemsUtilisateurs users={users} /></SelectContent>
  </Select>,
)

/* « rev_solo » — les listes de choix montrent la personne (`nom` servi par
   crm/assignable-users), jamais son identifiant de connexion. */
describe('ItemsUtilisateurs — nom de la personne, jamais l’identifiant', () => {
  it('le nom servi est affiché', () => {
    choix([{ id: 7, username: 'rev_solo', nom: 'Salma Idrissi' }], '7')
    expect(screen.getByRole('combobox')).toHaveTextContent('Salma Idrissi')
    expect(screen.getByRole('combobox')).not.toHaveTextContent('rev_solo')
  })

  it('sans nom servi : libellé neutre, toujours pas l’identifiant', () => {
    choix([{ id: 7, username: 'rev_solo' }], '7')
    expect(screen.getByRole('combobox')).toHaveTextContent('un membre de l\'équipe')
  })

  it('contrat : chaque ligne servie porte `nom`', () => {
    for (const u of [exempleContrat('crm', 'assignable_users')].flat()) expect(u.nom).toBeTruthy()
  })
})
