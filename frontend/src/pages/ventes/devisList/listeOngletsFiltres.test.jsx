import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'

/* Lot 7 — la liste des devis : onglets, total de la vue, filtres dans l'URL, tri au serveur, vieux brouillons.
   Les réponses ont la forme exacte du contrat du lot (`GET devis/`, `GET devis/onglets/`, `POST ranger-brouillons/`). */
vi.hoisted(() => { vi.setSystemTime(new Date('2026-08-20T10:00:00Z')) })

vi.mock('../../../features/ventes/store/ventesSlice', async (importOriginal) =>
  (await import('../../../test/devisListMocks.js')).ventesSliceMock(importOriginal))
vi.mock('../../../api/ventesApi', async (importOriginal) =>
  (await import('../../../test/devisListMocks.js')).ventesApiMock(importOriginal, { rangerBrouillons: vi.fn() }))
vi.mock('../../../api/crmApi', async (importOriginal) =>
  (await import('../../../test/devisListMocks.js')).crmApiMotifsMock(importOriginal))
vi.mock('../../../api/uxviewsApi', async () =>
  (await import('../../../test/devisListMocks.js')).uxviewsApiMock())

import DevisList from '../DevisList'
import { ouvrirDetails, ouvrirFiltres } from '../devisList.testHelpers.jsx'
import { ThemeProvider } from '../../../design/ThemeProvider.jsx'
import { fetchDevis } from '../../../features/ventes/store/ventesSlice'
import ventesApi from '../../../api/ventesApi'
import uxviewsApi from '../../../api/uxviewsApi'
import { toast } from '../../../ui'
import { ouEnEst } from './ouEnEst.js'
import { exempleContrat } from '../../../test/fixtures/contractSamples'

const devis = (id, extra = {}) => ({
  id, reference: `DEV-L7-${id}`, client: 3, client_nom: 'Atlas SARL', ville: 'Agadir', statut: 'envoye',
  statut_effectif: 'envoye', date_creation: '2026-08-10T09:00:00Z', date_modification: '2026-08-12T09:00:00Z',
  total_ttc: 1000, total_affiche: 1000, nb_options: 1, version: 1, is_active: true, vieux_brouillon: false,
  range_le: null, corrige_non_relu: false, a_facturer: false, expire_bientot: false, nombre_vues: 0, ...extra,
})
const ONGLETS = {
  onglets: [
    { cle: 'tous', nombre: 27 }, { cle: 'a_envoyer', nombre: 5 }, { cle: 'jamais_ouverts', nombre: 7 },
    { cle: 'ouverts_sans_reponse', nombre: 9 }, { cle: 'expirent_bientot', nombre: 2 },
    { cle: 'acceptes_a_facturer', nombre: 4 },
  ],
  vue: { nombre: 27, total_ttc: 3013200, totaux_a_jour: true, totaux_en_attente: 0 },
  vieux_brouillons: 10, brouillons_ranges: 3, corriges_non_relus: 1, client: null,
}

function Adresse() {
  const l = useLocation()
  return <output data-testid="adresse">{l.search}</output>
}
function afficher({ url = '/ventes/devis', lignes = [devis(1), devis(2)], onglets = ONGLETS, ...ventes } = {}) {
  const store = configureStore({
    reducer: {
      ventes: (s = {
        devis: lignes, devisCount: lignes.length, loading: false, error: null, devisOnglets: onglets, ...ventes,
      }) => s,
      auth: (s = { role: 'admin', role_nom: 'Directeur', permissions: [], modulesDesactives: ['prise_en_main'] }) => s,
    },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[url]}>
        <ThemeProvider><DevisList /><Adresse /></ThemeProvider>
      </MemoryRouter>
    </Provider>,
  )
}
/* La réponse du contrat committé ; seuls les identifiants sont ceux des lignes affichées. */
const rangement = (ids) => ({ data: { ...exempleContrat('ventes', 'devis_ranger_brouillons', 'exemple_vide'), ranges: ids.length, ids } })
const adresse = () => decodeURIComponent(screen.getByTestId('adresse').textContent)
const demande = () => fetchDevis.mock.lastCall[0]
const plat = (el) => el.textContent.replace(/\s/g, ' ')

