/* Nouveau fichier car : les fichiers de test de ListView déjà regardés
   (ListView.confirmMaison.test.jsx : dialogues d'archivage/suppression et
   devis auto ; les autres tests du dossier views/ visent le kanban, les cartes
   ou d'autres vues) figent des gestes isolés, aucun ne fige la FORME du
   tableau (colonnes, tri, colonnes cachées, regroupement, « Charger plus »). */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../../design/ThemeProvider'
import { ConfirmProvider } from '../../../../providers/ConfirmProvider'
import crmReducer from '../../../../features/crm/store/crmSlice'
import { PIPELINE_STAGES, STAGE_LABELS, CANAL_LABELS } from '../../../../features/crm/stages'
import { formatDate, formatMAD } from '../../../../lib/format'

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

function rendre(leads = TROIS(), props = {}) {
  const tableau = <ListView leads={leads} onRefetch={vi.fn()} {...props} />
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

const table = () => screen.getByRole('table')
const largeurs = () => [...table().querySelectorAll('colgroup col')].map((c) => c.style.width)
const wrap = () => table().closest('.lv-wrap')

async function cacher(user, label) {
  await user.click(screen.getByRole('button', { name: /Colonnes/ }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: label }))
  await user.keyboard('{Escape}')
}

describe('ListView — structure du tableau', () => {
  it('une largeur fixe par colonne rendue, déclarée avant l’en-tête', () => {
    rendre(TROIS(), { onToggleSelect: vi.fn() })
    expect(table()).toHaveClass('data-table', 'lv-table', 'calm-list')
    expect(largeurs()).toHaveLength(ENTETES.length + 1)
    for (const l of largeurs()) expect(l).toMatch(/^\d+px$/)
    expect([...table().children].map((n) => n.tagName)).toEqual(['COLGROUP', 'THEAD', 'TBODY'])
  })

  it('les neuf colonnes masquables disparaissent : en-têtes, cellules, largeurs et étendues suivent', async () => {
    const user = userEvent.setup()
    rendre()
    const gardees = ['Lead', 'Stade', 'Relance', 'Actions']
    for (const label of ENTETES.filter((e) => !gardees.includes(e))) await cacher(user, label)
    expect(entetes()).toEqual(gardees)
    for (const ligne of lignes()) {
      expect(within(ligne).getAllByRole('cell')).toHaveLength(gardees.length)
    }
    expect(largeurs()).toHaveLength(gardees.length)
    expect(localStorage.getItem('taqinor.leads.columns.columnPrefs')).not.toBeNull()
    await user.click(screen.getByText('Par étape'))
    expect(table().querySelector('tr.lv-group td').colSpan).toBe(gardees.length)

    cleanup()
    rendre([], { onToggleSelect: vi.fn() })
    expect(screen.getByText('Aucun lead').closest('td').colSpan).toBe(gardees.length + 1)
  })

  it('les choix d’affichage restent hors de la zone qui défile', () => {
    rendre()
    expect(wrap()).not.toBeNull()
    expect(wrap()).not.toContainElement(screen.getByRole('button', { name: /Colonnes/ }))
    expect(wrap()).not.toContainElement(screen.getByText('Par étape'))
  })

  it('la colonne Lead est épinglée, en-tête et cellules', () => {
    rendre()
    expect(entete('Lead')).toHaveClass('lv-sticky-name')
    for (const ligne of lignes()) expect(cellule(ligne, 'Lead')).toHaveClass('lv-sticky-name')
  })

  it('le défilement horizontal pose l’ombre de bord, par un écouteur passif', () => {
    const ecoute = vi.spyOn(HTMLElement.prototype, 'addEventListener')
    rendre()
    const zone = wrap()
    const defilement = ecoute.mock.calls
      .filter((c, i) => c[0] === 'scroll' && ecoute.mock.instances[i] === zone)
    ecoute.mockRestore()
    expect(defilement.some((c) => c[2]?.passive === true)).toBe(true)
    expect(zone).not.toHaveClass('lv-scrolled-x')
    zone.scrollLeft = 40
    fireEvent.scroll(zone)
    expect(zone).toHaveClass('lv-scrolled-x')
    zone.scrollLeft = 0
    fireEvent.scroll(zone)
    expect(zone).not.toHaveClass('lv-scrolled-x')
  })

  it('la hauteur mesurée de l’en-tête est transmise aux rangées de groupe, et suivie', () => {
    let hauteur = 51
    let remesurer
    const origine = globalThis.ResizeObserver
    globalThis.ResizeObserver = class {
      constructor(rappel) { this.rappel = rappel }
      observe(cible) { if (cible.tagName === 'THEAD') remesurer = this.rappel }
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(HTMLTableSectionElement.prototype, 'offsetHeight', {
      configurable: true, get: () => hauteur,
    })
    try {
      rendre()
      expect(wrap().style.getPropertyValue('--lv-thead-h')).toBe('51px')
      hauteur = 70
      act(() => remesurer())
      expect(wrap().style.getPropertyValue('--lv-thead-h')).toBe('70px')
    } finally {
      delete HTMLTableSectionElement.prototype.offsetHeight
      globalThis.ResizeObserver = origine
    }
  })
})

describe('ListView — cellule Lead sur une rangée', () => {
  it('nom, société, pastille d’archive et contacts dans un même conteneur', () => {
    rendre([lead(1, {
      societe: 'Atelier Inventé', telephone: '0600000009', is_archived: true,
      archived_by_nom: 'Mira', archived_at: '2026-09-12T08:00:00Z',
    })])
    const rangee = lignes()[0].querySelector('.lv-lead-cell')
    expect([...rangee.children].map((n) => n.className))
      .toEqual(['lv-lead-name', 'lv-lead-societe', 'lv-lead-archived-by', 'lv-lead-contact'])
    expect(rangee.querySelector('.lv-lead-societe')).toHaveAttribute('title', 'Atelier Inventé')
    const pastille = within(rangee).getByText('Archivé')
    expect(pastille).toHaveAttribute('title', `Archivé par Mira le ${formatDate('2026-09-12T08:00:00Z')}`)
    expect(rangee.querySelector('.lv-lead-contact')).not.toHaveAttribute('style')
  })

  it('une fiche active ne porte aucune pastille « Archivé »', () => {
    rendre([lead(1, { archived_by_nom: 'Mira' })])
    expect(within(lignes()[0]).queryByText('Archivé')).toBeNull()
  })
})

describe('ListView — groupes : tri, montant et stockage', () => {
  const MEME_ETAPE = () => [
    lead(1, { nom: 'Bravo', ville: 'Azurville', devis: [{ total_ttc: '1000' }] }),
    lead(2, { nom: 'Alpha', ville: 'Cèdreville', devis: [{ total_ttc: '2500' }] }),
  ]

  it('le tri actif s’applique dans le groupe, dont la rangée affiche le montant', async () => {
    const user = userEvent.setup()
    rendre(MEME_ETAPE())
    await user.click(screen.getByText('Par étape'))
    const groupe = table().querySelector('tr.lv-group')
    expect(groupe.querySelector('.lv-group-total').textContent).toBe(formatMAD(3500))
    await user.click(within(entete('Ville')).getByRole('button'))
    expect(noms()).toEqual(['Bravo', 'Alpha'])
    await user.click(within(entete('Lead')).getByRole('button'))
    expect(noms()).toEqual(['Alpha', 'Bravo'])
  })

  it('le mode et les groupes repliés sont mémorisés sous leurs clés', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(screen.getByText('Par étape'))
    await user.click(within(table().querySelector('tr.lv-group')).getByRole('button'))
    expect(localStorage.getItem('taqinor.leads.listGroup')).toBe('stage')
    expect(JSON.parse(localStorage.getItem('taqinor.leads.listGroupCollapsed')))
      .toEqual([PIPELINE_STAGES[0]])
  })

  it('stockage du navigateur indisponible : le tableau et le repli fonctionnent', async () => {
    const refus = () => { throw new Error('quota') }
    const lit = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refus)
    const ecrit = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refus)
    try {
      const user = userEvent.setup()
      rendre()
      await user.click(screen.getByText('Par étape'))
      await user.click(within(table().querySelector('tr.lv-group')).getByRole('button'))
      expect(noms()).toEqual(['Alpha', 'Bravo'])
    } finally {
      lit.mockRestore()
      ecrit.mockRestore()
    }
  })
})

