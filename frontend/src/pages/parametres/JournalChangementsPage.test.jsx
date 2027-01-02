// TP-45 — la page « Journal des changements » : qui, quand, réglage, avant puis
// après, filtres envoyés au serveur, vide seulement après une lecture réussie.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../lib/monitoring', () => ({ captureException: vi.fn() }))
vi.mock('../../api/parametresApi', () => ({
  default: { getAudit: vi.fn(), getAuditSections: vi.fn() },
}))

import parametresApi from '../../api/parametresApi'
import JournalChangementsPage from './JournalChangementsPage'

const ligne = {
  id: 1, section: 'utilisateurs', field: 'user:hamza:mot_de_passe',
  field_label: 'Mot de passe réinitialisé', old_value: '',
  new_value: 'réinitialisé', qui: 'Reda', timestamp: '2026-01-02T08:52:00Z',
  reglage: 'Mot de passe de hamza réinitialisé',
  famille_label: 'Équipe et droits', onglet: 'equipe', avant: '', apres: '',
  note: "Le mot de passe n'est jamais affiché.",
}
const page = (results) => ({ data: { count: results.length, next: null, results } })
const ouvrir = (adresse = '/parametres/journal') => render(
  <MemoryRouter initialEntries={[adresse]}>
    <JournalChangementsPage />
  </MemoryRouter>)

describe('JournalChangementsPage (TP-45)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    parametresApi.getAuditSections.mockResolvedValue({ data: {
      sections: [],
      familles: [{ value: 'equipe', label: 'Équipe et droits' }],
      personnes: [{ value: 7, label: 'Reda' }],
    } })
  })

  it('montre la ligne en mots de l’équipe et son détail', async () => {
    parametresApi.getAudit.mockResolvedValue(page([ligne]))
    ouvrir()
    fireEvent.click(await screen.findByRole('button',
      { name: /Mot de passe de hamza réinitialisé/ }))
    expect(screen.getAllByText("Le mot de passe n'est jamais affiché."))
      .not.toHaveLength(0)
    expect(screen.queryByText('réinitialisé')).toBeNull()
    expect(screen.getByRole('link', { name: 'Ouvrir le réglage' }))
      .toHaveAttribute('href', '/parametres?onglet=equipe')
  })

  it('envoie les filtres au serveur (30 jours par défaut)', async () => {
    parametresApi.getAudit.mockResolvedValue(page([ligne]))
    ouvrir()
    await screen.findByRole('option', { name: 'Reda' })
    expect(parametresApi.getAudit.mock.calls[0][0].date_debut)
      .toMatch(/^\d{4}-\d{2}-\d{2}$/)
    fireEvent.change(screen.getByLabelText('Famille'),
      { target: { value: 'equipe' } })
    fireEvent.change(screen.getByLabelText('Personne'),
      { target: { value: '7' } })
    fireEvent.change(screen.getByLabelText('Période'),
      { target: { value: '' } })
    await waitFor(() => expect(parametresApi.getAudit).toHaveBeenLastCalledWith(
      { limit: 20, offset: 0, famille: 'equipe', user: '7' }))
  })

  it('vingt lignes, puis « Voir plus » garde les filtres ; un titre par jour', async () => {
    parametresApi.getAudit.mockImplementation(({ offset }) => Promise.resolve({
      data: offset
        ? { count: 2, next: null, results: [{ ...ligne, id: 2, reglage: 'Plus ancien', timestamp: '2025-12-30T10:00:00Z' }] }
        : { count: 2, next: 20, results: [ligne] },
    }))
    ouvrir('/parametres/journal?onglet=equipe')
    await screen.findByRole('option', { name: 'Reda' })
    fireEvent.change(screen.getByLabelText('Personne'), { target: { value: '7' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Voir plus' }))
    await screen.findByRole('button', { name: /Plus ancien/ })
    expect(parametresApi.getAudit).toHaveBeenLastCalledWith(
      { limit: 20, offset: 20, onglet: 'equipe', user: '7' })
    expect(screen.getByLabelText('Personne')).toHaveValue('7')
    expect(screen.getByRole('heading', { name: /2 janvier/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /30 décembre/ })).toBeInTheDocument()
  })

  it('valeur coupée par le serveur : seules les valeurs qui diffèrent, en entier', async () => {
    const echeancier = (pct) => `{'residentiel': [{'pct': ${pct}, 'jalon': 'acompte', 'libelle': 'Acompte'}], `
      + `'industriel': [{'pct': 40, 'jalon': 'solde', 'libelle': "Solde à l'issue"}]}`
    parametresApi.getAudit.mockResolvedValue(page([{
      ...ligne, note: '', reglage: 'Échéancier de paiement',
      old_value: echeancier(25), new_value: echeancier(30),
      avant: 'Résidentiel : Acompte 25 % ; Ind…', apres: 'Résidentiel : Acompte 30 % ; Ind…',
    }]))
    ouvrir()
    const bouton = await screen.findByRole('button', { name: /Échéancier de paiement/ })
    expect(bouton).toHaveTextContent('Résidentiel, Acompte : 25 % → 30 %')
    expect(bouton).not.toHaveTextContent('…')
    fireEvent.click(bouton)
    expect(screen.getByRole('listitem')).toHaveTextContent('Résidentiel, Acompte25 % → 30 %')
  })

  it('long texte coupé : le détail montre Avant et Après en entier', async () => {
    const [avant, apres] = ['ancien', 'nouveau'].map((m) => `${'Bonjour. '.repeat(20)}Fin ${m}`)
    parametresApi.getAudit.mockResolvedValue(page([{
      ...ligne, note: '', old_value: avant, new_value: apres, avant: '…ancien…', apres: '…nouveau…',
    }]))
    ouvrir()
    fireEvent.click(await screen.findByRole('button', { name: /Mot de passe/ }))
    expect(screen.getByText(avant)).toBeInTheDocument()
    expect(screen.getByText(apres)).toBeInTheDocument()
  })

  it('lecture en échec : pas d’état vide, on peut réessayer', async () => {
    parametresApi.getAudit.mockRejectedValueOnce(new Error('panne'))
    ouvrir()
    const reessayer = await screen.findByRole('button', { name: 'Réessayer' })
    expect(screen.queryByText('Aucun changement')).toBeNull()
    parametresApi.getAudit.mockResolvedValue(page([]))
    fireEvent.click(reessayer)
    expect(await screen.findByText('Aucun changement')).toBeInTheDocument()
  })
})
