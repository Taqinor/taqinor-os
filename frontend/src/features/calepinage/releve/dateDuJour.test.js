import { describe, it, expect } from 'vitest'
import { dateDuJour } from './releveTelephone'

/* D-ACAL-120 — la date posée sur un relevé ou une photo est le jour du Maroc, jamais celui du poste. */
describe('dateDuJour', () => {
  it('rend le même jour sous tous les fuseaux du poste', () => {
    expect(dateDuJour(new Date('2026-12-24T23:30:00Z'))).toBe('2026-12-24')
    expect(dateDuJour(new Date('2026-12-25T00:30:00Z'))).toBe('2026-12-25')
  })
})
