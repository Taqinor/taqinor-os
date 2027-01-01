import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { exempleContrat } from '../../test/fixtures/contractSamples'

/* L5S-286 / L5S-147 — « Fait aujourd'hui » : la liste vient du serveur (`scope=faites`, mêmes lignes que la
   file). Base = le contrat `relance_etape_v2`, dont seuls les champs d'une étape faite changent. */
const V2 = exempleContrat('crm', 'relance_etape_v2')
const faite = (base, champs) => ({
  ...base, statut: 'fait', statut_libelle: 'Faite', traite_le: '2026-09-06T10:12:00Z', traite_par_nom: 'agent',
  annulation: { possible: true, motif: '', jusqu_a: '2026-09-07T10:12:00Z' }, ...champs,
})
const DEFAISABLE = faite(V2.results[0], { id: 901, lead_nom: 'Client Un' })
const MOTIF = 'Annulation possible dans les 24 h suivant le traitement : ce délai est dépassé.'
const FIGEE = faite(V2.results[1], {
  id: 902, lead_nom: 'Client Deux', annulation: { possible: false, motif: MOTIF, jusqu_a: null },
})

vi.mock('../../api/crmApi', () => ({
  default: {
    getRelanceEtapesDues: vi.fn(),
    getCadencesEchues: vi.fn(() => Promise.resolve({ data: { count: 0, results: [] } })),
    annulerRelanceEtape: vi.fn(),
  },
}))

import crmApi from '../../api/crmApi'
import RelancesDuJourWidget from './RelancesDuJourWidget'

// Le serveur simulé : ce qui est fait vit ICI, jamais dans la page.
let faites
let panne
beforeEach(() => {
  faites = [DEFAISABLE, FIGEE]
  panne = false
  crmApi.getRelanceEtapesDues.mockImplementation(({ scope }) => {
    if (scope !== 'faites') {
      return Promise.resolve({ data: { ...V2, file: { ...V2.file, traitees_aujourdhui: faites.length } } })
    }
    return panne ? Promise.reject(new Error('réseau')) : Promise.resolve({ data: { count: faites.length, results: faites } })
  })
  crmApi.annulerRelanceEtape.mockImplementation((id) => {
    faites = faites.filter((e) => e.id !== id)
    return Promise.resolve({ data: {} })
  })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

const monter = (props) => render(<MemoryRouter><RelancesDuJourWidget {...props} /></MemoryRouter>)
const titre = () => screen.findByRole('button', { name: /^Fait aujourd'hui/ })
const ouvrir = async () => { fireEvent.click(await titre()) }
const lignes = () => screen.queryAllByTestId('ligne-faite')
const lecturesFaites = () => crmApi.getRelanceEtapesDues.mock.calls.filter(([p]) => p.scope === 'faites').length

describe('« Fait aujourd\'hui »', () => {
  it('repliée : le compte du serveur, aucune lecture de plus ; ouverte : heure, nom et étape', async () => {
    monter()
    expect(await titre()).toHaveTextContent("Fait aujourd'hui 2 étapes faites")
    expect(await titre()).toHaveAttribute('aria-expanded', 'false')
    expect(lecturesFaites()).toBe(0)
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    expect(lignes()[0]).toHaveTextContent(`Client Un ${DEFAISABLE.libelle}, par agent`)
    expect(lignes()[0]).toHaveTextContent(/\d\d:12/)
  })

  it('L5S-147 recharger la page puis annuler marche ; la file et le contrôle sont relus', async () => {
    monter()
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    cleanup() // rechargement : plus rien en mémoire
    const onChange = vi.fn()
    monter({ onChange })
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    fireEvent.click(within(lignes()[0]).getByRole('button', { name: /^Annuler/ }))
    await waitFor(() => expect(lignes()).toHaveLength(1))
    expect(crmApi.annulerRelanceEtape.mock.calls).toEqual([[901]])
    expect(onChange).toHaveBeenCalledTimes(1)
    await waitFor(async () => expect(await titre()).toHaveTextContent('1 étape faite'))
  })

  it('L5S-147 un geste qui ne se défait plus montre sa raison, sans bouton', async () => {
    monter()
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    expect(lignes()[1]).toHaveTextContent(MOTIF)
    expect(within(lignes()[1]).queryByRole('button')).toBeNull()
  })

  it.each([409, 403])('refus %i : la phrase du serveur sur la ligne, qui reste', async (status) => {
    const phrase = 'Seul l’auteur du geste ou son responsable peut l’annuler.'
    crmApi.annulerRelanceEtape.mockRejectedValue({ response: { status, data: { erreurs: { traite_par: phrase } } } })
    monter()
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    fireEvent.click(within(lignes()[0]).getByRole('button', { name: /^Annuler/ }))
    expect(await within(lignes()[0]).findByRole('alert')).toHaveTextContent(phrase)
    expect(lignes()).toHaveLength(2)
  })

  it('une relecture ratée garde les lignes et le dit ; « Réessayer » relit', async () => {
    const vue = monter({ rafraichir: 0 })
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(2))
    panne = true
    vue.rerender(<MemoryRouter><RelancesDuJourWidget rafraichir={1} /></MemoryRouter>)
    const section = screen.getByTestId('fait-aujourdhui')
    expect(await within(section).findByRole('status')).toHaveTextContent('Pas à jour')
    expect(lignes()).toHaveLength(2)
    panne = false
    fireEvent.click(within(section).getByRole('button', { name: 'Réessayer' }))
    await waitFor(() => expect(within(section).queryByRole('status')).toBeNull())
  })

  it('un serveur qui ne sert pas encore la liste : la file due n’est JAMAIS montrée comme faite', async () => {
    faites = [V2.results[0]] // statut « à faire »
    monter()
    await ouvrir()
    expect(await within(screen.getByTestId('fait-aujourdhui')).findByRole('alert')).toHaveTextContent('n’ont pas pu être chargées')
    expect(lignes()).toHaveLength(0)
  })

  it('la fiche d’exemple, servie en tête et encore à faire, ne casse ni ne grossit la liste', async () => {
    faites = [{ ...V2.results[0], id: 1, exemple: true }, DEFAISABLE]
    monter()
    await ouvrir()
    await waitFor(() => expect(lignes()).toHaveLength(1))
    expect(lignes()[0]).toHaveTextContent('Client Un')
    expect(within(screen.getByTestId('fait-aujourdhui')).queryByRole('alert')).toBeNull()
  })

  it('sans compte servi, la section n’est pas affichée', async () => {
    crmApi.getRelanceEtapesDues.mockResolvedValue({ data: { count: 1, results: [V2.results[0]] } })
    monter()
    await screen.findAllByTestId('relance-etape-row')
    expect(screen.queryByTestId('fait-aujourdhui')).toBeNull()
  })
})
