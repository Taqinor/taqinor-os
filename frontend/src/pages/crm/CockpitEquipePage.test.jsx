import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react'
import { mockMatchMedia } from '../../test/matchMedia'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat, reponseContrat } from '../../test/fixtures/contractSamples'

/* AERR118 — « Effacer l'objectif » demande une confirmation qui nomme
   l'indicateur, le membre et la période ; `deleteObjectif` ne part qu'après
   « Effacer ». Réponse = l'exemple COMMITTÉ du contrat cockpit_equipe. */

const { getCockpitEquipe, saveObjectif, deleteObjectif } = vi.hoisted(() => ({
  getCockpitEquipe: vi.fn(),
  saveObjectif: vi.fn(() => Promise.resolve({ data: {} })),
  deleteObjectif: vi.fn(() => Promise.resolve({ data: {} })),
}))
vi.mock('../../api/crmApi', () => ({
  default: { getCockpitEquipe, saveObjectif, deleteObjectif },
}))
// Le compte connecté, réglé par essai.
const compte = vi.hoisted(() => ({ auth: {} }))
vi.mock('react-redux', async (importOriginal) => ({ ...(await importOriginal()), useSelector: (lire) => lire(compte) }))

import CockpitEquipePage from './CockpitEquipePage'
import { ConfirmProvider } from '../../providers/ConfirmProvider'

