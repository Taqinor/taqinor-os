import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import contrat from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import registre from '../../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_registre.json'
import BienvenuePage from './BienvenuePage'
import { creerFicheExemple, lireFicheExemple, remettrePlusTard, signalerOuverture } from './priseEnMainApi'
import { tailles } from './taillesEcrites'
import { oublier } from './viser'

// Le repère encore attendu d'un écran démonté ne survit pas à son essai.
afterEach(oublier)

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

// Le tout premier jour : rien n'est encore fait.
const PREMIER_JOUR = {
  ...contrat.exemple,
  paliers: contrat.exemple.paliers.map((p) => ({
    ...p,
    faits: 0,
    gestes: p.gestes.map((g) => (g.etat === 'fait' ? { ...g, etat: 'a_faire', fait_le: null } : g)),
  })),
}

function monter(reponse = PREMIER_JOUR, fiche = null, relances = <p>Relances</p>) {
  const lire = vi.fn(() => Promise.resolve(reponse))
  const store = configureStore({
    reducer: { auth: (s = { user: { id: 7, first_name: 'Yasmine' } }) => s, parametres: (s = { profile: { nom: 'Société Démo' } }) => s },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/prise-en-main']}>
        <Routes>
          <Route path="/prise-en-main" element={<BienvenuePage lire={lire} />} />
          <Route path="/apps" element={<p>Accueil</p>} />
          <Route path="/crm/relances" element={relances} />
          <Route path="/crm/leads/:id" element={<><p>Fiche ouverte</p>{fiche}</>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  )
}
const essayer = () => screen.findByRole('button', { name: /Essayer sur la fiche d’exemple/ })


describe('BienvenuePage', () => {
  beforeEach(() => { vi.clearAllMocks(); window.localStorage.clear() })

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

  // Z24 A4-01 — ouvrir la fiche d'exemple n'est pas voir sa file : la preuve ne part que de l'écran.
  it('Essayer ne coche pas « Ouvrir ma file du jour »', async () => {
    creerFicheExemple.mockResolvedValue({ fiche: FICHE })
    monter()
    await userEvent.click(await essayer())
    expect(await screen.findByText('Fiche ouverte')).toBeTruthy()
    expect(signalerOuverture).not.toHaveBeenCalledWith('ouvrir_file_du_jour')
  })

  // Z18 A3-01 — arrivée sur la fiche d'exemple, le geste suivant est amené sous les yeux.
  it('Essayer montre sur la fiche le geste qui suit', async () => {
    creerFicheExemple.mockResolvedValue({ fiche: FICHE })
    monter(PREMIER_JOUR, <button type="button" data-aide="geste-noter-appel">Numéro de la fiche</button>)
    await userEvent.click(await essayer())
    const cible = await screen.findByRole('button', { name: 'Numéro de la fiche' })
    await waitFor(() => expect(cible).toHaveFocus())
  })

  // Z18 A3-10 — à 390×844 le bouton doré tombait à y=942 : au téléphone il reste en bas d'écran.
  it('au téléphone, l’action dorée reste dans le premier écran', async () => {
    monter()
    const bouton = await essayer()
    expect(bouton.parentElement.className.split(' ')).toEqual(expect.arrayContaining(['max-lg:sticky', 'max-lg:bottom-0']))
  })

  // Z18 A3-11 — la commerciale voyait six tailles de texte.
  it('Commercial : pas plus de cinq tailles de texte au téléphone (K15)', async () => {
    monter()
    await essayer()
    expect(tailles(document.body).length).toBeLessThanOrEqual(5)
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

  it('le mot écrit à l’accord se voit dès le premier jour (C-10)', async () => {
    const mot = { texte: 'Bienvenue à vous.', le: '2027-01-04T08:00:00+01:00', auteur: 'Reda' }
    monter({ ...PREMIER_JOUR, mot, mots: [mot] })
    await essayer()
    expect(screen.getByRole('region', { name: 'Nouvelles' }).textContent).toContain('« Bienvenue à vous. »')
  })

  it('tous les gestes du jour déjà sus : pas de « première journée » (A-18)', async () => {
    const [jour1, ...suite] = PREMIER_JOUR.paliers
    const su = { ...jour1, total: 0, gestes: jour1.gestes.map((g) => ({ ...g, etat: 'sait_deja' })) }
    monter({ ...PREMIER_JOUR, paliers: [su, ...suite] })
    expect(await screen.findByRole('heading', { name: 'Ma prise en main' })).toBeTruthy()
    expect(document.body.textContent).not.toContain('Votre première journée')
  })

  it('l\'action du Technicien est Ouvrir ma journée', async () => {
    const gestes = registre.exemple.gestes.filter((g) => g.role === 'Technicien' && g.palier === 'aujourd_hui')
      .map((g) => ({ ...g, etat: 'a_faire', fait_le: null }))
    monter({
      ...PREMIER_JOUR, referent: null,
      paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 0, total: gestes.length, gestes }],
    })
    const lien = await screen.findByRole('link', { name: /Ouvrir ma journée/ })
    expect(lien.getAttribute('href')).toBe('/ma-journee')
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(document.body.textContent).toContain('Presque tout marche sans réseau.Chaque geste se coche tout seul.')
    expect(document.body.textContent).toContain('adressez-vous au Directeur')
    expect(screen.queryByText(/fiche d’exemple/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Plus tard' })).toBeTruthy()
    expect(lireFicheExemple).not.toHaveBeenCalled()
  })

  it('au téléphone, pas plus de cinq tailles de texte (K15, B13)', async () => {
    const avant = window.matchMedia
    window.matchMedia = () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })
    try {
      const gestes = registre.exemple.gestes.filter((g) => g.role === 'Technicien' && g.palier === 'aujourd_hui')
        .map((g) => ({ ...g, etat: 'a_faire', fait_le: null }))
      monter({
        ...PREMIER_JOUR,
        paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 0, total: gestes.length, gestes }],
      })
      await screen.findByRole('link', { name: /Ouvrir ma journée/ })
      expect(tailles(document.body)).toEqual([13, 15, 17, 30])
    } finally { window.matchMedia = avant }
  })

  it('sans accord, on repart à l’accueil', async () => {
    monter(contrat.exemple_non_accorde)
    expect(await screen.findByText('Accueil')).toBeTruthy()
  })

  // C-04 : la page du premier jour ne revient pas après le premier jour.
  const etatCourant = async () => {
    const carte = await screen.findByRole('complementary', { name: 'Ma prise en main' })
    expect(carte.getAttribute('data-variante')).toBe('paliers')
    expect(document.body.textContent).not.toContain('Bienvenue')
    return carte
  }

  it('après le premier jour : les paliers, la fiche d’exemple, le référent et la file', async () => {
    const { container } = monter(contrat.exemple)
    const carte = await etatCourant()
    expect(carte.textContent).toContain('Cette semaine')
    expect(await screen.findByRole('button', { name: 'Créer ma fiche d’exemple' })).toBeTruthy()
    expect(carte.textContent).toContain('Demander à Salma')
    // A2-15 — « Ouvrir ma file du jour » est déjà coché : le bouton mène au geste en cours.
    expect(screen.queryByRole('link', { name: 'Ouvrir ma file du jour' })).toBeNull()
    const action = screen.getByRole('link', { name: 'Le faire maintenant' })
    expect(action.getAttribute('href')).toBe('/crm/relances')
    const dorees = [...container.querySelectorAll('a, button')].filter((el) => el.className.includes('bg-[#e2b54a]'))
    expect(dorees).toEqual([action])
  })

  // Z18 A3-01 — « Le faire maintenant » de la page montre le geste sur l'écran d'arrivée.
  it('après le premier jour : « Le faire maintenant » montre le geste à l’arrivée', async () => {
    monter(contrat.exemple, null, <button type="button" data-aide="geste-envoyer-whatsapp">WhatsApp de la ligne</button>)
    await etatCourant()
    await userEvent.click(screen.getByRole('link', { name: 'Le faire maintenant' }))
    const cible = await screen.findByRole('button', { name: 'WhatsApp de la ligne' })
    await waitFor(() => expect(cible).toHaveFocus())
  })

  it('après le premier jour, la file pas encore ouverte : le bouton le dit (A2-15)', async () => {
    monter({
      ...contrat.exemple,
      geste_suivant: 'ouvrir_file_du_jour',
      plus_tard_le: '2026-12-26T08:00:00Z',
      paliers: PREMIER_JOUR.paliers,
    })
    await etatCourant()
    const [doree] = screen.getAllByRole('link', { name: 'Ouvrir ma file du jour' }).filter((el) => el.className.includes('bg-[#e2b54a]'))
    expect(doree.getAttribute('href')).toBe('/crm/relances')
  })

  it('stockage fermé : la page du premier jour reste, sans erreur ; ouvert, le jour est noté', async () => {
    monter()
    await essayer()
    expect(window.localStorage.getItem('taqinor.priseEnMain.bienvenue.7')).toBe(new Date().toDateString())
    cleanup()
    window.localStorage.clear()
    const ecriture = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    try {
      monter()
      expect(await essayer()).toBeTruthy()
      expect(ecriture).toHaveBeenCalled()
    } finally { ecriture.mockRestore() }
  })

  it('le lendemain, même sans geste fait : l’état courant', async () => {
    window.localStorage.setItem('taqinor.priseEnMain.bienvenue.7', new Date(Date.now() - 86400000).toDateString())
    monter()
    await etatCourant()
  })

  it('le même jour, la page du premier jour reste', async () => {
    monter().unmount()
    await new Promise((r) => { setTimeout(r, 0) })
    const premiere = monter()
    await essayer()
    premiere.unmount()
    monter()
    await essayer()
  })

  it('« Plus tard » déjà dit : l’état courant, déplié', async () => {
    monter({ ...PREMIER_JOUR, plus_tard_le: '2027-01-04T09:00:00Z' })
    expect((await etatCourant()).textContent).toContain('Le geste en cours')
  })

  it('après le premier jour, le Technicien voit ses paliers et sa journée', async () => {
    const gestes = registre.exemple.gestes.filter((g) => g.role === 'Technicien' && g.palier === 'aujourd_hui')
      .map((g, i) => ({ ...g, etat: i === 0 ? 'fait' : 'a_faire', fait_le: i === 0 ? '2027-01-04T09:00:00Z' : null }))
    monter({
      ...contrat.exemple,
      paliers: [{ cle: 'aujourd_hui', titre: 'Aujourd\'hui', faits: 1, total: gestes.length, gestes }],
    })
    await etatCourant()
    expect(screen.getByRole('link', { name: 'Ouvrir ma journée' }).getAttribute('href')).toBe('/ma-journee')
    expect(screen.queryByText(/fiche d’exemple/)).toBeNull()
  })
})
