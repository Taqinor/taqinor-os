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
import { toast } from 'sonner'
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
  LISTE, lead, LEADS, PERMISSIONS, params, monter, attendreLead, attendreCarte,
  VUE_LISTE_, barreMasse, coche, colonne, installerCadreLeadsPage,
} from '../../../test/leadsPageHarness'
import { dnd } from '../../../test/dndCapte'

vi.mock('../../../api/crmApi', async () => (await import('../../../test/crmApiVide')).crmApiVide())

import crmApi from '../../../api/crmApi'
import recordsApi from '../../../api/recordsApi'
import ventesApi from '../../../api/ventesApi'
import BulkActionBar from './BulkActionBar'
import LeadsPage from './LeadsPage'
import { ConfirmProvider } from '../../../providers/ConfirmProvider'
import { ThemeProvider } from '../../../design/ThemeProvider'
import { Toaster } from '../../../ui/Toaster'
import { mockMatchMedia } from '../../../test/matchMedia'
import { documentContrat } from '../../../test/fixtures/contractSamples'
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
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull())

    // Retour sur la page par le menu : adresse nue, la session rend filtre et vue.
    cleanup()
    monter()
    await attendreLead('Bravo')
    expect(recherche()).toHaveValue('Brav')
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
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

  it('L5F-165 : « Tout montrer » lève ce qui est masqué en un clic, un clic revient', async () => {
    crmApi.getLeads.mockResolvedValue({ data: [LEADS[0], { ...LEADS[1], stage: COLD_STAGE }] })
    monter({ url: '/crm/leads?vue=a_traiter&view=liste' })
    await attendreLead('Alpha')
    // Archivés pas chargés : aucun nombre inventé, seule la raison connue.
    expect(screen.getByText('Fiches masquées : Froid')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Bravo' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Tout montrer' }))
    await attendreLead('Bravo')
    await userEvent.click(screen.getByRole('button', { name: 'Revenir à ma vue' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Bravo' })).toBeNull())
    await waitFor(() => expect(params().get('vue')).toBe('a_traiter'))
  })

  it('une adresse collée, sans session, rend le même écran et l\'emporte sur la session', async () => {
    sessionStorage.setItem('taqinor.leads.filters', JSON.stringify({ q: 'Alpha' }))
    sessionStorage.setItem('taqinor.leads.view', 'kanban')
    monter({ url: '/crm/leads?q=Bravo&view=liste' })
    await attendreLead('Bravo')
    expect(recherche()).toHaveValue('Bravo')
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()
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
  // 250 ms de la saisie ramène tous les filtres au défaut, ce que la barre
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
  const ligne = (nom) => screen.getByRole('button', { name: nom }).closest('tr')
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

    await userEvent.click(screen.getByRole('button', { name: 'Alpha' }))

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
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull())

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
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull())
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
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull())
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

/* ── Barre d'actions en masse, sélection, perdu, relance ─────────────────── */

const menuCarte = async (nom) => {
  await userEvent.click(await screen.findByRole(
    'button', { name: `Actions du lead ${nom}` }, { timeout: 10000 }))
}
const servir = (...leads) => crmApi.getLeads.mockResolvedValue({
  data: { ...LISTE, count: leads.length, results: leads, next: null },
})

async function ouvrirListeEtCocher(...noms) {
  installerShimsJsdom({ pointerCapture: true })
  const rendu = monter({ url: VUE_LISTE_ })
  await attendreLead(noms[0])
  for (const nom of noms) await userEvent.click(coche(nom))
  return rendu
}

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

