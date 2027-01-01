/* Nouveau fichier car : LeadsPage.parcours.test.jsx dépasse 2 000 lignes et le
   Retour du téléphone, avec son routeur « data », est un thème à part entière. */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import {
  MemoryRouter, NavLink, Outlet, RouterProvider, createMemoryRouter,
} from 'react-router-dom'
import crmReducer from '../../../features/crm/store/crmSlice'
import {
  PIPELINE_STAGES, STAGE_LABELS, COLD_STAGE, CONVERSION_STAGE, EMPTY_FILTERS, CANAL_LABELS,
} from '../../../features/crm/stages'
import { RAISONS_FROID } from '../../../features/crm/raisonsFroid'
import {
  LISTE, LEADS, PERMISSIONS, attendreLead,
  VUE_LISTE_, installerCadreLeadsPage,
} from '../../../test/leadsPageHarness'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/crmApiVide')).crmApiVide())

import crmApi from '../../../api/crmApi'
import BulkActionBar from './BulkActionBar'
import LeadsPage from './LeadsPage'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { ThemeProvider } from '../../../design/ThemeProvider'
import { Toaster } from '../../../ui/Toaster'
import { mockMatchMedia } from '../../../test/matchMedia'
import { installerShimsJsdom } from '../../../test/shimsEcran'
import { ouvrirGroupe } from '../../../test/ouvrirGroupe'
import LeadWorkspace from '../../../features/crm/workspace/LeadWorkspace'

vi.mock('@dnd-kit/core', async (charger) => (await import('../../../test/dndCapte')).dndKitCapte(charger))

installerCadreLeadsPage()

const [PREMIERE] = PIPELINE_STAGES
// L5F-163 — « Chauds » et « ☎ Rappels » sont rangés dans le panneau « Filtres ».
// L5F-166 — « Plus de filtres » se déplie dans le même panneau.
const deplierPlus = async () => {
  const bouton = within(document.querySelector('.fb-panel'))
    .getByRole('button', { name: 'Plus de filtres', hidden: true })
  if (bouton.getAttribute('aria-expanded') !== 'true') await userEvent.click(bouton)
}

// L5F-169 — « Actions » et « Priorité » sont des colonnes au choix : tout montré ici.
beforeEach(() => {
  localStorage.setItem('taqinor.leads.columns.v2.columnPrefs', JSON.stringify({
    order: [], pinned: {}, widths: {}, hidden: {},
  }))
})

// Le Retour du téléphone : le routeur « data » (celui de l'application) en mémoire, avec un écran avant la liste.
// Deux écrans au départ : un Retour de trop arrive sur « Écran précédent », ce qui montre une étape en moins ou en trop.
// `charge` : chaque écran a un `loader`, comme dans l'application (une navigation dure donc un moment).
function monterAvecHistorique(url = VUE_LISTE_, charge = undefined) {
  const auth = { role: 'responsable', permissions: PERMISSIONS, user: { id: 5, username: 'moi', is_staff: false } }
  const store = configureStore({
    reducer: { crm: crmReducer, auth: (s = auth) => s },
    middleware: (gdm) => gdm({ serializableCheck: false, immutableCheck: false }),
  })
  const router = createMemoryRouter(
    [{
      element: <><Outlet /><NavLink to="/devis">Onglet Devis</NavLink></>,
      children: [
        { path: '/crm/leads', element: <LeadsPage /> },
        { path: '/ailleurs', element: <p>Écran précédent</p> },
        { path: '/devis', element: <p>Écran devis</p> },
      ].map((ecran) => ({ ...ecran, loader: charge })),
    }],
    { initialEntries: ['/ailleurs', url], initialIndex: 1 },
  )
  render(
    <Provider store={store}>
      <ThemeProvider>
        <ConfirmProvider>
          <RouterProvider router={router} />
          <Toaster />
        </ConfirmProvider>
      </ThemeProvider>
    </Provider>,
  )
  return router
}
const retour = (router) => act(async () => { await router.navigate(-1) })
const chemin = (router) => router.state.location.pathname
const etapeOuverte = (router) => Boolean(router.state.location.state?.lpCouche)
// L'étape est reprise quand l'historique a reculé. Sa marque seule ne le dit pas : l'adresse que la page
// réécrit 300 ms après son montage l'efface un instant, l'étape encore là.
const guetterReprise = (router) => {
  let reculs = 0
  const fin = router.subscribe((etat) => { if (etat.historyAction === 'POP') reculs += 1 })
  return () => waitFor(() => expect(reculs).toBeGreaterThan(0)).finally(fin)
}
const sansDialogue = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

