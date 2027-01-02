/* Nouveau fichier car : aucun test existant de la page ne fige son adresse ni sa
   session en la RENDANT. Regardés :
   - LeadsPage.droits.test.jsx : page rendue, mais il ne couvre que les droits par
     code (ses attentes et son montage n'ont pas d'adresse observable) ;
   - LeadsPageUrlFilters.test.mjs, urlFilters.test.mjs, les autres
     LeadsPage*.test.mjs : ils lisent le code source ou le module pur, ils ne
     rendent jamais la page ;
   - ArchivedAccess.test.jsx : composants isolés (FilterBar, ArchivedSearchHint),
     pas la page ;
   - views/ListView.confirmMaison.test.jsx : la vue liste seule, sans la page ;
     il simule le toast, donc ne voit ni le texte affiché ni « Annuler ».

   Store Redux et page réels ; seul le réseau (`crmApi`) est simulé. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest'
import { render, cleanup, screen, waitFor, fireEvent, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import {
  MemoryRouter, NavLink, Outlet, RouterProvider,
} from 'react-router-dom'
import crmReducer from '../../../features/crm/store/crmSlice'
import {
  PIPELINE_STAGES, STAGE_LABELS, COLD_STAGE, CONVERSION_STAGE, EMPTY_FILTERS, CANAL_LABELS,
} from '../../../features/crm/stages'
import { RAISONS_FROID } from '../../../features/crm/raisonsFroid'
import {
  lead, LEADS, PERMISSIONS, params, monter, attendreLead, attendreCarte,
  VUE_LISTE_, colonne, installerCadreLeadsPage, suivreEcouteursClavier,
  menuCarte, servir,
} from '../../../test/leadsPageHarness'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { resetPrefetchCache } from '../../../features/crm/workspace/leadPrefetch'

// La liste servie par le faux serveur part de l'exemple de contrat du vrai serveur.
const LISTE = exempleContrat('crm', 'lead_list')

vi.mock('../../../api/crmApi', async () => (await import('../../../test/crmApiVide')).crmApiVide())

import crmApi from '../../../api/crmApi'
import recordsApi from '../../../api/recordsApi'
import BulkActionBar from './BulkActionBar'
import LeadsPage from './LeadsPage'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { ThemeProvider } from '../../../design/ThemeProvider'
import { Toaster, toast } from '../../../ui/Toaster'
import { mockMatchMedia } from '../../../test/matchMedia'
import { installerShimsJsdom } from '../../../test/shimsEcran'
import LeadWorkspace from '../../../features/crm/workspace/LeadWorkspace'

vi.mock('@dnd-kit/core', async (charger) => (await import('../../../test/dndCapte')).dndKitCapte(charger))

installerCadreLeadsPage()

const [PREMIERE] = PIPELINE_STAGES
// La liste a aussi un choix « Par étape » (regroupement) : on vise le sélecteur de vue.
const vue = (nom) => within(screen.getByRole('radiogroup', { name: 'Changer de vue' }))
  .getByRole('radio', { name: nom })
const recherche = () => screen.getByPlaceholderText('Nom, téléphone, ville…')
const chip = (nom) => screen.getByRole('button', { name: nom })
// L5F-163 — « Chauds » et « ☎ Rappels » sont rangés dans le panneau « Filtres ».
// L5F-166 — « Plus de filtres » se déplie dans le même panneau.
const deplierPlus = async () => {
  const bouton = within(document.querySelector('.fb-panel'))
    .getByRole('button', { name: 'Plus de filtres', hidden: true })
  if (bouton.getAttribute('aria-expanded') !== 'true') await userEvent.click(bouton)
}
const ouvrirRapides = async () => {
  if (!document.querySelector('.fb-panel')) {
    await userEvent.click(screen.getByRole('button', { name: /^Filtres/ }))
    await waitFor(() => expect(document.querySelector('.fb-panel')).not.toBeNull())
  }
  await deplierPlus()
}

// L5F-169 — « Actions » et « Priorité » sont des colonnes au choix : tout montré ici.
beforeEach(() => {
  localStorage.setItem('taqinor.leads.columns.v2.columnPrefs', JSON.stringify({
    order: [], pinned: {}, widths: {}, hidden: {},
  }))
})

describe('LeadsPage — adresse et session', () => {
  it('une recherche, un filtre rapide et la vue se lisent dans l\'adresse et reviennent après démontage', async () => {
    monter()
    await attendreCarte('Alpha')
    expect(screen.getByTestId('adresse').textContent).toBe('')

    await userEvent.type(recherche(), 'Brav')
    await ouvrirRapides()
    await userEvent.click(chip(/^Chauds/))
    await userEvent.click(vue('Liste'))
    await waitFor(() => {
      expect(params().get('q')).toBe('Brav')
      expect(params().get('score')).toBe('chaud')
      expect(params().get('view')).toBe('liste')
    })
    // L5F-164 — une première ouverture porte « À traiter » et son tri.
    expect([...params().keys()].sort()).toEqual(['q', 'score', 'tri', 'view', 'vue'])
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Alpha' })).toBeNull())

    // Retour sur la page par le menu : adresse nue, la session rend filtre et vue.
    cleanup()
    monter()
    await attendreLead('Bravo')
    expect(recherche()).toHaveValue('Brav')
    expect(screen.queryByRole('link', { name: 'Alpha' })).toBeNull()
    await waitFor(() => {
      expect(params().get('q')).toBe('Brav')
      expect(params().get('view')).toBe('liste')
    })
    await ouvrirRapides()
    expect(chip(/^Chauds/)).toHaveAttribute('aria-pressed', 'true')
  })

  it('L5F-164 : une première ouverture montre « À traiter », la plus urgente d\'abord', async () => {
    monter()
    await waitFor(() => expect(params().get('vue')).toBe('a_traiter'))
    expect(params().get('tri')).toBe('urgence')
  })

  it.each([
    ['un tri déjà en session', () => sessionStorage.setItem('taqinor.leads.filters', JSON.stringify({ tri: 'score' })), '/crm/leads', 'score'],
    ['un tri « Dernier contact » en session', () => sessionStorage.setItem('taqinor.leads.filters', JSON.stringify({ tri: 'contact' })), '/crm/leads', 'contact'],
    ['un tri dans la vue enregistrée de rang 1', () => crmApi.listSavedViews.mockResolvedValue({
      data: [{ id: 8, rank: 0, name: 'Ma vue', payload: { filters: { tri: 'ancien' }, view: 'kanban' } }],
    }), '/crm/leads', 'ancien'],
    ['une adresse déjà partagée, sans tri', () => {}, '/crm/leads?q=a', null],
    ['une adresse d\'équipe', () => {}, '/crm/leads?owner=7', null],
  ])('L5F-164 : %s n\'est pas écrasé', async (_, preparer, url, tri) => {
    preparer()
    monter({ url })
    await waitFor(() => expect(crmApi.listSavedViews).toHaveBeenCalled())
    // L'adresse se réécrit après 300 ms : on attend qu'elle soit posée.
    await new Promise((fin) => setTimeout(fin, 600))
    expect(params().get('tri')).toBe(tri)
    expect(params().get('vue')).toBeNull()
  })

  it('L5F-164 : le menu « Tri » propose « Dernier contact », les « Jamais » en tête', async () => {
    crmApi.getLeads.mockResolvedValue({ data: [
      { ...LEADS[0], dernier_contact_le: '2026-12-20T09:00:00Z' },
      { ...LEADS[1], dernier_contact_le: null },
    ] })
    monter({ url: '/crm/leads?view=liste' })
    await attendreLead('Alpha')
    const noms = () => [...document.querySelectorAll('tr.lv-row .lv-lead-name')].map((n) => n.textContent)
    await userEvent.click(screen.getByRole('combobox', { name: 'Trier les leads' }))
    await userEvent.click(await screen.findByRole('option', { name: /^Dernier contact/ }))
    await waitFor(() => expect(params().get('tri')).toBe('contact'))
    expect(noms()).toEqual(['Bravo', 'Alpha'])
  })

  it('L5F-165 : « Tout montrer » lève ce qui est masqué en un clic, un clic revient', async () => {
    crmApi.getLeads.mockResolvedValue({ data: [LEADS[0], { ...LEADS[1], stage: COLD_STAGE }] })
    monter({ url: '/crm/leads?vue=a_traiter&view=liste' })
    await attendreLead('Alpha')
    // Archivés pas chargés : aucun nombre inventé, seule la raison connue.
    expect(screen.getByText('Fiches masquées : Froid')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Bravo' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Tout montrer' }))
    await attendreLead('Bravo')
    await userEvent.click(screen.getByRole('button', { name: 'Revenir à ma vue' }))
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Bravo' })).toBeNull())
    await waitFor(() => expect(params().get('vue')).toBe('a_traiter'))
  })

  it('une adresse collée, sans session, rend le même écran et l\'emporte sur la session', async () => {
    sessionStorage.setItem('taqinor.leads.filters', JSON.stringify({ q: 'Alpha' }))
    sessionStorage.setItem('taqinor.leads.view', 'kanban')
    monter({ url: '/crm/leads?q=Bravo&view=liste' })
    await attendreLead('Bravo')
    expect(recherche()).toHaveValue('Bravo')
    expect(screen.queryByRole('link', { name: 'Alpha' })).toBeNull()
  })

  it('rôle Commercial (palier « normal ») : « Mes leads » actif d\'office et écrit dans l\'adresse', async () => {
    monter({ role: 'normal' })
    await attendreCarte('Alpha')
    expect(chip(/^Mes leads/)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText('Bravo')).toBeNull()
    await waitFor(() => expect(params().get('mesLeads')).toBe('true'))
  })

  it('autre rôle : « Mes leads » inactif, tous les leads visibles', async () => {
    monter({ role: 'responsable' })
    await attendreCarte('Alpha')
    expect(chip(/^Mes leads/)).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Bravo')).toBeInTheDocument()
    expect(params().has('mesLeads')).toBe(false)
  })

  it('« Mes leads » désactivé par le Commercial le reste au retour sur la page', async () => {
    monter({ role: 'normal' })
    await attendreCarte('Alpha')
    await userEvent.click(chip(/^Mes leads/))
    await attendreCarte('Bravo')

    cleanup()
    monter({ role: 'normal' })
    await attendreCarte('Bravo')
    expect(chip(/^Mes leads/)).toHaveAttribute('aria-pressed', 'false')
  })

  // Comportement ACTUEL, figé tel quel : une puce cochée puis décochée avant les
  // 150 ms de la saisie ramène tous les filtres au défaut, ce que la barre
  // traite comme « Effacer les filtres » : la recherche tapée disparaît.
  it('une puce cochée puis décochée pendant la saisie efface le texte tapé', async () => {
    monter()
    await attendreCarte('Alpha')
    await ouvrirRapides()
    fireEvent.change(recherche(), { target: { value: 'Brav' } })
    fireEvent.click(chip('☎ Rappels'))
    fireEvent.click(chip('☎ Rappels'))
    await waitFor(() => expect(recherche()).toHaveValue(''))
    expect(screen.getByText('Alpha')).toBeInTheDocument()
  })
})

// Gestes de la page : chacun vérifie l'appel à `crmApi` ET le texte affiché.
describe('LeadsPage — gestes', () => {
  const VUE_LISTE = '/crm/leads?view=liste'
  const ligne = (nom) => screen.getByRole('link', { name: nom }).closest('tr')
  const barre = () => screen.getByRole('region', { name: 'Actions en masse' })

  // La file des toasts est globale : on vise le « Annuler » du message voulu.
  const annulerDe = (message) =>
    within(screen.getByText(message).closest('li')).getByRole('button', { name: 'Annuler' })

  async function monterListe() {
    monter({ url: VUE_LISTE })
    await attendreLead('Alpha')
  }

  it('ouvrir : cliquer le nom lit la fiche du lead et l\'affiche', async () => {
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[0], note: '' } })
    await monterListe()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(crmApi.getLead).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('link', { name: 'Alpha' }))

    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    expect(within(fiche).getByRole('button', { name: 'Fermer' })).toBeInTheDocument()
    expect(fiche).toHaveTextContent('Alpha')
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1))
  })

  it('archiver depuis une ligne : confirmation nommée, « Lead archivé. », il sort des actifs ; « Annuler » l\'y ramène', async () => {
    crmApi.archiverLead.mockResolvedValue({ data: { ...LEADS[0], is_archived: true } })
    crmApi.restaurerLead.mockResolvedValue({ data: LEADS[0] })
    crmApi.getLead.mockImplementation(async () => ({
      data: { ...LEADS[0], is_archived: crmApi.restaurerLead.mock.calls.length === 0 },
    }))
    await monterListe()

    await userEvent.click(within(ligne('Alpha')).getByRole('button', { name: 'Archiver' }))
    const dialogue = await screen.findByRole('alertdialog')
    expect(dialogue).toHaveTextContent('Archiver « Alpha » ?')
    expect(crmApi.archiverLead).not.toHaveBeenCalled()
    await userEvent.click(within(dialogue).getByRole('button', { name: 'Archiver' }))

    expect(await screen.findByText('Lead archivé.')).toBeInTheDocument()
    expect(crmApi.archiverLead.mock.calls).toEqual([[1]])
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Alpha' })).toBeNull())

    await userEvent.click(annulerDe('Lead archivé.'))
    await waitFor(() => expect(crmApi.restaurerLead.mock.calls).toEqual([[1]]))
    await attendreLead('Alpha')
    expect(within(ligne('Alpha')).getByRole('button', { name: 'Archiver' })).toBeInTheDocument()
    crmApi.getLead.mockReset()
  })

  it('action de masse : la charge envoyée, le bilan affiché, la relecture et « Annuler »', async () => {
    crmApi.bulkLeads.mockResolvedValue({
      data: { updated: 1, unchanged: 0, skipped: [{ id: 2, nom: 'Bravo', reason: 'devis en cours' }] },
    })
    await monterListe()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner Alpha' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Sélectionner Bravo' }))
    expect(barre()).toHaveTextContent('2 sélectionnés')
    const lectures = crmApi.getLeads.mock.calls.length

    await userEvent.click(within(barre()).getByRole('button', { name: 'Archiver' }))

    expect(await screen.findByText('1 mis à jour · 1 ignoré — Bravo (devis en cours)')).toBeInTheDocument()
    expect(crmApi.bulkLeads.mock.calls).toEqual([[{ ids: [1, 2], action: 'archive' }]])
    expect(await screen.findByText('Leads archivés.')).toBeInTheDocument()
    await waitFor(() => expect(crmApi.getLead.mock.calls.map(([id]) => id)).toContain(1))
    expect(crmApi.getLeads.mock.calls.length).toBe(lectures)

    await userEvent.click(annulerDe('Leads archivés.'))
    await waitFor(() => expect(crmApi.bulkLeads).toHaveBeenLastCalledWith({ ids: [1, 2], action: 'unarchive' }))
  })

  it('vue enregistrée : l\'appliquer filtre la liste et donne son nom au sélecteur', async () => {
    crmApi.listSavedViews.mockResolvedValue({
      data: [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: { score: 'chaud' }, view: 'liste' } }],
    })
    // Une session existe déjà : la vue de rang 1 ne s'applique pas d'office.
    sessionStorage.setItem('taqinor.leads.view', 'liste')
    await monterListe()
    expect(crmApi.listSavedViews).toHaveBeenCalledWith('crm.leads')
    expect(chip(/^À traiter/)).toHaveAccessibleName('À traiter 2')
    await userEvent.click(chip('Autres listes'))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Chauds du jour/ }))

    expect(await screen.findByRole('button', { name: 'Autres listes : Chauds du jour' })).toBeInTheDocument()
    await waitFor(() => expect(chip(/^À traiter/)).toHaveAccessibleName('À traiter 1'))
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Alpha' })).toBeNull())
    await waitFor(() => expect(params().get('score')).toBe('chaud'))
  })

  it('vue enregistrée : la vue de rang 1 s\'applique d\'office à une connexion nue', async () => {
    crmApi.listSavedViews.mockResolvedValue({
      data: [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: { score: 'chaud' }, view: 'liste' } }],
    })
    monter()
    expect(await screen.findByRole('button', { name: 'Autres listes : Chauds du jour' },
      { timeout: 10000 })).toBeInTheDocument()
    expect(await attendreLead('Bravo')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Alpha' })).toBeNull())
  })

  it('vue enregistrée : « Enregistrer la vue actuelle… » envoie les filtres et la vue, puis la liste', async () => {
    let vues = []
    crmApi.listSavedViews.mockImplementation(() => Promise.resolve({ data: vues }))
    crmApi.createSavedView.mockImplementation((corps) => {
      vues = [{ id: 8, rank: 0, ...corps }]
      return Promise.resolve({ data: vues[0] })
    })
    await monterListe()
    await userEvent.click(screen.getByRole('button', { name: /^Autres listes/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Enregistrer la vue actuelle/ }))
    await userEvent.type(await screen.findByLabelText('Nom de la vue enregistrée'), 'Ma vue')
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))

    await waitFor(() => expect(crmApi.createSavedView.mock.calls).toEqual([[{
      page: 'crm.leads', name: 'Ma vue', payload: { filters: EMPTY_FILTERS, view: 'liste' },
    }]]))
    await userEvent.click(screen.getByRole('button', { name: /^Autres listes/ }))
    expect(await screen.findByRole('menuitem', { name: /Ma vue/ })).toBeInTheDocument()
  })

  it('recherche sans lead actif : les archivés sont proposés et le clic les lit', async () => {
    const archive = lead(3, 'Charlie', { is_archived: true })
    crmApi.getLeads.mockImplementation((p) => Promise.resolve({
      data: { ...LISTE, results: p?.archived ? [...LEADS, archive] : LEADS, next: null },
    }))
    await monterListe()
    expect(crmApi.getLeads.mock.calls[0][0]).not.toHaveProperty('archived')

    await userEvent.type(recherche(), 'Charlie')
    expect(await screen.findByText(/Aucun lead actif ne correspond à « Charlie »/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Chercher aussi dans les leads archivés' }))

    expect(await attendreLead('Charlie')).toBeInTheDocument()
    expect(crmApi.getLeads).toHaveBeenLastCalledWith(
      { archived: 'all', page: 1, page_size: expect.any(Number) }, expect.anything())
    expect(screen.queryByText(/Aucun lead actif ne correspond/)).toBeNull()
  })
})

describe('LeadsPage — après une création (L5F-184)', () => {
  const nouveau = () => screen.getByRole('button', { name: /Nouveau lead/ })
  const fiche = () => screen.findByRole('dialog', { name: /Lead — Charlie|Charlie/ })
  beforeEach(() => {
    const cree = lead(9, 'Charlie')
    crmApi.createLead.mockImplementation(async () => ({ data: cree }))
    // Par numéro : la fiche pré-charge aussi ses voisins de file.
    crmApi.getLead.mockImplementation(async (id) => ({ data: [cree, ...LEADS].find((l) => l.id === id) }))
  })
  const remplir = async ({ unAutre = false } = {}) => {
    monter()
    await attendreCarte('Alpha')
    const avant = crmApi.getLeads.mock.calls.length
    await userEvent.click(nouveau())
    // L5F-182 — la saisie courte d'abord ; le formulaire complet à un clic.
    await userEvent.click(await screen.findByRole('button', { name: 'Formulaire complet' }))
    const formulaire = await screen.findByRole('dialog', { name: /Nouveau lead/ })
    await userEvent.type(formulaire.querySelector('#lf-nom'), 'Charlie')
    await userEvent.type(within(formulaire).getByRole('textbox', { name: /^Téléphone/ }), '0600000009')
    if (unAutre) await userEvent.click(within(formulaire).getByRole('switch', { name: /Créer un autre/ }))
    await userEvent.click(within(formulaire).getByRole('button', { name: /^(Créer|Enregistrer)( le lead)?$/ }))
    await waitFor(() => expect(crmApi.createLead).toHaveBeenCalledTimes(1))
    return avant
  }

  it('la fiche du lead créé s\'ouvre, la liste n\'est pas relue', async () => {
    const avant = await remplir()
    expect(await fiche()).toBeInTheDocument()
    expect(crmApi.getLead.mock.calls.some(([id]) => id === 9)).toBe(true)
    expect(crmApi.getLeads.mock.calls.length).toBe(avant)
  })

  it('« Créer un autre » : le formulaire reste, vide ; le fermer n\'ouvre aucune fiche', async () => {
    await remplir({ unAutre: true })
    await waitFor(() => expect(document.querySelector('#lf-nom')).toHaveValue(''))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('saisie express : la fiche du lead créé s\'ouvre', async () => {
    monter()
    await attendreCarte('Alpha')
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Saisie express' }))
    const saisie = await screen.findByRole('dialog')
    for (const [champ, valeur] of [[/^Nom/, 'Charlie'], [/^E-mail/, 'charlie@exemple.ma']]) {
      await userEvent.type(within(saisie).getByRole('textbox', { name: champ }), valeur)
    }
    await userEvent.click(within(saisie).getByRole('button', { name: 'Créer le lead' }))
    expect(await fiche()).toBeInTheDocument()
  })
})

describe('LeadsPage — la première page d\'abord (L5F-160)', () => {
  it('responsables, délai, modèles et doublons ne partent qu\'après elle', async () => {
    const annexes = ['getAssignableUsers', 'getSlaBreach', 'getMessageTemplates', 'getDoublons']
    const appels = () => annexes.map((nom) => crmApi[nom].mock.calls.length)
    annexes.forEach((nom) => crmApi[nom].mockClear())
    let livrer
    const servie = crmApi.getLeads.getMockImplementation()
    crmApi.getLeads.mockImplementation((...args) => new Promise((oui) => { livrer = () => oui(servie(...args)) }))
    monter()
    await waitFor(() => expect(crmApi.getLeads).toHaveBeenCalled())
    await act(async () => { await new Promise((f) => { setTimeout(f, 50) }) })
    expect(appels()).toEqual([0, 0, 0, 0])
    await act(async () => { livrer() })
    await attendreCarte('Alpha')
    await waitFor(() => expect(appels()).toEqual([1, 1, 1, 1]))
  })
})

describe('LeadsPage — retour de la fiche dans la liste', () => {
  it('fermer la fiche repère la ligne ouverte', async () => {
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: VUE_LISTE_ })
    await userEvent.click(await attendreLead('Bravo'))
    const fiche = await screen.findByRole('dialog')
    expect(document.querySelector('tr.lv-row-repere')).toBeNull()
    await userEvent.click(within(fiche).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(document.querySelector('tr.lv-row-repere'))
      .toHaveAttribute('data-lead-id', '2'))
  })
})

describe('LeadsPage — marquer perdu depuis la carte, la ligne et la prévision', () => {
  afterEach(() => { crmApi.getLead.mockReset() })
  // `perdus=avec` : par défaut un lead perdu quitte l'écran.
  const MOTIF = 'Budget'
  const perduOk = () => {
    crmApi.updateLead.mockImplementation(async (id, data) => {
      const ecrit = { data: { ...LEADS[0], ...data, id } }
      crmApi.getLead.mockResolvedValue(ecrit)
      return ecrit
    })
  }
  async function saisirMotif() {
    await userEvent.type(await screen.findByPlaceholderText('Motif de perte'), MOTIF)
    await userEvent.click(screen.getByRole('button', { name: 'Confirmer' }))
  }
  async function depuisCarte(url) {
    monter({ url })
    await menuCarte('Alpha')
    await userEvent.click(await screen.findByRole('menuitem', { name: /Marquer perdu/ }))
  }
  async function depuisLigne() {
    monter({ url: `${VUE_LISTE_}&perdus=avec` })
    await attendreLead('Alpha')
    const rangee = screen.getByRole('link', { name: 'Alpha' }).closest('tr')
    await userEvent.click(within(rangee).getByRole('button', { name: 'Marquer perdu' }))
  }

  it.each([
    ['la carte du kanban', () => depuisCarte('/crm/leads?perdus=avec'), 'affiche'],
    ['la ligne de la liste', depuisLigne, 'affiche'],
    ['la carte de la prévision', () => depuisCarte('/crm/leads?view=prevision&perdus=avec'), 'grise'],
  ])('depuis %s : envoie le motif et met l\'écran à jour sans relire la liste', async (_, ouvrir, apres) => {
    perduOk()
    await ouvrir()
    const lectures = crmApi.getLeads.mock.calls.length

    await saisirMotif()

    await waitFor(() => expect(crmApi.updateLead.mock.calls).toEqual(
      [[1, { perdu: true, motif_perte: MOTIF }]]))
    if (apres === 'affiche') {
      expect(await screen.findByText('Perdu', { selector: '.lv-badge-perdu, .kb-card *' }))
        .toBeInTheDocument()
    } else {
      // Avec « voir les perdus », la prévision garde la carte, grisée.
      await waitFor(() => expect(screen.getByRole('button', { name: 'Actions du lead Alpha' })
        .closest('.fv-ecarte')).not.toBeNull())
    }
    expect(screen.queryByPlaceholderText('Motif de perte')).toBeNull()
    expect(crmApi.getLeads.mock.calls.length).toBe(lectures)
  })

  it('en échec : la fenêtre reste ouverte, le message serveur est sous le champ, sans toast', async () => {
    crmApi.updateLead.mockRejectedValue({
      response: { status: 400, data: { motif_perte: ['Motif refusé par le serveur.'] } },
    })
    await depuisCarte('/crm/leads')

    await saisirMotif()

    expect(await screen.findByText('Motif refusé par le serveur.')).toHaveAttribute('role', 'alert')
    expect(screen.getByPlaceholderText('Motif de perte')).toHaveValue(MOTIF)
    expect(screen.getAllByText('Motif refusé par le serveur.')).toHaveLength(1)
    expect(screen.queryByText('Perdu')).toBeNull()
  })

  it('carte du kanban : l\'espace tapé dans le motif s\'écrit', async () => {
    await depuisCarte('/crm/leads')
    const champ = await screen.findByPlaceholderText('Motif de perte')
    await userEvent.type(champ, 'Trop cher')
    expect(champ).toHaveValue('Trop cher')
  })

  it('sans le droit de modifier : aucune action « perdu », ni au menu ni en ligne', async () => {
    const droits = PERMISSIONS.filter((p) => p !== 'crm_modifier')
    monter({ permissions: droits })
    await attendreCarte('Alpha')
    await menuCarte('Alpha')
    expect(await screen.findByRole('menuitem', { name: 'Ouvrir' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Marquer perdu/ })).toBeNull()

    cleanup()
    monter({ url: VUE_LISTE_, permissions: droits })
    await attendreLead('Alpha')
    expect(screen.queryByRole('button', { name: 'Marquer perdu' })).toBeNull()
  })
})

describe('LeadsPage — planifier une relance depuis une carte', () => {
  const fenetre = () => document.querySelector('[data-call-log-popover]')
  // Le refus posé par le cas « perdu en échec » survit à `clearAllMocks`.
  // Accolades : une fonction rendue par `beforeEach` serait rejouée au nettoyage.
  beforeEach(() => {
    crmApi.updateLead.mockResolvedValue({ data: {} })
  })

  async function ouvrirDepuisMenu(nom) {
    await menuCarte(nom)
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Planifier une relance' }))
    await waitFor(() => expect(fenetre()).not.toBeNull())
  }

  it('menu de carte : la planification s\'ouvre sans issue d\'appel, puis enregistre et relit', async () => {
    servir(lead(1, 'Alpha'))
    crmApi.getLead.mockResolvedValue({ data: lead(1, 'Alpha') })
    const activite = vi.spyOn(recordsApi, 'createActivity').mockResolvedValue({ data: {} })
    monter()
    await attendreCarte('Alpha')
    await ouvrirDepuisMenu('Alpha')
    expect(within(fenetre()).getByText('Planifier une relance')).toBeInTheDocument()
    expect(within(fenetre()).queryByRole('group')).toBeNull()
    const lectures = crmApi.getLeads.mock.calls.length

    // La saisie survit à une fermeture puis une réouverture (fenêtre montée).
    await userEvent.type(within(fenetre()).getByLabelText('Objet (facultatif)'), 'Rappeler le matin')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(fenetre()).toBeNull())
    await ouvrirDepuisMenu('Alpha')
    expect(within(fenetre()).getByLabelText('Objet (facultatif)')).toHaveValue('Rappeler le matin')

    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Demain' }))
    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead).toHaveBeenCalledWith(
      1, expect.objectContaining({ relance_date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })))
    await waitFor(() => expect(fenetre()).toBeNull())
    await waitFor(() => expect(crmApi.getLead.mock.calls.map(([id]) => id)).toContain(1))
    expect(crmApi.getLeads.mock.calls.length).toBe(lectures)
    expect(activite).toHaveBeenCalledWith(expect.objectContaining({ id: 1, summary: 'Rappeler le matin' }))
    activite.mockRestore()
  })

  it('ligne d\'action de la carte : ouvre la planification du lead concerné', async () => {
    servir(lead(1, 'Alpha'), lead(2, 'Bravo', { stage: PIPELINE_STAGES[2] }))
    monter()
    await attendreCarte('Bravo')
    const raccourci = screen.getByRole('button', { name: '→ Planifier une relance' })
    expect(raccourci.closest('[data-lead-id]')).toHaveAttribute('data-lead-id', '2')

    await userEvent.click(raccourci)
    await waitFor(() => expect(fenetre()).not.toBeNull())
    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Demain' }))
    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Enregistrer' }))
    await waitFor(() => expect(crmApi.updateLead.mock.calls[0]?.[0]).toBe(2))
  })

  it('une relance déjà prévue est affichée dans la fenêtre', async () => {
    servir(lead(1, 'Alpha', { relance_date: '2031-03-04' }))
    monter()
    await attendreCarte('Alpha')
    await ouvrirDepuisMenu('Alpha')
    await userEvent.click(within(fenetre()).getByRole('button', { name: 'Demain' }))
    expect(within(fenetre()).getByRole('group', { name: 'Relance déjà planifiée' }))
      .toHaveTextContent('Une relance est déjà prévue le 04/03/2031.')
  })

  it('la fiche ouverte sur `focusSection` déplie la section visée et l\'amène à l\'écran', async () => {
    installerShimsJsdom()
    const defilement = vi.spyOn(Element.prototype, 'scrollIntoView')
    const fiche = { ...LEADS[0], note: '' }
    crmApi.getLead.mockResolvedValue({ data: fiche })
    const ouvrirFiche = (focusSection) => {
      const store = configureStore({
        reducer: { crm: crmReducer, auth: (s = { permissions: PERMISSIONS, user: { id: 5 } }) => s },
      })
      return render(
        <Provider store={store}>
          <MemoryRouter>
            <ConfirmProvider>
              <LeadWorkspace lead={fiche} onClose={vi.fn()} onSaved={vi.fn()} focusSection={focusSection} />
            </ConfirmProvider>
          </MemoryRouter>
        </Provider>,
      )
    }
    const sections = () => [...document.querySelectorAll('[data-nav-id]')]
      .filter((n) => n.querySelector('button[aria-expanded]'))

    ouvrirFiche(null)
    await waitFor(() => expect(sections().length).toBeGreaterThan(0))
    const repliee = sections().find((n) => n.querySelector('button[aria-expanded="false"]'))
    const cible = repliee.getAttribute('data-nav-id')
    cleanup()
    localStorage.clear()
    defilement.mockClear()

    ouvrirFiche(cible)
    await waitFor(() => expect(document.querySelector(`[data-nav-id="${cible}"] button[aria-expanded]`))
      .toHaveAttribute('aria-expanded', 'true'))
    await waitFor(() => expect(defilement.mock.contexts.map((n) => n.getAttribute?.('data-nav-id')))
      .toContain(cible))
    defilement.mockRestore()
  })
})

/* ── Adresse, téléphone, textes sans emoji ───────────────────────────────── */

