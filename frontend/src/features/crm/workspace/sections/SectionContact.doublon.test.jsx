import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

vi.mock('../../../../api/crmApi', () => ({
  default: {
    checkDuplicates: vi.fn(() => Promise.resolve({ data: [{ id: 99, nom: 'El Exemple', prenom: 'Yasmine' }] })),
    villeStatut: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))

import crmApi from '../../../../api/crmApi'
import SectionContact from './SectionContact'
import { initState } from '../draftCore'

/* E-5, fin de L5F-185 — la section montée seule cherche elle-même ses doublons. */
const monter = (lead, refData = {}) => render(
  <SectionContact state={initState({ lead, mode: 'edit' })} setField={() => {}} mode="edit" refData={{ leadId: 1, ...refData }} />,
)
const apresLeDelai = () => new Promise((fin) => setTimeout(fin, 600)) // au-delà du délai de saisie (400 ms)

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('L5F-185 — le doublon dans le formulaire complet', () => {
  it('sept chiffres : aucun doublon cherché', async () => {
    monter({ id: 1, nom: 'Test', telephone: '06 12 34 5' })
    await apresLeDelai()
    expect(crmApi.checkDuplicates).not.toHaveBeenCalled()
  })

  it('huit chiffres : cherché ; le nom reste écrit et le lien dit « Ouvrir »', async () => {
    const onOpenDuplicate = vi.fn()
    monter({ id: 1, nom: 'Test', telephone: '06 12 34 56' }, { onOpenDuplicate })
    const lien = await screen.findByRole('button', { name: 'Ouvrir El Exemple Yasmine' }, { timeout: 3000 })
    expect(crmApi.checkDuplicates).toHaveBeenCalledWith({ telephone: '06 12 34 56', exclude: 1 })
    expect(lien).toHaveTextContent(/^Ouvrir$/)
    expect(screen.getByRole('status')).toHaveTextContent('El Exemple Yasmine')
    fireEvent.click(lien)
    expect(onOpenDuplicate).toHaveBeenCalledWith(99)
  })
})