describe('LeadsPage — le Retour du téléphone ferme d\'abord la fiche', () => {
  beforeEach(() => {
    mockMatchMedia(true) // 390 × 844
    installerShimsJsdom({ pointerCapture: true })
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[1], note: '' } })
  })

  it('Retour ferme la fiche et rend la même liste, sur la même ligne ; le suivant quitte la page', async () => {
    const router = monterAvecHistorique()
    const bouton = await attendreLead('Bravo')
    const ligne = bouton.closest('tr') ?? bouton
    await userEvent.click(bouton)
    await screen.findByRole('dialog')
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))

    await retour(router)

    await sansDialogue()
    expect(chemin(router)).toBe('/crm/leads')
    expect(ligne.isConnected).toBe(true) // la liste n'est pas remontée : la ligne est celle d'avant
    expect(etapeOuverte(router)).toBe(false)
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })

  it('fermer par la croix ne laisse pas d\'étape fantôme', async () => {
    const router = monterAvecHistorique()
    await userEvent.click(await attendreLead('Bravo'))
    const fiche = await screen.findByRole('dialog')
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))
    const etapeReprise = guetterReprise(router)

    await userEvent.click(within(fiche).getByRole('button', { name: /fermer la fiche/i }))

    await sansDialogue()
    await etapeReprise()
    expect(etapeOuverte(router)).toBe(false)
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })

  it('l\'adresse réécrite pendant la fiche ne perd pas son étape', async () => {
    const router = monterAvecHistorique()
    await userEvent.click(await attendreLead('Bravo'))
    await screen.findByRole('dialog')
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))
    // La page réécrit son adresse (remplacement) 300 ms après un changement ; un remplacement nu efface l'état.
    await act(async () => { await router.navigate('/crm/leads?view=liste&q=Bra', { replace: true }) })
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))

    await retour(router)

    await sansDialogue()
    expect(chemin(router)).toBe('/crm/leads')
  })
})

describe('LeadsPage — le Retour du téléphone ferme filtres, menu, saisie express et doublons', () => {
  beforeEach(() => {
    mockMatchMedia(true)
    installerShimsJsdom({ pointerCapture: true })
    crmApi.getDoublons.mockImplementation(async () => ({ data: [] }))
  })

  const duMenu = (nom) => async () => {
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: nom }))
  }
  const COUCHES = [
    {
      nom: 'les filtres',
      ouvrir: () => userEvent.click(screen.getByRole('button', { name: /Filtres/ })),
      ouverte: () => document.querySelector('.fb-panel'),
      fermer: () => userEvent.click(screen.getByRole('button', { name: /Filtres/, hidden: true })),
    },
    {
      nom: 'le menu « … »',
      ouvrir: () => userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ })),
      ouverte: () => screen.queryByRole('menu'),
      fermer: () => userEvent.keyboard('{Escape}'),
    },
    {
      nom: 'la saisie express',
      ouvrir: duMenu(/Saisie express/),
      ouverte: () => screen.queryByText(/Nouveau lead express/),
      fermer: () => userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' })),
    },
    {
      nom: 'le panneau de doublons',
      ouvrir: duMenu(/doublons/i),
      ouverte: () => document.querySelector('.dbl-overlay'),
      fermer: () => userEvent.click(document.querySelector('.dbl-overlay .modal-close')),
    },
  ]

  async function ouvrirCouche(couche) {
    const router = monterAvecHistorique()
    await attendreLead('Bravo')
    await couche.ouvrir()
    await waitFor(() => expect(couche.ouverte()).toBeTruthy())
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))
    return router
  }

  it.each(COUCHES)('Retour ferme $nom sans quitter la page', async (couche) => {
    const router = await ouvrirCouche(couche)

    await retour(router)

    await waitFor(() => expect(couche.ouverte()).toBeFalsy())
    expect(chemin(router)).toBe('/crm/leads')
    expect(etapeOuverte(router)).toBe(false)
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })

  it.each(COUCHES)('fermer $nom à la main ne laisse pas d\'étape fantôme', async (couche) => {
    const router = await ouvrirCouche(couche)
    const etapeReprise = guetterReprise(router)

    await couche.fermer()

    await waitFor(() => expect(couche.ouverte()).toBeFalsy())
    await etapeReprise()
    expect(etapeOuverte(router)).toBe(false)
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })
})

