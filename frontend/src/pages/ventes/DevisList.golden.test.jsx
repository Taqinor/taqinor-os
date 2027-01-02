import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, render, screen, within, cleanup, waitFor, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'
import userEvent from '@testing-library/user-event'

/* SPL191 — GOLDEN DOM de la liste des devis (aucun déplacement).

   Capture, sur le code ACTUEL, le DOM complet (document.body, portails Radix
   compris) des écrans de DevisList : liste, kanban, menu « Plus », panneaux de
   ligne et modales. Les déplacements SPL203 → SPL206 (DevisRow, flux PDF,
   parcours d'envoi, en-tête) doivent laisser ces fichiers IDENTIQUES : lancer
   `CI=true npx vitest run src/pages/ventes/DevisList.golden.test.jsx` (sous CI,
   Vitest n'écrit AUCUN snapshot manquant ou modifié — il échoue).

   SEULE normalisation : les identifiants React `useId` (ils changent dès qu'un
   bloc de JSX passe dans un composant enfant, sans aucun effet visible). */

// Horloge figée AVANT l'import de l'écran (dates relatives, « expire bientôt »…).
vi.hoisted(() => { vi.setSystemTime(new Date('2026-08-20T10:00:00Z')) })

// Mêmes doubles de module que DevisList.test.jsx (ventesSlice, ventesApi,
// crmApi, uxviewsApi), partagés via src/test/devisListMocks.js (ACAL345) — la
// source testée (DevisList.jsx) n'est jamais mockée.
vi.mock('../../features/ventes/store/ventesSlice', async (importOriginal) =>
  (await import('../../test/devisListMocks.js')).ventesSliceMock(importOriginal))

vi.mock('../../api/ventesApi', async (importOriginal) =>
  (await import('../../test/devisListMocks.js')).ventesApiMock(importOriginal, {
    // Panneau « Conception électrique » : réponse vide et stable.
    getConceptionElectrique: vi.fn(() => Promise.resolve({ data: {} })),
    getSchemaUnifilaireDevis: vi.fn(() => Promise.resolve({ data: { params: {}, svg: null } })),
    superiorContactStatus: vi.fn(() => Promise.resolve({ data: {} })),
    rangerBrouillons: vi.fn(),
  }))

vi.mock('../../api/crmApi', async (importOriginal) =>
  (await import('../../test/devisListMocks.js')).crmApiMotifsMock(importOriginal))

vi.mock('../../api/importApi.js', () => ({ default: { exportList: vi.fn(() => Promise.resolve({ data: new Blob() })) } }))
vi.mock('../../utils/downloadBlob.js', async (importOriginal) => ({
  ...(await importOriginal()), downloadBlobInGesture: () => ({ deliver: vi.fn() }),
}))

vi.mock('../../api/uxviewsApi', async () =>
  (await import('../../test/devisListMocks.js')).uxviewsApiMock())

import DevisList from './DevisList'
import { choisir, entreeDuMenu, ouvrirDetails, ouvrirFiltres, ouvrirMenu } from './devisList.testHelpers.jsx'
import { renderListeVentes } from '../../test/devisListRender.jsx'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { exempleContrat } from '../../test/fixtures/contractSamples'
import { mockMatchMedia } from '../../test/matchMedia.js'
import { fetchDevis } from '../../features/ventes/store/ventesSlice'
import ventesApi from '../../api/ventesApi'
import uxviewsApi from '../../api/uxviewsApi'
import importApi from '../../api/importApi.js'
import { toast } from '../../ui'
import { ouEnEst } from './devisList/ouEnEst.js'

afterEach(() => { cleanup() })

const ROOF = {
  version: 1, zones: [{
    id: 'z1', label: 'Toit', roofType: 'flat', pitchDeg: 15,
    facingAzimuthDeg: 180, neededPanels: 10,
    vertices: [[-7.60, 33.50], [-7.599, 33.50], [-7.599, 33.501], [-7.60, 33.501]],
    obstacles: [],
  }],
}

