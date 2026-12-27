/* Nouveau fichier car : les fichiers de test de ListView déjà regardés
   (ListView.confirmMaison.test.jsx : dialogues d'archivage/suppression et
   devis auto ; les autres tests du dossier views/ visent le kanban, les cartes
   ou d'autres vues) figent des gestes isolés, aucun ne fige la FORME du
   tableau (colonnes, tri, colonnes cachées, regroupement, « Charger plus »). */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../../design/ThemeProvider'
import { ConfirmProvider } from '../../../../providers/ConfirmProvider'
import crmReducer from '../../../../features/crm/store/crmSlice'
import { PIPELINE_STAGES, STAGE_LABELS, CANAL_LABELS } from '../../../../features/crm/stages'

vi.mock('../../../../api/crmApi', () => ({ default: {} }))

import ListView from './ListView'
import { polyfillResizeObserver } from '../../../../test/selectNatif'

beforeAll(polyfillResizeObserver)
beforeEach(() => { localStorage.clear() })
afterEach(() => { cleanup(); localStorage.clear() })

const ENTETES = [
  'Lead', 'Stade', 'Score', 'Téléphone', 'Ville', 'Facture', 'Canal',
  'Responsable', 'Priorité', 'Relance', 'Prochaine activité', 'Tags', 'Actions',
]
const CANAL = Object.keys(CANAL_LABELS)[0]

const lead = (id, over = {}) => ({
  id, nom: `Fiche ${id}`, prenom: '', stage: PIPELINE_STAGES[0], is_archived: false,
  date_creation: `2026-09-0${id % 9 + 1}T10:00:00Z`, score: 10, devis: [], tags: '', ...over,
})

// Trois fiches inventées dont chaque colonne triable a un ordre différent.
const TROIS = () => [
  lead(1, {
    nom: 'Bravo', stage: PIPELINE_STAGES[2], ville: 'Cèdreville', telephone: '0600000002',
    score: 20, priorite: 'basse', relance_date: '2026-09-20', owner_nom: 'Zoé', canal: CANAL,
  }),
  lead(2, {
    nom: 'Alpha', stage: PIPELINE_STAGES[1], ville: 'Borjville', telephone: '0600000003',
    score: 30, priorite: 'haute', relance_date: '', owner_nom: 'Anis',
  }),
  lead(3, {
    nom: 'Charlie', stage: PIPELINE_STAGES[0], ville: 'Azurville', telephone: '0600000001',
    score: 10, priorite: 'normale', relance_date: '2026-09-10', owner_nom: 'Mira',
  }),
]

const SESSION = { role: 'admin', permissions: [], user: { id: 1 } }
const magasin = () => configureStore({ reducer: { crm: crmReducer, auth: (etat = SESSION) => etat } })

function rendre(leads = TROIS()) {
  const tableau = <ListView leads={leads} onRefetch={vi.fn()} />
  return render(
    <Provider store={magasin()}>
      <ThemeProvider>
        <MemoryRouter><ConfirmProvider>{tableau}</ConfirmProvider></MemoryRouter>
      </ThemeProvider>
    </Provider>,
  )
}

const entetes = () => screen.getAllByRole('columnheader')
  .map((th) => th.querySelector('button.lv-th-btn')?.textContent ?? th.textContent)
  .map((t) => t.replace(/[▲▼]/g, '').trim())
const entete = (label) => screen.getAllByRole('columnheader')[entetes().indexOf(label)]
const lignes = () => screen.getAllByRole('row').filter((r) => r.classList.contains('lv-row'))
const noms = () => lignes().map((r) => r.querySelector('.lv-lead-name').textContent)
const cellule = (ligne, label) => within(ligne).getAllByRole('cell')[entetes().indexOf(label)]

describe('ListView — colonnes', () => {
  it('les en-têtes sont dans cet ordre', () => {
    rendre()
    expect(entetes()).toEqual(ENTETES)
  })

  it('chaque cellule tombe sous son en-tête', () => {
    rendre([TROIS()[0]])
    const [ligne] = lignes()
    expect(cellule(ligne, 'Lead')).toHaveTextContent('Bravo')
    expect(cellule(ligne, 'Stade')).toHaveTextContent(STAGE_LABELS[PIPELINE_STAGES[2]])
    expect(cellule(ligne, 'Téléphone')).toHaveTextContent('0600000002')
    expect(cellule(ligne, 'Ville')).toHaveTextContent('Cèdreville')
    expect(cellule(ligne, 'Canal')).toHaveTextContent(CANAL_LABELS[CANAL])
  })
})

