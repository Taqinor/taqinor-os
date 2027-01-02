import {
  definirProfil, rendreParametresEntreprise,
} from '../../test/parametresEntrepriseHarness'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { fireEvent, screen, cleanup, within } from '@testing-library/react'

/* TP-25 — les pages qu'on ne fait que lire sont réunies sous « État du
   système », chacune montrée à qui peut l'ouvrir. */

const ADMIN = { role: 'admin', permissions: ['journal_activite_voir'] }
const RESPONSABLE = { role: 'responsable', permissions: [] }

const menu = () => screen.findByRole('navigation', { name: 'Sections des paramètres' })
const famille = async () => (await menu()).querySelector('[data-famille="etat_systeme"]')
const liens = (zone) => within(zone).queryAllByRole('link')
  .map((a) => [a.textContent, a.getAttribute('href')])
const chercher = async (mot) => fireEvent.change(
  await screen.findByRole('searchbox', { name: 'Rechercher un réglage' }),
  { target: { value: mot } },
)
const resultats = () => [...document.querySelectorAll('[data-resultat-reglage]')]

describe('TP-25 — famille « État du système »', () => {
  beforeEach(() => definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' }))
  afterEach(cleanup)

  it('réunit les pages de consultation, adresses inchangées', async () => {
    rendreParametresEntreprise(ADMIN)
    const zone = await famille()
    expect(within(zone).getByRole('heading', { name: 'État du système' })).toBeInTheDocument()
    expect(liens(zone)).toEqual([
      ['Sauvegardes', '/parametres/sauvegardes'],
      ['Limites et usage', '/parametres/limites-usage'],
      ['État des dépendances', '/parametres/etat-dependances'],
      ['Délais de service', '/parametres/sla'],
      ['Doublons de tiers', '/parametres/tiers-doublons'],
      ['Pièces jointes', '/parametres/pieces-jointes'],
      ['Diagnostic IA', '/parametres/ia'],
      ['Journal des changements', '/parametres/journal'],
    ])
    expect(within(zone).getByRole('button', { name: 'Couverture des traductions' })).toBeInTheDocument()
    // Un seul endroit dans le menu.
    const nav = await menu()
    expect(within(nav).getAllByText('Couverture des traductions')).toHaveLength(1)
    expect(within(nav).getAllByText('Journal des changements')).toHaveLength(1)
  })

  it('une page réservée n’est pas montrée à qui ne peut pas l’ouvrir', async () => {
    rendreParametresEntreprise(RESPONSABLE)
    const noms = liens(await famille()).map(([nom]) => nom)
    expect(noms).toContain('Sauvegardes')
    for (const nom of ['Doublons de tiers', 'Diagnostic IA', 'Journal des changements']) {
      expect(noms).not.toContain(nom)
    }
  })

  it('la recherche les trouve et mène à leur adresse', async () => {
    rendreParametresEntreprise(ADMIN)
    await chercher('dépendances')
    expect(resultats()[0].getAttribute('href')).toBe('/parametres/etat-dependances')
    await chercher('doublons')
    expect(resultats()[0].getAttribute('href')).toBe('/parametres/tiers-doublons')
  })

  it('la recherche ne montre pas une page réservée', async () => {
    rendreParametresEntreprise(RESPONSABLE)
    await chercher('doublons')
    expect(resultats()).toHaveLength(0)
  })
})