// Un devis par statut (brouillon, envoyé avec variantes + expiré, accepté avec
// option retenue, refusé, remplacé is_active=false).
function jeuDeDevis() {
  return [
    {
      id: 101, reference: 'DEV-G-BROUILLON', client_nom: 'ACME', statut: 'brouillon',
      client_email: 'acme@exemple.ma', client_a_email: true,
      date_creation: '2026-08-01', total_ttc: 42000, nb_options: 1, version: 1,
      is_active: true, fichier_pdf: '/media/devis/g1.pdf', roof_layout: ROOF,
    },
    {
      id: 102, reference: 'DEV-G-ENVOYE', client_nom: 'Beta SARL', statut: 'envoye',
      date_creation: '2026-07-01', total_ttc: 61000, nb_options: 1, version: 1,
      is_active: true, a_variantes: true, is_expired: true,
      fichier_pdf: '/media/devis/g2.pdf',
    },
    {
      id: 103, reference: 'DEV-G-ACCEPTE', client_nom: 'Gamma', statut: 'accepte',
      date_creation: '2026-06-15', total_ttc: 80000, nb_options: 2, version: 1,
      is_active: true, option_acceptee: 'avec',
    },
    {
      id: 104, reference: 'DEV-G-REFUSE', client_nom: 'Delta', statut: 'refuse',
      date_creation: '2026-06-01', total_ttc: 15000, nb_options: 1, version: 1,
      is_active: true,
    },
    {
      id: 105, reference: 'DEV-G-REMPLACE', client_nom: 'ACME', statut: 'envoye',
      date_creation: '2026-05-01', total_ttc: 40000, nb_options: 1, version: 1,
      is_active: false, superseded_by_ref: 'DEV-G-BROUILLON',
    },
  ]
}

function renderList(devis = jeuDeDevis()) {
  return renderListeVentes(DevisList, {
    devis,
    // ADRG11 — le Directeur livré porte `parametres_modifier` : le % de variante
    // reste modifiable dans la modale, comme avant le gating par code.
    auth: { role: 'admin', role_nom: 'Directeur', permissions: ['ventes_voir', 'prix_vente_voir', 'ventes_valider', 'parametres_modifier'], modulesDesactives: ['prise_en_main'] },
  })
}

// SEULE normalisation : les identifiants React useId (« _r_1_ » en React 19.2,
// « «r1» » / « :r1: » dans les versions précédentes).
function normaliser(html) {
  return html.replace(/_r_[0-9a-z]+_|«r[0-9a-z]+»|:r[0-9a-z]+:/g, '«id»')
}

function capture(titre) {
  return `<!-- ===== ${titre} ===== -->\n${normaliser(document.body.innerHTML)}\n`
}

const ligne = (reference) => screen.getByText(reference).closest('tr')

async function fermer(user) {
  await user.keyboard('{Escape}')
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}

