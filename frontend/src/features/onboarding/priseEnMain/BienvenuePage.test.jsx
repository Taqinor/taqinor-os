import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import registre from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_registre.json'
import BienvenuePage from './BienvenuePage'
import { creerFicheExemple, lireFicheExemple, remettrePlusTard } from './priseEnMainApi'

vi.mock('./priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
  lireFicheExemple: vi.fn(() => Promise.resolve({ fiche: null })),
  creerFicheExemple: vi.fn(),
  retirerFicheExemple: vi.fn(),
}))

const FICHE = {
  lead: 9, client: 4, etape: 31, nom: 'Exemple (votre fiche d’essai)',
  telephone: '+212600000000', avis: null,
}

function monter(reponse = contrat.exemple) {
  const lire = vi.fn(() => Promise.resolve(reponse))
  const store = configureStore({
    reducer: { auth: (s = { user: { first_name: 'Yasmine' } }) => s, parametres: (s = { profile: { nom: 'Société Démo' } }) => s },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/prise-en-main']}>
        <Routes>
          <Route path="/prise-en-main" element={<BienvenuePage lire={lire} />} />
          <Route path="/apps" element={<p>Accueil</p>} />
          <Route path="/crm/leads/:id" element={<p>Fiche ouverte</p>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}
const essayer = () => screen.findByRole('button', { name: /Essayer sur la fiche d’exemple/ })

describe('BienvenuePage', () => {
  beforeEach(() => vi.clearAllMocks())

  it('dit bienvenue, le référent et les gestes du premier jour, sans fenêtre', async () => {
    const { container } = monter()
    await essayer()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('BienvenueYasmine')
    expect(container.textContent).toContain('Bienvenue chez Société Démo.')
    expect(container.textContent).toContain('Reda vous a ouvert cette prise en main.')
    expect(screen.getByRole('link', { name: 'Appeler Salma' }).getAttribute('href')).toBe('tel:+212600000012')
    expect(screen.getAllByRole('listitem')).toHaveLength(contrat.exemple.paliers[0].gestes.length)
    expect(screen.getByText('Vous savez déjà')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('une seule action dorée, qui crée la fiche d’exemple et l’ouvre', async () => {
    creerFicheExemple.mockResolvedValue({ fiche: FICHE })
    const { container } = monter()
    const bouton = await essayer()
    const dorees = [...container.querySelectorAll('a, button')].filter((el) => el.className.includes('bg-[#e2b54a]'))
    expect(dorees).toEqual([bouton])
    await userEvent.click(bouton)
    expect(creerFicheExemple).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Fiche ouverte')).toBeTruthy()
  })

  it('le refus du serveur est dit près du bouton', async () => {
    creerFicheExemple.mockRejectedValue({ response: { status: 409, data: { detail: 'Cette fiche est un exemple.' } } })
    monter()
    await userEvent.click(await essayer())
    expect((await screen.findByRole('alert')).textContent).toBe('Cette fiche est un exemple.')
  })

  it('sans la route de la fiche d’exemple, rien ne l’annonce', async () => {
    lireFicheExemple.mockRejectedValueOnce({ response: { status: 404 } })
    monter()
    const lien = await screen.findByRole('link', { name: /Commencer/ })
    expect(lien.getAttribute('href')).toBe('/crm/relances')
    expect(document.body.textContent).not.toContain('fiche d’exemple')
  })

  it('Plus tard appelle la route et replie', async () => {
    monter()
    await essayer()
    await userEvent.click(screen.getByRole('button', { name: 'Plus tard, je connais déjà' }))
    expect(remettrePlusTard).toHaveBeenCalledTimes(1)
    expect(screen.getByText('Accueil')).toBeTruthy()
  })

  it('l\'action du Technicien est Ouvrir ma journée', async () => {
    const gestes = registre.exemple.gestes.filter((g) => g.role === 'Technicien' && g.palier === 'aujourd_hui')
      .map((g) => ({ ...g, etat: 'a_faire', fait_le: null }))
    monter({
      ...contrat.exemple, referent: null,
      paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 0, total: gestes.length, gestes }],
    })
    const lien = await screen.findByRole('link', { name: /Ouvrir ma journée/ })
    expect(lien.getAttribute('href')).toBe('/ma-journee')
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(document.body.textContent).toContain('Tout marche sans réseau.')
    expect(document.body.textContent).toContain('adressez-vous au Directeur')
    expect(screen.queryByText(/fiche d’exemple/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Plus tard' })).toBeTruthy()
    expect(lireFicheExemple).not.toHaveBeenCalled()
  })

  it('sans accord, on repart à l’accueil', async () => {
    monter(contrat.exemple_non_accorde)
    expect(await screen.findByText('Accueil')).toBeTruthy()
  })
})
