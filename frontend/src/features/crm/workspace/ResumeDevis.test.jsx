// L5F-240 — au téléphone, la ligne « Devis et conception » se résume comme la maquette : « 5,7 kWc · 1 brouillon ».
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'

vi.mock('./useConceptionLead', () => ({ default: vi.fn() }))

import useConceptionLead from './useConceptionLead'
import { ResumeDevis } from './ChiffresDossier'
import { formatKwc } from '../../../lib/format'

const conception = { etat: 'complet', valeurs: { sans: { puissance_kwc: { valeur: 5.7 } } } }
const lire = (donnees, statut = 'ok') => useConceptionLead.mockReturnValue({ statut, donnees })
const texte = (server) => render(<ResumeDevis server={{ id: 7, ...server }} />).container.textContent.replace(/\s+/g, ' ')
const attendu = (s) => s.replace(/\s+/g, ' ')

beforeEach(() => lire(conception))
afterEach(cleanup)

describe('ResumeDevis', () => {
  it('puissance de la conception, puis les devis du statut retenu', () => {
    expect(texte({ devis: [{ id: 1, statut: 'brouillon' }] })).toBe(attendu(`${formatKwc(5.7)} · 1 brouillon`))
    cleanup()
    expect(texte({ devis: [{ id: 1, statut: 'envoye' }, { id: 2, statut: 'envoye' }] })).toBe(attendu(`${formatKwc(5.7)} · 2 envoyés`))
  })

  it('sans conception ni devis : « Aucun », jamais un chiffre inventé', () => {
    lire(null, 'vide')
    expect(texte({ devis: [] })).toBe('Aucun')
  })
})