describe('SPL191 — golden DOM de DevisList (code actuel)', () => {
  it('liste', async () => {
    renderList()
    ouvrirFiltres()
    await screen.findByTestId('uxviews-open-btn')
    const vues = capture('liste — remplacés masqués')
    fireEvent.click(screen.getByRole('button', { name: /Voir les versions remplacées/ }))
    await screen.findByText('DEV-G-REMPLACE')
    await expect(vues + capture('liste — remplacés visibles'))
      .toMatchFileSnapshot('./devisList/__golden__/devisList.liste.html')
  })

  it('kanban', async () => {
    const user = userEvent.setup()
    renderList()
    ouvrirFiltres()
    await screen.findByTestId('uxviews-open-btn')
    await user.click(screen.getByRole('button', { name: /Board/ }))
    await waitFor(() => expect(document.querySelector('table.data-table')).toBeNull())
    await expect(capture('kanban'))
      .toMatchFileSnapshot('./devisList/__golden__/devisList.kanban.html')
  })

  it('menu Plus ouvert', async () => {
    const user = userEvent.setup()
    renderList()
    await screen.findByText('DEV-G-BROUILLON')
    let out = ''
    for (const ref of ['DEV-G-BROUILLON', 'DEV-G-ENVOYE', 'DEV-G-ACCEPTE', 'DEV-G-REFUSE']) {
      await ouvrirMenu(ref)
      out += capture(`menu Plus — ${ref}`)
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    }
    await expect(out).toMatchFileSnapshot('./devisList/__golden__/devisList.menu-plus.html')
  })

  it('panneaux de ligne', async () => {
    renderList()
    await screen.findByText('DEV-G-BROUILLON')
    let out = ''

    // Versions (comparaison des variantes servie par le serveur).
    await choisir('DEV-G-ENVOYE', 'Voir les versions')
    await waitFor(() => expect(document.body.textContent).toMatch(/variante/i))
    out += capture('panneau — versions')

    // Lot 8 — le devis est ouvert à côté, la liste est compacte : son menu est celui du panneau, et l'on change de
    // devis en cliquant une autre rangée.
    const panneau = (reference) => screen.getByRole('complementary', { name: `Devis ${reference}` })
    // Historique + compositeur de note.
    await choisir(panneau('DEV-G-ENVOYE'), /Historique et notes/)
    await screen.findByRole('button', { name: 'Ajouter la note' })
    out += capture('panneau — historique + note')

    // Design 3D (lecture seule).
    await choisir(ouvrirDetails('DEV-G-BROUILLON'), /^Design 3D$/)
    await screen.findByTestId('roofviewer-svg')
    out += capture('panneau — design 3D')

    // Conception électrique.
    await choisir(ouvrirDetails('DEV-G-ACCEPTE'), 'Conception électrique')
    await screen.findByText('Conception électrique — DEV-G-ACCEPTE')
    await new Promise((r) => setTimeout(r, 50))
    out += capture('panneau — conception électrique')
    await choisir(panneau('DEV-G-ACCEPTE'), 'Masquer la conception électrique')
    await waitFor(() => expect(screen.queryByText('Conception électrique — DEV-G-ACCEPTE')).toBeNull())

    // Étude bancable.
    await choisir(panneau('DEV-G-ACCEPTE'), 'Étude bancable')
    await new Promise((r) => setTimeout(r, 50))
    out += capture('panneau — étude bancable')

    await expect(out).toMatchFileSnapshot('./devisList/__golden__/devisList.panneaux-ligne.html')
  })

  it('modales', async () => {
    const user = userEvent.setup()
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    URL.createObjectURL = vi.fn(() => 'blob:golden')
    URL.revokeObjectURL = vi.fn()
    renderList()
    await screen.findByText('DEV-G-BROUILLON')
    let out = ''

    // PDF (choix du format).
    await choisir('DEV-G-BROUILLON', 'Voir le PDF')
    await screen.findByRole('dialog')
    out += capture('modale — PDF')
    await fermer(user)

    // Accepter.
    await choisir('DEV-G-ENVOYE', 'Le client a dit oui')
    await screen.findByRole('dialog')
    out += capture('modale — accepter')
    await fermer(user)

    // Refuser (motifs chargés).
    await choisir('DEV-G-ENVOYE', 'Le client a dit non')
    await screen.findByRole('dialog')
    await waitFor(() => expect(screen.queryByText(/Aucun motif configuré/)).toBeNull())
    out += capture('modale — refuser')
    await fermer(user)

    // Email.
    await choisir('DEV-G-BROUILLON', /Envoyer par email/)
    await screen.findByRole('dialog')
    out += capture('modale — email')
    await fermer(user)

    // WhatsApp normal.
    await user.click(within(ligne('DEV-G-BROUILLON')).getByRole('button', { name: /^Envoyer$/ }))
    await screen.findByRole('button', { name: /Ouvrir WhatsApp/ })
    out += capture('modale — WhatsApp')
    await fermer(user)

    // WhatsApp relance.
    await user.click(within(ligne('DEV-G-ENVOYE')).getByRole('button', { name: /Relancer/ }))
    await screen.findByRole('button', { name: /Ouvrir WhatsApp/ })
    out += capture('modale — WhatsApp relance')
    await fermer(user)

    // Variante.
    await choisir('DEV-G-BROUILLON', /^Variante/)
    await screen.findByRole('button', { name: /Créer les variantes/ })
    await new Promise((r) => setTimeout(r, 20))
    out += capture('modale — variante')
    await fermer(user)

    // Gamme.
    await choisir('DEV-G-BROUILLON', /Créer une variante de gamme/)
    await screen.findByRole('button', { name: /Créer la gamme/ })
    out += capture('modale — gamme')
    await fermer(user)

    // PdfPreviewSheet (aperçu du PDF).
    await choisir('DEV-G-BROUILLON', /Aperçu du PDF/)
    await screen.findByRole('dialog')
    await new Promise((r) => setTimeout(r, 50))
    out += capture('feuille — aperçu PDF')

    openSpy.mockRestore()
    await expect(out).toMatchFileSnapshot('./devisList/__golden__/devisList.modales.html')
  })
})

describe('A4-19 — « 0 devis » au-dessus d’une ligne d’exemple', () => {
  it('le titre dit qu’elle n’est pas comptée', async () => {
    const { DevisPageHeader } = await import('./devisList/DevisListChrome.jsx')
    render(<MemoryRouter><DevisPageHeader devis={[{ id: 1, reference: 'EXEMPLE-42' }]} nombreListe={1} expiringSoon={[]} /></MemoryRouter>)
    expect(screen.getByText('0 devis · 1 devis d’exemple, non compté')).toBeTruthy()
  })
})

/* Lot 7 — la liste des devis : onglets, total de la vue, filtres dans l'URL, tri au serveur, vieux brouillons.
   Les réponses ont la forme exacte du contrat du lot (`GET devis/`, `GET devis/onglets/`, `POST ranger-brouillons/`).
   Même horloge et mêmes doubles que les goldens ci-dessus. */
