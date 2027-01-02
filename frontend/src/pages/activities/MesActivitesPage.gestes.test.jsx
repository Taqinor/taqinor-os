import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'

const vide = () => ({ en_retard: [], aujourdhui: [], a_venir: [] })
const serveur = vi.hoisted(() => ({ mine: null, file: null, faites: null, api: {} }))

vi.mock('../../api/recordsApi', () => ({
  default: {
    getMyActivities: () => Promise.resolve({ data: serveur.mine }),
    getMaFile: () => serveur.file(),
    getActivities: () => Promise.resolve({ data: { count: 0, next: null, results: [] } }),
    updateActivity: (...a) => serveur.api.updateActivity(...a),
    markActivityDone: (...a) => serveur.api.markActivityDone(...a),
    reopenActivity: (...a) => serveur.api.reopenActivity(...a),
    deleteActivity: (...a) => serveur.api.deleteActivity(...a),
    getDoneActivities: () => serveur.faites(),
    getActivity: (...a) => serveur.api.getActivity(...a),
  },
}))

import MesActivitesPage from './MesActivitesPage'
import { Toaster, toast } from 'sonner'

const fileAvec = (items) => () => Promise.resolve({ data: { items, total: items.length, resume: {} } })

beforeEach(() => {
  serveur.mine = vide()
  serveur.file = fileAvec([])
  serveur.faites = () => Promise.resolve({ data: { faites: [] } })
})
afterEach(() => { toast.dismiss(); cleanup() })

const rendre = (adresse = '/') => {
  const store = configureStore({
    reducer: { auth: (s = { role: 'responsable', role_nom: 'Technicien', permissions: [], user: { id: 1 } }) => s },
  })
  return render(<Provider store={store}><MemoryRouter initialEntries={[adresse]}><MesActivitesPage /><Toaster /></MemoryRouter></Provider>)
}

const TOUT_A_JOUR = /Tout est à jour/

describe('TT-48 — « Tout est à jour » jamais avec des éléments en retard à l’écran', () => {
  it('7 retards dans la file, aucune activité : aucune phrase « Tout est à jour »', async () => {
    serveur.file = fileAvec(Array.from({ length: 7 }, (_, i) => (
      { kind: 'intervention_du_jour', title: `Retard ${i}`, urgency: 'overdue', due: '2020-01-01' })))
    rendre()
    await screen.findByText('Retard 6')
    expect(await screen.findByText('Aucune activité planifiée')).toBeInTheDocument()
    expect(screen.queryByText(TOUT_A_JOUR)).toBeNull()
  })

  it('file vide : la phrase reste', async () => {
    rendre()
    expect(await screen.findByText(TOUT_A_JOUR)).toBeInTheDocument()
  })

  it('file illisible : on n’affirme pas que tout est à jour', async () => {
    serveur.file = () => Promise.reject(new Error('panne'))
    rendre()
    await screen.findByText('Aucune activité planifiée')
    await waitFor(() => expect(screen.queryByText(TOUT_A_JOUR)).toBeNull())
  })
})

describe('TT-51 — une tâche sans date est dite « Sans date »', () => {
  it('liste : sous « Sans date », pas sous « À venir »', async () => {
    serveur.mine = { ...vide(), a_venir: [
      { id: 1, summary: 'Notée sans date', due_date: null },
      { id: 2, summary: 'Prévue', due_date: '2099-03-01' },
    ] }
    rendre()
    const sansDate = await screen.findByRole('table', { name: 'Sans date' })
    expect(sansDate).toHaveTextContent('Notée sans date')
    expect(screen.getByRole('table', { name: 'À venir' })).not.toHaveTextContent('Notée sans date')
  })

  it('file de travail : la pastille d’une activité sans date dit « Sans date »', async () => {
    serveur.file = fileAvec([{ kind: 'activite', title: 'Sans échéance', urgency: 'upcoming', due: null, activity_id: 1 }])
    rendre()
    const ligne = (await screen.findByText('Sans échéance')).closest('tr')
    expect(ligne).toHaveTextContent('Sans date')
    expect(ligne).not.toHaveTextContent('À venir')
  })
})

describe('TT-52 — les dates sont écrites en clair', () => {
  it('liste et file de travail : JJ/MM/AAAA, jamais « 2027-01-01 »', async () => {
    serveur.mine = { ...vide(), a_venir: [{ id: 1, summary: 'Prévue', due_date: '2027-01-01' }] }
    serveur.file = fileAvec([
      { kind: 'activite', title: 'En file', urgency: 'overdue', due: '2026-12-28', activity_id: 2 },
      { kind: 'approbation', title: 'Avec heure', urgency: 'today', due: '2026-12-29T10:00:00Z' },
    ])
    const { container } = rendre()
    await screen.findByText('Prévue')
    await screen.findByText('En file')
    expect(container.textContent).not.toMatch(/\d{4}-\d{2}-\d{2}/)
    for (const jour of ['01/01/2027', '28/12/2026', '29/12/2026']) expect(screen.getByText(jour)).toBeInTheDocument()
  })
})