describe('LeadsPage — barre d\'actions en masse', () => {
  it('vers l\'étape « au froid » : la raison est exigée, sans « plus tard à date », et envoyée', async () => {
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 1, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha')
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Étape' }))
    await userEvent.click(within(barreMasse()).getByRole('combobox'))
    await userEvent.click(await screen.findByRole('option', { name: STAGE_LABELS[COLD_STAGE] }))

    const appliquer = within(barreMasse()).getByRole('button', { name: 'Appliquer' })
    expect(appliquer).toBeDisabled()

    await userEvent.click(within(barreMasse()).getByRole('combobox', { name: 'Raison de mise au Froid' }))
    const proposees = (await screen.findAllByRole('option')).map((o) => o.textContent)
    expect(proposees).toEqual(RAISONS_FROID.map(([, libelle]) => libelle))
    // Le contrat serveur fait foi : tous ses codes sauf ceux en attente.
    const attendus = Object.entries(documentContrat('crm', 'lead').notes.codes_raison)
      .filter(([, etat]) => etat !== 'standby').map(([code]) => code).sort()
    expect(RAISONS_FROID.map(([code]) => code).sort()).toEqual(attendus)
    expect(attendus).not.toContain('plus_tard_date')

    const [code, libelle] = RAISONS_FROID[0]
    await userEvent.click(screen.getByRole('option', { name: libelle }))
    await userEvent.click(appliquer)
    await waitFor(() => expect(crmApi.bulkLeads.mock.calls).toEqual([[{
      ids: [1], action: 'set_stage', stage: COLD_STAGE, parc_raison: code,
    }]]))
  })

  it('les canaux proposés sont ceux des Paramètres : l\'ajouté s\'envoie, l\'archivé disparaît', async () => {
    const [[archive, libelleArchive]] = Object.entries(CANAL_LABELS)
    crmApi.getCanaux.mockImplementation(() => Promise.resolve({ data: [
      { cle: 'salon_habitat', libelle: 'Salon de l\'habitat', ordre: 1, archived: false },
      { cle: archive, libelle: libelleArchive, ordre: 2, archived: true },
    ] }))
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 1, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha')
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Plus d\'actions en masse' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Canal' }))
    await userEvent.click(within(barreMasse()).getByRole('combobox'))
    await screen.findAllByRole('option')
    const proposes = screen.getAllByRole('option').map((o) => o.textContent)
    expect(proposes).toContain('Salon de l\'habitat')
    expect(proposes).not.toContain(libelleArchive)

    await userEvent.click(screen.getByRole('option', { name: 'Salon de l\'habitat' }))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Appliquer' }))
    await waitFor(() => expect(crmApi.bulkLeads.mock.calls).toEqual([[{
      ids: [1], action: 'set_canal', canal: 'salon_habitat',
    }]]))
  })

  it('la barre flotte dans son enveloppe, exporte la sélection et « Désélectionner » la ferme', async () => {
    crmApi.exportLeadsXlsx.mockRejectedValue(new Error('hors ligne'))
    await ouvrirListeEtCocher('Alpha', 'Bravo')
    expect(barreMasse().closest('.lp-bulk-float')).not.toBeNull()
    expect(barreMasse()).toHaveTextContent('2 sélectionnés')

    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Exporter Excel' }))
    await waitFor(() => expect(crmApi.exportLeadsXlsx.mock.calls).toEqual([[[1, 2]]]))

    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Désélectionner' }))
    expect(barreMasse()).toBeNull()
    expect(coche('Alpha')).not.toBeChecked()
  })

  it('Échap ferme la barre, et ses écouteurs clavier sont tous retirés', async () => {
    const actifs = new Set()
    const { addEventListener, removeEventListener } = window
    const poser = vi.spyOn(window, 'addEventListener').mockImplementation((type, fn, opts) => {
      if (type === 'keydown') actifs.add(fn)
      addEventListener.call(window, type, fn, opts)
    })
    const oter = vi.spyOn(window, 'removeEventListener').mockImplementation((type, fn, opts) => {
      if (type === 'keydown') actifs.delete(fn)
      removeEventListener.call(window, type, fn, opts)
    })
    try {
      const { unmount } = await ouvrirListeEtCocher('Alpha')
      fireEvent.keyDown(document.body, { key: 'Enter' })
      expect(barreMasse()).not.toBeNull()
      fireEvent.keyDown(document.body, { key: 'Escape' })
      expect(barreMasse()).toBeNull()

      await userEvent.click(coche('Alpha'))
      unmount()
      expect(actifs.size).toBe(0)
    } finally {
      poser.mockRestore()
      oter.mockRestore()
    }
  })

  it('Échap ne vide jamais la sélection à travers une couche ouverte', async () => {
    await ouvrirListeEtCocher('Alpha')

    // Échap déjà consommé par un autre composant.
    const consommer = (e) => e.preventDefault()
    document.body.addEventListener('keydown', consommer)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    document.body.removeEventListener('keydown', consommer)
    expect(barreMasse()).not.toBeNull()

    // Menu « Plus » réellement ouvert : Échap ferme le menu, pas la sélection.
    await userEvent.click(within(barreMasse()).getByRole('button', { name: "Plus d'actions en masse" }))
    await screen.findByRole('menu')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(barreMasse()).not.toBeNull()

    // Chaque forme de couche ouverte, une par une.
    for (const attributs of [
      { role: 'dialog', 'data-state': 'open' },
      { role: 'menu', 'data-state': 'open' },
      { 'data-radix-popper-content-wrapper': '' },
    ]) {
      const couche = document.createElement('div')
      Object.entries(attributs).forEach(([k, v]) => couche.setAttribute(k, v))
      document.body.appendChild(couche)
      fireEvent.keyDown(document.body, { key: 'Escape' })
      couche.remove()
      expect(barreMasse()).not.toBeNull()
    }

    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(barreMasse()).toBeNull()
  })

  it('pendant un glisser, la copie de la carte passe au-dessus de la barre (z 1200)', async () => {
    monter()
    await attendreCarte('Alpha')
    const carte = document.querySelector('[data-lead-id="1"]')
    fireEvent.mouseDown(carte, { button: 0, clientX: 100, clientY: 50 })
    fireEvent.mouseMove(document, { clientX: 140, clientY: 50 })
    await waitFor(() => expect(document.querySelector('[style*="z-index: 1200"]')).not.toBeNull())
    fireEvent.keyDown(document, { key: 'Escape', code: 'Escape' })
    fireEvent.mouseUp(document)
  })

  it('chaque vue du sélecteur a une infobulle qui commence par son nom accessible', async () => {
    monter()
    await attendreCarte('Alpha')
    const radios = within(screen.getByRole('radiogroup', { name: 'Changer de vue' })).getAllByRole('radio')
    expect(radios).toHaveLength(2)
    expect(radios.map((r) => r.textContent.trim())).toEqual(['Liste', 'Par étape'])
    expect(radios[0]).toHaveAttribute('title', 'Liste — la vue la plus dense')
  })
})