describe('ListView — plafond d’affichage', () => {
  const BEAUCOUP = () => Array.from({ length: 201 }, (_, i) => lead(i + 1))
  const montees = () => document.querySelectorAll('tr.lv-row')

  it('« tout sélectionner » ne prend que les lignes montées, et un tri repart du premier palier', async () => {
    const user = userEvent.setup()
    const onToggleAll = vi.fn()
    const onRefetch = vi.fn()
    const reseau = vi.spyOn(globalThis, 'fetch')
    rendre(BEAUCOUP(), { onToggleSelect: vi.fn(), onToggleAll, onRefetch })
    fireEvent.click(screen.getByLabelText('Tout sélectionner'))
    expect(onToggleAll.mock.calls[0][0]).toHaveLength(200)
    await user.click(screen.getByText('Charger plus (1 restant)'))
    expect(montees()).toHaveLength(201)
    expect(onRefetch).not.toHaveBeenCalled()
    expect(reseau).not.toHaveBeenCalled()
    reseau.mockRestore()
    await user.click(entete('Lead').querySelector('button.lv-th-btn'))
    expect(montees()).toHaveLength(200)
  }, 120000)

  it('par étape : le compteur reste le total réel, seules les lignes sont bornées', async () => {
    localStorage.setItem('taqinor.leads.listGroup', 'stage')
    const user = userEvent.setup()
    rendre(BEAUCOUP())
    expect(document.querySelector('.lv-group-count').textContent).toBe('201')
    expect(montees()).toHaveLength(200)
    await user.click(screen.getByText('Charger plus (1 restant)'))
    expect(montees()).toHaveLength(201)
  }, 120000)
})