describe('LeadsPage — filtres et vue dans l\'adresse', () => {
  const VUES = [
    ['kanban', 'Par étape'], ['liste', 'Liste'], ['calendrier', 'Calendrier'],
    ['graphique', 'Graphiques'], ['carte', 'Carte'], ['prevision', 'Prévision'],
  ]
  const RANG_UN = [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: { score: 'chaud' }, view: 'liste' } }]
  // « Liste » et « Par étape » sont des boutons radio ; les autres vues se lisent au bouton « Autres vues ».
  const vueCochee = (nom) => (['Liste', 'Par étape'].includes(nom)
    ? expect(vue(nom)).toBeChecked()
    : expect(screen.getByRole('button', { name: `Autres vues — vue active : ${nom}` })).toBeInTheDocument())

  it.each(VUES)('`?view=%s` ouvre la vue correspondante', async (code, nom) => {
    monter({ url: `/crm/leads?view=${code}` })
    await waitFor(() => vueCochee(nom), { timeout: 10000 })
  })

  it('sans adresse ni session : kanban ; une vue gardée en stockage local est ignorée', async () => {
    localStorage.setItem('taqinor.leads.view', 'liste')
    monter({ url: '/crm/leads?view=inconnue' })
    await attendreCarte('Alpha')
    vueCochee('Par étape')
  })

  // L5F-307 (décision de Reda du 31/12/2026) : liste au téléphone, « Par étape » au bureau.
  const vueOuverte = (tableau) => waitFor(() => {
    expect(Boolean(document.querySelector('.lv-wrap'))).toBe(tableau === 'liste')
    expect(Boolean(document.querySelector('.kb-board'))).toBe(tableau === 'kanban')
  }, { timeout: 10000 })
  const TAILLES = [['téléphone', true, 'liste'], ['bureau', false, 'kanban']]

  it.each(TAILLES)('au %s, sans choix, la page s\'ouvre sur la vue de la taille, sans `view` dans l\'adresse', async (_, mobile, ouverte) => {
    mockMatchMedia(mobile)
    monter()
    await vueOuverte(ouverte)
    await waitFor(() => expect(params().get('vue')).toBe('a_traiter'))
    expect(params().has('view')).toBe(false)
  })

  // Le choix de la personne : l'autre vue que celle de la taille.
  const CHOIX = [
    ['l\'adresse `?view=`', (autre) => ({ url: `/crm/leads?view=${autre}` })],
    ['la session `taqinor.leads.view`', (autre) => { sessionStorage.setItem('taqinor.leads.view', autre) }],
    ['la vue enregistrée de rang 1', (autre) => {
      crmApi.listSavedViews.mockResolvedValue({ data: [{ id: 7, name: 'Ma vue', rank: 0, payload: { filters: {}, view: autre } }] })
    }],
  ]

  it.each(TAILLES.flatMap(([nom, mobile, ouverte]) => CHOIX.map(([source, poser]) => [nom, source, mobile, ouverte, poser])))(
    'au %s, %s l\'emporte sur la vue de la taille',
    async (_, __, mobile, ouverte, poser) => {
      mockMatchMedia(mobile)
      const autre = ouverte === 'liste' ? 'kanban' : 'liste'
      monter(poser(autre) ?? {})
      await vueOuverte(autre)
      // Différente de la vue de la taille : l'adresse la porte, un rechargement la garde.
      await waitFor(() => expect(params().get('view')).toBe(autre), { timeout: 10000 })
    },
  )

  it('`?score=froid` ne montre que les leads au score froid, avec une facette qui le retire', async () => {
    const tiede = lead(3, 'Charlie', { owner_nom: 'moi', score_label: 'Tiède' })
    crmApi.getLeads.mockResolvedValue({ data: { ...LISTE, results: [...LEADS, tiede], next: null } })
    monter({ url: '/crm/leads?score=froid' })
    await attendreCarte('Alpha')
    expect(document.querySelector('[data-lead-id="2"]')).toBeNull()
    expect(document.querySelector('[data-lead-id="3"]')).toBeNull()
    await ouvrirRapides()
    expect(chip(/^Chauds/)).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(screen.getByRole('button', { name: /Score.*Froid/ }))
    await attendreCarte('Bravo')
    await waitFor(() => expect(params().has('score')).toBe(false))
  })

  it('une adresse avec filtres ne reçoit ni les filtres de session ni la vue de rang 1', async () => {
    crmApi.listSavedViews.mockResolvedValue({ data: RANG_UN })
    sessionStorage.setItem('taqinor.leads.filters', JSON.stringify({ q: 'Alpha' }))
    monter({ url: '/crm/leads?score=chaud' })
    await attendreCarte('Bravo')
    await waitFor(() => expect(crmApi.listSavedViews).toHaveBeenCalled())
    await waitFor(() => expect(document.querySelector('[data-lead-id="1"]')).toBeNull())
    expect(document.querySelector('[data-lead-id="2"]')).not.toBeNull()
    expect(recherche()).toHaveValue('')
    vueCochee('Par étape')
  })

  it('la vue de rang 1 ne s\'impose qu\'une fois : « Chauds » décoché le reste', async () => {
    let vues = RANG_UN
    crmApi.listSavedViews.mockImplementation(() => Promise.resolve({ data: vues }))
    crmApi.createSavedView.mockImplementation((corps) => {
      vues = [...RANG_UN, { id: 8, rank: 1, ...corps }]
      return Promise.resolve({ data: vues[1] })
    })
    monter()
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Alpha' })).toBeNull(),
      { timeout: 10000 })
    await attendreLead('Bravo')

    await ouvrirRapides()
    await userEvent.click(chip(/^Chauds/))
    expect(await attendreLead('Alpha')).toBeInTheDocument()
    // Enregistrer une vue relit la liste des vues : la vue de rang 1 reste à l'écart.
    await userEvent.click(screen.getByRole('button', { name: /^Autres listes/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Enregistrer la vue actuelle/ }))
    await userEvent.type(await screen.findByLabelText('Nom de la vue enregistrée'), 'Ma vue')
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))
    // La liste relue est à l'écran (la nouvelle vue est au menu).
    await userEvent.click(await screen.findByRole('button', { name: /^Autres listes/ }))
    expect(await screen.findByRole('menuitem', { name: /Ma vue/ })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('link', { name: 'Alpha' })).toBeInTheDocument()
  })

  it('l\'adresse est écrite 300 ms après le dernier changement, en remplacement d\'historique', async () => {
    monter()
    await attendreCarte('Alpha')
    await ouvrirRapides()
    vi.useFakeTimers()
    try {
      fireEvent.click(chip(/^Chauds/))
      await act(() => vi.advanceTimersByTimeAsync(200))
      expect(params().has('score')).toBe(false)
      fireEvent.click(chip('☎ Rappels'))
      await act(() => vi.advanceTimersByTimeAsync(200))
      expect(params().has('score')).toBe(false)
      await act(() => vi.advanceTimersByTimeAsync(150))
      expect(params().get('score')).toBe('chaud')
      expect(screen.getByTestId('adresse')).toHaveAttribute('data-navigation', 'REPLACE')
    } finally {
      vi.useRealTimers()
    }
  })

  it('le lien profond `?lead=` ouvre la fiche, à côté des filtres', async () => {
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[0], note: '' } })
    monter({ url: '/crm/leads?lead=1&view=liste' })
    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    expect(fiche).toHaveTextContent('Alpha')
    // La fiche est lue par le lien (numéro pris dans l'adresse), et par lui seul.
    await waitFor(() => expect(crmApi.getLead.mock.calls.map(([lu]) => String(lu))).toContain('1'))
  })

  // Essai à l'écran du 01/01/2027 : `GET leads/<id>/` partait deux fois à l'ouverture par lien.
  it.each([
    ['un lead de la liste', 1, LEADS[0]],
    ['un lead hors de la liste (archivé)', 77, { ...LEADS[0], id: 77, nom: 'Hors liste', is_archived: true }],
  ])('le lien profond `?lead=` sur %s lit la fiche UNE fois', async (_cas, id, servi) => {
    resetPrefetchCache()
    crmApi.getLead.mockReset()
    crmApi.getLead.mockImplementation(async () => ({ data: { ...servi, note: '' } }))
    monter({ url: `/crm/leads?lead=${id}` })
    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    expect(fiche).toHaveTextContent(servi.nom)
    await waitFor(() => expect(crmApi.getLeads).toHaveBeenCalled())
    await act(async () => { await new Promise((r) => setTimeout(r, 800)) })
    expect(crmApi.getLead.mock.calls.filter(([lu]) => String(lu) === String(id))).toHaveLength(1)
  }, 20000)
})

