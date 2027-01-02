import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

/* ALEA20 — « Charge de l'équipe » est calculée sur TOUTES les activités
   ouvertes de la société, pas sur la première page. Serveur factice qui
   applique la VRAIE pagination DRF de `core/pagination.py` (50 par défaut,
   200 au plus via `page_size`) : on contrôle le TOTAL AFFICHÉ, jamais un
   espion d'appel. */

const ACTIVITES = Array.from({ length: 70 }, (_, i) => ({
  id: i + 1,
  done: false,
  due_date: '2020-01-01',
  assigned_to_nom: i % 2 === 0 ? 'Meryem' : 'Sami',
}))

function paginer(params = {}) {
  const taille = Math.min(Number(params.page_size) || 50, 200)
  const page = Number(params.page) || 1
  const debut = (page - 1) * taille
  const results = ACTIVITES.slice(debut, debut + taille)
  return {
    count: ACTIVITES.length,
    next: debut + taille < ACTIVITES.length ? `?page=${page + 1}` : null,
    previous: page > 1 ? `?page=${page - 1}` : null,
    results,
  }
}

const creations = vi.hoisted(() => ({ fn: () => Promise.resolve({ data: {} }) }))
const file = vi.hoisted(() => ({ items: [] }))
const mine = vi.hoisted(() => ({ value: { en_retard: [], aujourdhui: [], a_venir: [] } }))

vi.mock('../../api/recordsApi', () => ({
  default: {
    getMyActivities: () => Promise.resolve({ data: mine.value }),
    getMaFile: () => Promise.resolve({ data: { items: file.items ?? [], total: file.items?.length ?? 0, resume: {} } }),
    getActivities: (model, id, extra) => Promise.resolve({ data: paginer(extra) }),
    createActivity: (corps) => creations.fn(corps),
    getDoneActivities: () => Promise.resolve({ data: { faites: [] } }),
  },
}))

import MesActivitesPage from './MesActivitesPage'

afterEach(() => {
  cleanup()
  mine.value = { en_retard: [], aujourdhui: [], a_venir: [] }
})

const Lieu = () => <span data-testid="lieu">{useLocation().pathname}</span>

const rendre = (permissions = [], compte = { role: 'admin', role_nom: 'Directeur' }) => {
  const store = configureStore({
    reducer: { auth: (s = { ...compte, permissions, user: { id: 1 } }) => s },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter><MesActivitesPage /></MemoryRouter>
    </Provider>,
  )
}

describe('AMSG102 — brouillon WhatsApp de la note', () => {
  const WA = 'https://wa.me/212612345678?text=Bonjour%20Sami'
  it('montre « Ouvrir WhatsApp » vers le lien de la note, sans target_phone', async () => {
    mine.value = {
      en_retard: [],
      a_venir: [],
      aujourdhui: [
        { id: 1, summary: 'Envoyer ce WhatsApp', target_model: 'installations.livraison', target_phone: null, note: `Bonjour Sami\n\n${WA}` },
        { id: 2, summary: 'Sans lien', target_model: 'installations.livraison', target_phone: null, note: 'Rien à envoyer' },
      ],
    }
    rendre()
    const lien = await screen.findByTitle('Ouvrir WhatsApp')
    expect(lien).toHaveAttribute('href', WA)
    expect(screen.getAllByTitle('Ouvrir WhatsApp')).toHaveLength(1)
  })
})

describe('états extrêmes — une fiche que le compte ne peut pas ouvrir', () => {
  it('un technicien sans accès aux leads lit le nom, sans bouton vers « Accès refusé » ; sa fiche de chantier reste un bouton', async () => {
    mine.value = {
      en_retard: [],
      a_venir: [],
      aujourdhui: [
        { id: 1, summary: 'Mesurer le toit', target_model: 'crm.lead', object_id: 9, target_label: 'Bouazza Hamid', target_phone: null, note: '' },
        { id: 2, summary: 'Poser', target_model: 'installations.intervention', object_id: 4, target_label: 'Pose Tazi', target_phone: null, note: '' },
      ],
    }
    rendre(['installation_voir', 'intervention_gerer', 'taches_voir'], { role: 'normal', role_nom: 'Technicien' })
    expect(await screen.findByText('Bouazza Hamid')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Bouazza Hamid/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Pose Tazi/ })).toBeInTheDocument()
  })
})

