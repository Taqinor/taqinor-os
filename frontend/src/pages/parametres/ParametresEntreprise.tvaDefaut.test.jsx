import { describe, it, expect, afterEach, vi } from 'vitest'
// Harnais partagé en premier : ses `vi.mock` couvrent les API du montage.
import { rendreParametresEntreprise } from '../../test/parametresEntrepriseHarness'
import { screen, waitFor, cleanup, fireEvent } from '@testing-library/react'

// TP-12 — Référentiels désigne le vrai champ du taux par défaut et y mène.
describe('TP-12 — taux de TVA par défaut', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it('la phrase nomme Devis & Factures et le bouton amène au champ', async () => {
    rendreParametresEntreprise(undefined, '/?onglet=referentiels')
    const bouton = await screen.findByRole('button', { name: /Taux standard \(%\)/ })
    expect(screen.queryByText(/TVA standard/)).toBeNull()
    fireEvent.click(bouton)
    await waitFor(() => expect(document.activeElement?.id).toBe('pe-tva-standard'))
  })
})

// TP-29 — l'adresse que « Régler » emploie depuis un devis, un lead, un chantier.
describe('TP-29 — une adresse mène au champ exact', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })

  it.each([
    ['devis', 'pe-validity'],
    ['devis', 'pe-delai-visite'],
    ['leads', 'pe-appel-heure-debut'],
  ])('?onglet=%s#%s', async (onglet, champ) => {
    rendreParametresEntreprise(undefined, `/?onglet=${onglet}#${champ}`)
    await waitFor(() => expect(document.activeElement?.id).toBe(champ))
  })
})