describe('LeadsPage — l\'étape du Retour ne défait aucune navigation et ne meurt pas', () => {
  // Par petites tranches : un seul `act` retiendrait tous les rendus jusqu'à la fin de l'attente.
  const pause = async (ms) => {
    const fin = Date.now() + ms
    while (Date.now() < fin) await act(() => new Promise((r) => { setTimeout(r, 10) }))
  }
  const dure = (ms) => () => new Promise((r) => { setTimeout(() => r(null), ms) })
  const panneau = () => document.querySelector('.fb-panel')
  const ouvrirFiltres = async () => {
    await userEvent.click(screen.getByRole('button', { name: /Filtres/ }))
    await waitFor(() => expect(panneau()).not.toBeNull())
    await deplierPlus()
    await pause(100)
  }
  beforeEach(() => {
    mockMatchMedia(true)
    installerShimsJsdom({ pointerCapture: true })
    crmApi.getLead.mockImplementation(async (id) => ({
      data: { ...LEADS.find((l) => l.id === Number(id)), note: '', telephone: '0600000000' },
    }))
  })

  it.each([
    ['à la souris', 'mouse', 20], ['au doigt', 'touch', 600],
  ])('panneau « Filtres » ouvert, un appui sur un onglet %s y mène', async (_, pointerType, ms) => {
    const router = monterAvecHistorique(VUE_LISTE_, dure(ms))
    await attendreLead('Bravo')
    await ouvrirFiltres()
    await userEvent.click(within(panneau()).getByRole('button', { name: /Chauds/, hidden: true }))

    const onglet = screen.getByText('Onglet Devis')
    await act(async () => { fireEvent.pointerDown(onglet, { pointerType, bubbles: true }) })
    await pause(80)
    await act(async () => { fireEvent.click(onglet) })
    await pause(ms + 700)

    expect(chemin(router)).toBe('/devis')
    expect(screen.getByText('Écran devis')).toBeInTheDocument()
    await retour(router)
    await attendreLead('Bravo')
    await waitFor(() => expect(etapeOuverte(router)).toBe(false))
  }, 30000)

  it.each([20, 250, 320])('filtre touché, panneau fermé %d ms après, fiche ouverte : Retour ferme la fiche', async (ms) => {
    const router = monterAvecHistorique(VUE_LISTE_, dure(120))
    await attendreLead('Bravo')
    await ouvrirFiltres()
    await pause(500)
    fireEvent.click(within(panneau()).getByRole('button', { name: /Chauds/, hidden: true }))
    await pause(ms)
    const etapeReprise = guetterReprise(router)
    fireEvent.click(screen.getByRole('button', { name: /Filtres/, hidden: true }))
    // Le panneau rend son étape, puis la page réécrit l'adresse : on attend l'un puis l'autre, sans délai fixe.
    await etapeReprise()
    await waitFor(() => expect(router.state.location.search).toBe('?view=liste&score=chaud'), { timeout: 8000 })
    await userEvent.click(screen.getByRole('link', { name: 'Bravo' }))
    await screen.findByRole('dialog')
    // L'étape de la fiche se pose après le rendu : on l'attend, sans délai fixe.
    await waitFor(() => expect(etapeOuverte(router)).toBe(true), { timeout: 5000 })
    await pause(100) // le temps que la page voie son étape

    await retour(router)
    await sansDialogue()
    expect(chemin(router)).toBe('/crm/leads')
    await waitFor(() => expect(etapeOuverte(router)).toBe(false), { timeout: 5000 })
    await pause(100)
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  }, 30000)

  it('arrivée par un lien, « Ouvrir » un doublon, puis la croix : aucune fiche ne se rouvre', async () => {
    crmApi.checkDuplicates.mockImplementation(async () => ({ data: [{ id: 2, nom: 'Bravo', prenom: '' }] }))
    const router = monterAvecHistorique(`${VUE_LISTE_}&lead=1`, dure(20))
    await screen.findByRole('dialog')
    await ouvrirGroupe('contact')
    const doublon = await waitFor(() => {
      const lien = document.querySelector('.lw-dup-link')
      expect(lien).not.toBeNull()
      return lien
    })
    await userEvent.click(doublon)
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))
    await pause(200)

    await userEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: /fermer la fiche/i })[0])
    await pause(1000)

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.search).toBe('?view=liste')
    expect(etapeOuverte(router)).toBe(false)
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  }, 30000)
})

describe('LeadsPage — le Retour du téléphone garde « Abandonner les modifications ? »', () => {
  beforeEach(() => {
    mockMatchMedia(true)
    installerShimsJsdom({ pointerCapture: true })
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[1], note: '' } })
    crmApi.updateLead.mockImplementation(() => Promise.reject(
      Object.assign(new Error('400'), { response: { status: 400, data: { nom: ['Saisie refusée.'] } } }),
    ))
  })

  it('un champ en erreur : Retour pose la question ; « Rester » laisse la fiche et l\'historique intacts', async () => {
    const router = monterAvecHistorique()
    await userEvent.click(await attendreLead('Bravo'))
    const fiche = await screen.findByRole('dialog')
    const champ = await waitFor(() => {
      const trouve = fiche.ownerDocument.getElementById('lf-tags')
      expect(trouve).not.toBeNull()
      return trouve
    })
    await userEvent.type(champ, 'toiture')

    await retour(router)

    const question = await screen.findByRole('alertdialog')
    expect(within(question).getByText('Abandonner les modifications ?')).toBeInTheDocument()
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))
    await userEvent.click(within(question).getByRole('button', { name: 'Rester' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(screen.getByDisplayValue('toiture')).toBeInTheDocument()
    expect(chemin(router)).toBe('/crm/leads')
    expect(etapeOuverte(router)).toBe(true)

    // Redemandé, puis abandonné : la fiche se ferme, sans étape en trop.
    await retour(router)
    await userEvent.click(await screen.findByRole('button', { name: 'Abandonner' }))
    await sansDialogue()
    await waitFor(() => expect(etapeOuverte(router)).toBe(false))
    await retour(router)
    expect(await screen.findByText('Écran précédent')).toBeInTheDocument()
  })
})