describe('AMSG103 — lien des tâches de chantier', () => {
  it('mène une tâche de livraison à /chantiers et une d’intervention à /interventions', async () => {
    mine.value = {
      en_retard: [],
      a_venir: [],
      aujourdhui: [
        { id: 1, summary: 'Livr', target_model: 'installations.livraison', target_label: 'Livraison L1' },
        { id: 2, summary: 'Interv', target_model: 'installations.intervention', target_label: 'Intervention I1' },
      ],
    }
    const store = configureStore({
      reducer: { auth: (s = { role: 'admin', role_nom: 'Directeur', permissions: [], user: { id: 1 } }) => s },
    })
    render(
      <Provider store={store}>
        <MemoryRouter>
          <MesActivitesPage />
          <Lieu />
        </MemoryRouter>
      </Provider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: /Livraison L1/ }))
    expect(screen.getByTestId('lieu')).toHaveTextContent('/chantiers')
    fireEvent.click(screen.getByRole('button', { name: /Intervention I1/ }))
    expect(screen.getByTestId('lieu')).toHaveTextContent('/interventions')
  })
})

describe('AMSG104 — type absent', () => {
  it('affiche « — » sans « null », et garde l’icône et le nom d’une tâche typée', async () => {
    mine.value = {
      en_retard: [],
      a_venir: [],
      aujourdhui: [
        { id: 1, summary: 'Sans type', activity_type_icone: null, activity_type_nom: null },
        { id: 2, summary: 'Typée', activity_type_icone: '📞', activity_type_nom: 'Appel' },
      ],
    }
    rendre()
    await screen.findByText('Sans type')
    expect(document.body.textContent).not.toMatch(/null|undefined/)
    expect(screen.getByText('📞 Appel')).toBeTruthy()
    expect(screen.getByText('Sans type').closest('tr')).toHaveTextContent('—')
  })
})

