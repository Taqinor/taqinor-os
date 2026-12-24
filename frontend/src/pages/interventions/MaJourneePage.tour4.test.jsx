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
// La carte (chargée à part) demande le thème de l'application : un témoin suffit ici.
vi.mock('../../components/MapView', () => ({ default: () => null }))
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
    it('lu, et rien pour demain : « à renseigner » ; lecture refusée : « Liste non chargée »', async () => {
      const d = preparer()
      for (const [reponse, dit] of [[() => materiel('2020-01-01', {}), 'à renseigner'],
        [() => installationsApi.getChantiersMateriel.mockRejectedValue(new Error('403')), 'Liste non chargée']]) {
        await readCache.vider()
        reponse()
        rendre()
        await waitFor(async () => expect(await charge()).toHaveTextContent(dit))
        expect(d.a_charger).toBeNull()
        cleanup()
      }
    })
    it('préparation du premier chantier : elle garde la main pour lui', async () => {
      const d = preparer({}, { a_charger: [] })
      materiel(d.date, { source: 'preparation' }) // la même liste, sans savoir qu'elle est cochée « chargé »
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Tout est chargé'))
    })
  })

  describe('Tour 5 — À charger demain matin (T5-J1)', () => {
    const deuxPoses = (jour) => installationsApi.getChantiersMateriel.mockResolvedValue({ data: { date: jour, a_charger: { jour, equipes: [
      { equipe_id: 1, installation_id: 105, source: 'deja_sorti', lignes: [] },
      { equipe_id: 2, installation_id: 9, source: 'nomenclature', lignes: [
        { designation: 'Panneau 550 Wc', quantite: 12, unite: 'u', etat: 'a_charger' },
        { designation: 'Onduleur 5 kW', quantite: 1, unite: 'u', etat: 'a_charger' }] }] } } })
    it('premier chantier déjà sorti, seconde pose à charger : la seconde est dite', async () => {
      deuxPoses(preparer().date)
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('12 panneaux 550 Wc, 1 onduleur 5 kW'))
      expect(await charge()).not.toHaveTextContent('déjà sorti')
    })
    it('préparation du premier et seconde pose : les deux, le même article additionné', async () => {
      deuxPoses(preparer({}, { a_charger: [{ designation: 'Panneau 550 Wc', quantite: 60 }] }).date)
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('72 panneaux 550 Wc, 1 onduleur 5 kW'))
    })
    it('pendant la lecture : « Chargement… », jamais « à renseigner »', async () => {
      const d = preparer()
      let repond
      installationsApi.getChantiersMateriel.mockReturnValue(new Promise((ok) => { repond = ok }))
      rendre()
      expect(await charge()).toHaveTextContent('Chargement…')
      expect(await charge()).toHaveAttribute('aria-busy', 'true')
      expect(await charge()).not.toHaveTextContent('à renseigner')
      repond({ data: { a_charger: { jour: d.date, equipes: [] } } })
      await waitFor(async () => expect(await charge()).toHaveTextContent('à renseigner'))
      expect(await charge()).not.toHaveAttribute('aria-busy')
    })
  })

  describe('Tour 5 — « Ensuite » (T3-J1) et ouverture (T5-J2)', () => {
    const stops = (...autres) => {
      const d = preparer()
      const { data } = reponseContrat('installations', 'ma_tournee_journee')
      const base = { ...data.stops[0], jour_chantier: null, annulee: false, retour_depot_le: null, statut: 'a_preparer' }
      installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, demain: { ...d, client_nom: 'Client Demain' }, stops: [
        { ...base, statut: 'sur_site', client_nom: 'Usine Atlas' }, ...autres.map((s, i) => ({ ...base, id: 900 + i, ...s }))] } })
    }
    const lignes = async () => [...(await screen.findByRole('region', { name: 'Ensuite' }))
      .querySelectorAll('.ch-journee__ligne--demain')].map((l) => l.textContent.replace(/\u00a0/g, ' '))
    it('deux arrêts le même jour : le second est annoncé avant demain', async () => {
      stops({ client_nom: 'Omar Tazi' })
      rendre()
      const l = await lignes()
      expect(l).toHaveLength(2)
      expect(l[0]).toBe('Aujourd’hui · Omar Tazi')
      expect(l[1]).toMatch(/^Demain .*Client Demain/)
    })
    it('dans l’ordre de l’heure promise ; sans heure à la suite ; ni annulé ni fini', async () => {
      stops({ client_nom: 'Sans heure' }, { client_nom: 'Après-midi', fenetre_debut: '14:00:00', fenetre_fin: '16:00:00' },
        { client_nom: 'Annulé', annulee: true }, { client_nom: 'Fini', statut: 'terminee' },
        { client_nom: 'Matin', fenetre_debut: '09:30:00' })
      rendre()
      expect((await lignes()).slice(0, -1)).toEqual(['Aujourd’hui · MatinAttendu à 09:30',
        'Aujourd’hui · Après-midiAttendu entre 14:00 et 16:00', 'Aujourd’hui · Sans heure'])
    })
    it('un seul arrêt : la ligne « Demain » seule, comme la maquette', async () => {
      stops()
      rendre()
      expect(await lignes()).toHaveLength(1)
    })
    it('à l’ouverture : la silhouette de l’écran dès la première image, jusqu’aux données', async () => {
      preparer()
      let repond
      const reponse = await installationsApi.getMaTournee()
      installationsApi.getMaTournee.mockReturnValue(new Promise((ok) => { repond = ok }))
      const { container } = rendre()
      const attente = container.querySelector('.ch-journee__squelette')
      expect(attente).toHaveTextContent('Chargement de vos interventions')
      expect(attente).toHaveAttribute('role', 'status')
      repond(reponse)
      await screen.findByRole('region', { name: 'Ensuite' })
      expect(container.querySelector('.ch-journee__squelette')).toBeNull()
    })
    it.each([[1, '1 photo requise'], [6, '6 photos requises']])('T5-J5 — %i photo(s) : accord écrit', async (n, dit) => {
      stops({ client_nom: 'Omar Tazi', photos_obligatoires_manquantes: n })
      rendre()
      await userEvent.click(await screen.findByRole('button', { name: 'Carte et liste du jour' }))
      expect(await screen.findByText(dit)).toBeInTheDocument()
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

    it('T4-J4 — accord donné, tournée relue encore « a_accepter », puis écran rouvert : aucune seconde notice', async () => {
      await aAccepte() // la tournée, relue après l'accord, dit toujours « a_accepter »
      expect(installationsApi.getMaTournee.mock.calls.length).toBeGreaterThanOrEqual(2)
      repondre('actif')
      ouvrir(1)
      await waitFor(() => expect(watchPosition).toHaveBeenCalledTimes(1))
      expect(screen.queryByRole('button', accord)).not.toBeInTheDocument()
      expect(screen.queryByTestId('gps-notice')).not.toBeInTheDocument()
      expect(screen.queryByTestId('gps-carte-accord')).not.toBeInTheDocument()
      expect(installationsApi.accepterConsentementGps).toHaveBeenCalledTimes(1)
    })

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