describe('TT-49 — au téléphone, les trois gestes sans défiler de côté', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2027, 0, 2, 12)) // samedi
    window.matchMedia = (media) => ({ matches: media === '(max-width: 767px)', media, addEventListener() {}, removeEventListener() {} })
    serveur.mine = { ...vide(), en_retard: [
      { id: 5, summary: 'Rappeler le client', due_date: '2026-12-28', target_model: 'crm.lead', object_id: 9, target_label: 'Alami' },
    ] }
  })
  afterEach(() => { vi.useRealTimers(); delete window.matchMedia })

  const carte = async () => within(await screen.findByRole('list', { name: 'En retard' }))

  it('une carte, sans tableau : sujet, Ouvrir, Reporter et Fait, cibles de 44 px', async () => {
    serveur.file = fileAvec([{ kind: 'activite', title: 'En file', urgency: 'overdue', due: '2026-12-28', link: '/sav', activity_id: 2 }])
    const { container } = rendre()
    const c = await carte()
    expect(c.getByText('Rappeler le client')).toBeInTheDocument()
    for (const nom of [/Alami/, /Reporter/, /Fait/]) expect(c.getByRole('button', { name: nom })).toHaveClass('min-h-11')
    expect(within(screen.getByRole('list', { name: 'Ma file' })).getByRole('button', { name: /Ouvrir/ })).toHaveClass('min-h-11')
    expect(container.querySelector('table')).toBeNull()
  })

  it.each([
    ['Demain', '2027-01-03'], ['Lundi', '2027-01-04'], ['Dans 1 semaine', '2027-01-09'],
  ])('reporter à « %s » en un toucher, sans champ date', async (nom, jour) => {
    serveur.api.updateActivity = vi.fn(() => Promise.resolve({ data: {} }))
    rendre()
    const c = await carte()
    fireEvent.click(c.getByRole('button', { name: /Reporter/ }))
    expect(c.queryByLabelText('Nouvelle échéance')).toBeNull()
    fireEvent.click(c.getByRole('button', { name: nom }))
    await waitFor(() => expect(serveur.api.updateActivity).toHaveBeenCalledWith(5, { due_date: jour, echeance_attendue: '2026-12-28' }))
  })
})

describe('TT-50 — « Fait » s’annule et les faites se retrouvent', () => {
  it('« Faite · Annuler » rouvre l’activité et retire la suite créée d’office', async () => {
    serveur.mine = { ...vide(), aujourdhui: [{ id: 5, summary: 'Câbles', due_date: '2027-01-02' }] }
    serveur.api.markActivityDone = vi.fn(() => Promise.resolve({ data: { chained: { id: 8 } } }))
    serveur.api.reopenActivity = vi.fn(() => Promise.resolve({ data: {} }))
    serveur.api.deleteActivity = vi.fn(() => Promise.resolve({ data: {} }))
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: /Fait/ }))
    expect(await screen.findByText('Faite')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(serveur.api.deleteActivity).toHaveBeenCalledWith(8))
    expect(serveur.api.reopenActivity).toHaveBeenCalledWith(5)
  })

  it('annulation refusée : la panne est dite', async () => {
    serveur.mine = { ...vide(), aujourdhui: [{ id: 5, summary: 'Câbles', due_date: '2027-01-02' }] }
    serveur.api.markActivityDone = () => Promise.resolve({ data: {} })
    serveur.api.reopenActivity = () => Promise.reject(new Error('non'))
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: /Fait/ }))
    fireEvent.click((await screen.findAllByRole('button', { name: 'Annuler' }))[0])
    expect(await screen.findByRole('alert')).toHaveTextContent('L\'annulation a échoué')
  })

  it('« Faites cette semaine » liste ce qui a été fait', async () => {
    serveur.faites = () => Promise.resolve({ data: { faites: [
      { id: 3, summary: 'Devis relu', done_at: '2027-01-01T10:00:00Z', target_label: 'Alami' },
    ] } })
    rendre()
    const titre = await screen.findByText('Faites cette semaine')
    const bloc = titre.closest('details')
    expect(bloc).toHaveTextContent('Devis relu')
    expect(bloc).toHaveTextContent('01/01/2027')
  })
})