describe('ALEA20 — Charge de l’équipe sur toutes les activités ouvertes', () => {
  it('somme 70 (et non 50) sur 2 responsables', async () => {
    const store = configureStore({
      reducer: { auth: (s = { role: 'admin', role_nom: 'Directeur', permissions: [], user: { id: 1 } }) => s },
    })
    render(
      <Provider store={store}>
        <MemoryRouter><MesActivitesPage /></MemoryRouter>
      </Provider>,
    )
    const titre = await screen.findByText(/Charge de l'équipe/)
    // Le badge d'en-tête (frère du titre) porte le TOTAL de toutes les pages.
    await waitFor(() => expect(titre.parentElement).toHaveTextContent('70'))
    // Deux responsables, 35 chacun.
    expect(screen.getByText('Meryem').parentElement).toHaveTextContent('35')
    expect(screen.getByText('Sami').parentElement).toHaveTextContent('35')
  })
})

describe('TCH159 — « + À faire » : une seule saisie', () => {
  const saisirTexte = async () => {
    await userEvent.type(await screen.findByLabelText('Nouvelle tâche à faire'), 'Appeler Settat')
    await userEvent.click(screen.getByRole('button', { name: 'Ajouter' }))
  }

  it('avec taches_voir : « Ajouter » ouvre la saisie de Tâches avec la phrase tapée, sans créer d\'activité', async () => {
    const creer = vi.fn(() => Promise.resolve({ data: {} }))
    creations.fn = creer
    const recus = []
    // l'hôte de Tâches répond « reçu » en annulant l'événement (TachesPresence) : ici, un écouteur qui fait de même
    const ecouteur = (e) => { recus.push(e.detail); e.preventDefault() }
    window.addEventListener('taqinor:taches:saisir', ecouteur)
    rendre(['taches_voir'])
    await saisirTexte()
    window.removeEventListener('taqinor:taches:saisir', ecouteur)
    expect(recus).toEqual([{ texte: 'Appeler Settat' }])
    expect(screen.getByRole('link', { name: 'Tâches' })).toHaveAttribute('href', '/taches/aujourdhui') // où la retrouver (F12)
    expect(creer).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Nouvelle tâche à faire')).toHaveValue('')
  })

  it('Acceptation F4 — avec taches_voir mais personne pour répondre « reçu » (l\'hôte de Tâches n\'est pas encore chargé) : la phrase RESTE dans le champ, rien n\'est créé', async () => {
    const creer = vi.fn(() => Promise.resolve({ data: {} }))
    creations.fn = creer
    rendre(['taches_voir'])
    await saisirTexte()
    expect(creer).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Nouvelle tâche à faire')).toHaveValue('Appeler Settat')
  })

  it('sans taches_voir : ancien comportement (activité créée par le serveur), aucun événement', async () => {
    const creer = vi.fn(() => Promise.resolve({ data: {} }))
    creations.fn = creer
    const recus = []
    const ecouteur = (e) => recus.push(e.detail)
    window.addEventListener('taqinor:taches:saisir', ecouteur)
    rendre([])
    await saisirTexte()
    window.removeEventListener('taqinor:taches:saisir', ecouteur)
    await waitFor(() => expect(creer).toHaveBeenCalledWith({ summary: 'Appeler Settat' }))
    expect(recus).toEqual([])
  })

  it('F4 revue #15 — avec taches_voir MAIS le module Tâches éteint pour la société : « Ajouter » crée l\'activité comme avant la fusion 4', async () => {
    const creer = vi.fn(() => Promise.resolve({ data: {} }))
    creations.fn = creer
    const recus = []
    const ecouteur = (e) => recus.push(e.detail)
    window.addEventListener('taqinor:taches:saisir', ecouteur)
    const store = configureStore({
      reducer: { auth: (s = { role: 'admin', role_nom: 'Directeur', permissions: ['taches_voir'], modulesDesactives: ['taches'], user: { id: 1 } }) => s },
    })
    render(<Provider store={store}><MemoryRouter><MesActivitesPage /></MemoryRouter></Provider>)
    await saisirTexte()
    window.removeEventListener('taqinor:taches:saisir', ecouteur)
    await waitFor(() => expect(creer).toHaveBeenCalledWith({ summary: 'Appeler Settat' }))
    expect(recus).toEqual([])
  })
})

describe('Ma file — identité CRM', () => {
  it('un seul titre de module à accent azur avec son résumé, et la sous-section en ligne de contrôle', async () => {
    mine.value = { aujourdhui: [], a_venir: [], en_retard: [
      { id: 1, summary: 'Une', due_date: '2020-01-01' }, { id: 2, summary: 'Deux', due_date: '2020-01-01' }] }
    const { container } = rendre()
    expect(await screen.findByText('2 activités en retard')).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 2, name: 'Ma file' })).toHaveLength(1)
    expect(container.querySelectorAll('h1, h2')).toHaveLength(1)
    expect(container.querySelector('[style*="--module-accent-azur"]')).not.toBeNull()
    const pastille = container.querySelector('.lp-controlbar.crm-controlbar .crm-accent-dot')
    expect(pastille).toHaveAttribute('aria-hidden', 'true')
  })

  it('une approbation dit qui demande et combien, et les retards disent de quoi ils parlent', async () => {
    mine.value = { aujourdhui: [], a_venir: [], en_retard: [{ id: 1, summary: 'Une', due_date: '2020-01-01' }] }
    file.items = [{ kind: 'approbation', title: 'Pince ampèremétrique', urgency: 'overdue',
      source: 'demande_libre', source_id: 4, demandeur: 'omar', montant: '1250.00' },
    { kind: 'approbation', title: 'Câble', urgency: 'today', source: 'demande_libre', source_id: 5,
      demandeur: 'lina', montant: null, detail: 'Montant (MAD) : 1.250' },
    { kind: 'chantier_assigne', title: 'Chantier Tazi', urgency: 'overdue' },
    { kind: 'relance', title: 'Relancer Alaoui', urgency: 'overdue', link: '/a' },
    { kind: 'relance', title: 'Relancer Bennis', urgency: 'overdue', link: '/b' },
    { kind: 'ticket_transfere', title: 'Ticket T1', urgency: 'overdue' },
    { kind: 'rappel', title: 'Rappeler Idrissi', urgency: 'high' }]
    rendre()
    expect(await screen.findByText(
      '1 activité en retard · 2 approbations dont 1 en retard · 2 leads dont la date de relance est passée'
      + ' · 1 chantier à la pose en retard · 1 ticket SAV ouvert avant aujourd’hui')).toBeInTheDocument()
    expect(screen.getByText('Demandé par omar')).toBeInTheDocument()
    expect(screen.getByText('Demandé par lina · Montant (MAD) : 1.250')).toBeInTheDocument()
    expect(screen.getByText('1250.00 DH')).toBeInTheDocument()
    file.items = []
  })
})
