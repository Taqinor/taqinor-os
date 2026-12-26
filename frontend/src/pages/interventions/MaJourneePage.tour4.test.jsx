import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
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
vi.mock('../../hooks/useEstTelephone', () => ({ default: vi.fn(() => false) }))
// La carte (chargée à part) demande le thème de l'application : un témoin suffit ici.
vi.mock('../../components/MapView', () => ({ default: () => null }))
vi.mock('../../api/crmApi', () => ({ default: { getRelances: vi.fn(() => Promise.resolve({ data: { results: [] } })) } }))

import installationsApi from '../../api/installationsApi'
import useEstTelephone from '../../hooks/useEstTelephone'
import MaJourneePage, { FinDeJourneePage } from './MaJourneePage'
import ManqueMateriel from '../../features/installations/terrain/ManqueMateriel'
import { readCache } from '../../features/offlinesync/readCache'
import { ATTENTE_MS, tourneeRapide } from '../../features/offlinesync/lectureRapide'
import { emitAuthLogout } from '../../providers/session-bridge'
import { publierEtatReseau } from '../../lib/sondeReseau'
import { deLigne } from '../../features/installations/libelleArticle'
import { finDeCoupure, premiereErreurDeLaCoupure } from '../../lib/apiError'
import { polyfillResizeObserver } from '../../test/selectNatif'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'
import { todayLocalIso } from '../../lib/dateLocale'

beforeAll(polyfillResizeObserver)

