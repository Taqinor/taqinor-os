import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('../commun/PretAEnvoyer', () => ({
  default: (p) => <div data-testid="faux-pret" data-compte={p.testIdCompte} data-groupes={String(p.groupes)} />,
}))
vi.mock('./PanneauDocuments', () => ({
  default: (p) => <div data-testid="faux-panneau" data-id={p.calepinageId} data-enregistre={p.enregistreLe ?? ''} data-guide={String(!!p.guide)} />,
}))

import DocumentsExpert from './DocumentsExpert'
import { ONGLETS } from '../atelier/onglets'

afterEach(cleanup)

describe('DocumentsExpert — onglet Documents au niveau Expert', () => {
  it('monte « Prêt à envoyer ? » puis le panneau d’origine (pas l’écran guidé), mêmes propriétés relayées', () => {
    render(<DocumentsExpert calepinageId={7} enregistreLe="2026-11-23T12:40:00Z" />)
    const racine = screen.getByTestId('cal-documents-expert')
    expect(racine.children).toHaveLength(2)
    expect(screen.getByTestId('faux-pret').dataset.compte).toBe('cal-documents-synthese')
    expect(screen.getByTestId('faux-pret').dataset.groupes).toBe('true')
    const panneau = screen.getByTestId('faux-panneau')
    expect(panneau.dataset.id).toBe('7')
    expect(panneau.dataset.enregistre).toBe('2026-11-23T12:40:00Z')
    expect(panneau.dataset.guide).toBe('false')
  })
  it('le registre des onglets déclare bien l’onglet « documents »', () => {
    expect(ONGLETS.find((o) => o.cle === 'documents')).toBeTruthy()
  })
})
