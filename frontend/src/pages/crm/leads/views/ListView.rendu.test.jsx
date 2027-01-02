/* Nouveau fichier car : les fichiers de test de ListView déjà regardés
   (ListView.confirmMaison.test.jsx : dialogues d'archivage/suppression et
   devis auto ; les autres tests du dossier views/ visent le kanban, les cartes
   ou d'autres vues) figent des gestes isolés, aucun ne fige la FORME du
   tableau (colonnes, tri, colonnes cachées, regroupement, « Charger plus »). */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { act, render, screen, cleanup, createEvent, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../../../design/ThemeProvider'
import { ConfirmProvider } from '../../../../providers/ConfirmProvider'
import crmReducer from '../../../../features/crm/store/crmSlice'
import {
  PIPELINE_STAGES, STAGE_LABELS, CANAL_LABELS, CONTACTED_STAGE, NEW_STAGE, SIGNED_STAGE,
} from '../../../../features/crm/stages'
import { formatDate, formatMAD } from '../../../../lib/format'
import { telHref, waHref } from '../../../../lib/contactLinks'
import { todayLocalIso } from '../../../../lib/dateLocale'

vi.mock('../../../../api/crmApi', () => ({ default: {} }))
import crmApi from '../../../../api/crmApi'

import ListView from './ListView'
import { NombresExacts } from '../nombresExacts'
import { comparerProchaineAction, prochaineActionListe } from './prochaineActionListe'
import { toggleAll, toggleId } from '../../../../features/crm/bulk'
import { polyfillResizeObserver } from '../../../../test/selectNatif'
import { mockMatchMedia } from '../../../../test/matchMedia'

beforeAll(polyfillResizeObserver)
beforeEach(() => { localStorage.clear(); sessionStorage.clear() })
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

// Le premier affichage (la case à part) : les colonnes de la maquette, puis
// « Actions » (décision du fondateur, écart voulu à la maquette).
const DE_LA_MAQUETTE = [
  'Nom', 'Ville', 'Étape', 'Prochaine action', 'Téléphone', 'Suivi par',
  'Hiver, MAD', 'Dernier contact',
]
const PAR_DEFAUT = [...DE_LA_MAQUETTE, 'Actions']
const ENTETES = [...DE_LA_MAQUETTE, 'Score', 'Canal', 'Priorité', 'Relance', 'Tags', 'Actions']
const CLE = 'taqinor.leads.columns.v2.columnPrefs'
const toutMontrer = () => localStorage.setItem(CLE, JSON.stringify({
  order: [], pinned: {}, widths: {}, hidden: {},
}))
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

// L5F-167 — les lignes de l'écran d'abord, les 200 du palier juste après l'affichage.
const toutPose = (nombre = 200) => waitFor(
  () => expect(document.querySelectorAll('tr.lv-row')).toHaveLength(nombre), { timeout: 20000 })

const SESSION = { role: 'admin', permissions: [], user: { id: 1 } }
const magasin = () => configureStore({ reducer: { crm: crmReducer, auth: (etat = SESSION) => etat } })

function rendre(leads = TROIS(), props = {}, exact = true) {
  const store = magasin()
  const arbre = (fiches, proprietes) => (
    <Provider store={store}>
      <ThemeProvider>
        <MemoryRouter>
          <NombresExacts.Provider value={exact}>
            <ConfirmProvider><ListView leads={fiches} onRefetch={vi.fn()} {...proprietes} /></ConfirmProvider>
          </NombresExacts.Provider>
        </MemoryRouter>
      </ThemeProvider>
    </Provider>
  )
  const vue = render(arbre(leads, props))
  // Nouvelles propriétés sur le MÊME tableau monté (son état local survit).
  return { ...vue, changer: (fiches, proprietes = props) => vue.rerender(arbre(fiches, proprietes)) }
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
    expect(entetes()).toEqual(PAR_DEFAUT)
    cleanup()
    toutMontrer()
    rendre()
    expect(entetes()).toEqual(ENTETES)
  })

  it('chaque cellule tombe sous son en-tête', () => {
    toutMontrer()
    rendre([TROIS()[0]])
    const [ligne] = lignes()
    expect(cellule(ligne, 'Nom')).toHaveTextContent('Bravo')
    expect(cellule(ligne, 'Étape')).toHaveTextContent(STAGE_LABELS[PIPELINE_STAGES[2]])
    // L5F-189 : lisible par paires, et jamais inversé dans un texte arabe.
    expect(cellule(ligne, 'Téléphone')).toHaveTextContent('06 00 00 00 02')
    expect(cellule(ligne, 'Téléphone').querySelector('bdi')).toHaveAttribute('dir', 'ltr')
    expect(cellule(ligne, 'Ville')).toHaveTextContent('Cèdreville')
    expect(cellule(ligne, 'Canal')).toHaveTextContent(CANAL_LABELS[CANAL])
  })
})

describe('ListView — tri par clic sur l’en-tête', () => {
  it('sans clic : la plus urgente d’abord, aucun en-tête marqué', () => {
    rendre()
    // Charlie et Bravo ont un rappel échu (Charlie le plus ancien), Alpha n'a rien de prévu.
    expect(noms()).toEqual(['Charlie', 'Bravo', 'Alpha'])
    expect(entete('Ville')).toHaveAttribute('aria-sort', 'none')
  })

  it.each([
    ['Nom', ['Alpha', 'Bravo', 'Charlie']],
    ['Étape', ['Charlie', 'Alpha', 'Bravo']],
    ['Téléphone', ['Charlie', 'Bravo', 'Alpha']],
    ['Ville', ['Charlie', 'Alpha', 'Bravo']],
    ['Suivi par', ['Alpha', 'Charlie', 'Bravo']],
    ['Priorité', ['Alpha', 'Charlie', 'Bravo']],
  ])('%s : un clic trie en croissant, un second inverse', async (label, croissant) => {
    const user = userEvent.setup()
    toutMontrer()
    rendre()
    const bouton = () => entete(label).querySelector('button.lv-th-btn')
    await user.click(bouton())
    expect(entete(label)).toHaveAttribute('aria-sort', 'ascending')
    expect(noms()).toEqual(croissant)
    await user.click(bouton())
    expect(entete(label)).toHaveAttribute('aria-sort', 'descending')
    expect(noms()).toEqual([...croissant].reverse())
  })

  it('Score : le premier clic met les meilleurs d’abord', async () => {
    const user = userEvent.setup()
    toutMontrer()
    rendre()
    const bouton = () => entete('Score').querySelector('button.lv-th-btn')
    await user.click(bouton())
    expect(entete('Score')).toHaveAttribute('aria-sort', 'descending')
    expect(noms()).toEqual(['Alpha', 'Bravo', 'Charlie'])
    await user.click(bouton())
    expect(noms()).toEqual(['Charlie', 'Bravo', 'Alpha'])
  })

  it('Relance : la fiche sans date reste dernière dans les deux sens', async () => {
    const user = userEvent.setup()
    toutMontrer()
    rendre()
    const bouton = () => within(entete('Relance')).getByRole('button', { name: 'Relance' })
    await user.click(bouton())
    expect(noms()).toEqual(['Charlie', 'Bravo', 'Alpha'])
    await user.click(bouton())
    expect(noms()).toEqual(['Bravo', 'Charlie', 'Alpha'])
  })

  it('Prochaine action se trie en 1 clic : les retards d’abord, le plus ancien en tête', async () => {
    const user = userEvent.setup()
    rendre([
      lead(1, { nom: 'Rien' }),
      lead(2, { nom: 'Passe', relance_date: '2020-01-02' }),
      lead(3, { nom: 'Tard', touche_en_retard: true }),
    ])
    await user.click(within(entete('Prochaine action')).getByRole('button'))
    expect(noms()).toEqual(['Passe', 'Tard', 'Rien'])
    const ligneDe = (nom) => lignes().find((r) => within(r).queryByRole('link', { name: nom }))
    expect(ligneDe('Tard')).toHaveTextContent('En retard')
    // Un rappel manuel dépassé est un retard, avec sa date et son année.
    expect(ligneDe('Passe')).toHaveTextContent('En retard · 2 janv. 2020')
    expect(ligneDe('Rien')).toHaveTextContent('Rien de prévu')
  })

  it('Hiver, Dernier contact, Tags et Actions ne se trient pas', () => {
    toutMontrer()
    rendre()
    for (const label of ['Hiver, MAD', 'Dernier contact', 'Tags', 'Actions']) {
      expect(within(entete(label)).queryByRole('button')).toBeNull()
    }
  })
})

