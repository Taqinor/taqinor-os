import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import BienvenuePage from './BienvenuePage'
import { signalerOuverture } from './priseEnMainApi'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
  lireFicheExemple: vi.fn(() => Promise.resolve({ fiche: null })),
}))

const valide = contrat.exemple_valide
// Le même accord sans geste neuf : tous les « nouveau » remis « fait ».
const sansNeuf = (reponse) => ({
  ...reponse,
  paliers: reponse.paliers.map((p) => ({
    ...p,
    gestes: p.gestes.map((g) => (g.etat === 'sait_deja' ? g : { ...g, etat: 'fait' })),
  })),
})

// Les heures s'affichent à l'heure légale du Maroc (GMT en 2027), pas au décalage écrit.
function monter(reponse) {
  const lire = () => Promise.resolve(reponse)
  const store = configureStore({ reducer: { auth: (s = { user: { first_name: 'Yasmine' } }) => s } })
  return render(
    <Provider store={store}>
      <MemoryRouter><BienvenuePage lire={lire} /></MemoryRouter>
    </Provider>,
  )
}

describe('EtatsDeFin', () => {
  beforeEach(() => vi.clearAllMocks())

  it('validé : autonome, les dates, qui a validé, le mot, le retour à la file', async () => {
    monter(sansNeuf(valide))
    expect(await screen.findByRole('heading', { name: 'Vous êtes autonome, Yasmine.' })).toBeInTheDocument()
    expect(screen.getByText('Salma a validé : prête, le ven. 15 janv. à 15 h 10')).toBeInTheDocument()
    expect(screen.getByText(`« ${valide.mot.texte} »`)).toBeInTheDocument()
    expect(screen.getByText('Fait le lun. 4 janv. à 8 h 12')).toBeInTheDocument()
    expect(screen.getByText('Vous saviez déjà, noté par Reda')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Retour à ma file du jour/ })).toHaveAttribute('href', '/crm/relances')
  })

  it('jamais « Prête » sans validation, même tous les gestes faits', async () => {
    monter({ ...sansNeuf(valide), pret: null, mot: null })
    expect(await screen.findByRole('button', { name: /Essayer sur la fiche d’exemple/ })).toBeInTheDocument()
    expect(screen.queryByText('Prête')).not.toBeInTheDocument()
    expect(screen.queryByText(/autonome/)).not.toBeInTheDocument()
  })

  it('« Nouveau » garde les coches ; la croix dit la nouveauté vue', async () => {
    monter(valide)
    expect(await screen.findByText('Nouveau pour vous · 1 geste')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Encaisser un paiement' })).toBeInTheDocument()
    expect(screen.getByText('Prise en main terminée, rien n’a été décoché.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plus tard' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Essayer sur mon prochain devis' })).toHaveAttribute('href', '/ventes/paiements')
    await userEvent.click(screen.getByRole('button', { name: 'Fermer pour de bon' }))
    expect(signalerOuverture).toHaveBeenCalledWith('encaisser_paiement')
    expect(screen.queryByText(/Nouveau pour vous/)).not.toBeInTheDocument()
  })
})
