import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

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

beforeEach(async () => { vi.clearAllMocks(); await readCache.vider() })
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

  describe('T4-J4 — l’accord GPS donné ne se redemande pas', () => {
    const accord = { name: /J.ai lu et j.accepte/ }
    it('tournée lue avant l’accord (« a_accepter ») : aucun second bouton', async () => {
      preparer({ gps_consentement: 'a_accepter' })
      const attente = exempleContrat('installations', 'gps_mon_consentement')
      installationsApi.getMonConsentementGps.mockResolvedValue({ data: { ...attente, statut: 'a_accepter' } })
      installationsApi.accepterConsentementGps.mockResolvedValue({ data: { ...attente, statut: 'actif' } })
      const haut = vi.fn()
      const { container } = render(<main id="contenu"><MemoryRouter><MaJourneePage /></MemoryRouter></main>)
      container.querySelector('#contenu').scrollTo = haut
      await userEvent.click(await screen.findByRole('button', accord))
      expect(haut).toHaveBeenCalledWith(0, 0)
      expect(await screen.findByRole('region', { name: 'Ensuite' })).toBeInTheDocument()
      expect(screen.queryByRole('button', accord)).not.toBeInTheDocument()
      expect(screen.queryByTestId('gps-carte-accord')).not.toBeInTheDocument()
      // Rouverte sans réseau avec cette même tournée : toujours rien à redemander.
      await waitFor(async () => expect(await readCache.get('consentement-gps', 'moi')).toMatchObject({ data: { statut: 'actif' } }))
      cleanup()
      installationsApi.getMonConsentementGps.mockRejectedValue(new Error('Network Error'))
      installationsApi.getMaTournee.mockRejectedValue(new Error('Network Error'))
      rendre()
      await screen.findByRole('region', { name: 'Ensuite' })
      await waitFor(() => expect(screen.queryByRole('button', accord)).not.toBeInTheDocument())
    })
    it('jamais demandé en pleine page : la carte garde un bouton de 44 px', async () => {
      preparer({ gps_consentement: 'a_accepter' })
      installationsApi.getMonConsentementGps.mockRejectedValue(new Error('Network Error'))
      rendre()
      expect(await screen.findByRole('button', accord)).toHaveClass('min-h-11')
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