beforeEach(() => {
  compte.auth = { role: 'normal', permissions: ['crm_voir'] }
  // Le membre qui porte l'objectif effacé (id 31) reçoit un nom neutre, après lecture.
  const { data } = reponseContrat('crm', 'cockpit_equipe', 'exemple')
  const membres = data.membres.map((m) => (
    Object.values(m.objectifs).some((o) => o.objectif_id === 31) ? { ...m, nom: 'Commerciale Test' } : m
  ))
  getCockpitEquipe.mockResolvedValue({ data: { ...data, membres } })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('CockpitEquipePage — AERR118', () => {
  it('Effacer l’objectif : rien sans confirmation nommée', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    await screen.findByText('Octobre 2026')
    const ligne = screen.getAllByRole('row').find((r) => within(r).queryByText('Commerciale Test'))
    await user.click(within(ligne).getByText(/\/ 40/))
    await user.click(await screen.findByRole('button', { name: 'Effacer l’objectif' }))

    const boite = await screen.findByRole('alertdialog')
    expect(boite).toHaveTextContent('Commerciale Test')
    expect(boite).toHaveTextContent('Octobre 2026')
    await user.click(within(boite).getByRole('button', { name: 'Annuler' }))
    expect(deleteObjectif).not.toHaveBeenCalled()

    // CAD177 — le verrou anti-double-clic du Button tombe après 400 ms sans
    // rendu du bouton (Annuler ne le re-rend pas).
    await new Promise((r) => setTimeout(r, 450))
    await user.click(screen.getByRole('button', { name: 'Effacer l’objectif' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Effacer' }))
    await waitFor(() => expect(deleteObjectif).toHaveBeenCalledWith(31))
    expect(deleteObjectif).toHaveBeenCalledTimes(1)
  })
})

/* Gel : ce qui se lit avec 0, 1 et 3 personnes (formes = contrat committé,
   seuls le nombre et le nom des membres changent). */
const CONTRAT = exempleContrat('crm', 'cockpit_equipe', 'exemple')
const PERSONNES = [
  { id: 101, nom: 'Commerciale A', est_responsable: true },
  { id: 102, nom: 'Commercial B', est_responsable: false },
  { id: 103, nom: 'Commerciale C', est_responsable: false },
]
const equipeDe = (n) => ({
  ...CONTRAT,
  membres: PERSONNES.slice(0, n).map((p, i) => ({ ...CONTRAT.membres[1], ...p, fonction: i === 0 ? 'Fonction test' : '' })),
})
const monterEquipe = async (donnees) => {
  getCockpitEquipe.mockResolvedValue({ data: donnees })
  render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
  await screen.findByRole('heading', { name: 'Cockpit d’équipe' })
}

describe('CockpitEquipePage — 0, 1 et 3 personnes', () => {
  it('aucune équipe dirigée (exemple_vide) : une phrase, aucun tableau, aucun geste', async () => {
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple_vide'))
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    expect(await screen.findByText('Vous ne dirigez aucune équipe commerciale.')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  // L5S-279 — « refusé » (403) et « aucune équipe dirigée » (`equipe: null`) sont deux écrans.
  it('L5S-279 refus du serveur (403) : la phrase dit qui ouvre la page, jamais « aucune équipe »', async () => {
    getCockpitEquipe.mockRejectedValue({ response: { status: 403, data: { detail: 'refus' } } })
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    const refus = await screen.findByRole('alert')
    expect(refus).toHaveTextContent('Vous n’avez pas accès au cockpit d’équipe.')
    expect(refus).toHaveTextContent(/responsable d’une équipe commerciale, le directeur\s+commercial et la Direction/)
    expect(screen.queryByText(/Vous ne dirigez aucune équipe/)).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).not.toBeInTheDocument()
  })

  it('L5S-279 un technicien (aucun droit sur le CRM, « equipe: null » servi) lit le refus, pas « aucune équipe »', async () => {
    compte.auth = { role: 'normal', permissions: ['chantier_voir'] }
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple_vide'))
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    expect(await screen.findByRole('alert')).toHaveTextContent('Vous n’avez pas accès au cockpit d’équipe.')
    expect(screen.queryByText(/Vous ne dirigez aucune équipe/)).not.toBeInTheDocument()
  })

  it('L5S-279 un responsable d’équipe sans droit sur le CRM ouvre quand même son équipe', async () => {
    compte.auth = { role: 'normal', permissions: ['chantier_voir'] }
    await monterEquipe(equipeDe(1))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('L5S-279 aucune équipe dirigée : ce n’est pas un refus (aucune alerte)', async () => {
    getCockpitEquipe.mockResolvedValue(reponseContrat('crm', 'cockpit_equipe', 'exemple_vide'))
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    expect(await screen.findByText('Vous ne dirigez aucune équipe commerciale.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/pas accès/)).not.toBeInTheDocument()
  })

  it.each([0, 1, 3])('%i personne(s) : trois tableaux, une ligne par personne dans l’ordre servi, puis « Équipe »', async (n) => {
    await monterEquipe(equipeDe(n))
    const tableaux = screen.getAllByRole('table')
    expect(tableaux).toHaveLength(3)
    const noms = PERSONNES.slice(0, n)
    for (const t of tableaux) {
      const lignes = within(t).getAllByRole('row').slice(1)
      expect(lignes).toHaveLength(n + 1)
      noms.forEach((p, i) => {
        expect(within(lignes[i]).getByRole('link', { name: p.nom }))
          .toHaveAttribute('href', `/crm/leads?owner=${p.id}`)
        expect(within(lignes[i]).queryByText('Responsable') !== null).toBe(p.est_responsable)
      })
      expect(lignes[n].cells[0]).toHaveTextContent('Équipe')
      expect(within(lignes[n]).queryByRole('link')).not.toBeInTheDocument()
      expect(within(lignes[n]).queryByRole('button')).not.toBeInTheDocument()
    }
    expect(screen.queryByText('Fonction test') !== null).toBe(n > 0)
  })

  it.each([0, 1, 3])('constat : %i personne(s), aucun geste « Confier » ni « Déléguer » sur ce cockpit', async (n) => {
    await monterEquipe(equipeDe(n))
    expect(screen.queryByRole('button', { name: /confier|déléguer/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('CockpitEquipePage — premier chargement raté', () => {
  it('le dit, et « Réessayer » affiche le cockpit', async () => {
    const user = userEvent.setup()
    getCockpitEquipe.mockRejectedValueOnce(new Error('panne de test'))
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage /></ConfirmProvider></MemoryRouter>)
    expect(await screen.findByRole('alert'))
      .toHaveTextContent('Le cockpit d’équipe n’a pas pu être chargé.')
    await user.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('Octobre 2026')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

/* L5S-286 — restes de la refonte sur le cockpit d'équipe : titre unique au téléphone, titres de pièce
   décollés du bord, tableaux qui disent qu'ils défilent en gardant la colonne des noms. */
describe('CockpitEquipePage — L5S-286', () => {
  const CONFIG = { nav: { items: [] }, routes: [] }
  afterEach(() => { delete window.matchMedia })

  it('L5S-286 au téléphone dans la coque : un seul titre visible (celui de l’ERP), le h1 de la page reste lu', async () => {
    mockMatchMedia(true)
    getCockpitEquipe.mockResolvedValue({ data: equipeDe(1) })
    render(<MemoryRouter><ConfirmProvider><CockpitEquipePage configCoque={CONFIG} /></ConfirmProvider></MemoryRouter>)
    const titre = await screen.findByRole('heading', { level: 1, name: 'Cockpit d’équipe' })
    expect(titre).toHaveClass('sr-only')
  })

  it('L5S-286 chaque pièce porte sa marge et son titre de carte ; le tableau dit qu’il reste des colonnes', async () => {
    await monterEquipe(equipeDe(3))
    const pieces = ['Objectifs', 'Discipline de suivi', 'Pipeline'].map((nom) => screen.getByRole('region', { name: nom }))
    for (const piece of pieces) {
      expect(piece).toHaveClass('cs-piece', 'cs-bloc--equipe')
      expect(within(piece).getByRole('heading', { level: 2 })).toHaveClass('cs-carte__titre')
      const zone = within(piece).getByRole('table').parentElement
      expect(zone).toHaveClass('cs-tableau')
      Object.defineProperty(zone, 'scrollWidth', { configurable: true, value: 900 })
      Object.defineProperty(zone, 'clientWidth', { configurable: true, value: 326 })
      // L'écoute du défilement se pose après l'affichage : on redonne le geste jusqu'à ce qu'elle réponde.
      await waitFor(() => { fireEvent.scroll(zone); expect(zone).toHaveAttribute('data-suite', 'oui') })
    }
  })
})
