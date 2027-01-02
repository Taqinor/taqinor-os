// Nouveau fichier car : IdentityRail.test.jsx compte déjà 1300 lignes ; ici l'abonnement à « lw:open-appel » seul,
// contrôle des doublons simulé.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen, cleanup } from '@testing-library/react'
import { initState } from './draftCore'
import IdentityRail from '../../../test/FicheIdentite'

/* L5F-202 — fige l'écoute de `lw:open-appel` (barre du pouce) avant le
   découpage du rail : même nom, même cible (`window`), même moment
   d'abonnement et de désabonnement. */

vi.mock('../../../hooks/useHasPermission', () => ({ useIsAdminOrResponsable: () => false }))
vi.mock('../../sav/useDroitMetier', () => ({ default: () => true }))
vi.mock('../../../hooks/useDuplicateCheck', () => ({ useDuplicateCheck: () => [] }))
vi.mock('../../../api/crmApi', () => ({
  default: {
    getLeadDuplicates: vi.fn(() => Promise.resolve({ data: [] })),
    getLeadClientMatch: vi.fn(() => Promise.resolve({ data: [] })),
    getPanneauAppel: vi.fn(() => new Promise(() => {})),
    getRelanceEtapesLead: vi.fn(() => new Promise(() => {})),
    getMessagePremiereTouche: vi.fn(() => Promise.resolve({ data: {} })),
  },
}))
vi.mock('../../../components/AssigneePicker', () => ({ default: () => null }))

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const etat = (over = {}) => initState({
  lead: { id: 7, nom: 'Karim', telephone: '0612345678', ...over },
  mode: 'edit',
})
const appeler = (leadId) => act(() => {
  window.dispatchEvent(new CustomEvent('lw:open-appel', { detail: { leadId } }))
})

describe('L5F-202 — « lw:open-appel » sur le rail', () => {
  it('s’abonne sur window au montage et se désabonne au démontage', () => {
    const ajout = vi.spyOn(window, 'addEventListener')
    const retrait = vi.spyOn(window, 'removeEventListener')
    const { unmount } = render(<IdentityRail state={etat()} onAction={vi.fn()} users={[]} />)
    const abonnes = ajout.mock.calls.filter(([nom]) => nom === 'lw:open-appel')
    expect(abonnes).toHaveLength(1)
    unmount()
    expect(retrait).toHaveBeenCalledWith('lw:open-appel', abonnes[0][1])
  })

  it('sans numéro, n’ouvre aucune fenêtre', () => {
    render(<IdentityRail state={etat({ telephone: '' })} onAction={vi.fn()} users={[]} />)
    appeler(7)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('après un changement de lead, la fenêtre est celle du nouveau lead', () => {
    const { rerender } = render(<IdentityRail state={etat()} onAction={vi.fn()} users={[]} />)
    rerender(<IdentityRail state={etat({ id: 8, nom: 'Salma' })} onAction={vi.fn()} users={[]} />)
    appeler(8)
    expect(screen.getByRole('dialog')).toHaveTextContent('Appel — Salma')
  })
})
