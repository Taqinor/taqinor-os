import { describe, it, expect } from 'vitest'
import { raisonDeRelance } from './raisonDeRelance'

describe('raisonDeRelance (ACAL2155)', () => {
  it('nomme la cause servie quand la simulation est périmée', () => {
    expect(raisonDeRelance({ simulation_perimee: true, motif: 'le matériel a changé depuis le dernier calcul' }))
      .toBe('La simulation est repartie d’elle-même : le matériel a changé depuis le dernier calcul.')
  })
  it('sans cause servie ou simulation à jour : rien (la phrase générale reste)', () => {
    expect(raisonDeRelance({ simulation_perimee: true, motif: '' })).toBeNull()
    expect(raisonDeRelance({ simulation_perimee: false, motif: 'le matériel a changé' })).toBeNull()
    expect(raisonDeRelance(null)).toBeNull()
  })
})
