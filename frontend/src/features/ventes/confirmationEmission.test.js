import { describe, it, expect } from 'vitest'
import { confirmationEmission } from './confirmationEmission'

describe('confirmation d’émission', () => {
  it('annonce un numéro à un brouillon sans numéro', () => {
    expect(confirmationEmission({ reference: 'BROUILLON-4', total_ttc: '100' }))
      .toContain('Un numéro légal lui sera attribué.')
  })
  it('n’en annonce aucun à une facture qui a déjà le sien', () => {
    const texte = confirmationEmission({ reference: 'FAC-202610-0004', total_ttc: '100' })
    expect(texte).not.toContain('sera attribué')
    expect(texte).toContain('Elle garde son numéro FAC-202610-0004.')
  })
})
