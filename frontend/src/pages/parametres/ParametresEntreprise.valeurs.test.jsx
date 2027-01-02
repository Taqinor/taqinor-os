import {
  definirProfil, rendreParametresEntreprise,
} from '../../test/parametresEntrepriseHarness'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { fireEvent, screen, cleanup, waitFor } from '@testing-library/react'

/* TP-26 — un résultat de recherche dit le réglage trouvé, son chemin et sa
   valeur actuelle, sans lecture de plus. */

const ADMIN = { role: 'admin', permissions: [] }
const chercher = async (mot) => fireEvent.change(
  await screen.findByRole('searchbox', { name: 'Rechercher un réglage' }),
  { target: { value: mot } },
)
const textes = () => [...document.querySelectorAll('[data-resultat-reglage]')]
  .map((r) => [...r.children].map((c) => c.textContent))

describe('TP-26 — la valeur actuelle se voit dans les résultats', () => {
  beforeEach(() => definirProfil({
    id: 1, nom: 'Démo', ice: '003799642000067', rib: '', tva_standard: '20.00',
    tva_panneaux: '10.00', commission_mode: 'par_kwc', referral_reward: '500.00',
    ramadan_debut: '2027-02-08', updated_at: '2026-10-08T10:00:00Z',
  }))
  afterEach(cleanup)

  it.each([
    ['ICE', ['ICE', 'Société › Société & identité', '003799642000067']],
    ['RIB', ['RIB / IBAN', 'Société › Société & identité', 'non renseigné']],
    ['commission', ['Commission commerciale', 'Devis et prix › Devis & Factures', 'MAD par kWc installé']],
    ['ramadan', ['Ramadan : début', 'Clients et relances › Leads', '08/02/2027']],
    ['taux standard', ['Taux standard (%)', 'Devis et prix › Devis & Factures', '20.00 %']],
  ])('« %s » : réglage, chemin et valeur', async (mot, attendu) => {
    rendreParametresEntreprise(ADMIN)
    await chercher(mot)
    await waitFor(() => expect(textes()[0]?.[0]).toBe(attendu[0]))
    const [nom, chemin, valeur] = textes()[0]
    expect(nom).toBe(attendu[0])
    expect(chemin).toMatch(/^.+ › .+$/)
    expect(valeur).toBe(attendu[2])
  })

  it('deux réglages trouvés : deux résultats, chacun sa valeur', async () => {
    rendreParametresEntreprise(ADMIN)
    await chercher('taux')
    // Le troisième (référentiels) n’est pas un réglage à valeur.
    expect(textes().slice(0, 2).map((t) => t[2])).toEqual(['20.00 %', '10.00 %'])
  })

  it('un montant réservé reste « réservé »', async () => {
    rendreParametresEntreprise({ role: 'responsable', permissions: [] })
    await chercher('parrainage')
    expect(textes()[0][2]).toBe('réservé')
    expect(document.body.textContent).not.toContain('500.00')
  })

  it('un mot de passe n’a jamais de valeur affichée', async () => {
    rendreParametresEntreprise(ADMIN)
    await chercher('mot de passe actuel')
    await chercher('mot de passe')
    const compte = textes().find((t) => t[0] === 'Sécurité du compte' || t[0] === 'Mon compte')
    expect(compte?.length).toBe(3)
  })
})