describe('C19 — une activité n’est écrite qu’une fois à l’écran', () => {
  const relance = (id, objet, jour, nom) => ({ id, summary: 'Relance commerciale', due_date: jour,
    auto_relance: true, target_model: 'crm.lead', object_id: objet, target_label: nom })
  const enFile = (kind, title, jour, extra) => ({ kind, title, due: jour, urgency: 'overdue', ...extra })

  it('deux relances en retard : deux lignes, là où l’on agit, et les compteurs les comptent', async () => {
    serveur.mine = { ...vide(), en_retard: [
      relance(1, 11, '2027-01-04', 'Bouazza Hamid'), relance(2, 12, '2027-01-05', 'Idrissi Mehdi')] }
    serveur.file = fileAvec([
      enFile('relance', 'Relancer Bouazza Hamid', '2027-01-04', { link: '/crm/leads?lead=11' }),
      enFile('relance', 'Relancer Idrissi Mehdi', '2027-01-05', { link: '/crm/leads?lead=12' }),
      enFile('activite', 'Relance commerciale', '2027-01-04', { activity_id: 1 }),
      enFile('activite', 'Relance commerciale', '2027-01-05', { activity_id: 2 })])
    rendre()
    await waitFor(() => expect(screen.getAllByText('Relance commerciale')).toHaveLength(2))
    await waitFor(() => expect(screen.queryByRole('table', { name: 'Ma file' })).toBeNull())
    expect(screen.queryByText(/Relancer/)).toBeNull()
    expect(screen.getByText('2 activités en retard')).toBeInTheDocument()
    expect(within(screen.getByRole('table', { name: 'En retard' })).getByRole('button', { name: /Bouazza Hamid/ })).toBeInTheDocument()
  })

  it('ce qui n’est pas dans « Mes activités » reste dans la file, et les compteurs le comptent aussi', async () => {
    serveur.mine = { ...vide(), a_venir: [relance(1, 11, '2099-01-11', 'Bouazza Hamid')] }
    serveur.file = fileAvec([
      enFile('relance', 'Relancer Bouazza Hamid', '2027-01-04', { link: '/crm/leads?lead=11' }),
      enFile('devis_expire', 'Devis D1', '2027-01-03', { link: '/crm/leads?lead=11' })])
    rendre()
    const file = await screen.findByRole('table', { name: 'Ma file' })
    await screen.findByRole('table', { name: 'À venir' })
    expect(file).toHaveTextContent('Relancer Bouazza Hamid')
    expect(file).toHaveTextContent('Devis D1')
    expect(screen.getByText('1 lead dont la date de relance est passée · 1 devis expiré')).toBeInTheDocument()
    expect(screen.getByTitle('Vous concerne personnellement').nextSibling).toHaveTextContent('2')
  })
})

describe('TT-64 — « ?activite= » met l’activité demandée en avant', () => {
  it('l’activité d’un collègue, absente de mes listes, est affichée avec son nom de fiche', async () => {
    serveur.api.getActivity = vi.fn(() => Promise.resolve({ data: { id: 9, summary: 'Visiter le toit', due_date: '2027-01-02', target_label: 'Benali Sara', assigned_to_nom: 'Youssef', done: false } }))
    rendre('/activites?activite=9')
    const bloc = await screen.findByRole('table', { name: 'Activité ouverte' })
    expect(bloc).toHaveTextContent('Visiter le toit')
    expect(screen.getByText('Confiée à Youssef')).toBeInTheDocument()
    expect(serveur.api.getActivity).toHaveBeenCalledWith('9')
  })

  it('activité introuvable : c’est dit', async () => {
    serveur.api.getActivity = vi.fn(() => Promise.reject(new Error('404')))
    rendre('/activites?activite=9')
    expect(await screen.findByText('Cette activité n’est plus disponible.')).toBeInTheDocument()
  })
})

describe('CONC — l’autre a déjà agi : le refus est dit une fois, la ligne se relit', () => {
  const ouverte = { id: 5, summary: 'Câbles', due_date: '2027-01-02' }
  const faiteAilleurs = (statut) => () => {
    serveur.mine = vide()
    return Promise.reject(Object.assign(new Error('http'), { response: { status: statut, data: {} } }))
  }

  it('« Fait » déjà fait ailleurs : la phrase servie, sans « Annuler » qui rouvrirait', async () => {
    serveur.mine = { ...vide(), aujourdhui: [ouverte] }
    serveur.api.markActivityDone = vi.fn(() => {
      serveur.mine = vide()
      return Promise.resolve({ data: { message: 'Déjà faite par Karim à 10:42.' } })
    })
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: /Fait/ }))
    expect(await screen.findByText('Déjà faite par Karim à 10:42.')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Câbles')).toBeNull())
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull()
  })

  it.each([
    [409, null], [404, 'Supprimée sur un autre écran.'],
  ])('refus %i : pas de phrase générique, la ligne se relit', async (statut, phrase) => {
    serveur.mine = { ...vide(), aujourdhui: [ouverte] }
    serveur.api.markActivityDone = vi.fn(faiteAilleurs(statut))
    rendre()
    fireEvent.click(await screen.findByRole('button', { name: /Fait/ }))
    await waitFor(() => expect(screen.queryByText('Câbles')).toBeNull())
    expect(screen.queryByText('Action impossible — réessayez.')).toBeNull()
    if (phrase) expect(await screen.findAllByText(phrase)).toHaveLength(1)
  })
})
