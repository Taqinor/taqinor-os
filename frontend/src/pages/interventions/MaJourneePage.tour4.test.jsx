import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

// Tour 4 — « Ma journée » : écrans voisins préchargés, même valeur que Matériel, accord GPS une seule fois.
const { precharger } = vi.hoisted(() => ({ precharger: vi.fn() }))
vi.mock('../../router/prefetchMap', () => ({ prefetchRoute: precharger }))
vi.mock('../../api/installationsApi', async () => ({
  default: {
    getMaTournee: vi.fn(), getMonConsentementGps: vi.fn(), accepterConsentementGps: vi.fn(),
    getChantiersMateriel: vi.fn(), getPreparation: vi.fn(),
    getPlanPose: vi.fn(), getInstallation: vi.fn(() => Promise.reject(new Error('non mocké'))),
    getMeteoTerrain: vi.fn(() => Promise.reject(new Error('non mocké'))),
    getChecklist: vi.fn(() => Promise.reject(new Error('non mocké'))),
    ...(await import('../../test/mocksMaJournee')).panneauxRejetes(),
  },
}))
vi.mock('../../api/crmApi', () => ({ default: { getRelances: vi.fn(() => Promise.resolve({ data: { results: [] } })) } }))

import installationsApi from '../../api/installationsApi'
import MaJourneePage from './MaJourneePage'
import ManqueMateriel from '../../features/installations/terrain/ManqueMateriel'
import { readCache } from '../../features/offlinesync/readCache'
import { emitAuthLogout } from '../../providers/session-bridge'
import { publierEtatReseau } from '../../lib/sondeReseau'
import { polyfillResizeObserver } from '../../test/selectNatif'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'
import { todayLocalIso } from '../../lib/dateLocale'

beforeAll(polyfillResizeObserver)

const preparer = (stop = {}, demain = {}) => {
  const { data } = reponseContrat('installations', 'ma_tournee_journee')
  const d = { ...data.demain, installation: 105, a_charger: null, heure_depart_depot: null, ...demain }
  installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, demain: d,
    stops: [{ ...data.stops[0], statut: 'sur_site', annulee: false, retour_depot_le: null, ...stop }] } })
  return d
}
const materiel = (jour, equipe) => {
  const { a_charger: a } = exempleContrat('installations', 'chantiers_materiel')
  installationsApi.getChantiersMateriel.mockResolvedValue({
    data: { date: jour, a_charger: { jour, equipes: [{ ...a.equipes[0], installation_id: 105, ...equipe }] } } })
}
const rendre = () => render(<MemoryRouter><MaJourneePage /></MemoryRouter>)
const charge = async () => (await screen.findByRole('region', { name: 'Ensuite' })).querySelector('.ch-journee__charge')

beforeEach(async () => {
  vi.clearAllMocks(); localStorage.clear(); await readCache.vider()
  installationsApi.getMonConsentementGps.mockResolvedValue({ data: { statut: 'actif' } })
})
afterEach(() => { cleanup(); publierEtatReseau(true) })