beforeEach(() => { fetchDevis.mockClear(); ventesApi.rangerBrouillons.mockReset() })
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('En-tête — le total de la vue affichée', () => {
  it('« 27 devis, 3 013 200 MAD TTC au total » : le total servi, pas la somme des lignes de la page', () => {
    afficher()
    expect(plat(screen.getByTestId('devis-total-vue'))).toBe('27 devis, 3 013 200 MAD TTC au total')
  })

  it('des montants attendent leur calcul : l’en-tête le dit', () => {
    afficher({ onglets: { ...ONGLETS, vue: { ...ONGLETS.vue, totaux_a_jour: false, totaux_en_attente: 3 } } })
    expect(plat(screen.getByTestId('devis-total-vue'))).toContain('3 montants en cours de calcul')
  })

  it('total de la vue inconnu : aucun montant inventé', () => {
    afficher({ onglets: null })
    expect(screen.queryByTestId('devis-total-vue')).toBeNull()
    expect(screen.getByText('2 devis')).toBeInTheDocument()
  })
})

describe('Onglets', () => {
  it('les six onglets portent le nombre servi ; un nombre inconnu est omis', () => {
    afficher()
    expect(screen.getAllByRole('tab').map(plat)).toEqual([
      'Tous27', 'À envoyer5', 'Jamais ouverts7', 'Ouverts sans réponse9', 'Expirent bientôt2', 'Acceptés à facturer4'])
    cleanup()
    afficher({ onglets: null })
    expect(screen.getAllByRole('tab')[1].textContent).toBe('À envoyer')
  })

  it('choisir un onglet le demande au serveur et l’écrit dans l’URL ; les flèches du clavier naviguent', async () => {
    const user = userEvent.setup()
    afficher({ url: '/ventes/devis?page=3' })
    await user.click(screen.getByRole('tab', { name: /À envoyer/ }))
    expect(adresse()).toBe('?onglet=a_envoyer')
    expect(demande()).toMatchObject({ onglet: 'a_envoyer', page: 1, brouillons: 'recents' })
    expect(demande()).not.toHaveProperty('avec_exemple')
    await user.keyboard('{ArrowRight}')
    await waitFor(() => expect(demande().onglet).toBe('jamais_ouverts'))
    expect(screen.getByRole('tab', { name: /Jamais ouverts/ })).toHaveAttribute('aria-selected', 'true')
  })
})