describe('ListView — colonnes cachées', () => {
  it('le menu ne propose pas Nom ni Étape', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    const proposees = screen.getAllByRole('menuitemcheckbox').map((i) => i.textContent.trim())
    expect(proposees).toEqual(ENTETES.filter((e) => !['Nom', 'Étape'].includes(e)))
  })

  it('un ancien choix de colonnes est repris, sans réécrire l’ancienne clé', () => {
    const ancien = JSON.stringify({ order: [], pinned: {}, widths: {}, hidden: { ville: true } })
    localStorage.setItem('taqinor.leads.columns.columnPrefs', ancien)
    rendre()
    expect(entetes()).toEqual(ENTETES.filter((e) => e !== 'Ville'))
    expect(localStorage.getItem('taqinor.leads.columns.columnPrefs')).toBe(ancien)
  })

  it('un ancien « rien de masqué », écrit d’office, donne les colonnes par défaut', () => {
    localStorage.setItem('taqinor.leads.columns.columnPrefs', JSON.stringify({
      order: [], pinned: {}, widths: {}, hidden: {},
    }))
    rendre()
    expect(entetes()).toEqual(PAR_DEFAUT)
  })

  // L5F-298 — la liste sert la date : la colonne revient dans le premier affichage.
  it('compte neuf : « Dernier contact » est montrée, et le nom garde la place libre', () => {
    rendre()
    expect(entetes()).toContain('Dernier contact')
    expect(screen.getByRole('table')).toHaveClass('lv-nom-elastique')
  })

  it('un choix déjà enregistré sans « Dernier contact » reste tel quel', () => {
    const choix = JSON.stringify({
      order: [], pinned: {}, widths: {},
      hidden: { dernier_contact: true, score: true, canal: true, priorite: true, relance: true, tags: true },
    })
    localStorage.setItem(CLE, choix)
    rendre()
    expect(entetes()).toEqual(PAR_DEFAUT.filter((e) => e !== 'Dernier contact'))
    expect(localStorage.getItem(CLE)).toBe(choix)
  })

  it('la date servie (jour du Maroc, année si ce n’est pas la nôtre), « Jamais » pour null, un tiret sans le champ', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-31T12:00:00Z'))
    try {
      rendre([
        lead(1, { dernier_contact_le: '2026-12-18T10:00:00Z' }),
        lead(2, { dernier_contact_le: '2025-12-18T10:00:00Z' }),
        // En juin 2026, le Maroc avait une heure d'avance sur UTC.
        lead(3, { dernier_contact_le: '2026-06-10T23:30:00Z' }),
        lead(4, { dernier_contact_le: null, nb_tentatives: 3 }),
        lead(5, { nb_tentatives: 0 }),
      ])
      const dit = (id) => cellule(document.querySelector(`tr[data-lead-id="${id}"]`), 'Dernier contact').textContent
      expect([1, 2, 3, 4, 5].map(dit)).toEqual(['18 déc.', '18 déc. 2025', '11 juin', 'Jamais', '—'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('décocher « Ville » retire l’en-tête et la cellule, et le choix survit au remontage', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Ville' }))
    await user.keyboard('{Escape}')
    const sansVille = PAR_DEFAUT.filter((e) => e !== 'Ville')
    expect(entetes()).toEqual(sansVille)
    expect(within(lignes()[0]).getAllByRole('cell')).toHaveLength(sansVille.length)
    expect(screen.queryByText('Azurville')).toBeNull()

    cleanup()
    rendre()
    expect(entetes()).toEqual(sansVille)

    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Réinitialiser les colonnes' }))
    expect(entetes()).toEqual(PAR_DEFAUT)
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

describe('ListView — « Tout sélectionner » et groupes repliés', () => {
  // La sélection réelle (toggleAll de la page), tenue par un parent minimal.
  function AvecSelection({ leads }) {
    const [selected, setSelected] = useState(() => new Set())
    return (
      <ListView leads={leads} onRefetch={vi.fn()} selected={selected}
        onToggleSelect={(id) => setSelected((s) => toggleId(s, id))}
        onToggleAll={(ids) => setSelected((s) => toggleAll(s, ids))} />
    )
  }
  const cochees = () => lignes().filter((r) => r.classList.contains('lv-row-selected'))

  it('ne coche que les 4 lignes dépliées, jamais les 6 d’un groupe replié', async () => {
    localStorage.setItem('taqinor.leads.listGroup', 'stage')
    const leads = Array.from({ length: 10 }, (_, i) => lead(i + 1, {
      stage: PIPELINE_STAGES[i < 4 ? 0 : 1],
    }))
    render(
      <Provider store={magasin()}>
        <ThemeProvider>
          <MemoryRouter><ConfirmProvider><AvecSelection leads={leads} /></ConfirmProvider></MemoryRouter>
        </ThemeProvider>
      </Provider>,
    )
    const user = userEvent.setup()
    const groupe = () => screen.getAllByRole('row').filter((r) => r.classList.contains('lv-group'))[1]
    await user.click(within(groupe()).getByRole('button', { expanded: true }))
    const tout = screen.getByRole('checkbox', { name: 'Tout sélectionner' })
    await user.click(tout)
    expect(tout).toBeChecked()

    await user.click(within(groupe()).getByRole('button', { expanded: false }))
    expect(lignes()).toHaveLength(10)
    expect(cochees()).toHaveLength(4)
  })
})

describe('ListView — « Charger plus »', () => {
  it('les lignes de l’écran d’abord, 200 juste après, puis le reste au clic', async () => {
    const user = userEvent.setup()
    rendre(Array.from({ length: 205 }, (_, i) => lead(i + 1)))
    expect(document.querySelectorAll('tr.lv-row')).toHaveLength(Math.ceil(window.innerHeight / 36))
    await toutPose()
    await user.click(screen.getByText('Voir les 5 autres sans rien de prévu'))
    expect(document.querySelectorAll('tr.lv-row')).toHaveLength(205)
    expect(screen.queryByText(/Charger plus|Voir les/)).toBeNull()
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
    expect(largeurs()).toHaveLength(PAR_DEFAUT.length + 1)
    for (const l of largeurs()) expect(l).toMatch(/^\d+px$/)
    expect([...table().children].map((n) => n.tagName)).toEqual(['COLGROUP', 'THEAD', 'TBODY'])
  })

  it('les colonnes masquables disparaissent : en-têtes, cellules, largeurs et étendues suivent', async () => {
    const user = userEvent.setup()
    toutMontrer()
    rendre()
    const gardees = ['Nom', 'Étape']
    for (const label of ENTETES.filter((e) => !gardees.includes(e))) await cacher(user, label)
    expect(entetes()).toEqual(gardees)
    for (const ligne of lignes()) {
      expect(within(ligne).getAllByRole('cell')).toHaveLength(gardees.length)
    }
    expect(largeurs()).toHaveLength(gardees.length)
    expect(localStorage.getItem(CLE)).not.toBeNull()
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

  it('la colonne Nom est épinglée, en-tête et cellules', () => {
    rendre()
    expect(entete('Nom')).toHaveClass('lv-sticky-name')
    for (const ligne of lignes()) expect(cellule(ligne, 'Nom')).toHaveClass('lv-sticky-name')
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
      // Comme le vrai : une première mesure dès l'observation.
      observe(cible) { if (cible.tagName === 'THEAD') { remesurer = this.rappel; remesurer() } }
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

describe('ListView — le nom prend la place', () => {
  it('le nom complet est en infobulle et son texte peut se couper seul', () => {
    rendre([lead(1, { nom: 'Omar Démonstration' })])
    const lien = lignes()[0].querySelector('.lv-lead-name')
    expect(lien).toHaveAttribute('title', 'Omar Démonstration')
    expect(lien.querySelector('.lv-nom-texte')).toHaveTextContent('Omar Démonstration')
  })

  it('la colonne « Nom » est élastique, sauf quand des colonnes ajoutées la serreraient', () => {
    rendre()
    expect(screen.getByRole('table')).toHaveClass('lv-nom-elastique')
    cleanup()
    toutMontrer()
    rendre()
    expect(screen.getByRole('table')).not.toHaveClass('lv-nom-elastique')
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
    lead(1, { nom: 'Bravo', ville: 'Azurville', devis: [{ total_ttc: '1000', retenu: true }] }),
    lead(2, { nom: 'Alpha', ville: 'Cèdreville', devis: [{ total_ttc: '2500', retenu: true }] }),
  ]

  it('liste lue en partie : le titre de groupe n’écrit ni nombre ni montant', async () => {
    const user = userEvent.setup()
    rendre(MEME_ETAPE(), {}, false)
    await user.click(screen.getByText('Par étape'))
    const groupe = table().querySelector('tr.lv-group')
    expect(groupe.textContent).not.toContain('MAD')
    expect(groupe.querySelector('.lv-group-count')).toBeNull()
  })

  it('le tri actif s’applique dans le groupe, dont la rangée affiche le montant', async () => {
    const user = userEvent.setup()
    rendre(MEME_ETAPE())
    await user.click(screen.getByText('Par étape'))
    const groupe = table().querySelector('tr.lv-group')
    expect(groupe.querySelector('.lv-group-total').textContent).toBe(formatMAD(3500))
    await user.click(within(entete('Ville')).getByRole('button'))
    expect(noms()).toEqual(['Bravo', 'Alpha'])
    await user.click(within(entete('Nom')).getByRole('button'))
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
    // Cliqué alors que seules les lignes de l'écran sont posées : tout le palier est pris.
    expect(onToggleAll.mock.calls[0][0]).toHaveLength(200)
    await toutPose()
    await user.click(screen.getByText('Voir 1 autre sans rien de prévu'))
    expect(montees()).toHaveLength(201)
    expect(onRefetch).not.toHaveBeenCalled()
    expect(reseau).not.toHaveBeenCalled()
    reseau.mockRestore()
    await user.click(entete('Nom').querySelector('button.lv-th-btn'))
    expect(montees()).toHaveLength(200)
  }, 120000)

  it('par étape : le compteur reste le total réel, seules les lignes sont bornées', async () => {
    localStorage.setItem('taqinor.leads.listGroup', 'stage')
    const user = userEvent.setup()
    rendre(BEAUCOUP())
    await toutPose()
    expect(document.querySelector('.lv-group-count').textContent).toBe('201')
    expect(montees()).toHaveLength(200)
    await user.click(screen.getByText('Charger plus (1 restant)'))
    expect(montees()).toHaveLength(201)
  }, 120000)

  it('un changement de filtre, d’ordre global ou de groupe repart du premier palier', async () => {
    const user = userEvent.setup()
    const toutes = Array.from({ length: 202 }, (_, i) => lead(i + 1))
    const filtrees = toutes.slice(1)
    const { changer } = rendre(toutes)
    const deplier = async (total) => {
      await user.click(screen.getByText(/^(Charger plus|Voir (les|1) )/))
      expect(montees()).toHaveLength(total)
    }

    // Le tableau reconnaît un filtre à sa propriété `filtres` : des lignes en moins seules ne remettent pas le plafond (L5F-124).
    const filtre = { filtres: { ville: 'Ville inventée' } }
    await deplier(202)
    changer(filtrees, filtre)
    expect(montees()).toHaveLength(200)

    await deplier(201)
    changer(filtrees, { ...filtre, tri: 'ancien' })
    expect(montees()).toHaveLength(200)

    await deplier(201)
    await user.click(screen.getByText('Par étape'))
    expect(montees()).toHaveLength(200)
  }, 180000)
})

// Les tableaux de 200 lignes ne montrent que les quatre colonnes obligatoires : le reste n'est pas regardé ici.
const colonnesReduites = () => localStorage.setItem('taqinor.leads.columns.columnPrefs', JSON.stringify({
  order: [], pinned: {}, widths: {},
  hidden: Object.fromEntries(['score', 'telephone', 'ville', 'facture', 'canal', 'owner', 'priorite', 'next_activity', 'tags']
    .map((id) => [id, true])),
}))
const page = (props) => (
  <Provider store={magasin()}>
    <ThemeProvider>
      <MemoryRouter><ConfirmProvider><ListView onRefetch={vi.fn()} {...props} /></ConfirmProvider></MemoryRouter>
    </ThemeProvider>
  </Provider>
)

describe('ListView — le plafond reste en place quand un lead change', () => {
  const montees = () => document.querySelectorAll('tr.lv-row').length
  // Deux de plus que le palier : les lignes au-delà se comptent sans en monter 400.
  const fiches = Array.from({ length: 202 }, (_, i) => lead(i + 1))

  it('les lignes au-delà de 200 restent montées après un changement d’étape ; filtre, ordre et groupe repartent à 200', async () => {
    colonnesReduites()
    const filtres = { q: '' }
    const vue = render(page({ leads: fiches, filtres }))
    const encore = () => fireEvent.click(screen.getByText(/^(Charger plus \(2 restants\)|Voir les 2 autres)/))
    await toutPose()
    encore()
    expect(montees()).toBe(202)

    const changees = fiches.map((f) => (f.id === 3 ? { ...f, stage: PIPELINE_STAGES[1] } : f))
    vue.rerender(page({ leads: changees, filtres }))
    expect(montees()).toBe(202)

    vue.rerender(page({ leads: changees, filtres: { q: 'Fiche' } }))
    expect(montees()).toBe(200)
    encore()
    vue.rerender(page({ leads: changees, filtres: { q: 'Fiche' }, tri: 'ancien' }))
    expect(montees()).toBe(200)
    encore()
    fireEvent.click(screen.getByText('Par étape'))
    // 201 à la première étape, coupés à 200, et celui qui a changé d'étape.
    expect(montees()).toBe(201)
  }, 180000)
})

describe('ListView — retour à la ligne de départ', () => {
  const FICHES = () => Array.from({ length: 250 }, (_, i) => lead(i + 1, {
    nom: `Fiche ${String(i + 1).padStart(3, '0')}`,
  }))
  const ligne = (id) => document.querySelector(`tr.lv-row[data-lead-id="${id}"]`)
  const reperees = () => [...document.querySelectorAll('tr.lv-row-repere')].map((r) => r.dataset.leadId)
  const defile = vi.fn()
  // La fenêtre fait 768 px : le tableau en occupe 600, l'en-tête 40 ; chaque ligne est posée à `haut`.
  let haut = 0
  beforeEach(() => {
    haut = 2000
    defile.mockClear()
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function noter() { defile(this.dataset.leadId) })
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function cadre() {
      if (this.matches('.lv-wrap')) return new DOMRect(0, 100, 900, 600)
      if (this.matches('thead')) return new DOMRect(0, 100, 900, 40)
      return this.matches('tr.lv-row') ? new DOMRect(0, haut, 900, 50) : new DOMRect()
    })
  })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  // Fiche ouverte depuis une ligne, puis la même liste avec d'autres props.
  const partirDe = (id) => {
    const vue = render(page({ leads: TROIS(), filtres: { q: '' } }))
    fireEvent.click(ligne(id))
    vue.rerender(page({ leads: TROIS(), filtres: { q: '' }, ficheOuverte: true }))
    return (props) => vue.rerender(page({ leads: TROIS(), filtres: { q: '' }, ...props }))
  }
  const sansLe2 = () => TROIS().filter((l) => l.id !== 2)

  it('après la fiche en pleine page : même tri, ligne montée, à l’écran et repérée 2 s', () => {
    vi.useFakeTimers()
    colonnesReduites()
    rendre(FICHES(), { onOpenLead: vi.fn() })
    act(() => { vi.advanceTimersByTime(40) })
    fireEvent.click(entete('Nom').querySelector('button.lv-th-btn'))
    fireEvent.click(screen.getByText('Charger plus (50 restants)'))
    fireEvent.click(ligne(240))
    expect(reperees()).toEqual([])

    cleanup()
    rendre(FICHES(), { onOpenLead: vi.fn() })
    expect(entete('Nom')).toHaveAttribute('aria-sort', 'ascending')
    expect(reperees()).toEqual(['240'])
    expect(defile.mock.calls).toEqual([['240']])
    act(() => { vi.advanceTimersByTime(1900) })
    expect(reperees()).toEqual(['240'])
    act(() => { vi.advanceTimersByTime(200) })
    expect(reperees()).toEqual([])

    // Le repère a servi : un nouveau montage ne le repose pas.
    cleanup()
    rendre([lead(240), lead(1)], { onOpenLead: vi.fn() })
    expect(ligne(240)).not.toBeNull()
    expect(reperees()).toEqual([])
  }, 180000)

  it('rien n’est repéré tant que la fiche est ouverte', () => {
    rendre(TROIS(), { onOpenLead: vi.fn() })
    fireEvent.click(ligne(2))
    cleanup()
    rendre(TROIS(), { ficheOuverte: true })
    expect(reperees()).toEqual([])
    cleanup()
    rendre(TROIS())
    expect(reperees()).toEqual(['2'])
  })

  it.each([
    ['au milieu du tableau', 300, []],
    ['sous le bas du tableau', 690, [['2']]],
    ['cachée par l’en-tête', 90, [['2']]],
  ])('ligne de départ %s : repérée, et la page ne défile que si elle n’est pas visible', (_cas, position, attendu) => {
    haut = position
    partirDe(2)({})
    expect(reperees()).toEqual(['2'])
    expect(defile.mock.calls).toEqual(attendu)
  })

  it('le lead a quitté la vue : sa réapparition ne fait plus rien', () => {
    const montrer = partirDe(2)
    montrer({ leads: sansLe2() })
    montrer({})
    expect(ligne(2)).not.toBeNull()
    expect(reperees()).toEqual([])
    expect(defile).not.toHaveBeenCalled()
  })

  it('liste encore en chargement : la ligne est attendue, puis amenée une seule fois', () => {
    const montrer = partirDe(2)
    montrer({ leads: sansLe2(), listeComplete: false })
    montrer({ listeComplete: false })
    expect(reperees()).toEqual(['2'])
    montrer({ leads: TROIS().map((l) => ({ ...l, score: 1 })) })
    expect(defile.mock.calls).toEqual([['2']])
  })

  it.each([
    ['le filtre', () => ({ filtres: { q: 'a' } })],
    ['l’ordre', () => ({ tri: 'ancien' })],
    ['le tri de colonne', () => { fireEvent.click(entete('Nom').querySelector('button.lv-th-btn')); return {} }],
    ['le groupe', () => { fireEvent.click(screen.getByText('Par étape')); return {} }],
  ])('%s change pendant le chargement : le retour est abandonné', (_quoi, changer) => {
    const montrer = partirDe(2)
    montrer({ leads: sansLe2(), listeComplete: false })
    const props = changer()
    montrer({ leads: sansLe2(), listeComplete: false, ...props })
    montrer({ ...props })
    expect(ligne(2)).not.toBeNull()
    expect(reperees()).toEqual([])
    expect(defile).not.toHaveBeenCalled()
  })

  it('« Charger plus » pendant le chargement : le retour est abandonné', () => {
    colonnesReduites()
    sessionStorage.setItem('taqinor.leads.listRetour', '1000')
    const deux = Array.from({ length: 201 }, (_, i) => lead(i + 1))
    const vue = render(page({ leads: deux, listeComplete: false }))
    fireEvent.click(screen.getByText('Voir 1 autre sans rien de prévu'))
    vue.rerender(page({ leads: [lead(1000), ...deux] }))
    expect(ligne(1000)).not.toBeNull()
    expect(reperees()).toEqual([])
  }, 60000)

  it('ligne dans un groupe replié : rouvrir le groupe plus tard ne fait pas défiler', () => {
    localStorage.setItem('taqinor.leads.listGroup', 'stage')
    const montrer = partirDe(2)
    const basculer = () => fireEvent.click(document.querySelectorAll('.lv-group-toggle')[1])
    basculer()
    expect(ligne(2)).toBeNull()
    montrer({})
    basculer()
    montrer({ leads: TROIS().map((l) => ({ ...l, score: 1 })) })
    expect(ligne(2)).not.toBeNull()
    expect(reperees()).toEqual([])
    expect(defile).not.toHaveBeenCalled()
  })
})

describe('ListView — ligne au clavier', () => {
  const monterUne = (props = {}) => {
    const onOpenLead = vi.fn()
    const fiche = lead(1, { nom: 'Delta', stage: PIPELINE_STAGES[2] })
    rendre([fiche], { onOpenLead, ...props })
    return { onOpenLead, fiche, ligne: lignes()[0] }
  }

  it('la ligne est focalisable ; Entrée et Espace ouvrent la fiche, pas une autre touche', async () => {
    const user = userEvent.setup()
    const { onOpenLead, fiche, ligne } = monterUne()
    expect(ligne).toHaveAttribute('tabindex', '0')
    ligne.focus()
    await user.keyboard('a')
    expect(onOpenLead).not.toHaveBeenCalled()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onOpenLead.mock.calls).toEqual([[fiche], [fiche]])
  })

  it('Espace sur la ligne ouvre la fiche sans faire défiler la page', () => {
    const { onOpenLead, ligne } = monterUne()
    const espace = createEvent.keyDown(ligne, { key: ' ' })
    fireEvent(ligne, espace)
    expect(onOpenLead).toHaveBeenCalledTimes(1)
    expect(espace.defaultPrevented).toBe(true)
  })

  it('le nom est un lien qui ouvre la fiche une seule fois, à la souris comme au clavier', async () => {
    const user = userEvent.setup()
    const { onOpenLead } = monterUne()
    const nom = screen.getByRole('link', { name: 'Delta' })
    await user.click(nom)
    expect(onOpenLead).toHaveBeenCalledTimes(1)
    nom.focus()
    await user.keyboard('{Enter}')
    expect(onOpenLead).toHaveBeenCalledTimes(2)
  })

  it('une touche partie d’un contrôle de la ligne n’ouvre pas la fiche', () => {
    toutMontrer()
    const { onOpenLead } = monterUne({ onToggleSelect: vi.fn() })
    for (const controle of [
      screen.getByRole('checkbox', { name: 'Sélectionner Delta' }),
      screen.getByRole('button', { name: 'Actions du lead' }),
    ]) {
      fireEvent.keyDown(controle, { key: 'Enter' })
      fireEvent.keyDown(controle, { key: ' ' })
    }
    expect(onOpenLead).not.toHaveBeenCalled()
  })

  it('« Marquer perdu » reste sur la ligne, sauf fiche déjà perdue', () => {
    toutMontrer()
    monterUne({ onMarkPerdu: vi.fn() })
    expect(screen.getByRole('button', { name: 'Marquer perdu' })).toBeInTheDocument()
    cleanup()
    rendre([lead(1, { perdu: true })], { onMarkPerdu: vi.fn() })
    expect(screen.queryByRole('button', { name: 'Marquer perdu' })).toBeNull()
  })
})

describe('ListView — garde d’étape sur la cellule Stade', () => {
  async function ouvrirStade(user, ligne) {
    await user.click(within(cellule(ligne, 'Étape')).getByRole('button'))
    return within(cellule(ligne, 'Étape')).getByRole('combobox')
  }
  const monterEtape = () => {
    const onInlineSave = vi.fn(() => Promise.resolve())
    const fiche = lead(1, { nom: 'Delta', stage: PIPELINE_STAGES[2] })
    rendre([fiche], { onInlineSave })
    return { onInlineSave, fiche }
  }
  async function choisir(user, cible) {
    const liste = await ouvrirStade(user, lignes()[0])
    await user.selectOptions(liste, cible)
    fireEvent.blur(liste)
  }

  it('chaque ligne propose toutes les étapes et ne grise que la sienne', async () => {
    const user = userEvent.setup()
    rendre(TROIS(), { onInlineSave: vi.fn() })
    for (const fiche of TROIS()) {
      const ligne = lignes().find((r) => r.querySelector('.lv-lead-name').textContent === fiche.nom)
      const liste = await ouvrirStade(user, ligne)
      const options = within(liste).getAllByRole('option')
      expect(options.map((o) => o.textContent))
        .toEqual(PIPELINE_STAGES.map((c) => STAGE_LABELS[c]))
      expect(options.filter((o) => o.disabled).map((o) => o.value)).toEqual([fiche.stage])
      fireEvent.keyDown(liste, { key: 'Escape' })
    }
  })

  it('en arrière : question maison nommant la fiche et les deux étapes ; « Annuler » n’écrit rien', async () => {
    const natif = vi.spyOn(window, 'confirm')
    const user = userEvent.setup()
    const { onInlineSave } = monterEtape()
    await choisir(user, PIPELINE_STAGES[0])
    const question = await screen.findByRole('alertdialog')
    expect(question).toHaveTextContent(
      `Ramener « Delta » de ${STAGE_LABELS[PIPELINE_STAGES[2]]} à ${STAGE_LABELS[PIPELINE_STAGES[0]]} ?`)
    await user.click(within(question).getByRole('button', { name: 'Annuler' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(onInlineSave).not.toHaveBeenCalled()
    expect(natif).not.toHaveBeenCalled()
    natif.mockRestore()
  })

  it('en arrière confirmé : enregistré avec le marqueur confirmeRecul', async () => {
    const user = userEvent.setup()
    const { onInlineSave, fiche } = monterEtape()
    await choisir(user, PIPELINE_STAGES[0])
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Ramener' }))
    await waitFor(() => expect(onInlineSave).toHaveBeenCalledWith(
      fiche, 'stage', PIPELINE_STAGES[0], { confirmeRecul: true, parcRaison: undefined }))
  })

  it('en avant : enregistré sans question', async () => {
    const user = userEvent.setup()
    const { onInlineSave, fiche } = monterEtape()
    await choisir(user, PIPELINE_STAGES[3])
    await waitFor(() => expect(onInlineSave).toHaveBeenCalledWith(
      fiche, 'stage', PIPELINE_STAGES[3], { confirmeRecul: false, parcRaison: undefined }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})

describe('ListView — « ne plus contacter » se lit sur la ligne', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([['au bureau', false], ['au téléphone', true]])(
    '%s : les mots, « Appeler » reste, aucun WhatsApp', (_ou, telephone) => {
      vi.stubGlobal('matchMedia', (requete) => ({
        matches: telephone, media: requete, addEventListener() {}, removeEventListener() {},
      }))
      const numero = '06 00 00 00 09'
      rendre([
        lead(1, { nom: 'Delta', telephone: numero, whatsapp: numero, ne_plus_contacter: true }),
        lead(2, { nom: 'Echo', telephone: numero, whatsapp: numero }),
      ])
      const ligneDe = (nom) => within(screen.getByRole('link', { name: nom }).closest('tr'))
      expect(ligneDe('Delta').getByText('Ne plus contacter')).toBeInTheDocument()
      expect(ligneDe('Delta').getAllByRole('link', { name: 'Appeler Delta' }).length).toBeGreaterThan(0)
      expect(ligneDe('Delta').queryByRole('link', { name: 'WhatsApp Delta' })).toBeNull()
      expect(ligneDe('Echo').queryByText('Ne plus contacter')).toBeNull()
    })
})

describe('ListView — « rappel demandé » se lit sur la ligne', () => {
  afterEach(() => vi.unstubAllGlobals())

  it.each([['au bureau', false], ['au téléphone', true]])(
    '%s : les mots restent quand une action est prévue, jamais sur un perdu', (_ou, telephone) => {
      vi.stubGlobal('matchMedia', (requete) => ({
        matches: telephone, media: requete, addEventListener() {}, removeEventListener() {},
      }))
      const prevue = { state: 'today', summary: 'Visite inventée', due_date: '2026-06-10' }
      rendre([
        lead(1, { nom: 'Delta', contact_preference: 'phone_ok', next_activity: prevue }),
        lead(2, { nom: 'Echo', next_activity: prevue }),
        lead(3, { nom: 'Fox', contact_preference: 'phone_ok', perdu: true, statut: 'perdu' }),
      ], { filters: { showPerdus: true } })
      const ligneDe = (nom) => within(screen.getByRole('link', { name: new RegExp(nom) }).closest('tr'))
      expect(ligneDe('Delta').getByText('☎ Rappel demandé')).toBeInTheDocument()
      expect(ligneDe('Echo').queryByText('☎ Rappel demandé')).toBeNull()
      expect(ligneDe('Fox').queryByText('☎ Rappel demandé')).toBeNull()
    })
})

describe('ListView — le nom est un lien vers la fiche', () => {
  const auTelephone = () => vi.stubGlobal('matchMedia', (requete) => ({
    matches: true, media: requete, addEventListener() {}, removeEventListener() {},
  }))
  afterEach(() => vi.unstubAllGlobals())

  it.each([['au bureau', () => {}], ['au téléphone', auTelephone]])(
    '%s : clic simple = ouverture rapide, clic modifié ou du milieu = onglet', (_ou, poser) => {
      poser()
      const onOpenLead = vi.fn()
      rendre([lead(1, { nom: 'Delta' })], { onOpenLead })
      const lien = screen.getByRole('link', { name: 'Delta' })
      expect(lien).toHaveAttribute('href', '/crm/leads/1')

      const simple = createEvent.click(lien)
      fireEvent(lien, simple)
      expect(simple.defaultPrevented).toBe(true)
      expect(onOpenLead).toHaveBeenCalledTimes(1)

      for (const touche of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }]) {
        const clic = createEvent.click(lien, touche)
        fireEvent(lien, clic)
        expect(clic.defaultPrevented).toBe(false)
      }
      const milieu = new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 })
      fireEvent(lien, milieu)
      expect(milieu.defaultPrevented).toBe(false)
      expect(onOpenLead).toHaveBeenCalledTimes(1)
    })
})

describe('ListView — appeler depuis la cellule Lead', () => {
  const NUMERO = '06 00 00 00 09'

  it('liens tel et WhatsApp avec icône ; le clic n’ouvre pas la fiche', async () => {
    const user = userEvent.setup()
    const onOpenLead = vi.fn()
    rendre([lead(1, { nom: 'Delta', telephone: NUMERO, whatsapp: NUMERO })], { onOpenLead })
    const dans = within(cellule(lignes()[0], 'Nom'))
    const appel = dans.getByRole('link', { name: 'Appeler Delta' })
    const message = dans.getByRole('link', { name: 'WhatsApp Delta' })
    expect(appel).toHaveAttribute('href', telHref(NUMERO))
    expect(message).toHaveAttribute('href', waHref(NUMERO))
    for (const lien of [appel, message]) {
      expect(lien.querySelector('svg')).not.toBeNull()
      expect(lien.closest('.m-hide')).toBeNull()
      lien.addEventListener('click', (e) => e.preventDefault())
      await user.click(lien)
    }
    expect(onOpenLead).not.toHaveBeenCalled()
  })

  it('sans numéro, aucun lien de contact', () => {
    rendre([lead(1)])
    expect(within(lignes()[0]).queryByRole('link', { name: /Appeler|WhatsApp/ })).toBeNull()
  })
})

describe('ListView — canal ajouté dans les Paramètres', () => {
  afterEach(() => { delete crmApi.getCanaux })
  const servirCanaux = () => {
    crmApi.getCanaux = vi.fn(() => Promise.resolve({ data: [
      { cle: 'zone_pilote', libelle: 'Zone pilote', ordre: 50, archived: false },
    ] }))
  }

  it('la cellule dit son nom et le tri « Canal » le classe à ce nom', async () => {
    servirCanaux()
    toutMontrer()
    rendre([lead(1, { nom: 'Ajoute', canal: 'zone_pilote' }), lead(2, { nom: 'Ancien', canal: CANAL })])
    await waitFor(() => expect(
      cellule(lignes().find((r) => within(r).queryByRole('link', { name: 'Ajoute' })), 'Canal'),
    ).toHaveTextContent('Zone pilote'))

    fireEvent.click(within(entete('Canal')).getByRole('button'))
    expect(noms()).toEqual(['Ancien', 'Ajoute'])
  })
})

describe('ListView — « À traiter » sous quatre titres', () => {
  const titres = () => [...document.querySelectorAll('tr.lv-titre')].map((t) => t.textContent)
  const montees = () => document.querySelectorAll('tr.lv-row').length
  const QUATRE = () => [
    lead(1, { nom: 'Plus', relance_date: '2099-01-01' }),
    lead(2, { nom: 'Rien' }),
    lead(3, { nom: 'Retard', relance_date: '2026-09-01', touche_en_retard: true }),
    lead(4, { nom: 'Jour', relance_date: todayLocalIso() }),
  ]

  it('un titre par groupe non vide, dans l’ordre, et chaque fiche une seule fois', () => {
    rendre(QUATRE())
    expect(titres()).toEqual([
      'En retard · 1', 'Aujourd\'hui · 1', 'Rien de prévu · 1', 'Plus tard · 1',
    ])
    expect(noms()).toEqual(['Retard', 'Jour', 'Rien', 'Plus'])
    cleanup()
    rendre([lead(2), lead(5)])
    expect(titres()).toEqual(['Rien de prévu · 2'])
  })

  it('les titres disparaissent dès qu’on trie ou qu’on groupe autrement', () => {
    rendre(QUATRE())
    fireEvent.click(entete('Nom').querySelector('button.lv-th-btn'))
    expect(titres()).toEqual([])
    cleanup()
    sessionStorage.clear()
    rendre(QUATRE(), { tri: 'ancien' })
    expect(titres()).toEqual([])
    cleanup()
    // « Le plus récent d’abord » : le tableau n'est plus rangé par urgence.
    rendre(QUATRE(), { tri: 'recent' })
    expect(titres()).toEqual([])
    cleanup()
    // L5F-164 — « Dernier contact » : sans titres, les « Jamais » en tête.
    rendre([
      lead(1, { nom: 'Recent', dernier_contact_le: '2026-12-20T09:00:00Z' }),
      lead(2, { nom: 'Jamais', dernier_contact_le: null }),
      lead(3, { nom: 'Vieux', dernier_contact_le: '2025-11-05T09:00:00Z' }),
    ], { tri: 'contact' })
    expect(titres()).toEqual([])
    expect(noms()).toEqual(['Jamais', 'Vieux', 'Recent'])
    cleanup()
    rendre(QUATRE())
    fireEvent.click(screen.getByText('Par étape'))
    expect(titres()).toEqual([])
  })

  it('une colonne triée est dite à la page ; un tri choisi au pied ou une vue la retire', () => {
    const onTriColonne = vi.fn()
    const base = { onTriColonne, razTri: 0, filtres: { vue: '' } }
    const { changer } = rendre(QUATRE(), base)
    const trierParNom = () => fireEvent.click(entete('Nom').querySelector('button.lv-th-btn'))
    trierParNom()
    expect(onTriColonne).toHaveBeenLastCalledWith('Nom')
    expect(titres()).toEqual([])
    changer(QUATRE(), { ...base, razTri: 1 })
    expect(onTriColonne).toHaveBeenLastCalledWith(null)
    expect(titres()).toHaveLength(4)
    trierParNom()
    changer(QUATRE(), { ...base, razTri: 1, filtres: { vue: 'a_traiter' } })
    expect(onTriColonne).toHaveBeenLastCalledWith(null)
    expect(titres()).toHaveLength(4)
  })

  it('les fiches hors « À traiter » passent après, sous leur propre titre', () => {
    rendre([lead(1, { is_archived: true }), lead(2)])
    expect(titres()).toEqual(['Rien de prévu · 1', 'Hors « À traiter » · 1'])
    cleanup()
    rendre([lead(1, { is_archived: true })])
    expect(titres()).toEqual([])
    expect(montees()).toBe(1)
  })

  it('le plafond compte les fiches, pas les titres, et chaque groupe annonce son reste', async () => {
    colonnesReduites()
    const fiches = Array.from({ length: 203 }, (_, i) => lead(i + 1, i < 150
      ? { relance_date: '2026-09-01', touche_en_retard: true } : {}))
    render(page({ leads: fiches }))
    await toutPose()
    expect(titres()).toEqual(['En retard · 150', 'Rien de prévu · 53'])
    fireEvent.click(screen.getByText('Voir les 3 autres sans rien de prévu'))
    expect(montees()).toBe(203)
  }, 180000)

  it('au retour, une fiche rangée au-delà du plafond est montée et repérée', () => {
    colonnesReduites()
    sessionStorage.setItem('taqinor.leads.listRetour', '1')
    // La fiche 1 n'a rien de prévu : ses 200 voisines en retard passent devant.
    const fiches = [lead(1), ...Array.from({ length: 200 }, (_, i) => lead(i + 2, {
      relance_date: '2026-09-01', touche_en_retard: true,
    }))]
    render(page({ leads: fiches }))
    expect(document.querySelector('tr.lv-row-repere')?.dataset.leadId).toBe('1')
  }, 180000)
})

describe('ListView — rappel dépassé : l’action d’abord, puis la date en court', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-28T11:00:00Z')) })
  afterEach(() => { vi.useRealTimers() })

  it.each([
    ['sans nombre de jours', {}, 'RappelerEn retard · 7 déc.'],
    ['avec la pastille', { jours_ouvres_retard: 6 }, 'En retard de 6 jours ouvrés6 jRappelerEn retard · 7 déc.'],
  ])('%s', (_, champs, texte) => {
    rendre([lead(1, { stage: CONTACTED_STAGE, relance_date: '2026-12-07', ...champs })])
    expect(lignes()[0].querySelector('.lv-quoi').textContent).toBe(texte)
  })
})

describe('ListView — la règle de « Prochaine action » (prochaineActionListe)', () => {
  const lead = (champs) => ({ id: 1, stage: CONTACTED_STAGE, ...champs })
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-28T11:00:00Z')) })
  afterEach(() => { vi.useRealTimers() })

  it('retard : le nombre servi, jamais un nombre recompté depuis la date', () => {
    // Touche de cadence : `relance_date` recopie son jour, aucune date à écrire.
    const touche = { relance_date: '2026-12-01', prochaine_touche_at: '2026-12-01T09:00:00Z', touche_en_retard: true }
    expect(prochaineActionListe(lead({ ...touche, jours_ouvres_retard: 7 })))
      .toEqual({ etat: 'retard', date: 'En retard', action: 'Rappeler', jours: 7 })
    expect(prochaineActionListe(lead(touche)).jours).toBeNull()
  })

  it('rappel manuel dépassé : sa date toujours, le nombre seulement s’il est servi', () => {
    const rappel = { relance_date: '2026-12-07' }
    expect(prochaineActionListe(lead(rappel)))
      .toEqual({ etat: 'retard', date: 'En retard · 7 déc.', rappel: '7 déc.', action: 'Rappeler', jours: null })
    expect(prochaineActionListe(lead({ ...rappel, touche_en_retard: true, jours_ouvres_retard: 15 })))
      .toEqual({ etat: 'retard', date: 'En retard · 7 déc.', rappel: '7 déc.', action: 'Rappeler', jours: 15 })
  })

  it('retard tombé un jour férié (0 jour ouvré) : sa date, faute de nombre', () => {
    const ferie = { prochaine_touche_at: '2026-12-25T09:00:00Z', touche_en_retard: true, jours_ouvres_retard: 0,
      next_activity: { state: 'overdue', summary: 'Relance', due_date: '2026-12-25' } }
    expect(prochaineActionListe(lead(ferie)))
      .toMatchObject({ etat: 'retard', date: 'En retard · 25 déc.', rappel: '25 déc.', jours: null })
  })

  it("aujourd'hui, avec l'heure du Maroc ; une touche passée non dite en retard s'y range sans heure", () => {
    expect(prochaineActionListe(lead({ prochaine_touche_at: '2026-12-28T14:00:00Z' })).date)
      .toBe("Aujourd'hui à 14:00")
    expect(prochaineActionListe(lead({ prochaine_touche_at: '2026-12-26T14:00:00Z' })))
      .toMatchObject({ etat: 'jour', date: "Aujourd'hui" })
  })

  it('demain, une date en clair, rien de prévu', () => {
    expect(prochaineActionListe(lead({ relance_date: '2026-12-29' })).date).toBe('Demain')
    expect(prochaineActionListe(lead({ relance_date: '2027-01-04' })).date).toBe('Lun. 4 janv.')
    expect(prochaineActionListe(lead({}))).toEqual({ etat: 'rien', date: 'Rien de prévu', action: null, jours: null })
  })

  it("l'action suit l'étape ; le résumé de l'activité l'emporte quand l'échéance est la sienne", () => {
    expect(prochaineActionListe(lead({ stage: NEW_STAGE, relance_date: '2026-12-28' })).action).toBe('Premier appel')
    expect(prochaineActionListe(lead({ stage: SIGNED_STAGE, relance_date: '2026-12-28' })).action).toBeNull()
    expect(prochaineActionListe(lead({ next_activity: { due_date: '2026-12-29', summary: 'Visite technique' } })).action)
      .toBe('Visite technique')
  })

  it('tri : retard, puis aujourd\'hui, puis plus tard, puis rien de prévu en dernier', () => {
    const tous = [
      lead({ id: 'rien' }), lead({ id: 'plus', relance_date: '2027-01-04' }),
      lead({ id: 'jour', relance_date: '2026-12-28' }), lead({ id: 'retard', touche_en_retard: true }),
    ]
    expect([...tous].sort(comparerProchaineAction).map((l) => l.id)).toEqual(['retard', 'jour', 'rien', 'plus'])
  })
})

describe('ListView — un rappel manuel dépassé est un retard', () => {
  let avant
  beforeEach(() => {
    avant = window.matchMedia
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-28T11:00:00Z'))
  })
  afterEach(() => { window.matchMedia = avant; vi.useRealTimers() })
  const FICHES = () => [
    lead(1, { nom: 'Vieux', stage: CONTACTED_STAGE, relance_date: '2026-12-07' }),
    lead(2, { nom: 'Juin', stage: CONTACTED_STAGE, relance_date: '2026-06-01' }),
  ]
  const ligneDe = (nom) => lignes().find((r) => within(r).queryByRole('link', { name: nom }))

  it.each([['au bureau', false], ['au téléphone', true]])('%s : « En retard » avec la date', (_, telephone) => {
    mockMatchMedia(telephone)
    rendre(FICHES())
    expect([...document.querySelectorAll('tr.lv-titre')].map((t) => t.textContent)).toEqual(['En retard · 2'])
    expect(ligneDe('Vieux')).toHaveTextContent('RappelerEn retard · 7 déc.')
    expect(ligneDe('Juin')).toHaveTextContent('RappelerEn retard · 1 juin')
  })

  it('avec un nombre de jours servi, la ligne garde la date à côté de la pastille', () => {
    rendre([lead(1, {
      nom: 'Vieux', stage: CONTACTED_STAGE, relance_date: '2026-12-07', jours_ouvres_retard: 15,
    })])
    expect(ligneDe('Vieux')).toHaveTextContent('15 j')
    expect(ligneDe('Vieux')).toHaveTextContent('RappelerEn retard · 7 déc.')
  })

  it('la colonne « Relance » écrit la date en retard', () => {
    toutMontrer()
    rendre(FICHES())
    const date = within(ligneDe('Vieux')).getByText(formatDate('2026-12-07'))
    expect(date).toHaveClass('lv-relance-late')
  })
})

describe('ListView — « Colonnes » au téléphone', () => {
  let avant
  beforeEach(() => { avant = window.matchMedia; mockMatchMedia(true) })
  afterEach(() => { window.matchMedia = avant })

  it('ne propose que les choix qui changent la ligne du téléphone', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    const proposees = screen.getAllByRole('menuitemcheckbox').map((i) => i.textContent.trim())
    expect(proposees).toEqual(['Actions'])
  })

  it('sans rien cocher, la ligne porte WhatsApp, Appeler et « ⋯ » sur un seul rang ; la croix est dans le menu', async () => {
    const user = userEvent.setup()
    const onMarkPerdu = vi.fn(() => Promise.resolve())
    rendre([lead(1, { telephone: '0600000000', whatsapp: '0600000000' })], { onMarkPerdu })
    const [ligne] = lignes()
    const menu = within(ligne).getByRole('button', { name: 'Actions du lead' })
    const rang = menu.closest('.lv-tl-gestes')
    expect(within(rang).getByRole('link', { name: /WhatsApp/ })).toBeInTheDocument()
    expect(within(rang).getByRole('link', { name: /Appeler/ })).toBeInTheDocument()
    expect(within(ligne).queryByRole('button', { name: 'Marquer perdu' })).toBeNull()
    await user.click(menu)
    expect(screen.getByRole('menuitem', { name: '⚡ Devis auto' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Archiver' })).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: '✗ Marquer perdu' }))
    expect(await screen.findByPlaceholderText('Motif de perte')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(screen.queryByPlaceholderText('Motif de perte')).toBeNull()
    expect(onMarkPerdu).not.toHaveBeenCalled()
  })

  it('la personne qui masque « Actions » retrouve son choix', async () => {
    const user = userEvent.setup()
    const props = { onMarkPerdu: vi.fn() }
    rendre(TROIS(), props)
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Actions' }))
    cleanup()
    rendre(TROIS(), props)
    expect(screen.queryByRole('button', { name: 'Actions du lead' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Marquer perdu' })).toBeNull()
  })

  it('réinitialiser au téléphone rend les colonnes par défaut au bureau', async () => {
    const user = userEvent.setup()
    rendre()
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    await user.click(screen.getByRole('menuitem', { name: 'Réinitialiser les colonnes' }))
    cleanup()
    mockMatchMedia(false)
    rendre()
    expect(entetes()).toEqual(PAR_DEFAUT)
  })
})

describe('ListView — noms, numéros et texte arabe', () => {
  const ligne = () => lignes()[0]

  it('le numéro s’écrit « +212 6 12 34 56 78 », de gauche à droite', () => {
    rendre([lead(1, { telephone: '212612345678' })])
    const numero = within(ligne()).getByText('+212 6 12 34 56 78')
    expect(numero.closest('bdi')).toHaveAttribute('dir', 'ltr')
    expect(numero.closest('a')).toHaveAttribute('href', 'tel:212612345678')
  })

  it('un nom de 40 caractères est coupé par la cellule et entier au survol', () => {
    const long = 'Alphaexemple Betaexemple Gammaexemple Xy'
    rendre([lead(1, { nom: long })])
    expect(ligne().querySelector('.lv-lead-name')).toHaveAttribute('title', long)
    expect(ligne().querySelector('.lv-nom-texte')).toHaveTextContent(long)
  })

  it('société seule : elle tient lieu de nom, écrite une seule fois', () => {
    rendre([lead(1, { nom: '', societe: 'Société Exemple' })])
    expect(noms()).toEqual(['Société Exemple'])
    expect(within(ligne()).getAllByText('Société Exemple')).toHaveLength(1)
  })

  it('un numéro dans une note en arabe reste dans son ordre', () => {
    const note = 'اتصل على 06 12 34 56 78 غدا'
    rendre([lead(1, { next_activity: { summary: note, due_date: '2099-01-02', state: 'planned' }, relance_date: null })])
    const action = ligne().querySelector('.lv-quoi-action')
    expect(action.textContent).toContain(note)
    expect(action.querySelector('bdi[dir="ltr"]')).toHaveTextContent('06 12 34 56 78')
  })

  it('lead perdu : la date de relance passée n’est pas écrite en retard', () => {
    toutMontrer()
    rendre([lead(1, { perdu: true, relance_date: '2026-01-05' })])
    expect(ligne().querySelector('.lv-relance-late')).toBeNull()
    expect(cellule(ligne(), 'Prochaine action')).not.toHaveTextContent('retard')
  })
})