describe('Ma journée — tour 4', () => {
  it('T4-J1 — en ligne, « Mes chantiers » et « Matériel » sont chargés d’avance ; hors ligne, rien n’est tenté', async () => {
    preparer()
    rendre()
    await waitFor(() => expect(precharger.mock.calls.map(([c]) => c)).toEqual(['/chantiers', '/chantiers/materiel']))
    cleanup(); precharger.mockClear()
    publierEtatReseau(false)
    rendre()
    await screen.findByRole('region', { name: 'Ensuite' })
    expect(precharger).not.toHaveBeenCalled()
  })

  describe('T4-J2 — « À charger demain matin » dit ce que dit l’écran Matériel', () => {
    it('déjà sorti du dépôt ; gardé pour la lecture sans réseau', async () => {
      const d = preparer()
      materiel(d.date, { source: 'deja_sorti', lignes: [] })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Rien, tout est déjà sorti'))
      expect(await charge()).not.toHaveAttribute('data-vide')
      await waitFor(async () => expect((await readCache.get('demain', todayLocalIso()))?.data.materiel).toBeTruthy())
      cleanup()
      installationsApi.getMaTournee.mockRejectedValue(new Error('Network Error'))
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Rien, tout est déjà sorti'))
    })
    it('nomenclature : ses lignes ; aucun article : dit aussi', async () => {
      const d = preparer()
      materiel(d.date, { source: 'nomenclature' })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('60 Panneaux, 4 Rails'))
      cleanup()
      materiel(d.date, { source: 'nomenclature', lignes: [] })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Aucun article listé'))
    })
    it('autre jour, autre chantier ou lecture refusée : « à renseigner » ; préparation servie : pas de seconde lecture', async () => {
      const d = preparer()
      for (const reponse of [() => materiel('2020-01-01', {}), () => materiel(d.date, { installation_id: 9 }),
        () => installationsApi.getChantiersMateriel.mockRejectedValue(new Error('403'))]) {
        reponse()
        rendre()
        await waitFor(() => expect(installationsApi.getChantiersMateriel).toHaveBeenCalled())
        expect(await charge()).toHaveTextContent('à renseigner')
        cleanup(); installationsApi.getChantiersMateriel.mockClear()
      }
      preparer({}, { a_charger: [] })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Tout est chargé'))
      expect(installationsApi.getChantiersMateriel).not.toHaveBeenCalled()
    })
  })

  describe('T4-J4 et point figé 14 — l’accord GPS : une fois, et jamais pour un autre', () => {
    const accord = { name: /J.ai lu et j.accepte/ }
    const aLire = { name: 'Conditions de géolocalisation' }
    const watchPosition = vi.fn(() => 1)
    beforeEach(() => {
      watchPosition.mockClear()
      Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition, clearWatch: vi.fn() } })
    })
    afterEach(() => { cleanup(); delete navigator.geolocation })
    const ouvrir = (id) => {
      const auth = { user: { id, first_name: `Compte ${id}` }, role: 'normal', permissions: ['installation_voir'] }
      return render(<main id="contenu"><Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
        <MemoryRouter><MaJourneePage /></MemoryRouter></Provider></main>)
    }
    const repondre = (statut) => installationsApi.getMonConsentementGps.mockResolvedValue({
      data: { ...exempleContrat('installations', 'gps_mon_consentement'), statut } })
    const panne = () => installationsApi.getMonConsentementGps.mockRejectedValue(new Error('Network Error'))
    const aAccepte = async () => { // le compte 1 accepte sur ce téléphone
      preparer({ gps_consentement: 'a_accepter' })
      repondre('a_accepter')
      installationsApi.accepterConsentementGps.mockResolvedValue({
        data: { ...exempleContrat('installations', 'gps_mon_consentement'), statut: 'actif' } })
      const vue = ouvrir(1)
      vue.container.querySelector('#contenu').scrollTo = vi.fn()
      await userEvent.click(await screen.findByRole('button', accord))
      expect(vue.container.querySelector('#contenu').scrollTo).toHaveBeenCalledWith(0, 0)
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('button', accord)).not.toBeInTheDocument()
      cleanup(); watchPosition.mockClear()
    }

    it('accord donné, rouvert sans réseau par le même compte : rien à redemander, le suivi repart', async () => {
      await aAccepte()
      panne(); installationsApi.getMaTournee.mockRejectedValue(new Error('Network Error'))
      ouvrir(1)
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('button', accord)).not.toBeInTheDocument()
      expect(screen.queryByRole('status', aLire)).not.toBeInTheDocument()
    })

    // La tournée (lue, ou gardée sur le téléphone) porte l'accord de A : elle ne vaut rien pour B.
    it.each([['tournée lue', true], ['tournée gardée sur le téléphone', false]])(
      'téléphone partagé, %s : A accepte, se déconnecte ; B, sans réponse du serveur, n’est pas suivi', async (_n, lue) => {
        await aAccepte()
        preparer({ gps_consentement: 'actif' })
        repondre('actif')
        ouvrir(1)
        await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
        cleanup(); watchPosition.mockClear()
        emitAuthLogout()
        expect(Object.keys(localStorage).filter((c) => c.includes('gps-accord'))).toEqual([])
        panne()
        if (!lue) installationsApi.getMaTournee.mockRejectedValue(new Error('Network Error'))
        ouvrir(2)
        expect(await screen.findByRole('status', aLire)).toHaveTextContent(/Votre position n.est pas relevée/)
        expect(watchPosition).not.toHaveBeenCalled()
        // Le serveur répond : la notice entière se représente à B.
        repondre('a_accepter')
        await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
        expect(await screen.findByTestId('gps-notice')).toBeInTheDocument()
        expect(watchPosition).not.toHaveBeenCalled()
      })

    it('même sans déconnexion entendue, l’accord de A ne sert pas à B', async () => {
      await aAccepte()
      preparer({ gps_consentement: 'actif' }); panne()
      ouvrir(2)
      expect(await screen.findByRole('status', aLire)).toBeInTheDocument()
      expect(watchPosition).not.toHaveBeenCalled()
    })

    it('A se reconnecte : son accord est redemandé au serveur, pas supposé', async () => {
      await aAccepte()
      emitAuthLogout()
      installationsApi.getMonConsentementGps.mockClear()
      preparer({ gps_consentement: 'actif' }); panne()
      ouvrir(1)
      expect(await screen.findByRole('status', aLire)).toBeInTheDocument()
      expect(installationsApi.getMonConsentementGps).toHaveBeenCalled()
      expect(watchPosition).not.toHaveBeenCalled()
      repondre('actif')
      await userEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('status', aLire)).not.toBeInTheDocument()
    })

    it('tant que le serveur n’a pas répondu : aucun relevé', async () => {
      preparer({ gps_consentement: 'actif' })
      let repond
      installationsApi.getMonConsentementGps.mockReturnValue(new Promise((ok) => { repond = ok }))
      ouvrir(2)
      await screen.findByRole('region', { name: 'Ensuite' })
      await act(async () => {})
      expect(watchPosition).not.toHaveBeenCalled()
      repond({ data: { statut: 'actif' } })
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
    })

    it.each(['absent', 'revoque'])('réponse « %s » : la tournée qui dit « actif » n’ouvre aucun suivi', async (statut) => {
      preparer({ gps_consentement: 'actif' }); repondre(statut)
      ouvrir(2)
      await screen.findByTestId(statut === 'absent' ? 'gps-non-active' : 'gps-consentement-retire')
      expect(watchPosition).not.toHaveBeenCalled()
    })
  })

  it('T4-J5 — « Il me manque du matériel » ne propose aucune prestation', async () => {
    installationsApi.getPreparation.mockResolvedValue({ data: { materiel: [
      'Panneau 550 Wc', 'Installation et mise en service', 'Transport', 'Main d’œuvre', 'Rail de pose', 'Interrupteur',
    ].map((designation, i) => ({ id: i + 1, designation, quantite_requise: 1 })) } })
    render(<ManqueMateriel ouvert stop={{ id: 3, installation: 12 }} onFermer={() => {}} />)
    const choix = await screen.findByLabelText('Choisir dans le matériel du chantier')
    expect(within(choix).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['— Choisir —', 'Panneau 550 Wc', 'Rail de pose', 'Interrupteur'])
    fireEvent.change(choix, { target: { value: '5' } })
    expect(screen.getByLabelText('Désignation')).toHaveValue('Rail de pose')
  })
})
