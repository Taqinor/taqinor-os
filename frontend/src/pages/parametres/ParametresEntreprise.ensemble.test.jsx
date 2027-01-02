import {
  definirProfil, rendreParametresEntreprise,
} from '../../test/parametresEntrepriseHarness'
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { fireEvent, screen, cleanup, waitFor } from '@testing-library/react'

/* TP-27 — ce qui va ensemble se voit ensemble : cadences et heures d'appel ;
   identité de la société et les documents qui l'impriment. */

const ADMIN = { role: 'admin', permissions: [] }

describe('TP-27 — ce qui va ensemble se voit ensemble', () => {
  beforeEach(() => definirProfil({
    id: 1, nom: 'Démo', appel_heure_debut: '09:30:00', appel_heure_fin: '19:00:00',
    message_heure_debut: '08:00:00', vendredi_pause_debut: '12:00:00',
    vendredi_pause_fin: '14:30:00', updated_at: '2026-10-08T10:00:00Z',
  }))
  afterEach(cleanup)

  it('les heures d’appel se lisent à côté des cadences, sans champ en double', async () => {
    rendreParametresEntreprise(ADMIN, '/parametres?onglet=referentiels')
    const bloc = await screen.findByRole('group', { name: 'Heures d’appel' })
    await waitFor(() => expect(bloc.textContent).toContain('Appels : 09:30 à 19:00'))
    expect(bloc.textContent).toContain('Messages à partir de 08:00')
    expect(bloc.textContent).toContain('Pause du vendredi : 12:00 à 14:30')
    expect(document.querySelector('#pe-appel-heure-debut')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Régler les heures d’appel' }))
    await waitFor(() => expect(document.activeElement?.id).toBe('pe-appel-heure-debut'))
  })

  it.each([
    ['pe-ice', 'Imprimé sur : devis, factures, avoirs, bons et reçus.'],
    ['pe-if', 'Imprimé sur : factures, avoirs, bons, reçus et devis d’une page.'],
    ['pe-rc', 'Imprimé sur : devis, factures, avoirs, bons et reçus.'],
    ['pe-patente', 'Imprimé sur : factures, avoirs, bons de commande, reçus et devis d’une page.'],
    ['pe-cnss', 'Imprimé sur : factures, avoirs, notes de débit et bons de commande.'],
  ])('%s dit où il s’imprime', async (id, phrase) => {
    rendreParametresEntreprise(ADMIN, '/parametres?onglet=societe')
    const champ = await waitFor(() => {
      const el = document.getElementById(id)
      expect(el).not.toBeNull()
      return el
    })
    expect(champ.parentElement.textContent).toContain(phrase)
  })
})

// TP-40 — la portée du réglage est dite sur la page, jamais en lecture seule.
describe('TP-40 — la page dit ce que le réglage change', () => {
  beforeEach(() => definirProfil({ id: 1, nom: 'Démo', updated_at: '2026-10-08T10:00:00Z' }))
  afterEach(cleanup)

  it.each(['societe', 'devis', 'avance', 'cadences'])('%s', async (section) => {
    const onglet = section === 'cadences' ? 'referentiels' : section
    rendreParametresEntreprise(ADMIN, `/parametres?onglet=${onglet}`)
    const phrase = await screen.findByTestId(`portee-${section}`)
    expect(phrase.textContent).toMatch(section === 'cadences' ? /relances déjà prévues/ : /devis déjà envoyé/)
  })

  it('rien en lecture seule', async () => {
    rendreParametresEntreprise({ role: 'responsable', role_nom: 'Lecteur', permissions: ['parametres_voir'] }, '/parametres?onglet=societe')
    await waitFor(() => expect(document.getElementById('pe-ice')).not.toBeNull())
    expect(screen.queryByTestId('portee-societe')).toBeNull()
  })
})