describe('L’état de la liste vit dans l’URL', () => {
  it('recharger retrouve onglet, statut, recherche, client, tri et page', () => {
    afficher({ devisCount: 90, onglets: { ...ONGLETS, client: { id: 3, nom: 'Atlas SARL' } },
      url: '/ventes/devis?onglet=jamais_ouverts&statut=envoye&q=Atlas&client=3&tri=-total&page=2&corriges=1' })
    expect(demande()).toEqual({
      page: 2, page_size: 25, brouillons: 'recents', onglet: 'jamais_ouverts', statut_effectif: 'envoye', q: 'Atlas',
      client: 3, corriges_non_relus: 1, tri: '-total',
      ...(demande().actifs ? { actifs: 1 } : {}),
    })
    expect(screen.getByLabelText('Rechercher un devis')).toHaveValue('Atlas')
    expect(screen.getByRole('tab', { name: /Jamais ouverts/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('columnheader', { name: /Total TTC/ })).toHaveAttribute('aria-sort', 'descending')
  })

  it('valeurs inconnues : ignorées, jamais envoyées au serveur', () => {
    afficher({ url: '/ventes/devis?onglet=zzz&statut=zzz&tri=prix&page=-1&client=abc&brouillons=zzz' })
    expect(demande()).toEqual({ page: 1, page_size: 25, brouillons: 'recents', avec_exemple: 1, actifs: 1 })
  })

  it('« Devis de Atlas SARL » : filtre client visible, retiré en un clic', async () => {
    const user = userEvent.setup()
    afficher({ url: '/ventes/devis?client=3', onglets: { ...ONGLETS, client: { id: 3, nom: 'Atlas SARL' } } })
    expect(demande().client).toBe(3)
    await user.click(screen.getByRole('button', { name: 'Retirer le filtre Devis de Atlas SARL' }))
    expect(adresse()).toBe('')
    expect(demande()).not.toHaveProperty('client')
  })

  it('deux filtres posés : « Tout effacer » les retire, l’affichage Board reste', async () => {
    const user = userEvent.setup()
    afficher({ url: '/ventes/devis?statut=accepte&equipe=7&remplacees=1&vue=board' })
    for (const nom of ['Statut : Accepté', 'Une équipe', 'Versions remplacées affichées']) {
      expect(screen.getByRole('button', { name: `Retirer le filtre ${nom}` })).toBeInTheDocument()
    }
    await user.click(screen.getByRole('button', { name: 'Tout effacer' }))
    expect(adresse()).toBe('?vue=board')
    expect(demande()).not.toHaveProperty('statut_effectif')
  })

  it('un lien vers UN devis garde son paramètre ; poser un filtre le retire', async () => {
    const user = userEvent.setup()
    afficher({ url: '/ventes/devis?devis=1&autre=x' })
    expect(adresse()).toBe('?devis=1&autre=x')
    await user.click(screen.getByRole('button', { name: /Corrigés, pas relus/ }))
    expect(adresse()).toBe('?autre=x&corriges=1')
    expect(demande().corriges_non_relus).toBe(1)
  })

  it('une page qui n’existe plus ramène à la première', async () => {
    afficher({ url: '/ventes/devis?page=9&onglet=a_envoyer' })
    await waitFor(() => expect(demande().page).toBe(1))
    expect(adresse()).toBe('?onglet=a_envoyer')
  })

  it('« Enregistrer cette vue » garde l’onglet, le tri et la recherche', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue('À relancer')
    uxviewsApi.createSavedView.mockResolvedValue({ data: { id: 1 } })
    afficher({ url: '/ventes/devis?onglet=ouverts_sans_reponse&tri=-total&q=Atlas' })
    ouvrirFiltres()
    fireEvent.click(screen.getByRole('button', { name: /Enregistrer cette vue/ }))
    await waitFor(() => expect(uxviewsApi.createSavedView).toHaveBeenCalled())
    expect(uxviewsApi.createSavedView.mock.lastCall[0].configuration)
      .toMatchObject({ onglet: 'ouverts_sans_reponse', tri: '-total', query: 'Atlas' })
  })
})

describe('Tri par les en-têtes — au serveur, sur toutes les pages', () => {
  it('Client croissant puis décroissant, Total TTC du plus grand d’abord ; revient à la page 1', async () => {
    const user = userEvent.setup()
    afficher({ url: '/ventes/devis?page=2', devisCount: 60 })
    expect(screen.getByRole('columnheader', { name: /Créé le/ })).toHaveAttribute('aria-sort', 'descending')
    await user.click(screen.getByRole('button', { name: 'Client' }))
    expect(demande()).toMatchObject({ tri: 'client', page: 1 })
    await user.click(screen.getByRole('button', { name: 'Client' }))
    expect(demande().tri).toBe('-client')
    await user.click(screen.getByRole('button', { name: 'Total TTC' }))
    expect(demande().tri).toBe('-total')
  })
})

describe('Vieux brouillons', () => {
  const VIEUX = { ...ONGLETS, vue: { ...ONGLETS.vue, nombre: 2 } }
  const brouillons = [
    devis(11, { statut: 'brouillon', statut_effectif: 'brouillon', vieux_brouillon: true, date_modification: '2026-06-21T09:00:00Z' }),
    devis(12, { statut: 'brouillon', statut_effectif: 'brouillon', vieux_brouillon: true, date_modification: '2026-07-20T09:00:00Z' }),
  ]

  it('cachés par défaut et comptés ; « Les voir » les montre, la pastille se retire', async () => {
    const user = userEvent.setup()
    afficher()
    expect(demande().brouillons).toBe('recents')
    expect(screen.getByText('10 vieux brouillons cachés')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Les voir' }))
    expect(demande()).toMatchObject({ brouillons: 'vieux', page_size: 100 })
    await user.click(screen.getByRole('button', { name: 'Retirer le filtre Vieux brouillons' }))
    expect(demande().brouillons).toBe('recents')
  })

  it('une recherche ne laisse croire aucun brouillon caché (le serveur lève le masquage)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      afficher()
      fireEvent.change(screen.getByLabelText('Rechercher un devis'), { target: { value: 'DEV-L7-11' } })
      act(() => { vi.advanceTimersByTime(350) })
      expect(demande().q).toBe('DEV-L7-11')
      expect(adresse()).toBe('?q=DEV-L7-11')
      expect(screen.queryByText(/vieux brouillons cachés/)).toBeNull()
    } finally { vi.useRealTimers(); vi.setSystemTime(new Date('2026-08-20T10:00:00Z')) }
  })

  it('colonnes de la vue : client, référence, dernière modification avec les jours, total', () => {
    afficher({ url: '/ventes/devis?brouillons=vieux', lignes: brouillons, onglets: VIEUX })
    const ligne = screen.getByText('DEV-L7-11').closest('tr')
    expect(plat(ligne.querySelector('[data-label="Dernière modification"]'))).toBe('21/06/2026 (60 jours)')
    for (const libelle of ['Client', 'Référence', 'Total TTC']) {
      expect(ligne.querySelector(`[data-label="${libelle}"]`)).not.toBeNull()
    }
    expect(plat(screen.getByTestId('devis-total-vue'))).toMatch(/^2 vieux brouillons/)
  })

  it('tout cocher, ranger, annuler : les deux envois, et la liste relue', async () => {
    const user = userEvent.setup()
    const dit = vi.spyOn(toast, 'success').mockReturnValue(1)
    ventesApi.rangerBrouillons.mockImplementation((ids) => Promise.resolve(rangement(ids)))
    afficher({ url: '/ventes/devis?brouillons=vieux', lignes: brouillons, onglets: VIEUX })
    const barre = screen.getByRole('group', { name: 'Brouillons choisis' })
    await user.click(within(barre).getByRole('button', { name: 'Tout cocher' }))
    expect(within(barre).getByText('2 brouillons choisis')).toBeInTheDocument()
    fetchDevis.mockClear()
    await user.click(within(barre).getByRole('button', { name: 'Ranger les 2 brouillons' }))
    expect(ventesApi.rangerBrouillons).toHaveBeenLastCalledWith([11, 12], true)
    await waitFor(() => expect(dit).toHaveBeenCalled())
    expect(fetchDevis).toHaveBeenCalled()
    const [message, { action }] = dit.mock.lastCall
    expect(message).toBe('2 brouillons rangés, rien n’est supprimé')
    await act(async () => { await action.onClick() })
    expect(ventesApi.rangerBrouillons).toHaveBeenLastCalledWith([11, 12], false)
  })

  it('un devis que le serveur n’a pas rangé : sa raison est dite', async () => {
    const user = userEvent.setup()
    const avis = vi.spyOn(toast, 'warning').mockReturnValue(1)
    ventesApi.rangerBrouillons.mockResolvedValue({ data: exempleContrat('ventes', 'devis_ranger_brouillons') })
    afficher({ url: '/ventes/devis?brouillons=vieux', lignes: brouillons, onglets: VIEUX })
    await user.click(within(screen.getByText('DEV-L7-11').closest('tr')).getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Ranger le brouillon' }))
    await waitFor(() => expect(avis.mock.lastCall?.[0]).toContain('DEV-202611-0042 — Ce devis n\'est pas un brouillon.'))
  })

  it('« Rangés » les revoit et les remet dans la liste', async () => {
    const user = userEvent.setup()
    vi.spyOn(toast, 'success').mockReturnValue(1)
    ventesApi.rangerBrouillons.mockResolvedValue(rangement([11]))
    afficher({ lignes: [{ ...brouillons[0], range_le: '2026-08-19T09:00:00Z' }] })
    ouvrirFiltres()
    await user.click(screen.getByRole('button', { name: /^Rangés \(3\)/ }))
    expect(demande().brouillons).toBe('ranges')
    await user.click(screen.getByRole('button', { name: 'Tout cocher' }))
    await user.click(screen.getByRole('button', { name: 'Remettre avec les vieux brouillons' }))
    expect(ventesApi.rangerBrouillons).toHaveBeenLastCalledWith([11], false)
  })
})

describe('Où ça en est — une phrase par devis', () => {
  it.each([
    [{ statut: 'brouillon' }, 'Pas encore envoyé'],
    [{ nombre_vues: 0 }, 'Pas d’ouverture vue'],
    [{ nombre_vues: 1, derniere_consultation: '2026-08-19T09:00:00Z' }, 'Ouvert 1 fois, hier'],
    [{ nombre_vues: 3, derniere_consultation: '2026-08-02T09:00:00Z' }, 'Ouvert 3 fois, la dernière le 02/08'],
    [{ corrige_non_relu: true, nombre_vues: 3 }, 'Corrigé après envoi, pas relu depuis'],
    [{ expire_bientot: true, date_expiration: '2026-08-24' }, 'Expire le 24/08'],
    [{ expire_bientot: true, date_expiration: '2026-08-20' }, 'Expire aujourd’hui'],
    [{ statut: 'accepte', a_facturer: true }, 'À facturer'],
    [{ statut: 'refuse' }, ''],
  ])('%j → « %s »', (extra, attendu) => {
    expect(ouEnEst(devis(1, extra), '2026-08-20').texte).toBe(attendu)
  })

  it('référence et ville sous le client, et un libellé sur chaque valeur (carte du téléphone)', () => {
    afficher({ lignes: [devis(1, { date_expiration: '2026-09-09' })] })
    const ligne = screen.getByText('DEV-L7-1').closest('tr')
    expect(ligne.querySelector('[data-label="Client"]').textContent).toBe('Atlas SARLDEV-L7-1Agadir')
    for (const libelle of ['Client', 'Créé le', 'Où ça en est', 'Total TTC']) {
      expect(ligne.querySelector(`[data-label="${libelle}"]`)).not.toBeNull()
    }
    expect(within(ouvrirDetails('DEV-L7-1')).getByText('Valable jusqu’au 09/09/2026')).toBeInTheDocument()
  })
})
