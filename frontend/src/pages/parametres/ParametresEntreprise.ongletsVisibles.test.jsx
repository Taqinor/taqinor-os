import {
  definirProfil, rendreParametresEntreprise,
} from '../../test/parametresEntrepriseHarness'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { screen, cleanup, within } from '@testing-library/react'

const menu = () => screen.findByRole('navigation', { name: 'Sections des paramètres' })
const onglet = async (nom) => within(await menu()).queryByRole('button', { name: nom })
// Aucun titre de famille sans rien dessous.
const famillesVides = async () => [...(await menu()).querySelectorAll('[data-famille]')]
  .filter((f) => !f.querySelector('button, a'))

const COMMERCIAL = {
  role: 'responsable', role_nom: 'Commercial responsable',
  permissions: ['crm_voir', 'ventes_voir', 'parametres_voir'],
}
const REFUSES = ['API & Webhooks', 'Checklists', 'Étapes chantier', 'Documentation terrain']

describe('TP-68 — un onglet refusé au rôle est caché', () => {
  beforeEach(() => definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' }))
  afterEach(cleanup)

  it('cache les onglets dont la lecture est refusée, garde les autres', async () => {
    rendreParametresEntreprise(COMMERCIAL)
    for (const nom of REFUSES) expect(await onglet(nom)).toBeNull()
    for (const nom of ['Stock', 'Kits d\'outillage', 'Applications', 'Données']) {
      expect(await onglet(nom)).toBeInTheDocument()
    }
    expect(await famillesVides()).toEqual([])
  })

  it('les montre à qui porte le droit', async () => {
    rendreParametresEntreprise({
      role: 'responsable', role_nom: 'Chef',
      permissions: ['integrations_gerer', 'installation_voir'],
    })
    for (const nom of REFUSES) expect(await onglet(nom)).toBeInTheDocument()
  })

  it('l’adresse d’un onglet caché ouvre « Société & identité »', async () => {
    rendreParametresEntreprise(COMMERCIAL, '/?onglet=api')
    expect(await onglet('Société & identité')).toHaveAttribute('aria-current', 'page')
  })
})

const ADMIN = { role: 'admin', permissions: [] }
const DE_MODULES = [
  'Stock', 'Supervision', 'Checklists', 'Étapes chantier', 'Documentation terrain',
  'Kits d\'outillage', 'Automatisations', 'Notifications',
]
const TOUS_COUPES = ['stock', 'monitoring', 'installations', 'outillage', 'automation', 'notifications']

describe('TP-67 — un onglet d’un module désactivé est caché', () => {
  beforeEach(() => definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' }))
  afterEach(cleanup)

  it('cache les onglets des modules désactivés, sans titre de famille vide', async () => {
    rendreParametresEntreprise({ ...ADMIN, modulesDesactives: TOUS_COUPES }, '/?onglet=stock')
    for (const nom of DE_MODULES) expect(await onglet(nom)).toBeNull()
    expect((await menu()).querySelector('[data-famille="terrain"]')).toBeNull()
    expect(await famillesVides()).toEqual([])
    expect(await onglet('Société & identité')).toHaveAttribute('aria-current', 'page')
  })

  it('un seul module coupé ne cache que le sien', async () => {
    rendreParametresEntreprise({ ...ADMIN, modulesDesactives: ['monitoring'] })
    expect(await onglet('Supervision')).toBeNull()
    expect(await onglet('Stock')).toBeInTheDocument()
  })

  it('état des modules non lu : tout est montré', async () => {
    rendreParametresEntreprise(ADMIN)
    for (const nom of DE_MODULES) expect(await onglet(nom)).toBeInTheDocument()
  })
})