describe('LeadsPage — sélection élaguée par le filtre', () => {
  const TROIS = [lead(1, 'Alpha'), lead(2, 'Bravo'), lead(3, 'Charlie')]

  it('le filtre réduit la sélection agie sans la perdre : 3, puis 1, puis 3', async () => {
    servir(...TROIS)
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 1, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha', 'Bravo', 'Charlie')
    expect(barreMasse()).toHaveTextContent('3 sélectionnés')

    await userEvent.type(recherche(), 'Bravo')
    await waitFor(() => expect(barreMasse()).toHaveTextContent('1 sélectionné'))
    await userEvent.clear(recherche())
    await waitFor(() => expect(barreMasse()).toHaveTextContent('3 sélectionnés'))

    await userEvent.type(recherche(), 'Bravo')
    await waitFor(() => expect(barreMasse()).toHaveTextContent('1 sélectionné'))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    await waitFor(() => expect(crmApi.bulkLeads.mock.calls[0]).toEqual([{ ids: [2], action: 'archive' }]))
  })

  it('un lead sélectionné mais disparu à la relecture sort du compte', async () => {
    servir(...TROIS)
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 3, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha', 'Bravo', 'Charlie')

    // La relecture des trois leads qui suit l'action de masse ne trouve plus Bravo.
    crmApi.getLead.mockImplementation((id) => (id === 2
      ? Promise.reject({ response: { status: 404 } })
      : Promise.resolve({ data: TROIS[id - 1] })))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Bravo' })).toBeNull())
    await waitFor(() => expect(barreMasse()).toHaveTextContent('2 sélectionnés'))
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
    const rangee = screen.getByRole('button', { name: 'Alpha' }).closest('tr')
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
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull(),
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
    expect(screen.getByRole('button', { name: 'Alpha' })).toBeInTheDocument()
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
    await waitFor(() => expect(crmApi.getLead).toHaveBeenCalledWith(1))
  })
})