const preparer = (stop = {}, demain = {}) => {
  const { data } = reponseContrat('installations', 'ma_tournee_journee')
  const d = { ...data.demain, installation: 105, installations: [105], a_charger: null, heure_depart_depot: null, ...demain }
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
    await waitFor(() => expect(precharger.mock.calls.map(([c]) => c)).toEqual(['/chantiers', '/chantiers/materiel', '/interventions']))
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
    it('rejeu final — préparation vide : la raison servie, jamais « Tout est chargé » d’office', async () => {
      for (const [a_charger_source, dit] of [['deja_sorti', 'Rien, tout est déjà sorti'], ['a_renseigner', 'à renseigner'], ['charge', 'Tout est chargé']]) {
        await readCache.vider()
        const d = preparer({}, { a_charger: [], a_charger_source })
        materiel(d.date, { source: a_charger_source, lignes: [] })
        rendre()
        await waitFor(async () => expect(await charge()).toHaveTextContent(dit))
        cleanup()
      }
    })
  })

  describe('Tours 5 et 6 — À charger demain matin, chantier par chantier (T5-J1, T6-J1)', () => {
    const RIAD = { equipe_id: 2, installation_id: 9, chantier: 'Riad Fassi — Fès', jour_rang: 1, jour_total: 1, source: 'nomenclature', lignes: [
      { designation: 'Panneau 550 Wc', quantite: 12, unite: 'u', etat: 'a_charger' },
      { designation: 'Onduleur 5 kW', quantite: 1, unite: 'u', etat: 'a_charger' }] }
    const ATLAS = { equipe_id: 1, installation_id: 105, chantier: 'Usine Atlas Plast — Mohammedia', source: 'deja_sorti', lignes: [] }
    const servir = (jour, ...equipes) => installationsApi.getChantiersMateriel.mockResolvedValue({ data: { date: jour, a_charger: { jour, equipes } } })
    const deux = (plus = {}) => preparer({}, { installations: [105, 9], client_nom: 'Usine Atlas Plast', ...plus }).date
    const rangee = async (id) => (await screen.findByRole('region', { name: 'Ensuite' })).querySelector(`[data-chantier="${id}"]`)
    it('deux chantiers demain : chacun sa ligne et SON matériel, jamais celui de l’autre', async () => {
      servir(deux(), ATLAS, RIAD)
      rendre()
      await waitFor(async () => expect(await rangee(9)).toHaveTextContent('12 panneaux 550 Wc, 1 onduleur 5 kW'))
      expect(await rangee(9)).toHaveTextContent('Riad Fassi — Fès')
      expect(await rangee(9)).not.toHaveTextContent('Atlas')
      expect(await rangee(105)).toHaveTextContent('Usine Atlas Plast')
      expect(await rangee(105)).toHaveTextContent('Rien, tout est déjà sorti')
      expect(await rangee(105)).not.toHaveTextContent('panneaux')
      const ensuite = screen.getByRole('region', { name: 'Ensuite' })
      expect(ensuite).not.toHaveTextContent('Départ du dépôt') // aucune heure servie
      expect(ensuite.querySelector('.ch-journee__ligne--depart')).toBeNull()
      expect(screen.getAllByRole('link', { name: 'Voir la liste' })).toHaveLength(1)
    })
    it('deux chantiers demain, heure servie : une seule ligne « Départ du dépôt »', async () => {
      servir(deux({ heure_depart_depot: '07:30' }), ATLAS, RIAD)
      rendre()
      await waitFor(async () => expect(await rangee(9)).toHaveTextContent('12 panneaux 550 Wc'))
      const ensuite = screen.getByRole('region', { name: 'Ensuite' })
      expect(ensuite.querySelector('.ch-journee__ligne--depart')).toHaveTextContent(/^Départ du dépôt à 07:30$/)
      expect(within(ensuite).getAllByText(/Départ du dépôt/)).toHaveLength(1)
    })
    it('préparation du premier et seconde pose : le même article n’est pas additionné entre chantiers', async () => {
      const prep = [{ designation: 'Panneau 550 Wc', quantite: 60 }]
      servir(deux({ a_charger: prep }), { ...ATLAS, source: 'preparation', lignes: [{ ...prep[0], etat: 'a_charger' }] }, RIAD)
      rendre()
      await waitFor(async () => expect(await rangee(9)).toHaveTextContent('12 panneaux 550 Wc'))
      expect(await rangee(105)).toHaveTextContent('60 panneaux 550 Wc')
      expect(screen.getByRole('region', { name: 'Ensuite' })).not.toHaveTextContent('72')
    })
    it('un seul chantier demain : le matériel d’un chantier où l’on ne va pas n’est pas affiché', async () => {
      servir(preparer({}, { installations: [105] }).date, ATLAS, RIAD)
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Rien, tout est déjà sorti'))
      expect(screen.getByRole('region', { name: 'Ensuite' })).not.toHaveTextContent('panneaux')
      expect(await rangee(105)).toBeNull()
    })
    it('liste non lue : l’autre chantier de demain est quand même annoncé', async () => {
      deux()
      installationsApi.getChantiersMateriel.mockRejectedValue(new Error('403'))
      rendre()
      await waitFor(async () => expect(await rangee(105)).toHaveTextContent('Liste non chargée'))
      expect(screen.getByRole('region', { name: 'Ensuite' })).toHaveTextContent('Demain aussi : 1 autre chantier')
    })
    it('article à stock 0 : « Manquant », jamais compté « à charger » — un et deux chantiers', async () => {
      const lignes = [...RIAD.lignes, { designation: 'Batterie 5 kWh', quantite: 2, unite: 'u', etat: 'manquant' }]
      servir(preparer({}, { installations: [105] }).date, { ...RIAD, installation_id: 105, lignes })
      const { container } = rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent(/^12 panneaux 550 Wc, 1 onduleur 5 kW$/))
      const ensuite = screen.getByRole('region', { name: 'Ensuite' })
      expect(ensuite).toHaveTextContent('Manquant : 2 batteries 5 kWh — prévenez le bureau')
      expect(container.querySelector('.ch-journee')).toHaveAttribute('data-serre')
      cleanup()
      servir(deux(), ATLAS, { ...RIAD, lignes })
      rendre()
      await waitFor(async () => expect(await rangee(9)).toHaveTextContent('Manquant : 2 batteries 5 kWh — prévenez le bureau'))
      expect((await rangee(9)).querySelector('.ch-journee__charge')).not.toHaveTextContent('batterie')
      expect(await rangee(105)).not.toHaveTextContent('Manquant')
    })
    it('tout manque : rien n’est dit « à charger »', async () => {
      servir(preparer().date, { ...RIAD, installation_id: 105, lignes: RIAD.lignes.map((l) => ({ ...l, etat: 'manquant' })) })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Rien en stock'))
      expect(screen.getByRole('region', { name: 'Ensuite' })).toHaveTextContent('Manquant : 12 panneaux 550 Wc, 1 onduleur 5 kW')
    })
    it('préparation : l’état vient de la liste du même chantier ; prestation écartée ; Matériel non lu : disponibilité inconnue', async () => {
      const prep = [{ designation: 'Panneau 550 Wc', quantite: 12 }, { designation: 'Onduleur 5 kW', quantite: 1 }, { designation: 'Installation', quantite: 1 }]
      const { date } = preparer({}, { a_charger: prep })
      servir(date, { ...RIAD, installation_id: 105, source: 'preparation', lignes: [RIAD.lignes[0], { ...RIAD.lignes[1], etat: 'manquant' }] })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent(/^12 panneaux 550 Wc$/))
      const ensuite = () => screen.getByRole('region', { name: 'Ensuite' })
      expect(ensuite()).toHaveTextContent('Manquant : 1 onduleur 5 kW — prévenez le bureau')
      expect(ensuite()).not.toHaveTextContent('Installation')
      cleanup(); await readCache.vider()
      installationsApi.getChantiersMateriel.mockRejectedValue(new Error('403'))
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('Disponibilité à renseigner'))
      expect(ensuite()).toHaveTextContent('12 panneaux 550 Wc, 1 onduleur 5 kW et 1 autre : disponibilité à renseigner')
    })
    it('deux équipes sur le même chantier : la nomenclature n’est comptée qu’une fois', async () => {
      const e = { ...RIAD, installation_id: 105 }
      servir(preparer().date, e, { ...e, equipe_id: 3 })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent('12 panneaux 550 Wc, 1 onduleur 5 kW'))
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
    it('T6-J3 — chantier d’un seul jour : aucun « jour 1 » ; de plusieurs jours : le rang', async () => {
      for (const [total, dit] of [[1, false], [3, true]]) {
        stops({ client_nom: 'Omar Tazi', jour_chantier: { n: 1, total } })
        rendre()
        const [omar] = await lignes()
        expect(/jour 1/.test(omar)).toBe(dit)
        cleanup()
      }
    })
    it('T6-J4 — la ligne d’un arrêt du jour ouvre cet arrêt', async () => {
      stops({ client_nom: 'Omar Tazi' })
      let ou
      const Temoin = () => { ou = useLocation().pathname; return null }
      render(<MemoryRouter><MaJourneePage /><Temoin /></MemoryRouter>)
      await userEvent.click(await screen.findByRole('button', { name: /Aujourd’hui.*Omar Tazi/ }))
      expect(ou).toBe('/ma-journee/sur-le-toit/900')
    })
    it('T6-J2 — au téléphone, « Il me manque du matériel » est dans le pied collant ; forme resserrée dès deux arrêts', async () => {
      useEstTelephone.mockReturnValue(true)
      try {
        for (const [autres, serre] of [[[], false], [[{ client_nom: 'Omar Tazi' }], true]]) {
          stops(...autres)
          const store = configureStore({ reducer: { auth: (e = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }) => e } })
          const { container } = render(<Provider store={store}><MemoryRouter><MaJourneePage /></MemoryRouter></Provider>)
          const bouton = await screen.findByRole('button', { name: 'Il me manque du matériel' })
          expect(bouton.closest('.ch-journee__zone-or')).not.toBeNull()
          expect(container.querySelector('.ch-journee').hasAttribute('data-serre')).toBe(serre)
          cleanup()
        }
      } finally { useEstTelephone.mockReturnValue(false) }
    })
    // Lignes de 48 px mesurées comme au navigateur, à partir de 300 px ; le pied collant à `pied`, l'écart de l'écran à 8 px.
    const auTelephone = async (pied, verifier, autres = [{ client_nom: 'Omar Tazi' }]) => {
      useEstTelephone.mockReturnValue(true)
      const zone = { scrollTop: 0 }
      const espions = [
        vi.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ rowGap: '8px', getPropertyValue: () => '' })),
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function lire() {
          if (this.classList.contains('ch-journee__zone-or')) return { top: pied, bottom: pied + 191 }
          const racine = this.closest('.ch-journee')
          const rang = this.classList.contains('ch-journee__ligne') ? [...racine.querySelectorAll('.ch-journee__ligne')].indexOf(this) : -1
          const h = (racine?.hasAttribute('data-serre') ? 48 : 60) + (Number.parseFloat(racine?.style.getPropertyValue('--mj-aere')) || 0)
          return rang < 0 ? { top: 0, bottom: 0 } : { top: 300 + rang * h - zone.scrollTop, bottom: 300 + (rang + 1) * h - zone.scrollTop }
        }),
      ]
      try {
        stops(...autres)
        const store = configureStore({ reducer: { auth: (e = { role: 'normal', role_nom: 'Technicien', permissions: ['installation_voir'] }) => e } })
        const { container } = render(<Provider store={store}><div className="layout-content"><MemoryRouter><MaJourneePage /></MemoryRouter></div></Provider>)
        await screen.findByRole('region', { name: 'Ensuite' })
        await waitFor(() => expect(container.querySelector('.ch-journee__zone-or')).not.toBeNull())
        const defile = container.querySelector('.layout-content')
        await verifier({ container, n: container.querySelectorAll('.ch-journee__ligne').length, aere: () => container.querySelector('.ch-journee').style.getPropertyValue('--mj-aere'),
          defiler: (y) => act(() => { zone.scrollTop = y; defile.scrollTop = y; fireEvent.scroll(defile) }) })
      } finally { espions.forEach((e) => e.mockRestore()); useEstTelephone.mockReturnValue(false) }
    }
    it('téléphone, forme serrée : la place libre se partage entre les lignes, sans bande blanche au-dessus du pied', async () => {
      let n = 0
      await auTelephone(5000, ({ n: lues, aere }) => { n = lues; expect(aere()).toBe('12px') })
      cleanup()
      await auTelephone(300 + n * 48 + 8 + n * 5, ({ aere }) => {
        expect(aere()).toBe('5px')
        expect(screen.queryByRole('button', { name: /plus bas/ })).toBeNull()
      })
    })
    it('téléphone, forme serrée : la dernière ligne visible finit au pied, et l’écran dit combien suivent', async () => {
      let n = 0
      await auTelephone(5000, ({ n: lues }) => { n = lues })
      cleanup()
      await auTelephone(300 + (n - 1) * 48 + 2 * (n - 1), async ({ aere, defiler }) => {
        expect(aere()).toBe('2px')
        expect(await screen.findByRole('button', { name: '↓ 1 ligne plus bas' })).toBeInTheDocument()
        defiler(200)
        expect(screen.queryByRole('button', { name: /plus bas/ })).toBeNull()
      })
    })
    it('téléphone, un seul arrêt : la forme de la maquette tant qu’elle tient, resserrée si une ligne passerait sous le pied', async () => {
      let n = 0
      const forme = (container) => container.querySelector('.ch-journee').hasAttribute('data-serre')
      await auTelephone(5000, ({ container, n: lues, aere }) => { n = lues; expect([forme(container), aere()]).toEqual([false, '']) }, [])
      cleanup()
      await auTelephone(300 + n * 60 - 20, ({ container }) => expect(forme(container)).toBe(true), [])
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

  describe('Tour 7 — hors ligne, un seul état', () => {
    // `premiereErreurDeLaCoupure()` : vrai = la prochaine requête du cadre lèverait « Connexion perdue ».
    beforeEach(finDeCoupure)
    afterEach(() => { finDeCoupure(); vi.restoreAllMocks(); vi.useRealTimers() })
    const muet = Object.assign(new Error('Network Error'), { config: {} })

    it('T4-FIN-2 — le téléphone sans réseau : la coupure est dite par l’écran dès son ouverture', async () => {
      preparer()
      vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
      rendre()
      expect(premiereErreurDeLaCoupure()).toBe(false)
      await screen.findByRole('region', { name: 'Ensuite' })
    })

    it('T4-FIN-2 — réseau perdu sans que le téléphone le sache : la tournée sans réponse suffit, sur les deux écrans', async () => {
      preparer()
      installationsApi.getMaTournee.mockRejectedValue(muet)
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      expect(premiereErreurDeLaCoupure()).toBe(false)
      cleanup(); finDeCoupure()
      render(<MemoryRouter initialEntries={['/ma-journee/fin-de-journee/3']}><Routes>
        <Route path="/ma-journee/fin-de-journee/:id" element={<FinDeJourneePage />} /></Routes></MemoryRouter>)
      await screen.findByText(/Journée non chargée/)
      expect(premiereErreurDeLaCoupure()).toBe(false)
    })

    it('en ligne, ou refus du serveur : l’écran ne fait taire aucun message', async () => {
      preparer()
      rendre()
      await screen.findByRole('region', { name: 'Ensuite' })
      expect(premiereErreurDeLaCoupure()).toBe(true)
      cleanup(); finDeCoupure(); await readCache.vider()
      installationsApi.getMaTournee.mockRejectedValue({ response: { status: 403 } })
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      expect(premiereErreurDeLaCoupure()).toBe(true)
    })

    it('« Tournée indisponible » avec du réseau : relue seule toutes les 10 s, puis plus rien ; un refus ne se relit pas', async () => {
      preparer()
      const bonne = await installationsApi.getMaTournee()
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
      installationsApi.getMaTournee.mockReset()
      installationsApi.getMaTournee.mockRejectedValueOnce({ response: { status: 502 } }).mockRejectedValueOnce(muet).mockResolvedValue(bonne)
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      await act(async () => { vi.advanceTimersByTime(10_000) })
      await act(async () => { vi.advanceTimersByTime(10_000) })
      await screen.findByRole('region', { name: 'Ensuite' })
      expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(3)
      await act(async () => { vi.advanceTimersByTime(60_000) })
      expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(3)
      cleanup(); await readCache.vider()
      installationsApi.getMaTournee.mockReset()
      installationsApi.getMaTournee.mockRejectedValue({ response: { status: 403 } })
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      await act(async () => { vi.advanceTimersByTime(60_000) })
      expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(1)
    })

    it('sortie de lot, D1 — serveur lent : la copie d’abord, puis sa réponse la remplace, même après 25 s', async () => {
      const stop = reponseContrat('installations', 'ma_tournee_journee').data.stops[0]
      for (const delai of [ATTENTE_MS + 500, 25_000]) {
        await readCache.vider()
        preparer({ client_nom: 'Frais' })
        const fraiche = await installationsApi.getMaTournee()
        await readCache.put('tournee', todayLocalIso(), [{ ...stop, statut: 'sur_site', annulee: false, client_nom: 'Gardé' }])
        installationsApi.getMaTournee.mockImplementation((d) => tourneeRapide(d, () => new Promise((ok) => { setTimeout(ok, delai, fraiche) })))
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
        const { container } = rendre()
        await act(async () => { await vi.advanceTimersByTimeAsync(ATTENTE_MS + 100) })
        expect(container).toHaveTextContent('Gardé')
        expect(container).toHaveTextContent(/Données hors-ligne/)
        await act(async () => { await vi.advanceTimersByTimeAsync(delai) })
        expect(container).toHaveTextContent('Frais')
        expect(container).not.toHaveTextContent('Gardé')
        expect(container).not.toHaveTextContent(/Données hors-ligne/)
        vi.useRealTimers(); cleanup()
      }
    })

    it('le retour du réseau relit la tournée aussitôt', async () => {
      preparer()
      const bonne = await installationsApi.getMaTournee()
      installationsApi.getMaTournee.mockRejectedValue(muet)
      publierEtatReseau(false)
      rendre()
      await screen.findByText('Tournée indisponible — vérifiez la connexion')
      installationsApi.getMaTournee.mockResolvedValue(bonne)
      act(() => publierEtatReseau(true))
      await screen.findByRole('region', { name: 'Ensuite' })
    })

    it('deux chantiers demain : « Voir la liste » dans l’en-tête d’« Ensuite », une seule fois', async () => {
      const d = preparer({}, { installations: [105, 106] })
      materiel(d.date, {})
      rendre()
      const zone = await screen.findByRole('region', { name: 'Ensuite' })
      await waitFor(() => expect(within(zone).getAllByRole('link', { name: 'Voir la liste' })).toHaveLength(1))
      expect(within(zone).getByRole('heading', { name: 'Ensuite' }).parentElement)
        .toContainElement(within(zone).getByRole('link', { name: 'Voir la liste' }))
    })
  })

  it('T8-J2 — demain illisible, sans copie : « indisponible pour l’instant » ; servi sans donnée : « à renseigner »', async () => {
    const { data } = reponseContrat('installations', 'ma_tournee_journee')
    const zone = () => screen.findByRole('region', { name: 'Ensuite' })
    // Arrêts du jour gardés, demain jamais lu ; puis aucune copie du tout.
    installationsApi.getMaTournee.mockRejectedValue(new Error('coupé'))
    await readCache.put('tournee', todayLocalIso(), data.stops)
    rendre()
    expect(await zone()).toHaveTextContent('Demain : indisponible pour l’instant')
    expect(await zone()).not.toHaveTextContent('à renseigner')
    cleanup(); await readCache.vider()
    installationsApi.getMaTournee.mockRejectedValue({ response: { status: 502 } })
    rendre()
    expect(await zone()).toHaveTextContent('Demain : indisponible pour l’instant')
    cleanup()
    // La copie du téléphone elle-même ne se lit pas : toujours pas « à renseigner ».
    const copie = vi.spyOn(readCache, 'get').mockRejectedValue(new Error('stockage'))
    rendre()
    expect(await zone()).toHaveTextContent('Demain : indisponible pour l’instant')
    copie.mockRestore()
    cleanup()
    installationsApi.getMaTournee.mockResolvedValue({ data: { date: data.date, stops: data.stops } })
    rendre()
    expect(await zone()).toHaveTextContent('Demain : à renseigner')
    cleanup()
    installationsApi.getMaTournee.mockResolvedValue({ data: { ...data, demain: null } })
    rendre()
    expect(await zone()).toHaveTextContent('Aucune intervention prévue demain')
  })

  describe('T8-3 — ce qui se mesure se dit avec son unité, sans pluriel fabriqué', () => {
    const lignes = (...l) => l.map(([quantite, designation, unite, etat = 'a_charger']) => ({ quantite, designation, unite, etat }))
    it.each([
      [[20, 'Câble solaire 6 mm² (au mètre)', 'm'], '20 m de câble solaire 6 mm²'],
      [[20, 'Câble solaire 6 mm² (au mètre)', 'u'], '20 m de câble solaire 6 mm²'],
      [[2.5, 'Enduit de façade', 'kg'], '2.5 kg d’enduit de façade'],
      [[12, 'Membrane EPDM', 'm²'], '12 m² de membrane EPDM'],
      [[3, 'Résine', 'l'], '3 l de résine'],
      [[12, 'Panneau 550 Wc', 'u'], '12 panneaux 550 Wc'],
      [[4, 'Rail de pose', 'unité'], '4 rails de pose'],
    ])('%j → %s', async (ligne, attendu) => {
      if (ligne[2] === 'm') expect(deLigne({ quantite: ligne[0], designation: ligne[1], unite: 'm' })).toBe(attendu)
      const d = preparer()
      materiel(d.date, { source: 'nomenclature', lignes: lignes(ligne) })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent(new RegExp(`^${attendu}$`)))
    })

    it('même règle pour « Manquant », et pour une préparation : l’unité vient de la liste du même chantier', async () => {
      const d = preparer({}, { a_charger: [{ designation: 'Câble terre 16 mm²', quantite: 30 }, { designation: 'Câble AC', quantite: 15 }] })
      materiel(d.date, { source: 'preparation', lignes: lignes([30, 'Câble terre 16 mm²', 'm'], [15, 'Câble AC', 'm', 'manquant']) })
      rendre()
      await waitFor(async () => expect(await charge()).toHaveTextContent(/^30 m de câble terre 16 mm²$/))
      expect(screen.getByText(/15 m de câble AC — prévenez le bureau/)).toBeInTheDocument()
    })

    it('Matériel non lu : « (au mètre) » suffit à dire des mètres', async () => {
      preparer({}, { a_charger: [{ designation: 'Câble solaire 6 mm² (au mètre)', quantite: 20 }] })
      installationsApi.getChantiersMateriel.mockRejectedValue(new Error('coupé'))
      rendre()
      expect(await screen.findByText(/20 m de câble solaire 6 mm² : disponibilité à renseigner/)).toBeInTheDocument()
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