describe('LeadsPage — au téléphone', () => {
  const plus = () => userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
  const express = () => screen.findByRole('menuitem', { name: 'Saisie express' })

  it.each([['au téléphone', true], ['sur grand écran', false]])(
    '%s : « Saisie express » est au menu ⋯ et ouvre la saisie express', async (_, mobile) => {
      mockMatchMedia(mobile)
      monter()
      await attendreCarte('Alpha')
      await plus()
      await userEvent.click(await express())
      expect(await screen.findByRole('dialog')).toHaveTextContent('Nouveau lead express')
    })

  it('le menu ⋯ porte le changement de vue, pas les vues enregistrées', async () => {
    mockMatchMedia(true)
    crmApi.listSavedViews.mockResolvedValue({
      data: [{ id: 7, name: 'Chauds du jour', rank: 0, payload: { filters: {}, view: 'kanban' } }],
    })
    sessionStorage.setItem('taqinor.leads.view', 'kanban')
    monter()
    await attendreCarte('Alpha')
    expect(screen.queryByRole('radiogroup', { name: 'Changer de vue' })).toBeNull()

    await plus()
    await express()
    expect(screen.queryByRole('menuitem', { name: /Chauds du jour/ })).toBeNull()
    await userEvent.click(screen.getByRole('menuitem', { name: /^Liste/ }))
    expect(await attendreLead('Alpha')).toBeInTheDocument()

    await ouvrirRapides()
    await userEvent.click(screen.getByRole('button', { name: /^Autres listes/ }))
    expect(await screen.findByRole('menuitem', { name: /Chauds du jour/ })).toBeInTheDocument()
  })

  it('sur grand écran, le menu ⋯ ne porte pas les vues', async () => {
    monter()
    await attendreCarte('Alpha')
    await plus()
    await express()
    expect(screen.queryByRole('menuitem', { name: /^Liste/ })).toBeNull()
  })

  it.each([['au téléphone', true], ['sur grand écran', false]])(
    '%s : un seul bouton « + Nouveau lead »', async (_, mobile) => {
      mockMatchMedia(mobile)
      monter()
      await attendreCarte('Alpha')
      const boutons = screen.getAllByRole('button', { name: '+ Nouveau lead' })
      expect(boutons).toHaveLength(1)
      // Au téléphone c'est le bouton flottant (nom porté par `aria-label`).
      expect(boutons[0].hasAttribute('aria-label')).toBe(mobile)
    })

  it('les entrées du menu ⋯ portent une icône dessinée, aucun emoji', async () => {
    monter()
    await attendreCarte('Alpha')
    await plus()
    const menu = await screen.findByRole('menu')
    for (const nom of ['Saisie express', 'Importer', 'Exporter', 'Chercher les doublons']) {
      expect(within(menu).getByRole('menuitem', { name: new RegExp(`^${nom}`) })
        .querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    }
    expect(document.body.textContent).not.toMatch(/⚡|🔀/u)
  })
})

describe('LeadsPage — habillage du board', () => {
  const PLEIN = 'taqinor.leads.boardFullscreen'
  const racine = () => document.querySelector('.lp-page')
  const entree = async () => {
    await userEvent.click(screen.getByRole('button', { name: /^Autres vues/ }))
    return screen.findByRole('menuitem', { name: /plein écran$/i })
  }

  it('la page porte la vue active dans `data-view`, que le style du board vise', async () => {
    monter()
    await attendreCarte('Alpha')
    expect(racine()).toHaveAttribute('data-view', 'kanban')
    await userEvent.click(vue('Liste'))
    expect(racine()).toHaveAttribute('data-view', 'liste')
  })

  it('une colonne par étape du pipeline, dans l\'ordre ; seule la colonne repliée change de classe', async () => {
    monter()
    await attendreCarte('Alpha')
    const colonnes = [...document.querySelectorAll('.kb-board .kb-col')]
    expect(colonnes).toHaveLength(PIPELINE_STAGES.length)
    PIPELINE_STAGES.forEach((etape, i) => expect(colonnes[i]).toBe(colonne(etape)))

    const [premiere] = colonnes
    expect(premiere).not.toHaveClass('kb-col-collapsed')
    await userEvent.click(premiere.querySelector('.kb-col-collapse-btn'))
    expect(colonne(PREMIERE)).toHaveClass('kb-col-collapsed')
    expect(document.querySelectorAll('.kb-col-collapsed')).toHaveLength(1)
  })

  it('« Plein écran » : dans « Autres vues », calque posé, préférence propre aux leads, gardée au retour', async () => {
    localStorage.setItem('taqinor.sidebar.collapsed', '0')
    monter()
    await attendreCarte('Alpha')
    expect(racine()).not.toHaveClass('lp-page--fullscreen')

    const ouvrir = await entree()
    expect(ouvrir).toHaveTextContent(/^Plein écran$/)
    await userEvent.click(ouvrir)
    expect(racine()).toHaveClass('lp-page--fullscreen')
    expect(localStorage.getItem(PLEIN)).toBe('1')
    expect(localStorage.getItem('taqinor.sidebar.collapsed')).toBe('0')

    cleanup()
    monter()
    await attendreCarte('Alpha')
    expect(racine()).toHaveClass('lp-page--fullscreen')
    const quitter = await entree()
    expect(quitter).toHaveTextContent(/^Quitter le plein écran$/)
    expect(quitter).toHaveAttribute('title', 'Quitter le plein écran (Échap)')
    await userEvent.click(quitter)
    expect(racine()).not.toHaveClass('lp-page--fullscreen')
    expect(localStorage.getItem(PLEIN)).toBe('0')
  })

  it('Échap sort du plein écran ; son écouteur n\'existe que dans ce mode', async () => {
    const { actifs, rendre } = suivreEcouteursClavier()
    try {
      monter()
      await attendreCarte('Alpha')
      const auRepos = actifs.size
      await userEvent.click(await entree())
      expect(actifs.size).toBe(auRepos + 1)
      fireEvent.keyDown(document.body, { key: 'Enter' })
      expect(racine()).toHaveClass('lp-page--fullscreen')

      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(racine()).not.toHaveClass('lp-page--fullscreen')
      expect(localStorage.getItem(PLEIN)).toBe('0')
      expect(actifs.size).toBe(auRepos)
    } finally {
      rendre()
    }
  })

  it('fiche ouverte en plein écran : Échap ferme la fiche, un second Échap sort du plein écran', async () => {
    localStorage.setItem(PLEIN, '1')
    crmApi.getLead.mockImplementation(async () => ({ data: { ...LEADS[0], note: '' } }))
    monter({ url: '/crm/leads?lead=1' })
    await screen.findByRole('dialog', {}, { timeout: 10000 })

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(racine()).toHaveClass('lp-page--fullscreen')
    expect(localStorage.getItem(PLEIN)).toBe('1')

    await userEvent.keyboard('{Escape}')
    expect(racine()).not.toHaveClass('lp-page--fullscreen')
    expect(localStorage.getItem(PLEIN)).toBe('0')
  }, 20000)

  it('« Doublons » en plein écran : Échap ferme la confirmation, puis le panneau, puis sort du plein écran', async () => {
    localStorage.setItem(PLEIN, '1')
    crmApi.getDoublons.mockImplementation(async () => ({
      data: [{ members: LEADS.slice(0, 2), reasons: ['telephone'], suggested_survivor_id: 1 }],
    }))
    monter()
    await attendreCarte('Alpha')
    await userEvent.click(screen.getByRole('button', { name: /^Autres actions de la liste/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /doublons/i }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner le groupe/ }))
    await screen.findByRole('alertdialog')
    const panneau = () => document.querySelector('.dbl-panel')

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(panneau()).not.toBeNull()

    await userEvent.keyboard('{Escape}')
    expect(panneau()).toBeNull()
    expect(racine()).toHaveClass('lp-page--fullscreen')

    await userEvent.keyboard('{Escape}')
    expect(racine()).not.toHaveClass('lp-page--fullscreen')
  }, 20000)

  it('au téléphone, pas de bouton « Plein écran »', async () => {
    mockMatchMedia(true)
    monter()
    await attendreCarte('Alpha')
    expect(screen.queryByRole('button', { name: /plein écran$/i })).toBeNull()
  })
})