const devis = (id, extra = {}) => ({
  id, reference: `DEV-L7-${id}`, client: 3, client_nom: 'Atlas SARL', ville: 'Agadir', statut: 'envoye',
  statut_effectif: 'envoye', date_creation: '2026-08-10T09:00:00Z', date_modification: '2026-08-12T09:00:00Z',
  total_ttc: 1000, total_affiche: 1000, nb_options: 1, version: 1, is_active: true, vieux_brouillon: false,
  range_le: null, corrige_non_relu: false, a_facturer: false, expire_bientot: false, nombre_vues: 0, ...extra,
})
const ONGLETS = {
  ...exempleContrat('ventes', 'devis_onglets'),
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
  const aller = useNavigate()
  return <><output data-testid="adresse">{l.search}</output><button type="button" onClick={() => aller(-1)}>Retour du navigateur</button></>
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

describe('Lot 7 — la liste des devis', () => {
  beforeEach(() => { fetchDevis.mockClear(); ventesApi.rangerBrouillons.mockReset() })
  afterEach(() => {
    vi.restoreAllMocks()
    uxviewsApi.listSavedViews.mockResolvedValue({ data: { results: [] } })
    localStorage.clear()
  })

  describe('En-tête — le total de la vue affichée', () => {
    it('« 27 devis, 3 013 200 MAD TTC au total » : le total servi, pas la somme des lignes de la page', () => {
      afficher()
      expect(plat(screen.getByTestId('devis-total-vue')))
        .toBe('27 devis, 3 013 200 MAD TTC au total (somme des montants écrits en grand)')
    })

    it('le rangement attend (`totaux_a_jour` faux) : le total servi est déjà juste, rien n’est « en calcul »', () => {
      afficher({ onglets: { ...ONGLETS, vue: { ...ONGLETS.vue, totaux_a_jour: false, totaux_en_attente: 3 } } })
      expect(plat(screen.getByTestId('devis-total-vue'))).toMatch(/^27 devis, 3 013 200 MAD TTC au total/)
      expect(screen.queryByText(/en cours de calcul/)).toBeNull()
    })

    it('une autre vue se lit (m1) : aucun nombre de la vue d’avant, ni dans l’en-tête ni sur les onglets', () => {
      const synthese = exempleContrat('ventes', 'devis_synthese')
      afficher({
        onglets: { ...ONGLETS, vue: null, onglets: null, vieux_brouillons: null },
        devisOngletsLecture: true, devisSynthese: { ...synthese, total: 321, remplaces: 0 },
      })
      expect(screen.queryByTestId('devis-total-vue')).toBeNull()
      expect(screen.queryByText(/321 devis/)).toBeNull()
      expect(screen.getByText('Chargement des devis…')).toBeInTheDocument()
      for (const onglet of screen.getAllByRole('tab')) {
        expect(onglet.textContent).toMatch(/…$/)
        expect(onglet).toHaveAccessibleName(expect.not.stringMatching(/\d/))
      }
      fireEvent.click(screen.getByRole('button', { name: 'Filtres' }))
      expect(screen.getByRole('button', { name: 'Vieux brouillons' })).toBeInTheDocument()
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
      await user.click(screen.getByRole('button', { name: /^Tous/ }))
      await user.click(await screen.findByRole('menuitemradio', { name: /À envoyer/ }))
      expect(adresse()).toBe('?autre=x&onglet=a_envoyer')
      expect(demande().onglet).toBe('a_envoyer')
    })

    it('une page qui n’existe plus ramène à la première', async () => {
      afficher({ url: '/ventes/devis?page=9&onglet=a_envoyer' })
      await waitFor(() => expect(demande().page).toBe(1))
      expect(adresse()).toBe('?onglet=a_envoyer')
    })

    it('une vue enregistrée décrit toute la vue : le client filtré avant elle ne reste pas', async () => {
      const user = userEvent.setup()
      uxviewsApi.listSavedViews.mockResolvedValue({ data: { results: [
        { id: 5, nom: 'Mes envoyés', owner: 9, configuration: { statutFilter: 'envoye' } }] } })
      afficher({ url: '/ventes/devis?client=3&equipe=7&onglet=a_envoyer' })
      ouvrirFiltres()
      await user.click(screen.getByTestId('uxviews-open-btn'))
      await user.click(await screen.findByRole('button', { name: /Mes envoyés/ }))
      expect(adresse()).toBe('?statut=envoye')
      expect(demande()).not.toHaveProperty('client')
    })

    it('ouvrir « Filtres » ne rejoue pas la vue par défaut ; au chargement, un lien filtré l’emporte', async () => {
      const defaut = { id: 6, nom: 'Défaut', owner: 9, est_defaut_role: true, role_nom: 'Directeur',
        configuration: { statutFilter: 'accepte' } }
      uxviewsApi.listSavedViews.mockResolvedValue({ data: { results: [defaut] } })
      const { unmount } = afficher({ url: '/ventes/devis?client=3' })
      ouvrirFiltres()
      await waitFor(() => expect(uxviewsApi.listSavedViews).toHaveBeenCalled())
      await act(async () => {})
      expect(adresse()).toBe('?client=3')
      unmount()
      afficher()
      await waitFor(() => expect(adresse()).toBe('?statut=accepte'))
    })

    it('la dernière vue choisie ne revient pas seule : une visite simple montre toute la liste', async () => {
      const choisie = { id: 7, nom: 'Ouverts', owner: 9, configuration: { onglet: 'ouverts_sans_reponse', query: 'Essai' } }
      localStorage.setItem('taqinor.uxviews.pref.ventes.devis', '7')
      uxviewsApi.listSavedViews.mockResolvedValue({ data: { results: [choisie] } })
      uxviewsApi.listSavedViews.mockClear()
      const user = userEvent.setup()
      afficher()
      await waitFor(() => expect(uxviewsApi.listSavedViews).toHaveBeenCalledTimes(2))
      await act(async () => {})
      expect(adresse()).toBe('')
      ouvrirFiltres()
      await user.click(screen.getByTestId('uxviews-open-btn'))
      await user.click(await screen.findByRole('button', { name: /Ouverts$/ }))
      expect(adresse()).toContain('onglet=ouverts_sans_reponse')
    })

    it('« Exporter » sort toute la vue filtrée, pas la page affichée', async () => {
      const pages = { 1: [{ id: 1 }, { id: 2 }], 2: [{ id: 3 }] }
      ventesApi.getDevis = vi.fn(({ page }) => Promise.resolve({ data: { count: 3, results: pages[page] } }))
      afficher({ url: '/ventes/devis?onglet=a_envoyer&q=Atlas', devisCount: 60 })
      fireEvent.click(screen.getByRole('button', { name: 'Exporter' }))
      await waitFor(() => expect(importApi.exportList).toHaveBeenCalledWith('devis', [1, 2, 3]))
      expect(ventesApi.getDevis.mock.calls[0][0]).toMatchObject({ onglet: 'a_envoyer', q: 'Atlas', actifs: 1, page: 1 })
    })

    it('« Acceptés à facturer » dit sa règle', () => {
      afficher({ url: '/ventes/devis?onglet=acceptes_a_facturer' })
      expect(screen.getByText('Acceptés depuis 7 jours ou plus, sans facture.')).toBeInTheDocument()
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

    it('un brouillon coché que la recherche cache n’est ni compté, ni envoyé', async () => {
      const user = userEvent.setup()
      vi.spyOn(toast, 'success').mockReturnValue(1)
      ventesApi.rangerBrouillons.mockImplementation((ids) => Promise.resolve(rangement(ids)))
      afficher({ url: '/ventes/devis?brouillons=vieux', lignes: brouillons, onglets: VIEUX })
      await user.click(screen.getByRole('button', { name: 'Tout cocher' }))
      fireEvent.change(screen.getByLabelText('Rechercher un devis'), { target: { value: 'DEV-L7-11' } })
      expect(screen.getByText('1 brouillon choisi')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Ranger le brouillon' }))
      expect(ventesApi.rangerBrouillons).toHaveBeenLastCalledWith([11], true)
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

  describe('La réponse affichée répond-elle à la vue demandée ?', () => {
    const SERVIE = { page: 1, page_size: 25, brouillons: 'recents', avec_exemple: 1, actifs: 1 }
    const AUTRE = { ...SERVIE, page: 2 }
    const lignes = () => [...document.querySelectorAll('.devis-ligne')]
    const tableau = () => document.getElementById('devis-tableau')

    it('les lignes d’une autre vue attendent grisées, sans geste ; rien ne saute', () => {
      afficher({ url: '/ventes/devis?onglet=acceptes_a_facturer&statut=accepte', devisCount: 27, devisRequete: SERVIE, loading: true })
      expect(lignes()).toHaveLength(2)
      for (const l of lignes()) expect(l).toHaveAttribute('inert')
      expect(tableau()).toHaveAttribute('aria-busy', 'true')
      expect(screen.getByRole('checkbox', { name: 'Tout sélectionner' })).toBeDisabled()
      expect(screen.getByTestId('devis-pagination')).not.toHaveTextContent('27')
      expect(screen.getByRole('button', { name: 'Page suivante' })).toBeDisabled()
    })

    it('une relecture de la même vue ne grise pas ; une vue pas lue le dit', () => {
      afficher({ devisRequete: SERVIE, loading: true })
      for (const l of lignes()) expect(l).not.toHaveAttribute('inert')
      cleanup()
      afficher({ url: '/ventes/devis?onglet=acceptes_a_facturer', lignes: [], devisCount: 0, devisRequete: SERVIE, error: 'réseau' })
      expect(screen.getByText('Cette vue n’a pas pu être lue.')).toBeInTheDocument()
      expect(tableau()).not.toHaveAttribute('aria-busy')
    })

    it('la page demandée n’est jugée que sur la réponse de cette vue', () => {
      afficher({ url: '/ventes/devis?page=2', devisRequete: SERVIE, devisDemandee: AUTRE })
      expect(adresse()).toBe('?page=2')
      cleanup()
      afficher({ url: '/ventes/devis?page=2', devisRequete: SERVIE, devisDemandee: SERVIE, error: 'Page invalide.' })
      expect(adresse()).toBe('?page=2')
      cleanup()
      afficher({ url: '/ventes/devis?page=2', devisRequete: AUTRE, devisDemandee: AUTRE })
      expect(adresse()).toBe('')
    })

    it('« Annuler » d’un rangement relit la vue où l’on est, et y laisse la sélection', async () => {
      const user = userEvent.setup()
      const dit = vi.spyOn(toast, 'success').mockReturnValue(1)
      ventesApi.rangerBrouillons.mockImplementation((ids) => Promise.resolve(rangement(ids)))
      const vieux = { statut: 'brouillon', statut_effectif: 'brouillon', vieux_brouillon: true }
      fetchDevis.mockImplementation((r) => ({ type: 'test/demande', r }))
      const store = configureStore({ reducer: {
        ventes: (s = { devis: [devis(11, vieux), devis(12, vieux)], devisCount: 2, loading: false, error: null, devisOnglets: ONGLETS }, a) => (
          a.type === 'test/demande' ? { ...s, devisDemandee: a.r, devisRequete: a.r } : s),
        auth: (s = { role: 'admin', role_nom: 'Directeur', permissions: [], modulesDesactives: ['prise_en_main'] }) => s,
      } })
      render(<Provider store={store}><MemoryRouter initialEntries={['/ventes/devis?brouillons=vieux']}><ThemeProvider><DevisList /></ThemeProvider></MemoryRouter></Provider>)
      await user.click(screen.getByRole('checkbox', { name: 'Sélectionner DEV-L7-11' }))
      await user.click(screen.getByRole('button', { name: 'Ranger le brouillon' }))
      await waitFor(() => expect(dit).toHaveBeenCalled())
      await user.click(screen.getByRole('button', { name: 'Retirer le filtre Vieux brouillons' }))
      await user.click(screen.getByRole('checkbox', { name: 'Sélectionner DEV-L7-12' }))
      fetchDevis.mockClear()
      await act(async () => { await dit.mock.lastCall[1].action.onClick() })
      expect(demande().brouillons).toBe('recents')
      expect(screen.getByText('1 devis sélectionné(s)')).toBeInTheDocument()
      fetchDevis.mockImplementation(() => ({ type: 'ventes/fetchDevis/noop' }))
    })
  })

  describe('Où ça en est — une phrase par devis', () => {
    it.each([
      [{ statut: 'brouillon' }, 'Pas encore envoyé'],
      [{ nombre_vues: 0 }, 'Pas d’ouverture vue'],
      [{ nombre_vues: 1, derniere_consultation: '2026-08-19T09:00:00Z' }, 'Ouvert 1 fois, hier'],
      [{ nombre_vues: 3, derniere_consultation: '2026-08-02T09:00:00Z' }, 'Ouvert 3 fois, la dernière le 02/08'],
      [{ corrige_non_relu: true, nombre_vues: 3 }, 'Corrigé après envoi, pas relu'],
      [{ expire_bientot: true, date_expiration: '2026-08-24' }, 'Expire le 24/08'],
      [{ expire_bientot: true, date_expiration: '2026-08-20' }, 'Expire aujourd’hui'],
      [{ statut: 'accepte', a_facturer: true }, 'À facturer'],
      [{ statut: 'refuse' }, ''],
    ])('%j → « %s »', (extra, attendu) => {
      expect(ouEnEst(devis(1, extra), {}, '2026-08-20').texte).toBe(attendu)
    })

    it('référence et ville sous le client, et un libellé sur chaque valeur (carte du téléphone)', () => {
      afficher({ lignes: [devis(1, { date_expiration: '2026-09-09' })] })
      const ligne = screen.getByText('DEV-L7-1').closest('tr')
      expect(ligne.querySelector('[data-label="Client"]').textContent).toBe('Atlas SARLDEV-L7-1Agadir')
      for (const libelle of ['Client', 'Créé le', 'Où ça en est', 'Total TTC']) {
        expect(ligne.querySelector(`[data-label="${libelle}"]`)).not.toBeNull()
      }
      expect(within(ouvrirDetails('DEV-L7-1')).getByText('Valable jusqu’au').parentElement).toHaveTextContent('Valable jusqu’au09/09/2026')
    })
  })
})

/* Lot 8 — le devis ouvert à côté de la liste (V-B-07, V-B-10, D-VENTES-7) : 27 devis sur deux pages. */
describe('Lot 8 — un devis ouvert à côté de la liste', () => {
  const PAGES = {
    1: [devis(1), devis(2, { client_nom: 'Beta SARL' }), ...Array.from({ length: 23 }, (_, i) => devis(i + 3))],
    2: [devis(26), devis(27)],
  }
  const ouvrir = (url = '/ventes/devis', pages = PAGES) => {
    fetchDevis.mockImplementation(({ page }) => ({ type: 'test/page', page }))
    const debut = { devis: pages[1], devisCount: 27, loading: false, error: null, devisOnglets: ONGLETS }
    const store = configureStore({
      reducer: {
        ventes: (s = debut, a) => (a.type === 'test/page' ? { ...s, devis: pages[a.page] } : s),
        auth: (s = { role: 'admin', role_nom: 'Directeur', permissions: ['ventes_valider'], modulesDesactives: ['prise_en_main'] }) => s,
      },
    })
    return render(
      <Provider store={store}><MemoryRouter initialEntries={[url]}>
        <ThemeProvider><DevisList /><Adresse /></ThemeProvider>
      </MemoryRouter></Provider>,
    )
  }
  const panneau = (ref) => screen.getByRole('complementary', { name: `Devis ${ref}` })
  const rangee = (id) => document.getElementById(`devis-row-${id}`)

  beforeEach(() => { vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {}) })
  afterEach(() => { fetchDevis.mockImplementation(() => ({ type: 'ventes/fetchDevis/noop' })); delete window.matchMedia; vi.restoreAllMocks() })
  if (!HTMLElement.prototype.scrollIntoView) HTMLElement.prototype.scrollIntoView = () => {}

  it('un clic sur la rangée l’ouvre : la liste reste là, compacte, sa rangée marquée, l’adresse le porte', async () => {
    ouvrir()
    fireEvent.click(rangee(2).querySelector('[data-label="Total TTC"]'))
    expect(within(panneau('DEV-L7-2')).getByRole('heading', { name: 'Beta SARL' })).toBeInTheDocument()
    expect(adresse()).toBe('?devis=2')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(rangee(1)).toBeInTheDocument()
    expect(rangee(2)).toHaveAttribute('aria-current', 'true')
    expect(screen.getAllByRole('columnheader').map((c) => c.textContent.trim())).toEqual(['Client', 'État', 'Total TTC'])
    expect(within(panneau('DEV-L7-2')).getByRole('link', { name: 'Pleine page' })).toHaveAttribute('href', '/ventes/devis/2')
  })

  it('un lien ?devis= existant (ou un rechargement) ouvre le même devis', () => {
    ouvrir('/ventes/devis?devis=2')
    expect(panneau('DEV-L7-2')).toBeInTheDocument()
    expect(rangee(2)).toHaveAttribute('aria-current', 'true')
  })

  it('« 25 sur 27 » : le suivant passe à la page d’après sans fermer, le précédent en revient', async () => {
    ouvrir('/ventes/devis?devis=24')
    const aller = (sens) => fireEvent.click(screen.getByRole('button', { name: `Devis ${sens}` }))
    expect(within(panneau('DEV-L7-24')).getByText('24 sur 27')).toBeInTheDocument()
    aller('suivant')
    expect(within(panneau('DEV-L7-25')).getByText('25 sur 27')).toBeInTheDocument()
    aller('suivant')
    await waitFor(() => expect(within(panneau('DEV-L7-26')).getByText('26 sur 27')).toBeInTheDocument())
    expect(adresse()).toMatch(/page=2/)
    expect(demande().page).toBe(2)
    aller('précédent')
    await waitFor(() => expect(within(panneau('DEV-L7-25')).getByText('25 sur 27')).toBeInTheDocument())
  })

  it('au clavier : les flèches changent de devis, Échap ferme et rend le focus à sa rangée', async () => {
    const user = userEvent.setup()
    ouvrir()
    await user.click(screen.getByRole('button', { name: 'Ouvrir le devis DEV-L7-1, Atlas SARL' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Ouvrir le devis DEV-L7-1,/ })).toHaveFocus())
    await user.keyboard('{ArrowDown}')
    expect(panneau('DEV-L7-2')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('complementary', { name: /^Devis/ })).toBeNull()
    expect(adresse()).toBe('')
    await waitFor(() => expect(screen.getByRole('button', { name: /Ouvrir le devis DEV-L7-2,/ })).toHaveFocus())
  })

  it('téléphone : pleine page, précédent et suivant, retour à la même rangée ; le menu ouvre un groupe EN PLACE', async () => {
    mockMatchMedia(true)
    const user = userEvent.setup()
    ouvrir()
    await user.click(screen.getByRole('button', { name: 'Ouvrir le devis DEV-L7-1, Atlas SARL' }))
    await user.click(screen.getByRole('button', { name: 'Devis suivant' }))
    const page = panneau('DEV-L7-2')
    expect(page).toHaveClass('devis-panneau-pleine')
    await user.click(within(page).getByRole('button', { name: /Plus d'actions/ }))
    const feuille = await screen.findByRole('dialog')
    expect(within(feuille).getByRole('button', { name: 'Le client a dit oui' })).toBeInTheDocument()
    await user.click(within(feuille).getByRole('button', { name: 'Étude et 3D' }))
    expect(within(feuille).getByRole('button', { name: 'Étude bancable' })).toBeInTheDocument()
    expect(within(feuille).queryByRole('button', { name: 'Le client a dit oui' })).toBeNull()
    await user.click(within(feuille).getByRole('button', { name: 'Étude et 3D' }))
    expect(within(feuille).getByRole('button', { name: 'Le client a dit oui' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(screen.getByRole('button', { name: 'Revenir à la liste des devis' }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Ouvrir le devis DEV-L7-2,/ })).toHaveFocus())
  })

  it('à côté de la liste à partir de 1 240 px ; en dessous, pleine page', () => {
    for (const [largeur, classe] of [[1239, 'devis-page-pleine-page'], [1240, 'devis-page-a-cote']]) {
      mockMatchMedia()
      const factice = window.matchMedia
      window.matchMedia = (q) => ({ ...factice(q), matches: largeur <= Number(/max-width: (\d+)px/.exec(q)?.[1] ?? 0) })
      ouvrir('/ventes/devis?devis=2')
      expect(document.querySelector('.devis-page')).toHaveClass(classe)
      cleanup()
    }
  })

  it('« retour » du navigateur ferme le panneau ET ses sections, et rend le focus à la rangée', async () => {
    const user = userEvent.setup()
    ouvrir()
    await user.click(rangee(2).querySelector('[data-label="Total TTC"]'))
    await choisir(panneau('DEV-L7-2'), 'Historique et notes')
    await waitFor(() => expect(panneau('DEV-L7-2')).toHaveTextContent('Historique des modifications'))
    while (screen.queryAllByRole('menu').length > 0) await user.keyboard('{Escape}')
    act(() => { document.activeElement.blur() })
    fireEvent.click(screen.getByRole('button', { name: 'Retour du navigateur', hidden: true }))
    expect(screen.queryByRole('complementary', { name: /^Devis/ })).toBeNull()
    await waitFor(() => expect(screen.getByRole('button', { name: /Ouvrir le devis DEV-L7-2,/ })).toHaveFocus())
    await user.click(rangee(2).querySelector('[data-label="Total TTC"]'))
    expect(panneau('DEV-L7-2')).not.toHaveTextContent('Historique des modifications')
    expect(await entreeDuMenu(panneau('DEV-L7-2'), 'Historique et notes')).not.toBeNull()
  })

  it.each([
    ['un brouillon expiré', { statut: 'brouillon', is_expired: true }, 'Devis : à venirpas encore envoyé'],
    ['un refusé sans date d’envoi', { statut: 'refuse' }, 'Devis : fait'],
    ['un refusé envoyé', { statut: 'refuse', date_envoi: '2026-08-10' }, 'Devis : faitenvoyé le 10/08'],
  ])('première étape de la vente, %s', (_nom, extra, attendu) => {
    ouvrir('/ventes/devis?devis=1', { 1: [devis(1, extra)] })
    const [premiere] = within(screen.getByRole('list', { name: 'Où en est la vente' })).getAllByRole('listitem')
    expect(plat(premiere)).toBe(attendu)
  })

  it('la vie de la vente et la lecture du client : ce qui est servi, le reste est omis', () => {
    const { vente } = exempleContrat('ventes', 'vente_etat')
    ouvrir('/ventes/devis?devis=1', { 1: [
      devis(1, { statut: 'accepte', vente, est_signe: true, date_envoi: '2026-08-10', signature_info: { signee_par_client: false },
        nombre_vues: 2, derniere_consultation: '2026-08-19T09:00:00Z', engagement: { prix: { seconds: 130 } },
        composition_panneaux: { groupes: [{ nombre: 14, watt: 590 }], kwc: 8.26 }, suite_prevue: { canal: 'appel', date: '2026-08-20' } }),
      devis(2),
    ] })
    const plein = panneau('DEV-L7-1')
    const etapes = () => within(screen.getByRole('list', { name: 'Où en est la vente' })).getAllByRole('listitem').map(plat)
    expect(etapes()[0]).toBe('Devis : faitenvoyé le 10/08')
    expect(etapes()[1]).toBe('Accord : faitaccord saisi par l’équipe')
    expect(plein).toHaveTextContent('Ouvert2 fois, la dernière hier')
    expect(plein).toHaveTextContent('Le prix2 min')
    expect(plein).not.toHaveTextContent('Les économies')
    expect(plein).toHaveTextContent('Panneaux14 de 590 Wc, soit 8,26 kWc')
    expect(plein).toHaveTextContent('Appel prévu aujourd’hui')
    fireEvent.click(screen.getByRole('button', { name: 'Devis suivant' }))
    const nu = panneau('DEV-L7-2')
    for (const absent of ['Panneaux', 'La suite prévue', 'Le prix', 'Valable']) expect(nu).not.toHaveTextContent(absent)
    expect(within(nu).getByRole('button', { name: 'Il a dit oui' })).toBeInTheDocument()
  })
})