describe('LeadsPage — au téléphone', () => {
  const plus = () => userEvent.click(screen.getByRole('button', { name: 'Autres actions de la liste' }))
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

describe('LeadsPage — un geste ne relit que les leads touchés', () => {
  // Faux serveur : la fiche d'un lead lue seule ; absente = 404.
  let fiches
  const poser = (...liste) => {
    fiches = new Map(liste.map((l) => [l.id, l]))
    servir(...liste)
  }
  const changer = (id, plus) => fiches.set(id, { ...fiches.get(id), ...plus })
  const pages = () => crmApi.getLeads.mock.calls.length
  const lus = () => crmApi.getLead.mock.calls.map(([id]) => id)
  const ligne = (nom) => screen.getByRole('button', { name: nom }).closest('tr')
  const rangee = (nom) => screen.queryByRole('button', { name: nom })
  // La file des toasts est globale : les cas précédents y laissent les leurs.
  const annulerDe = (message) =>
    within(screen.getAllByText(message)[0].closest('li')).getByRole('button', { name: 'Annuler' })
  const confirmer = async (nom) => userEvent.click(
    within(await screen.findByRole('alertdialog')).getByRole('button', { name: nom }))
  beforeEach(() => {
    crmApi.getLead.mockImplementation((id) => (fiches.has(id)
      ? Promise.resolve({ data: fiches.get(id) })
      : Promise.reject({ response: { status: 404 } })))
  })
  // Les réponses posées ici survivraient à `clearAllMocks`.
  afterEach(() => {
    crmApi.getLead.mockReset()
    crmApi.bulkLeads.mockReset()
    vi.restoreAllMocks()
  })

  it('action de masse puis « Annuler » : seuls les leads touchés sont relus, aucune page', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.bulkLeads.mockImplementation(async ({ action }) => {
      changer(1, { is_archived: action === 'archive' })
      return { data: { updated: 1, unchanged: 0, skipped: [{ id: 2, nom: 'Bravo', reason: 'devis en cours' }] } }
    })
    await ouvrirListeEtCocher('Alpha', 'Bravo')
    const avant = pages()

    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    await waitFor(() => expect(rangee('Alpha')).toBeNull())
    expect(rangee('Bravo')).not.toBeNull()
    expect(lus()).toEqual([1, 2])

    await userEvent.click(annulerDe('Leads archivés.'))
    await waitFor(() => expect(rangee('Alpha')).not.toBeNull())
    expect(pages()).toBe(avant)
    expect(lus().filter((id) => id === 1)).toHaveLength(2)
  })

  it('action de masse refusée : la sélection reste, ses leads sont relus, aucune page', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.bulkLeads.mockRejectedValue({ response: { status: 400, data: { detail: 'Refus du serveur.' } } })
    await ouvrirListeEtCocher('Alpha', 'Bravo')
    const avant = pages()
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    expect(await screen.findByText('Refus du serveur.')).toBeInTheDocument()
    expect(barreMasse()).toHaveTextContent('2 sélectionnés')
    expect(pages()).toBe(avant)
    expect(lus()).toEqual([1, 2])
  })

  it.each([[403, '(code 403)'], [500, 'Erreur serveur.']])('un lead qui ne se relit pas (%i) : sa ligne reste, la liste est dite « pas à jour », puis relue à la demande', async (status, cause) => {
    poser(lead(1, 'Alpha'))
    crmApi.getLead.mockRejectedValue({ response: { status } })
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 1, unchanged: 0, skipped: [] } })
    await ouvrirListeEtCocher('Alpha')
    const avant = pages()
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    const bandeau = await screen.findByTestId('leads-pas-a-jour')
    expect(bandeau).toHaveTextContent('Liste pas à jour —')
    expect(bandeau).toHaveTextContent(cause)
    expect(rangee('Alpha')).not.toBeNull()
    expect(pages()).toBe(avant)
    await userEvent.click(within(bandeau).getByRole('button'))
    await waitFor(() => expect(pages()).toBe(avant + 1))
    await waitFor(() => expect(screen.queryByTestId('leads-pas-a-jour')).toBeNull())
  })

  it('plus de 25 leads à la fois : la liste entière est relue, aucun lead un par un', async () => {
    const noms = Array.from({ length: 26 }, (_, i) => `Essai${i + 1}`)
    poser(...noms.map((nom, i) => lead(i + 1, nom)))
    crmApi.bulkLeads.mockResolvedValue({ data: { updated: 26, unchanged: 0, skipped: [] } })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Essai1')
    await userEvent.click(screen.getByRole('checkbox', { name: /^(Tout sélectionner|Sélectionner tou)/ }))
    const avant = pages()
    await userEvent.click(within(barreMasse()).getByRole('button', { name: 'Archiver' }))
    await waitFor(() => expect(pages()).toBe(avant + 1))
    expect(lus()).toEqual([])
  })

  it('« Signé » depuis la liste : le seul lead signé est relu, à l\'annulation comme à l\'acceptation', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    vi.spyOn(ventesApi, 'getDevis').mockResolvedValue({
      data: { results: [{
        id: 77, reference: 'DEV-ESSAI-77', statut: 'envoye', total_ttc: 90000, nb_options: 1,
        date_creation: '2026-09-01', mode_installation: 'residentiel',
      }] },
    })
    const accepter = vi.spyOn(ventesApi, 'accepterDevis').mockImplementation(async () => {
      changer(1, { stage: CONVERSION_STAGE })
      return { data: {} }
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    const choisirSigne = async () => {
      await userEvent.click(within(ligne('Alpha')).getByText(STAGE_LABELS[PREMIERE]))
      await userEvent.selectOptions(within(ligne('Alpha')).getByRole('combobox'), CONVERSION_STAGE)
      await userEvent.tab()
      await screen.findByLabelText('Devis accepté')
    }

    await choisirSigne()
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(lus()).toEqual([1]))
    expect(pages()).toBe(avant)

    await choisirSigne()
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Confirmer|Marquer|Passer/ }))
    await waitFor(() => expect(accepter).toHaveBeenCalled())
    await waitFor(() => expect(lus()).toEqual([1, 1]))
    expect(pages()).toBe(avant)
  })

  it('saisie express : le lead créé est lu seul et entre dans la liste', async () => {
    poser(lead(1, 'Alpha'))
    crmApi.createLead.mockImplementation(async () => {
      fiches.set(9, lead(9, 'Charlie'))
      return { data: { id: 9, nom: 'Charlie' } }
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    await userEvent.click(screen.getByRole('button', { name: 'Autres actions de la liste' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Saisie express' }))
    const saisie = await screen.findByRole('dialog')
    await userEvent.type(within(saisie).getByRole('textbox', { name: /^Nom/ }), 'Charlie')
    await userEvent.click(within(saisie).getByRole('button', { name: 'Créer le lead' }))

    await attendreLead('Charlie')
    expect(lus()).toEqual([9])
    expect(pages()).toBe(avant)
  })

  it('fusion depuis « Doublons » : la liste entière est relue une fois, l\'absorbé en sort', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.getDoublons.mockResolvedValue({
      data: [{
        members: [lead(1, 'Alpha'), lead(2, 'Bravo')], reasons: ['telephone'], suggested_survivor_id: 1,
      }],
    })
    crmApi.mergeLeads.mockImplementation(async (survivant) => {
      servir(fiches.get(survivant))
      return { data: fiches.get(survivant) }
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    await userEvent.click(screen.getByRole('button', { name: 'Autres actions de la liste' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /doublons/i }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner le groupe/ }))
    await confirmer('Fusionner')

    await waitFor(() => expect(crmApi.mergeLeads).toHaveBeenCalled())
    expect(crmApi.mergeLeads.mock.calls).toEqual([[1, [2]]])
    await userEvent.click(document.querySelector('.modal-close'))
    await waitFor(() => expect(rangee('Bravo')).toBeNull())
    expect(rangee('Alpha')).not.toBeNull()
    expect(lus()).toEqual([])
    expect(pages()).toBe(avant + 1)
  })

  it('fusion sans réponse mais faite par le serveur : la liste est relue quand même', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.getDoublons.mockResolvedValue({
      data: [{
        members: [lead(1, 'Alpha'), lead(2, 'Bravo')], reasons: ['telephone'], suggested_survivor_id: 1,
      }],
    })
    crmApi.mergeLeads.mockImplementation(async (survivant) => {
      servir(fiches.get(survivant))
      throw new Error('timeout')
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    await userEvent.click(screen.getByRole('button', { name: 'Autres actions de la liste' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: /doublons/i }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner le groupe/ }))
    await confirmer('Fusionner')
    await waitFor(() => expect(rangee('Bravo')).toBeNull())
    expect(rangee('Alpha')).not.toBeNull()
    expect(pages()).toBe(avant + 1)
  })

  it('fusion depuis la fiche, qui se relit : la liste entière est relue une fois, l\'absorbé en sort', async () => {
    poser(lead(1, 'Alpha'), lead(2, 'Bravo'))
    crmApi.getLeadDuplicates.mockResolvedValue({ data: [{ id: 2, nom: 'Bravo' }] })
    crmApi.mergeLeads.mockImplementation(async () => {
      servir(fiches.get(1))
      return { data: {} }
    })
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    const avant = pages()
    await userEvent.click(screen.getByRole('button', { name: 'Alpha' }))
    const fiche = await screen.findByRole('dialog', {}, { timeout: 10000 })
    await userEvent.click(await within(fiche).findByRole('button', { name: 'Examiner' }))
    await userEvent.click(await screen.findByRole('button', { name: /Fusionner ici/ }))
    await confirmer('Fusionner')

    await waitFor(() => expect(crmApi.mergeLeads).toHaveBeenCalledWith(1, [2]))
    // Ouverture de la fiche, puis sa relecture et celle de la ligne (la fiche
    // précharge aussi la voisine : lecture hors de ce geste).
    await waitFor(() => expect(lus().filter((id) => id === 1).length).toBeGreaterThanOrEqual(3))
    await userEvent.click(within(fiche).getByRole('button', { name: 'Fermer' }))
    await waitFor(() => expect(rangee('Bravo')).toBeNull())
    expect(rangee('Alpha')).not.toBeNull()
    expect(pages()).toBe(avant + 1)
  })
})

/* ── Habillage du board : colonnes et plein écran ────────────────────────── */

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
    const actifs = new Set()
    const { addEventListener, removeEventListener } = window
    const poser = vi.spyOn(window, 'addEventListener').mockImplementation((type, fn, opts) => {
      if (type === 'keydown') actifs.add(fn)
      addEventListener.call(window, type, fn, opts)
    })
    const oter = vi.spyOn(window, 'removeEventListener').mockImplementation((type, fn, opts) => {
      if (type === 'keydown') actifs.delete(fn)
      removeEventListener.call(window, type, fn, opts)
    })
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
      poser.mockRestore()
      oter.mockRestore()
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
    await userEvent.click(screen.getByRole('button', { name: 'Autres actions de la liste' }))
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

/* ── WhatsApp en masse : des liens à ouvrir à la main, jamais un envoi ───── */

describe('LeadsPage — WhatsApp en masse', () => {
  const MODELES = [{ id: 3, nom: 'Relance douce' }, { id: 4, nom: 'Premier contact' }]
  const file = () => screen.getByTestId('lp-wa-queue')

  async function preparer(reponse) {
    crmApi.getMessageTemplates.mockImplementation(async () => ({ data: MODELES }))
    crmApi.bulkLeads.mockImplementation(async () => ({ data: reponse }))
    await ouvrirListeEtCocher('Alpha', 'Bravo')
    await userEvent.click(within(barreMasse()).getByRole('button', { name: "Plus d'actions en masse" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'WhatsApp en masse' }))
    const preparation = within(barreMasse()).getByRole('button', { name: 'Préparer les liens' })
    expect(preparation).toBeDisabled()
    await userEvent.click(within(barreMasse()).getByRole('combobox'))
    expect((await screen.findAllByRole('option')).map((o) => o.textContent))
      .toEqual(MODELES.map((m) => m.nom))
    await userEvent.click(screen.getByRole('option', { name: 'Premier contact' }))
    const lectures = crmApi.getLeads.mock.calls.length
    await userEvent.click(preparation)
    await screen.findByTestId('lp-wa-queue')
    expect(crmApi.bulkLeads.mock.calls).toEqual(
      [[{ ids: [1, 2], action: 'prepare_whatsapp', template_id: '4' }]])
    return lectures
  }

  it('la file se rend en liens cliquables, avec le motif des leads écartés ; rien ne s\'ouvre seul', async () => {
    const ouvrir = vi.spyOn(window, 'open').mockImplementation(() => null)
    const lectures = await preparer({
      queue: [{ lead_id: 1, nom: 'Alpha', phone: '+212600000001', wa_url: 'https://wa.me/212600000001?text=a' }],
      skipped: [
        { id: 2, nom: 'Bravo', reason: 'sans numéro' },
        { id: 3, nom: 'Charlie', reason: 'palier2_ferme' },
        { id: 4, nom: 'Delta', reason: 'hors seau' },
      ],
    })

    const lien = within(file()).getByRole('link', { name: 'Alpha (+212600000001)' })
    expect(lien).toHaveAttribute('href', 'https://wa.me/212600000001?text=a')
    expect(lien).toHaveAttribute('target', '_blank')
    expect([...screen.getByTestId('lp-wa-skipped').children].map((li) => li.textContent)).toEqual([
      'Bravo : sans numéro',
      'Charlie : cette réactivation n’est pas encore ouverte',
      'Delta : hors du groupe de réactivation choisi',
    ])
    expect(ouvrir).not.toHaveBeenCalled()
    // Rien n'a changé côté serveur : ni bilan de masse, ni relecture.
    expect(screen.queryByText(/mis à jour/)).toBeNull()
    expect(crmApi.getLeads.mock.calls.length).toBe(lectures)

    await userEvent.click(within(file()).getByRole('button', { name: 'Fermer la file WhatsApp' }))
    expect(screen.queryByTestId('lp-wa-queue')).toBeNull()
    ouvrir.mockRestore()
  })

  it('file vide avec des motifs : « Aucun message préparé », pas « sans numéro »', async () => {
    await preparer({ queue: [], skipped: [{ id: 2, nom: 'Bravo', reason: 'palier2_ferme' }] })
    expect(file()).toHaveTextContent('Aucun message préparé :')
    expect(file()).toHaveTextContent('Bravo : cette réactivation n’est pas encore ouverte')
    expect(file()).not.toHaveTextContent('numéro WhatsApp')
  })

  it('file vide sans motif : aucun lead sélectionné n\'a de numéro', async () => {
    await preparer({ queue: [], skipped: [] })
    expect(file()).toHaveTextContent('Aucun lead sélectionné n\'a de numéro WhatsApp/téléphone.')
    expect(screen.queryByTestId('lp-wa-skipped')).toBeNull()
  })
})

/* ── Sélection : dire combien de leads cochés ne sont pas à l'écran ──────── */

describe('LeadsPage — sélectionnés non affichés', () => {
  const compte = () => barreMasse().querySelector('.bulk-bar-count').textContent

  it('rien de plus quand tout est visible ; un groupe replié est compté', async () => {
    localStorage.setItem('taqinor.leads.listGroup', 'stage')
    servir(lead(1, 'Alpha'), lead(2, 'Bravo', { stage: PIPELINE_STAGES[1] }),
      lead(3, 'Charlie', { stage: PIPELINE_STAGES[1] }))
    monter({ url: VUE_LISTE_ })
    await attendreLead('Alpha')
    await userEvent.click(screen.getByRole('checkbox', { name: 'Tout sélectionner' }))
    expect(compte()).toBe('3 sélectionnés')

    const groupe = document.querySelectorAll('tr.lv-group button')[1]
    await userEvent.click(groupe)
    await waitFor(() => expect(compte()).toBe('3 sélectionnés, dont 2 non affichés'))
    await userEvent.click(groupe)
    await waitFor(() => expect(compte()).toBe('3 sélectionnés'))
  })

  it('312 sélectionnés venus de plusieurs paliers, 50 à l\'écran : 262 non affichés', () => {
    const ids = new Set(Array.from({ length: 312 }, (_, i) => i + 1))
    render(
      <>
        <ul>{[...ids].slice(0, 50).map((id) => <li key={id} data-lead-id={id} />)}</ul>
        <BulkActionBar count={ids.size} ids={ids} onAction={vi.fn()} onClear={vi.fn()} />
      </>,
    )
    expect(compte()).toBe('312 sélectionnés, dont 262 non affichés')
  })
})

/* ── Annulations : restauration, dépôt au kanban, échec sans réponse ─────── */

describe('LeadsPage — « Annuler » après un geste', () => {
  // Le faux serveur garde le lead 1 : une écriture le modifie, et toute lecture
  // (la relecture qui suit chaque écriture) rend ce qu'elle a posé.
  let fiche
  const tenir = (depart) => { fiche = depart; return depart }
  const poser = (plus) => { fiche = { ...fiche, ...plus }; return { data: { ...fiche } } }
  beforeEach(() => {
    tenir(LEADS[0])
    crmApi.getLead.mockImplementation(async () => ({ data: { ...fiche } }))
  })
  // Les annonces survivent au démontage : sans les fermer, un cas lit celle du précédent.
  afterEach(() => { crmApi.getLead.mockReset(); toast.dismiss() })
  const annulerDe = async (message) => userEvent.click(
    within((await screen.findByText(message)).closest('li')).getByRole('button', { name: 'Annuler' }))

  it('restaurer depuis une ligne : « Lead restauré. », « Annuler » archive de nouveau', async () => {
    servir(tenir(lead(1, 'Alpha', { is_archived: true })))
    crmApi.restaurerLead.mockImplementation(async () => poser({ is_archived: false }))
    crmApi.archiverLead.mockImplementation(async () => poser({ is_archived: true }))
    monter({ url: VUE_LISTE_ + '&archived=tous' })
    await attendreLead('Alpha')
    const rangee = () => screen.getByRole('button', { name: 'Alpha' }).closest('tr')

    await userEvent.click(within(rangee()).getByRole('button', { name: 'Restaurer' }))
    await waitFor(() => expect(crmApi.restaurerLead.mock.calls).toEqual([[1]]))
    expect(crmApi.archiverLead).not.toHaveBeenCalled()

    await annulerDe('Lead restauré.')
    await waitFor(() => expect(crmApi.archiverLead.mock.calls).toEqual([[1]]))
    expect(await within(rangee()).findByRole('button', { name: 'Restaurer' })).toBeInTheDocument()
  })

  it('restaurer en masse : « Leads restaurés. », « Annuler » ré-archive le même lot', async () => {
    servir(lead(1, 'Alpha', { is_archived: true }), lead(2, 'Bravo', { is_archived: true }))
    crmApi.bulkLeads.mockImplementation(async () => ({ data: { updated: 2, unchanged: 0, skipped: [] } }))
    installerShimsJsdom({ pointerCapture: true })
    monter({ url: VUE_LISTE_ + '&archived=tous' })
    await attendreLead('Alpha')
    await userEvent.click(coche('Alpha'))
    await userEvent.click(coche('Bravo'))
    await userEvent.click(within(barreMasse()).getByRole('button', { name: "Plus d'actions en masse" }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Restaurer' }))

    await annulerDe('Leads restaurés.')
    await waitFor(() => expect(crmApi.bulkLeads.mock.calls).toEqual([
      [{ ids: [1, 2], action: 'unarchive' }], [{ ids: [1, 2], action: 'archive' }],
    ]))
  })

  const [ETAPE_1, ETAPE_2, ETAPE_3] = PIPELINE_STAGES
  const ecrits = () => crmApi.updateLead.mock.calls
  const carteDans = (etape) => colonne(etape).querySelector('[data-lead-id="1"]')
  const ecrire = () => crmApi.updateLead.mockImplementation(async (id, corps) => poser({ stage: corps.stage }))

  // Le lead 1 part de `depuis` et se dépose sur `vers`.
  async function deposer(depuis, vers) {
    const dossier = tenir(lead(1, 'Alpha', { stage: depuis }))
    servir(dossier)
    monter()
    await attendreCarte('Alpha')
    await act(async () => {
      dnd.onDragEnd({ active: { data: { current: { lead: dossier } } }, over: { id: vers } })
    })
  }

  it('dépôt en avant : PATCH nu, puis « Annuler » rend l\'étape antérieure avec `undo`', async () => {
    ecrire()
    await deposer(ETAPE_1, ETAPE_2)
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2 }]]))
    expect(carteDans(ETAPE_2)).not.toBeNull()

    await annulerDe('Étape modifiée.')
    await waitFor(() => expect(ecrits()[1]).toEqual([1, { stage: ETAPE_1, undo: true }]))
    expect(carteDans(ETAPE_1)).not.toBeNull()
  })

  it('dépôt en arrière : question d\'abord ; refusée, rien ne part ; acceptée, `confirme_recul`', async () => {
    ecrire()
    await deposer(ETAPE_3, ETAPE_2)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Annuler' }))
    expect(ecrits()).toEqual([])
    expect(carteDans(ETAPE_3)).not.toBeNull()

    await act(async () => {
      dnd.onDragEnd({
        active: { data: { current: { lead: lead(1, 'Alpha', { stage: ETAPE_3 }) } } }, over: { id: ETAPE_2 },
      })
    })
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ramener' }))
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2, confirme_recul: true }]]))
  })

  async function deplacerParMenu(depuis, vers) {
    servir(tenir(lead(1, 'Alpha', { stage: depuis })))
    monter()
    await menuCarte('Alpha')
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Déplacer vers…' }))
    await userEvent.click(await screen.findByRole(
      'menuitem', { name: new RegExp(`^${STAGE_LABELS[vers]}`) }))
  }

  it('menu de la carte, en avant : la carte part, « Annuler » la ramène', async () => {
    ecrire()
    await deplacerParMenu(ETAPE_1, ETAPE_2)
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2 }]]))
    expect(carteDans(ETAPE_2)).not.toBeNull()

    await annulerDe('Étape modifiée.')
    await waitFor(() => expect(ecrits()[1]).toEqual([1, { stage: ETAPE_1, undo: true }]))
    expect(carteDans(ETAPE_1)).not.toBeNull()
  })

  it('menu de la carte, en arrière confirmé : « Annuler » la ramène aussi', async () => {
    ecrire()
    await deplacerParMenu(ETAPE_3, ETAPE_2)
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ramener' }))
    await waitFor(() => expect(ecrits()).toEqual([[1, { stage: ETAPE_2, confirme_recul: true }]]))

    await annulerDe('Étape modifiée.')
    await waitFor(() => expect(ecrits()[1]).toEqual([1, { stage: ETAPE_3, undo: true }]))
    expect(carteDans(ETAPE_3)).not.toBeNull()
  })

  it('menu de la carte, « Signé… » : la fenêtre du devis s\'ouvre, rien n\'est écrit', async () => {
    await deplacerParMenu(ETAPE_1, PIPELINE_STAGES[PIPELINE_STAGES.indexOf(COLD_STAGE) - 1])
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(ecrits()).toEqual([])
  })

  // « Annuler » : le lead est relu APRÈS l'écriture inverse, et la ligne finit sur
  // ce que cette lecture rend. Le serveur renomme le lead entre les deux : ce nom
  // n'est dans aucune réponse d'écriture.
  const RELU = 'Alpha relu'
  async function annulerPuisRelire(message, inverse) {
    const bouton = within((await screen.findByText(message)).closest('li')).getByRole('button', { name: 'Annuler' })
    const reel = inverse.getMockImplementation()
    inverse.mockImplementation(async (...args) => {
      const reponse = await reel(...args)
      poser({ nom: RELU })
      return reponse
    })
    crmApi.getLead.mockClear()
    const avant = inverse.mock.calls.length
    await userEvent.click(bouton)
    expect(await screen.findByText(RELU)).toBeInTheDocument()
    expect(inverse.mock.calls).toHaveLength(avant + 1)
    expect(crmApi.getLead.mock.calls[0][0]).toBe(1)
    expect(crmApi.getLead.mock.invocationCallOrder[0])
      .toBeGreaterThan(inverse.mock.invocationCallOrder[avant])
  }

  it.each([
    ['un dépôt', () => deposer(ETAPE_1, ETAPE_2)],
    ['un déplacement par le menu', () => deplacerParMenu(ETAPE_1, ETAPE_2)],
  ])('« Annuler » après %s : le lead est relu et la carte suit le serveur', async (_, geste) => {
    ecrire()
    await geste()
    await annulerPuisRelire('Étape modifiée.', crmApi.updateLead)
    expect(carteDans(ETAPE_1)).toHaveTextContent(RELU)
  })

  it.each([
    ['restauré', true, 'Restaurer', 'Lead restauré.', 'archiverLead'],
    ['archivé', false, 'Archiver', 'Lead archivé.', 'restaurerLead'],
  ])('« Annuler » après un lead %s depuis sa ligne : relu, la ligne suit le serveur', async (
    _, archive, geste, message, inverse,
  ) => {
    servir(tenir(lead(1, 'Alpha', { is_archived: archive })))
    crmApi.restaurerLead.mockImplementation(async () => poser({ is_archived: false }))
    crmApi.archiverLead.mockImplementation(async () => poser({ is_archived: true }))
    monter({ url: VUE_LISTE_ + '&archived=tous' })
    await attendreLead('Alpha')
    await userEvent.click(within(screen.getByRole('button', { name: 'Alpha' }).closest('tr'))
      .getByRole('button', { name: geste }))
    if (!archive) {
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: geste }))
    }
    await annulerPuisRelire(message, crmApi[inverse])
    const rangee = screen.getByRole('button', { name: RELU }).closest('tr')
    expect(await within(rangee).findByRole('button', { name: geste })).toBeInTheDocument()
  })

  // Le Froid et la sortie de « Signé » n'offrent pas « Annuler » ; l'écriture est relue de même.
  it.each([
    ['le passage au Froid', ETAPE_1, COLD_STAGE, 'Lead rangé au Froid.', async () => {
      const motif = within(await screen.findByRole('dialog'))
      await userEvent.selectOptions(motif.getByRole('combobox'), RAISONS_FROID[0][0])
      await userEvent.click(motif.getByRole('button', { name: 'Mettre au Froid' }))
    }],
    ['la sortie de « Signé »', CONVERSION_STAGE, ETAPE_2, 'Étape modifiée.', async () => {
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ramener' }))
    }],
  ])('%s : aucun « Annuler », le lead est relu et la carte suit le serveur', async (
    _, depuis, vers, message, confirmer,
  ) => {
    // L5F-164 — « À traiter » cache Froid et Signé : la liste entière ici.
    sessionStorage.setItem('taqinor.leads.filters', JSON.stringify(EMPTY_FILTERS))
    crmApi.updateLead.mockImplementation(async (id, corps) => {
      const reponse = poser({ stage: corps.stage })
      poser({ nom: RELU })
      return reponse
    })
    await deplacerParMenu(depuis, vers)
    await confirmer()
    const annonce = (await screen.findByText(message)).closest('li')
    expect(within(annonce).queryByRole('button', { name: 'Annuler' })).toBeNull()
    expect(await screen.findByText(RELU)).toBeInTheDocument()
    expect(carteDans(vers)).toHaveTextContent(RELU)
  })

  // Échec sans corps de réponse : la carte prend l'étape que le serveur SERT.
  const coupure = () => crmApi.updateLead.mockRejectedValue(new Error('délai dépassé'))
  const ECHEC = /n'a pas pu être enregistré/

  it('sans réponse, la relecture dit que c\'est passé : la carte reste, aucun message d\'échec', async () => {
    coupure()
    crmApi.getLead.mockResolvedValue({ data: { ...LEADS[0], stage: ETAPE_2 } })
    await deposer(ETAPE_1, ETAPE_2)
    // La question « est-ce passé ? », puis la relecture qui suit toute écriture.
    await waitFor(() => expect(crmApi.getLead.mock.calls.length).toBeGreaterThanOrEqual(2))
    expect(new Set(crmApi.getLead.mock.calls.map(([id]) => id))).toEqual(new Set([1]))
    expect(carteDans(ETAPE_2)).not.toBeNull()
    expect(screen.queryByText(ECHEC)).toBeNull()
  })

  it.each([
    ['la relecture sert une autre étape', ETAPE_3, () => Promise.resolve({ data: { ...LEADS[0], stage: ETAPE_3 } })],
    ['la relecture échoue aussi', ETAPE_1, () => Promise.reject(new Error('hors ligne'))],
  ])('sans réponse et %s : la carte suit, et l\'échec est dit', async (_, attendue, relire) => {
    coupure()
    crmApi.getLead.mockImplementation(relire)
    await deposer(ETAPE_1, ETAPE_2)
    expect(await screen.findByText(ECHEC)).toBeInTheDocument()
    expect(carteDans(attendue)).not.toBeNull()
  })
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

    await userEvent.click(within(fiche).getByRole('button', { name: 'Fermer' }))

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
    await userEvent.click(screen.getByRole('button', { name: 'Autres actions de la liste' }))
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
      ouvrir: () => userEvent.click(screen.getByRole('button', { name: 'Autres actions de la liste' })),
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
    fireEvent.click(screen.getByRole('button', { name: /Filtres/, hidden: true }))
    await pause(1500)
    expect(router.state.location.search).toBe('?view=liste&score=chaud')
    await userEvent.click(screen.getByRole('button', { name: 'Bravo' }))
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
    await userEvent.click(screen.getAllByRole('button').find((b) => /^Contact✓/.test(b.textContent)))
    const doublon = await waitFor(() => {
      const lien = document.querySelector('.lw-dup-link')
      expect(lien).not.toBeNull()
      return lien
    })
    await userEvent.click(doublon)
    await waitFor(() => expect(etapeOuverte(router)).toBe(true))
    await pause(200)

    await userEvent.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Fermer' })[0])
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
    expect(screen.queryByRole('button', { name: 'Alpha' })).toBeNull()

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