describe('LeadsPage — score dans le panneau « Filtres »', () => {
  const panneau = () => document.querySelector('.fb-panel')
  const choix = (nom) => within(panneau()).getByRole('radio', { name: nom })
  const boutonFiltres = () => screen.getByRole('button', { name: /^Filtres/, hidden: true })
  const carte = (id) => document.querySelector(`[data-lead-id="${id}"]`)
  async function ouvrirFiltres() {
    await userEvent.click(boutonFiltres())
    await waitFor(() => expect(panneau()).not.toBeNull())
    await deplierPlus()
  }

  it('un seul choix, écrit dans l\'adresse et compté ; le re-choisir l\'enlève', async () => {
    monter()
    await attendreCarte('Alpha')
    await ouvrirFiltres()

    await userEvent.click(choix('Score froid'))
    expect(choix('Score froid')).toBeChecked()
    await waitFor(() => expect(params().get('score')).toBe('froid'))
    expect(boutonFiltres()).toHaveTextContent('1')
    expect(carte(2)).toBeNull()
    expect(carte(1)).not.toBeNull()

    await userEvent.click(choix('Score chaud'))
    expect(choix('Score chaud')).toBeChecked()
    expect(choix('Score froid')).not.toBeChecked()
    await waitFor(() => expect(params().get('score')).toBe('chaud'))
    expect(boutonFiltres()).toHaveTextContent('1')

    await userEvent.click(choix('Score chaud'))
    expect(choix('Score chaud')).not.toBeChecked()
    await waitFor(() => expect(params().has('score')).toBe(false))
    expect(boutonFiltres()).not.toHaveTextContent('1')
    expect(carte(1)).not.toBeNull()
    expect(carte(2)).not.toBeNull()
  })

  it('le bouton rapide « Chauds » et le panneau montrent le même état ; la pastille l\'enlève', async () => {
    monter()
    await attendreCarte('Alpha')
    await ouvrirFiltres()
    await userEvent.click(chip(/^Chauds/))
    expect(choix('Score chaud')).toBeChecked()
    await userEvent.click(choix('Score froid'))
    expect(chip(/^Chauds/)).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(choix('Score chaud'))
    expect(chip(/^Chauds/)).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(screen.getByRole('button', { name: 'Retirer le filtre Score : Chaud' }))
    await ouvrirRapides()
    expect(chip(/^Chauds/)).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() => expect(params().has('score')).toBe(false))
    await attendreCarte('Alpha')
  })

  // L5F-166 — les cinq filtres sous le même bouton.
  it('ville cherchée sans accent, « Sans responsable », chacun compté et retiré en un clic, Échap ferme', async () => {
    const charlie = lead(3, 'Charlie', { owner_nom: '', ville: 'Kénitra' })
    crmApi.getLeads.mockResolvedValue({ data: { ...LISTE, results: [...LEADS, charlie], next: null } })
    monter()
    await attendreCarte('Alpha')
    await userEvent.click(boutonFiltres())
    await userEvent.click(within(panneau()).getByRole('combobox', { name: 'Filtrer par ville' }))
    await userEvent.type(await screen.findByPlaceholderText('Chercher une ville…'), 'keni')
    await userEvent.click(screen.getByRole('option', { name: /Kénitra/ }))
    await waitFor(() => expect(params().get('ville')).toBe('Kénitra'))
    await waitFor(() => expect(carte(1)).toBeNull())
    expect(carte(3)).not.toBeNull()
    expect(boutonFiltres()).toHaveTextContent('1')

    await userEvent.click(within(panneau()).getByRole('combobox', { name: 'Filtrer par responsable' }))
    await userEvent.click(await screen.findByRole('option', { name: 'Sans responsable' }))
    expect(boutonFiltres()).toHaveTextContent('2')

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(panneau()).toBeNull())

    await userEvent.click(screen.getByRole('button', { name: 'Retirer le filtre Ville : Kénitra' }))
    await userEvent.click(screen.getByRole('button', { name: 'Retirer le filtre Responsable : Sans responsable' }))
    await attendreCarte('Alpha')
    expect(boutonFiltres()).not.toHaveTextContent(/\d/)
  })

  it('vaut pour le kanban, la liste et la prévision', async () => {
    monter()
    await attendreCarte('Alpha')
    await ouvrirFiltres()
    await userEvent.click(choix('Score chaud'))
    await waitFor(() => expect(carte(1)).toBeNull())
    expect(carte(2)).not.toBeNull()

    await userEvent.click(vue('Liste'))
    await attendreLead('Bravo')
    expect(screen.queryByRole('link', { name: 'Alpha' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: /^Autres vues/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Prévision' }))
    await waitFor(() => expect(carte(2)).not.toBeNull(), { timeout: 10000 })
    expect(carte(1)).toBeNull()
  })

  it('se garde dans une vue enregistrée, que la connexion suivante recharge', async () => {
    let vues = []
    crmApi.listSavedViews.mockImplementation(() => Promise.resolve({ data: vues }))
    crmApi.createSavedView.mockImplementation((corps) => {
      vues = [{ id: 8, rank: 0, ...corps }]
      return Promise.resolve({ data: vues[0] })
    })
    monter()
    await attendreCarte('Alpha')
    await ouvrirFiltres()
    await userEvent.click(choix('Score froid'))
    await userEvent.click(screen.getByRole('button', { name: /^Autres listes/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /Enregistrer la vue actuelle/ }))
    await userEvent.type(await screen.findByLabelText('Nom de la vue enregistrée'), 'Ma vue froide')
    await userEvent.click(screen.getByRole('button', { name: 'Valider' }))
    await waitFor(() => expect(crmApi.createSavedView).toHaveBeenCalled())
    expect(vues[0].payload.filters)
      .toEqual({ ...EMPTY_FILTERS, vue: 'a_traiter', tri: 'urgence', score: 'froid' })

    cleanup()
    sessionStorage.clear()
    monter()
    expect(await screen.findByRole('button', { name: 'Autres listes : Ma vue froide' },
      { timeout: 10000 })).toBeInTheDocument()
    await waitFor(() => expect(params().get('score')).toBe('froid'))
    await waitFor(() => expect(carte(2)).toBeNull())
    expect(carte(1)).not.toBeNull()
    await ouvrirFiltres()
    expect(choix('Score froid')).toBeChecked()
  })
})

describe('L5F-311 — sous « la plus urgente d’abord », la première page porte les retards', () => {
  const recent = lead(7, 'Recent', { date_creation: '2026-03-03T10:00:00Z' })
  const moyen = lead(8, 'Moyen', { date_creation: '2026-02-02T10:00:00Z', relance_date: '2020-01-01' })
  const vieux = lead(9, 'Vieux', { date_creation: '2026-01-01T10:00:00Z', relance_date: '2019-01-01' })
  const NOMS = ['Recent', 'Moyen', 'Vieux']
  const page = (results, suite = null) => ({ data: { ...LISTE, count: 3, results, next: suite } })
  const affiches = () => screen.getAllByRole('link').map((l) => l.textContent).filter((t) => NOMS.includes(t))

  it('la lecture de la liste demande « urgence » : les retards arrivent avec la 1re page, sans appel en plus', async () => {
    let livrer
    crmApi.getLeads.mockImplementation((p) => (p.page === 1
      ? Promise.resolve(page([vieux, moyen], 'suite'))
      : new Promise((oui) => { livrer = () => oui(page([recent])) })))
    monter({ url: '/crm/leads?view=liste&tri=urgence' })

    await attendreLead('Vieux')
    expect(screen.queryByRole('link', { name: 'Recent' })).toBeNull()
    expect(affiches()).toEqual(['Vieux', 'Moyen'])

    await act(async () => { livrer() })
    await attendreLead('Recent')
    expect(affiches()).toEqual(['Vieux', 'Moyen', 'Recent'])
    expect(crmApi.getLeads.mock.calls.map(([p]) => [p.page, p.ordering]))
      .toEqual([[1, 'urgence'], [2, 'urgence']])
  })

  it('un autre tri n’envoie aucun paramètre de plus', async () => {
    crmApi.getLeads.mockResolvedValue({ data: { ...LISTE, count: 3, results: [recent, moyen, vieux], next: null } })
    monter({ url: '/crm/leads?view=liste&tri=recent' })
    await attendreLead('Recent')
    expect(crmApi.getLeads.mock.calls.map(([p]) => Object.keys(p).sort())).toEqual([['page', 'page_size']])
    expect(affiches()).toEqual(['Recent', 'Moyen', 'Vieux'])
  })
})

describe('LeadsPage — « Nouveau lead » : la saisie courte d\'abord', () => {
  const nouveau = () => userEvent.click(screen.getByRole('button', { name: '+ Nouveau lead' }))
  const saisie = () => screen.findByRole('dialog', {}, { timeout: 10000 })
  const creerCharlie = () => {
    const charlie = lead(9, 'Charlie', { telephone: '0600000009' })
    crmApi.createLead.mockResolvedValue({ data: charlie })
    crmApi.getLead.mockResolvedValue({ data: { ...charlie, note: '' } })
  }

  it.each([
    ['au bureau', false, '/crm/leads'],
    ['au téléphone', true, '/crm/leads'],
    ['par l\'adresse `?new=1`', false, '/crm/leads?new=1'],
  ])('L5F-182 : %s, la création courte vient d\'abord, le formulaire complet à un clic', async (_, mobile, url) => {
    mockMatchMedia(mobile)
    monter({ url })
    if (!url.includes('new=1')) {
      await attendreCarte('Alpha')
      await nouveau()
    }
    expect(await saisie()).toHaveTextContent('Nouveau lead express')
    await userEvent.click(within(screen.getByRole('dialog'))
      .getByRole('button', { name: 'Formulaire complet' }))
    await waitFor(() => expect(screen.queryByText(/Nouveau lead express/)).toBeNull())
    const complet = await saisie()
    expect(complet.querySelector('#lf-nom')).not.toBeNull()
  })

  it('L5F-184 : la fiche du lead créé s\'ouvre sans relire la liste ; « Créer un autre » rouvre la saisie', async () => {
    creerCharlie()
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const pages = crmApi.getLeads.mock.calls.length

    await nouveau()
    const court = await saisie()
    await userEvent.type(within(court).getByRole('textbox', { name: /^Nom/ }), 'Charlie')
    await userEvent.type(within(court).getByRole('textbox', { name: /^Téléphone/ }), '0600000009')
    await userEvent.click(within(court).getByRole('button', { name: 'Créer le lead' }))

    expect(await screen.findByRole('dialog', { name: /Charlie/ }, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.queryByText(/Nouveau lead express/)).toBeNull()
    expect(await screen.findByText('Lead créé')).toBeInTheDocument()
    expect(crmApi.getLeads.mock.calls.length).toBe(pages)

    await userEvent.click(screen.getByRole('button', { name: 'Créer un autre' }))
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('Nouveau lead express'))
    expect(screen.queryByRole('dialog', { name: /Charlie/ })).toBeNull()
    expect(within(screen.getByRole('dialog')).getByRole('textbox', { name: /^Nom/ })).toHaveValue('')
  })

  it('une nouvelle saisie retire l\'avis « Lead créé » : il couvrait son bouton « Créer le lead »', async () => {
    creerCharlie()
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    await nouveau()
    await userEvent.type(within(await saisie()).getByRole('textbox', { name: /^Nom/ }), 'Charlie')
    await userEvent.type(within(await saisie()).getByRole('textbox', { name: /^Téléphone/ }), '0600000009')
    await userEvent.click(within(await saisie()).getByRole('button', { name: 'Créer le lead' }))
    expect(await screen.findByText('Lead créé')).toBeInTheDocument()
    await userEvent.click(within(await screen.findByRole('dialog', { name: /Charlie/ }, { timeout: 10000 }))
      .getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    // Le retrait est constaté sur l'appel : l'avis part aussi tout seul après 10 s.
    const retirer = vi.spyOn(toast, 'dismiss')
    await nouveau()
    expect(retirer).toHaveBeenCalledWith(expect.any(Number))
    retirer.mockRestore()
  })

  it('L5F-218 : la liste garde son ordre pour les flèches de la fiche en pleine page', async () => {
    sessionStorage.clear()
    monter()
    await attendreCarte('Alpha')
    const { lireFileLeads } = await import('../../../features/crm/fileLeads')
    await waitFor(() => expect(lireFileLeads(LEADS[0].id)?.leads.map((l) => l.id)).toEqual(expect.arrayContaining(LEADS.map((l) => l.id))))
    expect(lireFileLeads(987654)).toBeNull()
  })

  it('L5F-185 : « Ouvrir » sur un doublon ferme la saisie et ouvre la fiche trouvée', async () => {
    crmApi.checkDuplicates.mockResolvedValue({ data: [{ id: 2, nom: 'Bravo' }] })
    // Les voisins préchargés restent 60 s en mémoire d'un test à l'autre : un cas précédent y a
    // rangé la fiche d'« Alpha » sous le numéro 2 (son faux serveur rend la même fiche pour tout numéro).
    resetPrefetchCache()
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[1], note: '' } })
    monter()
    await attendreCarte('Alpha')
    await nouveau()
    const court = await saisie()
    await userEvent.type(within(court).getByRole('textbox', { name: /^Téléphone/ }), '0600000002')
    await userEvent.click(await within(court).findByRole('button', { name: 'Ouvrir Bravo' }))

    expect(await screen.findByRole('dialog', { name: /Bravo/ }, { timeout: 10000 })).toBeInTheDocument()
    expect(screen.queryByText(/Nouveau lead express/)).toBeNull()
    expect(crmApi.getLead).toHaveBeenCalledWith(2)
    expect(crmApi.createLead).not.toHaveBeenCalled()
  })

  it.each([['par étape', '/crm/leads'], ['graphique', '/crm/leads?view=graphique']])(
    'L5F-160 (vue %s) : doublons, délai de contact, modèles et responsables attendent la première page', async (_, url) => {
      let servirPage
      crmApi.getLeads.mockImplementation(() => new Promise((resolve) => { servirPage = resolve }))
      const appels = ['getDoublons', 'getSlaBreach', 'getMessageTemplates', 'getAssignableUsers']
      monter({ url, permissions: [...PERMISSIONS, 'crm_reassign'], role: 'admin' })
      await waitFor(() => expect(crmApi.getLeads).toHaveBeenCalled())
      await act(() => new Promise((resolve) => { setTimeout(resolve, 700) }))
      expect(appels.filter((nom) => crmApi[nom].mock.calls.length > 0)).toEqual([])

      await act(async () => { servirPage({ data: { ...LISTE, count: 2, results: LEADS, next: null } }) })
      await waitFor(() => expect(appels.filter((nom) => crmApi[nom].mock.calls.length === 0)).toEqual([]))
    })
})