describe('ListView — tri par clic sur l’en-tête', () => {
  it('sans clic : le plus récent d’abord, aucun en-tête marqué', () => {
    rendre()
    expect(noms()).toEqual(['Charlie', 'Alpha', 'Bravo'])
    expect(entete('Ville')).toHaveAttribute('aria-sort', 'none')
  })

  it.each([
    ['Lead', ['Alpha', 'Bravo', 'Charlie']],
    ['Stade', ['Charlie', 'Alpha', 'Bravo']],
    ['Score', ['Charlie', 'Bravo', 'Alpha']],
    ['Téléphone', ['Charlie', 'Bravo', 'Alpha']],
    ['Ville', ['Charlie', 'Alpha', 'Bravo']],
    ['Responsable', ['Alpha', 'Charlie', 'Bravo']],
    ['Priorité', ['Alpha', 'Charlie', 'Bravo']],
  ])('%s : un clic trie en croissant, un second inverse', async (label, croissant) => {
    const user = userEvent.setup()
    rendre()
    const bouton = () => entete(label).querySelector('button.lv-th-btn')
    await user.click(bouton())
    expect(entete(label)).toHaveAttribute('aria-sort', 'ascending')
    expect(noms()).toEqual(croissant)
    await user.click(bouton())
    expect(entete(label)).toHaveAttribute('aria-sort', 'descending')
    expect(noms()).toEqual([...croissant].reverse())
  })

  it('Relance : la fiche sans date reste dernière dans les deux sens', async () => {
    const user = userEvent.setup()
    rendre()
    const bouton = () => within(entete('Relance')).getByRole('button', { name: 'Relance' })
    await user.click(bouton())
    expect(noms()).toEqual(['Charlie', 'Bravo', 'Alpha'])
    await user.click(bouton())
    expect(noms()).toEqual(['Bravo', 'Charlie', 'Alpha'])
  })

  it('Facture, Prochaine activité, Tags et Actions ne se trient pas', () => {
    rendre()
    for (const label of ['Facture', 'Prochaine activité', 'Tags', 'Actions']) {
      expect(within(entete(label)).queryByRole('button')).toBeNull()
    }
  })
})

describe('ListView — colonnes cachées', () => {
  it('le menu ne propose pas Lead, Stade, Relance ni Actions', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    const proposees = screen.getAllByRole('menuitemcheckbox').map((i) => i.textContent.trim())
    expect(proposees).toEqual(ENTETES.filter((e) => !['Lead', 'Stade', 'Relance', 'Actions'].includes(e)))
  })

  it('décocher « Ville » retire l’en-tête et la cellule, et le choix survit au remontage', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Ville' }))
    await user.keyboard('{Escape}')
    const sansVille = ENTETES.filter((e) => e !== 'Ville')
    expect(entetes()).toEqual(sansVille)
    expect(within(lignes()[0]).getAllByRole('cell')).toHaveLength(sansVille.length)
    expect(screen.queryByText('Azurville')).toBeNull()

    cleanup()
    rendre()
    expect(entetes()).toEqual(sansVille)

    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Réinitialiser les colonnes' }))
    expect(entetes()).toEqual(ENTETES)
  })
})

describe('ListView — regroupement « Par étape »', () => {
  const groupes = () => screen.getAllByRole('row').filter((r) => r.classList.contains('lv-group'))

  it('une ligne par étape de l’entonnoir, avec son compteur, même vide', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(screen.getByText('Par étape'))
    expect(groupes()).toHaveLength(PIPELINE_STAGES.length)
    groupes().forEach((g, i) => {
      const cle = PIPELINE_STAGES[i]
      expect(g).toHaveTextContent(STAGE_LABELS[cle])
      expect(g.querySelector('.lv-group-count').textContent)
        .toBe(String(TROIS().filter((l) => l.stage === cle).length))
    })
    // les fiches suivent l'ordre de l'entonnoir
    expect(noms()).toEqual(['Charlie', 'Alpha', 'Bravo'])
  })

  it('replier un groupe cache ses fiches ; le choix survit au remontage', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(screen.getByText('Par étape'))
    await user.click(within(groupes()[0]).getByRole('button', { expanded: true }))
    expect(within(groupes()[0]).getByRole('button', { expanded: false })).toBeInTheDocument()
    expect(noms()).toEqual(['Alpha', 'Bravo'])

    cleanup()
    rendre()
    expect(groupes()).toHaveLength(PIPELINE_STAGES.length)
    expect(noms()).toEqual(['Alpha', 'Bravo'])
    await user.click(screen.getByText('Plat'))
    expect(noms()).toHaveLength(3)
  })
})

describe('ListView — « Charger plus »', () => {
  it('200 lignes, puis le reste au clic', async () => {
    const user = userEvent.setup()
    rendre(Array.from({ length: 205 }, (_, i) => lead(i + 1)))
    expect(document.querySelectorAll('tr.lv-row')).toHaveLength(200)
    await user.click(screen.getByText('Charger plus (5 restants)'))
    expect(document.querySelectorAll('tr.lv-row')).toHaveLength(205)
    expect(screen.queryByText(/Charger plus/)).toBeNull()
  }, 60000)
})
