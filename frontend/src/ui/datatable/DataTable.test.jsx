import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'vitest-axe'
import { MemoryRouter } from 'react-router-dom'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { ThemeProvider } from '../../design/ThemeProvider.jsx'
import { setStoredDensity } from '../../design/theme.js'

// NTUX11 — espionne `pushRecentEntity` (providers/commandActions.js) pour le
// bloc de tests `trackRecent` en fin de fichier ; n'affecte aucun autre test
// (module réel non consommé ailleurs dans ce fichier).
const pushRecentEntityMock = vi.fn()
vi.mock('../../providers/commandActions.js', () => ({ pushRecentEntity: (...a) => pushRecentEntityMock(...a) }))

import { DataTable } from './DataTable.jsx'

/* ============================================================================
   H129–O166 — Couche « tableau premium » du moteur DataTable.
   RTL + axe. Le moteur a besoin d'un <Router> (useSearchParams dans le hook)
   et d'un <ThemeProvider> (useDensity). On les fournit via `wrapper`.
   La logique pure est testée séparément (datatable.test.mjs / parité).
   ========================================================================== */

function wrapper({ children }) {
  return (
    <MemoryRouter>
      <ThemeProvider>{children}</ThemeProvider>
    </MemoryRouter>
  )
}

const DATA = [
  { id: 1, nom: 'Kasri', ville: 'Rabat', montant: 1200 },
  { id: 2, nom: 'Benani', ville: 'Casablanca', montant: 800 },
  { id: 3, nom: 'Amine', ville: 'Fès', montant: 2000 },
]

const COLUMNS = [
  { id: 'nom', header: 'Nom' },
  { id: 'ville', header: 'Ville' },
  { id: 'montant', header: 'Montant', align: 'right', numeric: true },
]

function renderTable(props = {}) {
  return render(<DataTable data={DATA} columns={COLUMNS} {...props} />, { wrapper })
}

beforeEach(() => {
  // Densité par défaut connue pour les tests de hauteur de ligne.
  setStoredDensity('comfortable')
})

/* ============================== H129 — VISUEL PREMIUM ============================== */

describe('H129 — passe visuelle « tableau premium »', () => {
  it('aligne à droite et met en chiffres tabulaires les colonnes numériques', () => {
    const { container } = renderTable()
    // La cellule Montant porte tabular-nums + text-right.
    const numeric = container.querySelector('td.tabular-nums')
    expect(numeric).toBeTruthy()
    expect(numeric.className).toContain('text-right')
  })

  it('ne zèbre pas les lignes (aucune classe even/odd de fond)', () => {
    const { container } = renderTable()
    const rows = container.querySelectorAll('tbody tr')
    rows.forEach((tr) => {
      expect(tr.className).not.toMatch(/odd:|even:|nth-child/)
    })
  })

  it('utilise un séparateur horizontal 1px clair, sans bordure verticale', () => {
    const { container } = renderTable()
    const tr = container.querySelector('tbody tr')
    // Séparateur horizontal (border-t) présent.
    expect(tr.className).toContain('border-t')
    // Aucune bordure verticale (border-l / border-r / border-x) sur les cellules.
    container.querySelectorAll('tbody td').forEach((td) => {
      expect(td.className).not.toMatch(/border-l|border-r|border-x/)
    })
  })

  it('applique un survol de ligne discret (≈3–5 %)', () => {
    const { container } = renderTable()
    const tr = container.querySelector('tbody tr')
    // Survol discret : muted/40 au plus (pas un fond plein).
    expect(tr.className).toMatch(/hover:bg-(muted|accent|foreground)\/(3|4|5)/)
  })

  it('rend un en-tête collant (sticky)', () => {
    const { container } = renderTable()
    const thead = container.querySelector('thead')
    expect(thead.className).toContain('sticky')
    expect(thead.className).toContain('top-0')
  })

  it('hauteur de ligne par densité : confort = 40px par défaut', () => {
    const { container } = renderTable()
    const tr = container.querySelector('tbody tr')
    expect(tr.style.height).toBe('40px')
  })

  it('hauteur de ligne par densité : compact = 32px', () => {
    setStoredDensity('compact')
    const { container } = renderTable()
    const tr = container.querySelector('tbody tr')
    expect(tr.style.height).toBe('32px')
  })
})

/* ============================== H130 — ÉPINGLAGE DE COLONNES ============================== */

describe('H130 — épinglage de colonnes', () => {
  it('épingle la première colonne à gauche et la colonne actions à droite via props', () => {
    const cols = [
      { id: 'nom', header: 'Nom', pinned: 'left' },
      { id: 'ville', header: 'Ville' },
      { id: 'montant', header: 'Montant', align: 'right' },
    ]
    const { container } = render(
      <DataTable
        data={DATA}
        columns={cols}
        rowActions={() => [{ id: 'voir', label: 'Voir' }]}
      />,
      { wrapper },
    )
    // Une cellule corps épinglée à gauche est sticky.
    const stickyCell = container.querySelector('tbody td.sticky')
    expect(stickyCell).toBeTruthy()
    // La colonne actions est épinglée à droite (header actions sticky right-0).
    const actionsHeader = container.querySelector('thead th[data-pinned="actions-right"]')
    expect(actionsHeader).toBeTruthy()
    expect(actionsHeader.className).toContain('sticky')
  })

  it('affiche une ombre de bord quand on défile horizontalement', () => {
    const cols = [{ id: 'nom', header: 'Nom', pinned: 'left' }, { id: 'ville', header: 'Ville' }]
    const { container } = render(<DataTable data={DATA} columns={cols} />, { wrapper })
    const scroller = container.querySelector('[data-dt-scroll]')
    expect(scroller).toBeTruthy()
    // Simule un défilement horizontal → l'état d'ombre se marque sur le conteneur.
    fireEvent.scroll(scroller, { target: { scrollLeft: 40 } })
    expect(container.querySelector('[data-pin-shadow-left="true"]')).toBeTruthy()
  })
})

/* ============================== H131 — AFFORDANCES DE LIGNE ============================== */

describe('H131 — affordances de ligne', () => {
  it('révèle les actions rapides au survol (opacity-0 group-hover)', () => {
    const { container } = render(
      <DataTable data={DATA} columns={COLUMNS} rowActions={() => [{ id: 'voir', label: 'Voir' }]} />,
      { wrapper },
    )
    const quick = container.querySelector('[data-row-quick-actions]')
    expect(quick).toBeTruthy()
    expect(quick.className).toContain('opacity-0')
    expect(quick.className).toContain('group-hover:opacity-100')
  })

  it('affiche un menu kebab persistant (toujours visible) dans le tableau desktop', () => {
    const { container } = render(
      <DataTable data={DATA} columns={COLUMNS} rowActions={() => [{ id: 'voir', label: 'Voir' }]} />,
      { wrapper },
    )
    const table = container.querySelector('[data-dt-table]')
    const kebabs = within(table).getAllByLabelText("Plus d'actions sur la ligne")
    expect(kebabs.length).toBe(DATA.length)
  })

  it('la colonne d’actions collée à droite a un fond plein : un badge qui défile dessous ne transparaît pas', () => {
    const { container } = render(
      <DataTable data={DATA} columns={COLUMNS} rowActions={() => [{ id: 'voir', label: 'Voir' }]} />,
      { wrapper },
    )
    const cellule = container.querySelector('[data-dt-table] [data-row-quick-actions]').closest('td')
    expect(cellule.className).toContain('sticky')
    expect(cellule.className).toContain('bg-card')
    expect(cellule.className).not.toContain('bg-inherit')
  })

  it('la cellule collante prend la teinte de sa ligne dans chaque état (repos, survol, sélection, active), sans devenir transparente', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <DataTable data={DATA} columns={COLUMNS} selectable onRowClick={() => {}} rowActions={() => [{ id: 'voir', label: 'Voir' }]} />,
      { wrapper },
    )
    const cellule = (i) => container.querySelectorAll('[data-dt-table] [data-row-quick-actions]')[i].closest('td')
    // repos et survol : fond opaque, et calque de survol de la même teinte que la ligne
    expect(cellule(1).className).toContain('bg-card')
    expect(cellule(1).className).toContain('group-hover:before:bg-muted/40')
    // sélection : la ligne passe en bg-primary/5, la cellule aussi, sans survol
    await user.click(screen.getAllByRole('checkbox', { name: /Sélectionner la ligne 1/ })[0])
    expect(cellule(0).className).toContain('before:bg-primary/5')
    expect(cellule(0).className).not.toContain('group-hover:before:bg-muted/40')
    expect(cellule(0).className).toContain('bg-card')
    // ligne active (clavier) : bg-accent/40 comme la ligne
    container.querySelector('table[role="grid"]').focus()
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(cellule(1).className).toContain('before:bg-accent/40')
    expect(cellule(1).className).toContain('bg-card')
  })

  it('sélection par plage au Shift-clic sélectionne toute la plage', async () => {
    const user = userEvent.setup()
    const { container } = render(<DataTable data={DATA} columns={COLUMNS} selectable />, { wrapper })
    const table = container.querySelector('[data-dt-table]')
    const boxes = within(table).getAllByLabelText(/Sélectionner la ligne/)
    await user.click(boxes[0])
    // Shift-clic sur la 3e → sélectionne 1,2,3 → barre de région reflète 3.
    await user.keyboard('{Shift>}')
    await user.click(boxes[2])
    await user.keyboard('{/Shift}')
    // Les 3 cases doivent être cochées.
    boxes.forEach((b) => expect(b).toHaveAttribute('data-state', 'checked'))
  })
})

/* ============================== H132 — BARRE D'ACTIONS GROUPÉES ============================== */

describe('H132 — barre d\'actions groupées flottante', () => {
  it('apparaît dès qu\'une ligne est sélectionnée avec le compte et les actions', async () => {
    const user = userEvent.setup()
    render(
      <DataTable
        data={DATA}
        columns={COLUMNS}
        selectable
        bulkActions={() => [{ id: 'suppr', label: 'Supprimer', destructive: true }]}
      />,
      { wrapper },
    )
    expect(screen.queryByRole('region', { name: /sélectionnée/i })).not.toBeInTheDocument()
    const boxes = screen.getAllByLabelText(/Sélectionner la ligne/)
    await user.click(boxes[0])
    const bar = screen.getByRole('region', { name: /sélectionnée/i })
    expect(bar).toBeInTheDocument()
    expect(within(bar).getByText('Supprimer')).toBeInTheDocument()
    expect(within(bar).getByText('Tout désélectionner')).toBeInTheDocument()
  })

  it('regroupe les actions au-delà de 3 dans un menu « Plus »', async () => {
    const user = userEvent.setup()
    render(
      <DataTable
        data={DATA}
        columns={COLUMNS}
        selectable
        bulkActions={() =>
          Array.from({ length: 5 }, (unused, i) => ({ id: `a${i}`, label: `Action ${i}` }))
        }
      />,
      { wrapper },
    )
    await user.click(screen.getAllByLabelText(/Sélectionner la ligne/)[0])
    expect(screen.getByRole('button', { name: 'Plus' })).toBeInTheDocument()
  })
})

/* ============================== H133 — PERFORMANCE PERÇUE ============================== */

describe('H133 — performance perçue', () => {
  it('affiche des lignes-squelettes calquées sur le nombre de colonnes au chargement', () => {
    const { container } = render(<DataTable data={[]} columns={COLUMNS} loading />, { wrapper })
    const skeletonRows = container.querySelectorAll('[data-skeleton-row]')
    expect(skeletonRows.length).toBeGreaterThan(0)
    // Chaque ligne squelette a une cellule par colonne.
    const cellsPerRow = skeletonRows[0].querySelectorAll('td').length
    expect(cellsPerRow).toBeGreaterThanOrEqual(COLUMNS.length)
  })

  it('ne montre jamais squelette + spinner simultanément', () => {
    const { container } = render(<DataTable data={[]} columns={COLUMNS} loading />, { wrapper })
    expect(container.querySelectorAll('[data-skeleton-row]').length).toBeGreaterThan(0)
    expect(container.querySelector('[role="status"][data-spinner]')).toBeNull()
  })

  // VX132 — le squelette suit `pageSize` (borné à 12) au lieu d'un compte FIXE
  // à 6 : évite le saut brutal vers les vraies lignes (et donc du scroll).
  it('le nombre de lignes-squelettes suit pageSize (pageSize=5 -> 5 lignes)', () => {
    const { container } = render(
      <DataTable data={[]} columns={COLUMNS} loading pageSize={5} />, { wrapper },
    )
    expect(container.querySelectorAll('[data-skeleton-row]').length).toBe(5)
  })

  it('le nombre de lignes-squelettes reste borné à 12 même pour un pageSize=50', () => {
    const { container } = render(
      <DataTable data={[]} columns={COLUMNS} loading pageSize={50} />, { wrapper },
    )
    expect(container.querySelectorAll('[data-skeleton-row]').length).toBe(12)
  })

  it('précharge les données de la ligne au survol/intention via onRowPrefetch', async () => {
    const onRowPrefetch = vi.fn()
    const { container } = render(
      <DataTable data={DATA} columns={COLUMNS} onRowPrefetch={onRowPrefetch} />,
      { wrapper },
    )
    const firstRow = container.querySelector('[data-dt-table] tbody tr[aria-rowindex]')
    fireEvent.mouseEnter(firstRow)
    expect(onRowPrefetch).toHaveBeenCalledWith(DATA[0])
  })
})

/* ============================== M154 — REPLI CARTES MOBILE ============================== */

describe('M154 — repli tableau → cartes sur mobile', () => {
  it('rend une vue cartes masquée en dessous de 768px (dt-desktop:hidden — VX180, PAS sm: = 640px) avec chevron de détail', () => {
    const { container } = render(
      <DataTable data={DATA} columns={COLUMNS} onRowClick={() => {}} />,
      { wrapper },
    )
    const cardsWrap = container.querySelector('[data-dt-cards]')
    expect(cardsWrap).toBeTruthy()
    // VX180 — jsdom n'applique aucune media query : cette assertion ne peut
    // structurellement PROUVER le seuil réel (voir e2e/datatable-breakpoint.spec.js
    // pour la preuve à 700px réels) ; elle vérifie seulement que le composant
    // utilise la variante DÉDIÉE `dt-desktop:` et non plus `sm:` (640px).
    expect(cardsWrap.className).toContain('dt-desktop:hidden')
    expect(cardsWrap.className).not.toContain('sm:hidden')
    // Métrique clé en grand + chevron vers le détail.
    expect(cardsWrap.querySelector('[data-card-chevron]')).toBeTruthy()
  })

  it('masque l\'en-tête de tableau sur mobile (table dans un conteneur dt-desktop:block — VX180, 768px)', () => {
    const { container } = render(<DataTable data={DATA} columns={COLUMNS} />, { wrapper })
    const tableWrap = container.querySelector('[data-dt-table]')
    expect(tableWrap.className).toContain('hidden')
    expect(tableWrap.className).toContain('dt-desktop:block')
    expect(tableWrap.className).not.toContain('sm:block')
  })
})

/* ====== ARC49-FIX — AUCUN MODE NE DOIT LAISSER L'ÉCRAN VIDE SOUS 768 px ======
   Bug de production : le conteneur `data-dt-table` était `hidden dt-desktop:block`
   de façon INCONDITIONNELLE, alors que le repli en cartes `data-dt-cards` n'est
   émis que si `!(renderRow || hideMobileCards || groupBy)`. Les écrans qui
   passent l'une de ces trois options n'avaient donc NI table NI carte sur
   téléphone : /ventes/factures et /ventes/devis étaient littéralement vides.
   Aucun test ne gardait cet invariant — ces tests-ci le gardent, pour les DEUX
   sens (rien de vide sur mobile, aucun doublon sur bureau). ========== */

/* jsdom n'applique aucune media query et ne compile aucun utilitaire Tailwind :
   on modélise ici la seule sémantique qui compte, celle des trois utilitaires
   posés par le moteur —
     `hidden`            → display:none à TOUTE largeur (donc masqué < 768 px) ;
     `dt-desktop:block`  → display:block UNIQUEMENT ≥ 768 px (lève `hidden` là) ;
     `dt-desktop:hidden` → display:none UNIQUEMENT ≥ 768 px.
   La preuve au seuil de 768 px RÉELS vit dans e2e/datatable-breakpoint.spec.js. */
function classesDe(el) {
  return (typeof el.className === 'string' ? el.className : '').split(/\s+/)
}
function masqueSousMobile(el) {
  return classesDe(el).includes('hidden')
}
function masqueSurBureau(el) {
  const c = classesDe(el)
  if (c.includes('dt-desktop:hidden')) return true
  // `hidden` sans contrepartie `dt-desktop:*` masque aussi le bureau.
  return c.includes('hidden') && !c.includes('dt-desktop:block')
}
/* Rendus de lignes réellement peints à la largeur donnée : un nœud ne compte que
   si NI lui NI aucun de ses ancêtres n'est masqué (un ancêtre `display:none`
   masque tous ses descendants, quelles que soient leurs propres règles CSS —
   c'est précisément ce que l'ancien commentaire ARC49 avait négligé). */
function rendusPeints(container, masque) {
  return [...container.querySelectorAll('[data-dt-table], [data-dt-cards]')].filter((n) => {
    for (let el = n; el && el !== container; el = el.parentElement) {
      if (masque(el)) return false
    }
    return true
  })
}

/* Chaque cas reproduit la forme de props d'un écran RÉEL de production. */
const MODES_ECRANS = [
  {
    nom: 'défaut (la grande majorité des écrans : repli en cartes)',
    props: {},
  },
  {
    nom: 'renderRow (FactureList, DevisList, GedNavigator)',
    props: {
      tableClassName: 'data-table',
      tableRole: 'table',
      renderRow: (row) => (
        <tr key={row.id}>
          <td data-label="Nom">{row.nom}</td>
          <td data-label="Ville">{row.ville}</td>
        </tr>
      ),
    },
  },
  {
    nom: 'hideMobileCards (RolesManagement, PilotageStock)',
    props: { hideMobileCards: true, hidePagination: true },
  },
  {
    nom: 'groupBy (NTUX19 — grille groupée)',
    props: { groupBy: 'ville' },
  },
  {
    nom: 'renderRow + hideMobileCards combinés',
    props: {
      hideMobileCards: true,
      renderRow: (row) => (
        <tr key={row.id}><td>{row.nom}</td></tr>
      ),
    },
  },
]

describe('ARC49-FIX — aucun mode du moteur ne laisse l\'écran vide sous 768 px', () => {
  it.each(MODES_ECRANS)('mode $nom : les lignes restent peintes sur téléphone', ({ props }) => {
    const { container } = renderTable(props)
    const peints = rendusPeints(container, masqueSousMobile)
    // 1) Au moins un des deux rendus (table OU cartes) survit sous 768 px.
    expect(peints.length).toBeGreaterThanOrEqual(1)
    // 2) …et il contient VRAIMENT les données (un conteneur vide ne suffit pas).
    expect(peints.some((n) => n.textContent.includes('Kasri'))).toBe(true)
  })

  it.each(MODES_ECRANS)('mode $nom : exactement UN rendu des lignes sur bureau (pas de doublon)', ({ props }) => {
    const { container } = renderTable(props)
    // Non-régression du sens inverse : « rendre la table visible partout » ne
    // doit jamais dupliquer les lignes (table + cartes) au-dessus de 768 px.
    expect(rendusPeints(container, masqueSurBureau).length).toBe(1)
  })

  it('mode défaut : ce sont bien les CARTES qui prennent le relais sous 768 px', () => {
    const { container } = renderTable()
    const peints = rendusPeints(container, masqueSousMobile)
    expect(peints.length).toBe(1)
    expect(peints[0].hasAttribute('data-dt-cards')).toBe(true)
    // La table, elle, reste réservée au bureau (comportement historique).
    expect(container.querySelector('[data-dt-table]').className).toContain('hidden')
  })

  it('sans repli en cartes : c\'est la TABLE qui reste peinte, dans un conteneur défilable', () => {
    const { container } = renderTable({ hideMobileCards: true })
    const peints = rendusPeints(container, masqueSousMobile)
    expect(peints.length).toBe(1)
    expect(peints[0].hasAttribute('data-dt-table')).toBe(true)
    expect(container.querySelector('[data-dt-cards]')).toBeNull()
    // Le débordement horizontal reste confiné au tableau (la page ne déborde pas).
    expect(peints[0].className).toContain('overflow-hidden')
    expect(container.querySelector('[data-dt-scroll]').className).toContain('overflow-auto')
  })
})

/* ============================== N160 — ACCESSIBILITÉ ============================== */

describe('N160 — accessibilité du DataTable', () => {
  it('expose les rôles grille (role=grid, aria-rowindex, aria-selected)', () => {
    const { container } = render(<DataTable data={DATA} columns={COLUMNS} selectable />, { wrapper })
    expect(container.querySelector('table[role="grid"]')).toBeTruthy()
    const bodyRows = container.querySelectorAll('tbody tr[aria-rowindex]')
    expect(bodyRows.length).toBe(DATA.length)
    // aria-selected présent sur les lignes sélectionnables.
    expect(container.querySelector('tbody tr[aria-selected]')).toBeTruthy()
  })

  it('navigation clavier : flèches déplacent la ligne active, Entrée ouvre', async () => {
    const onRowClick = vi.fn()
    const user = userEvent.setup()
    const { container } = render(
      <DataTable data={DATA} columns={COLUMNS} onRowClick={onRowClick} />,
      { wrapper },
    )
    const grid = container.querySelector('table[role="grid"]')
    grid.focus()
    await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')
    expect(onRowClick).toHaveBeenCalledWith(DATA[0])
  })

  it('n\'a aucune violation d\'accessibilité détectable', async () => {
    const { container } = render(
      <DataTable data={DATA} columns={COLUMNS} selectable aria-label="Clients" />,
      { wrapper },
    )
    const results = await axe(container)
    expect(results.violations).toEqual([])
  })
})

/* ============================== N162 — ALTERNATIVE AU GLISSER ============================== */

describe('N162 — alternative au glisser + taille de cible', () => {
  it('offre des boutons « déplacer » sans glisser dans le menu d\'en-tête', async () => {
    const user = userEvent.setup()
    render(<DataTable data={DATA} columns={COLUMNS} />, { wrapper })
    // Ouvre le menu d'options de la première colonne.
    const menuBtn = screen.getAllByLabelText(/Options de la colonne/)[0]
    await user.click(menuBtn)
    expect(await screen.findByText('Déplacer à droite')).toBeInTheDocument()
  })

  it('déplacer à droite réordonne effectivement les colonnes', async () => {
    const user = userEvent.setup()
    const { container } = render(<DataTable data={DATA} columns={COLUMNS} />, { wrapper })
    const headersBefore = [...container.querySelectorAll('thead th[scope="col"]')]
      .map((th) => th.textContent)
    await user.click(screen.getAllByLabelText(/Options de la colonne/)[0])
    await user.click(await screen.findByText('Déplacer à droite'))
    const headersAfter = [...container.querySelectorAll('thead th[scope="col"]')]
      .map((th) => th.textContent)
    expect(headersAfter).not.toEqual(headersBefore)
  })
})

/* ============================== O164 — VIRTUALISATION ============================== */

describe('O164 — virtualiser les grandes listes', () => {
  const BIG = Array.from({ length: 1200 }, (unused, i) => ({
    id: i + 1,
    nom: `Client ${i + 1}`,
    ville: 'Rabat',
    montant: i,
  }))

  it('au-delà du seuil (~100), ne rend qu\'une fenêtre de lignes', () => {
    const { container } = render(
      <DataTable data={BIG} columns={COLUMNS} pageSize={2000} virtualize rowHeight={40} maxBodyHeight={400} />,
      { wrapper },
    )
    const rendered = container.querySelectorAll('tbody tr[aria-rowindex]')
    // Bien moins que 1200 lignes rendues (fenêtre + overscan).
    expect(rendered.length).toBeGreaterThan(0)
    expect(rendered.length).toBeLessThan(100)
  })

  it('s\'auto-active au-dessus du seuil même sans prop virtualize', () => {
    const { container } = render(
      <DataTable data={BIG} columns={COLUMNS} pageSize={2000} rowHeight={40} maxBodyHeight={400} />,
      { wrapper },
    )
    const rendered = container.querySelectorAll('tbody tr[aria-rowindex]')
    expect(rendered.length).toBeLessThan(BIG.length)
  })
})

/* ============================== O166 — LARGEURS MÉMOÏSÉES ============================== */

describe('O166 — largeurs de colonnes mémoïsées (variables CSS)', () => {
  it('pousse les largeurs via variables CSS sur la rangée de colgroup, pas par cellule', () => {
    const cols = [
      { id: 'nom', header: 'Nom', width: 200 },
      { id: 'ville', header: 'Ville', width: 140 },
      { id: 'montant', header: 'Montant', align: 'right' },
    ]
    const { container } = render(<DataTable data={DATA} columns={cols} />, { wrapper })
    // Un <colgroup> dimensionne les colonnes une seule fois.
    const cols0 = container.querySelectorAll('colgroup col')
    expect(cols0.length).toBeGreaterThanOrEqual(cols.length)
    const widthCol = [...cols0].find((c) => c.style.width === '200px')
    expect(widthCol).toBeTruthy()
  })

  it('expose les largeurs en variables CSS sur le conteneur du tableau', () => {
    const cols = [{ id: 'nom', header: 'Nom', width: 200 }, { id: 'ville', header: 'Ville' }]
    const { container } = render(<DataTable data={DATA} columns={cols} />, { wrapper })
    const styled = container.querySelector('[style*="--dt-col-"]')
    expect(styled).toBeTruthy()
  })
})

/* ============================== VX131 — ÉTATS VIDES : TONE + CTA ============================== */

describe('VX131 — état vide : CTA et tone d\'erreur', () => {
  it('emptyAction rend le même CTA que la toolbar (liste vide)', () => {
    render(
      <DataTable
        data={[]}
        columns={COLUMNS}
        emptyTitle="Aucun client"
        emptyAction={<button type="button">Nouveau client</button>}
      />,
      { wrapper },
    )
    // M154 replie aussi en cartes mobiles (CSS non appliquée sous jsdom) : le
    // repli desktop ET le repli carte rendent chacun le même EmptyState — on
    // vérifie qu'AU MOINS une occurrence porte le titre et le CTA.
    expect(screen.getAllByText('Aucun client').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Nouveau client' }).length).toBeGreaterThan(0)
  })

  it('une erreur de chargement rend l\'EmptyState en tone="error" (icône sur fond destructif)', () => {
    render(
      <DataTable data={[]} columns={COLUMNS} error="Réseau indisponible" />,
      { wrapper },
    )
    expect(screen.getByText('Erreur de chargement')).toBeInTheDocument()
    // Scoper à l'EmptyState (son titre) — sinon querySelector('svg') attrape
    // l'icône de la barre de recherche du DataTable, pas l'icône d'erreur.
    const iconWrap = screen.getByText('Erreur de chargement').parentElement.querySelector('span')
    expect(iconWrap.className).toContain('bg-destructive/12')
    expect(iconWrap.className).toContain('text-destructive')
  })

  it('AERR58 — erreur avec lignes : lignes gardées + avis + Réessayer ; loading ne les remplace pas', () => {
    const onRetry = vi.fn()
    const { container, rerender } = render(
      <DataTable data={DATA} columns={COLUMNS} error="Délai dépassé" onRetry={onRetry} />,
      { wrapper },
    )
    expect(screen.queryByText('Erreur de chargement')).toBeNull()
    expect(screen.getAllByText('Kasri').length).toBeGreaterThan(0)
    expect(screen.getByRole('alert')).toHaveTextContent(/Liste peut-être pas à jour.*Délai dépassé/)
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    rerender(<DataTable data={DATA} columns={COLUMNS} loading />)
    expect(container.querySelector('[data-skeleton-row]')).toBeNull()
    expect(screen.getAllByText('Benani').length).toBeGreaterThan(0)
  })
})

/* ============================== ARC49/ARC53 — ÉCHAPPATOIRES ADDITIVES ============================== */

describe('ARC49/ARC53 — extensions opt-in (chemin de l\'argent)', () => {
  it('tableClassName ajoute une classe à la <table> sans retirer les classes du moteur', () => {
    const { container } = renderTable({ tableClassName: 'data-table' })
    const table = container.querySelector('[data-dt-table] table')
    expect(table.className).toContain('data-table')
    // Les classes historiques du moteur restent présentes.
    expect(table.className).toContain('border-collapse')
  })

  it('tableRole="table" remplace le rôle grid par défaut (getByRole table)', () => {
    const { container } = renderTable({ tableRole: 'table' })
    expect(container.querySelector('[data-dt-table] table[role="table"]')).toBeTruthy()
    expect(container.querySelector('[data-dt-table] table[role="grid"]')).toBeNull()
  })

  it('sans tableRole, le rôle grid par défaut est INCHANGÉ', () => {
    const { container } = renderTable()
    expect(container.querySelector('[data-dt-table] table[role="grid"]')).toBeTruthy()
  })

  it('renderHeaderRow remplace l\'en-tête intégré par des <th> personnalisés', () => {
    const { container } = renderTable({
      renderHeaderRow: () => (
        <>
          <th className="w-8">Sel</th>
          <th>Réf perso</th>
        </>
      ),
    })
    const ths = container.querySelectorAll('[data-dt-table] thead th')
    expect(ths.length).toBe(2)
    expect(ths[1].textContent).toBe('Réf perso')
    // L'en-tête de tri intégré n'est pas rendu (aucun bouton « Trier par »).
    expect(container.querySelector('thead button[aria-label^="Trier par"]')).toBeNull()
  })

  it('renderRow rend une ligne ENTIÈRE custom et n\'ajoute aucune cellule technique', () => {
    const { container } = render(
      <DataTable
        data={DATA}
        columns={COLUMNS}
        selectable
        tableClassName="data-table"
        tableRole="table"
        renderRow={(row, api) => (
          <tr data-custom-row data-key={api.rowKey}>
            <td>{row.nom}</td>
            <td>{row.ville}</td>
          </tr>
        )}
      />,
      { wrapper },
    )
    const rows = container.querySelectorAll('tbody tr[data-custom-row]')
    expect(rows.length).toBe(DATA.length)
    // Chaque ligne custom n'a QUE ses 2 cellules (pas de case/actions injectées).
    expect(rows[0].querySelectorAll('td').length).toBe(2)
    // Pas de vue cartes mobile dupliquée (une seule table data-table).
    expect(container.querySelector('[data-dt-cards]')).toBeNull()
    // Aucun <colgroup> technique injecté en mode ligne custom.
    expect(container.querySelector('[data-dt-table] colgroup')).toBeNull()
  })

  it('renderRow + renderHeaderRow : le moteur n\'ajoute AUCUNE colonne technique', () => {
    const { container } = render(
      <DataTable
        data={DATA}
        columns={COLUMNS}
        selectable
        renderHeaderRow={() => <th>Réf</th>}
        renderRow={(row) => (
          <tr data-custom-row>
            <td>{row.nom}</td>
          </tr>
        )}
      />,
      { wrapper },
    )
    // L'en-tête ne contient QUE le <th> fourni (pas de case « tout sélectionner »).
    const ths = container.querySelectorAll('[data-dt-table] thead th')
    expect(ths.length).toBe(1)
    expect(ths[0].textContent).toBe('Réf')
  })

  it('renderRow expose une API de sélection reliée à l\'état du moteur', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <DataTable
        data={DATA}
        columns={COLUMNS}
        selectable
        bulkActions={() => [{ id: 'x', label: 'Agir' }]}
        renderRow={(row, api) => (
          <tr data-custom-row>
            <td>
              <button type="button" onClick={api.toggleSelect}>
                {api.isSelected ? 'Sélectionné' : `Sélectionner ${row.nom}`}
              </button>
            </td>
          </tr>
        )}
      />,
      { wrapper },
    )
    // Aucune barre de masse tant que rien n'est sélectionné.
    expect(screen.queryByRole('region', { name: /sélectionnée/i })).not.toBeInTheDocument()
    await user.click(screen.getByText('Sélectionner Kasri'))
    // La sélection du moteur reflète le clic → la barre de masse apparaît.
    expect(screen.getByRole('region', { name: /sélectionnée/i })).toBeInTheDocument()
    expect(container.querySelector('tbody')).toBeTruthy()
  })

  it('renderRow : panneaux dépliables nommés à état indépendant par ligne', async () => {
    const user = userEvent.setup()
    render(
      <DataTable
        data={DATA}
        columns={COLUMNS}
        expandedPanels={['A', 'B']}
        renderRow={(row, api) => (
          <>
            <tr data-custom-row>
              <td>
                <button type="button" onClick={() => api.togglePanel('A')}>{`A-${row.id}`}</button>
                <button type="button" onClick={() => api.togglePanel('B')}>{`B-${row.id}`}</button>
              </td>
            </tr>
            {api.isPanelOpen('A') && <tr data-panel-a><td>{`panneau A de ${row.id}`}</td></tr>}
            {api.isPanelOpen('B') && <tr data-panel-b><td>{`panneau B de ${row.id}`}</td></tr>}
          </>
        )}
      />,
      { wrapper },
    )
    // Ouvre le panneau A de la ligne 1 : seul lui apparaît (B fermé, autres lignes fermées).
    await user.click(screen.getByText('A-1'))
    expect(screen.getByText('panneau A de 1')).toBeInTheDocument()
    expect(screen.queryByText('panneau B de 1')).not.toBeInTheDocument()
    expect(screen.queryByText('panneau A de 2')).not.toBeInTheDocument()
    // Ouvre B de la même ligne : A ET B ouverts simultanément (indépendants).
    await user.click(screen.getByText('B-1'))
    expect(screen.getByText('panneau A de 1')).toBeInTheDocument()
    expect(screen.getByText('panneau B de 1')).toBeInTheDocument()
  })

  it('hideToolbar supprime la barre d\'outils intégrée (recherche/export)', () => {
    // Par défaut la barre existe (champ de recherche globale).
    const { container: withBar } = renderTable()
    expect(withBar.querySelector('input[aria-label="Recherche globale"]')).toBeTruthy()
    // Avec hideToolbar, la barre disparaît.
    const { container: noBar } = renderTable({ hideToolbar: true })
    expect(noBar.querySelector('input[aria-label="Recherche globale"]')).toBeNull()
  })
})

/* ============================== NTUX8 — NAVIGATION CLAVIER TABLEUR ============================== */

describe('NTUX8 — édition inline avec navigation clavier (Tab/Entrée)', () => {
  const EDIT_COLUMNS = [
    { id: 'nom', header: 'Nom', editable: true, onSave: vi.fn() },
    { id: 'ville', header: 'Ville', editable: true, onSave: vi.fn() },
    { id: 'montant', header: 'Montant', align: 'right', numeric: true },
  ]

  beforeEach(() => { EDIT_COLUMNS[0].onSave = vi.fn().mockResolvedValue({}); EDIT_COLUMNS[1].onSave = vi.fn().mockResolvedValue({}) })

  it('Tab depuis la première cellule éditable ouvre automatiquement la suivante, sans clic souris', async () => {
    const { container } = renderTable({ columns: EDIT_COLUMNS })
    const table = container.querySelector('[data-dt-table]')
    // Ouvre la cellule "Kasri" (colonne Nom, ligne 1) par double-clic.
    fireEvent.doubleClick(within(table).getByText('Kasri'))
    const nomInput = table.querySelector('input')
    fireEvent.change(nomInput, { target: { value: 'Kasri modifié' } })
    fireEvent.keyDown(nomInput, { key: 'Tab' })
    // Après le commit (async), la cellule Ville de la MÊME ligne s'ouvre automatiquement.
    await waitFor(() => {
      const inputs = table.querySelectorAll('input')
      expect(inputs.length).toBe(1)
      expect(inputs[0]).toHaveValue('Rabat')
    })
    expect(EDIT_COLUMNS[0].onSave).toHaveBeenCalledWith('Kasri modifié', DATA[0])
  })

  it('Tab en fin de ligne enjambe vers la première colonne éditable de la ligne suivante', async () => {
    const { container } = renderTable({ columns: EDIT_COLUMNS })
    const table = container.querySelector('[data-dt-table]')
    fireEvent.doubleClick(within(table).getByText('Rabat')) // dernière colonne éditable, ligne 1
    fireEvent.change(table.querySelector('input'), { target: { value: 'Rabat modifié' } })
    fireEvent.keyDown(table.querySelector('input'), { key: 'Tab' })
    await waitFor(() => {
      const input = table.querySelector('input')
      expect(input).toHaveValue('Benani') // colonne Nom, ligne 2
    })
  })

  it('Entrée valide et descend d\'une ligne (même colonne)', async () => {
    const { container } = renderTable({ columns: EDIT_COLUMNS })
    const table = container.querySelector('[data-dt-table]')
    fireEvent.doubleClick(within(table).getByText('Kasri'))
    fireEvent.change(table.querySelector('input'), { target: { value: 'Kasri modifié' } })
    fireEvent.keyDown(table.querySelector('input'), { key: 'Enter' })
    await waitFor(() => expect(table.querySelector('input')).toHaveValue('Benani'))
  })

  it('Échap annule la cellule courante sans naviguer', () => {
    const { container } = renderTable({ columns: EDIT_COLUMNS })
    const table = container.querySelector('[data-dt-table]')
    fireEvent.doubleClick(within(table).getByText('Kasri'))
    fireEvent.change(table.querySelector('input'), { target: { value: 'brouillon' } })
    fireEvent.keyDown(table.querySelector('input'), { key: 'Escape' })
    expect(table.querySelector('input')).toBeNull()
    expect(within(table).getByText('Kasri')).toBeInTheDocument() // valeur d'origine, pas "brouillon"
  })
})

/* ============================== NTUX11 — RÉCENTS (trackRecent) ============================== */

describe('NTUX11 — trackRecent : capture des « récents » au clic direct sur une ligne', () => {
  beforeEach(() => pushRecentEntityMock.mockClear())

  it('sans trackRecent (79 écrans existants) : onRowClick fonctionne sans jamais appeler pushRecentEntity', () => {
    const onRowClick = vi.fn()
    const { container } = renderTable({ onRowClick })
    const table = container.querySelector('[data-dt-table]')
    fireEvent.click(within(table).getByText('Kasri'))
    expect(onRowClick).toHaveBeenCalledWith(DATA[0])
    expect(pushRecentEntityMock).not.toHaveBeenCalled()
  })

  it('avec trackRecent : le clic sur une ligne alimente pushRecentEntity ET appelle toujours onRowClick', () => {
    const onRowClick = vi.fn()
    const trackRecent = (row) => ({ type: 'client', id: row.id, label: row.nom })
    const { container } = renderTable({ onRowClick, trackRecent })
    const table = container.querySelector('[data-dt-table]')
    fireEvent.click(within(table).getByText('Kasri'))
    expect(pushRecentEntityMock).toHaveBeenCalledWith({ type: 'client', id: 1, label: 'Kasri' })
    expect(onRowClick).toHaveBeenCalledWith(DATA[0])
  })

  it('trackRecent renvoyant null n\'appelle pas pushRecentEntity', () => {
    const trackRecent = () => null
    const { container } = renderTable({ onRowClick: vi.fn(), trackRecent })
    const table = container.querySelector('[data-dt-table]')
    fireEvent.click(within(table).getByText('Kasri'))
    expect(pushRecentEntityMock).not.toHaveBeenCalled()
  })
})

/* ============================== NTUX15 — EXPORT CONFIGURABLE PAR VUE ============================== */

describe('NTUX15 — export respecte la vue active (colonnes visibles/ordre/filtre/tri)', () => {
  it('exporte uniquement les colonnes VISIBLES, dans leur ORDRE courant (colonne masquée exclue)', async () => {
    const user = userEvent.setup()
    const onExport = vi.fn()
    renderTable({
      onExport,
      columns: [
        { id: 'nom', header: 'Nom' },
        { id: 'ville', header: 'Ville' },
        { id: 'montant', header: 'Montant', align: 'right', numeric: true },
      ],
    })
    // Masque « Ville » via le gestionnaire de colonnes (H31). Le menu reste
    // ouvert après la case à cocher (ColumnManager `onSelect` preventDefault,
    // pour cocher plusieurs colonnes sans le rouvrir) — Échap le referme.
    await user.click(screen.getByRole('button', { name: /colonnes/i }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: /ville/i }))
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: /^exporter$/i }))
    const [, exportCols] = onExport.mock.calls[0]
    expect(exportCols.map((c) => c.id)).toEqual(['nom', 'montant'])
  })

  it('sans sélection : un clic simple exporte tout (comportement historique inchangé)', async () => {
    const user = userEvent.setup()
    const onExport = vi.fn()
    renderTable({ onExport, selectable: true })
    await user.click(screen.getByRole('button', { name: /^exporter$/i }))
    const [exportRows] = onExport.mock.calls[0]
    expect(exportRows).toHaveLength(DATA.length)
  })

  it('avec des lignes cochées : un CHOIX explicite « tout » vs « la sélection uniquement » est proposé', async () => {
    const user = userEvent.setup()
    const onExport = vi.fn()
    const { container } = renderTable({ onExport, selectable: true })
    const table = container.querySelector('[data-dt-table]')
    await user.click(within(table).getByLabelText('Sélectionner la ligne 1'))
    await user.click(screen.getByRole('button', { name: /^exporter$/i }))
    expect(screen.getByText(/exporter tout/i)).toBeInTheDocument()
    expect(screen.getByText(/exporter la sélection uniquement/i)).toBeInTheDocument()
    await user.click(screen.getByText(/exporter la sélection uniquement/i))
    const [exportRows] = onExport.mock.calls.at(-1)
    expect(exportRows).toHaveLength(1)
    expect(exportRows[0]).toEqual(DATA[0])
  })

  it('le choix « exporter tout » ignore la sélection cochée', async () => {
    const user = userEvent.setup()
    const onExport = vi.fn()
    const { container } = renderTable({ onExport, selectable: true })
    const table = container.querySelector('[data-dt-table]')
    await user.click(within(table).getByLabelText('Sélectionner la ligne 1'))
    await user.click(screen.getByRole('button', { name: /^exporter$/i }))
    await user.click(screen.getByText(/exporter tout/i))
    const [exportRows] = onExport.mock.calls.at(-1)
    expect(exportRows).toHaveLength(DATA.length)
  })
})

/* ============================== NTUX16 — PRÉFÉRENCES DE COLONNES PAR ÉCRAN ============================== */

describe('NTUX16 — initialColumnState / onColumnStateChange (préférences de colonnes)', () => {
  it('sans initialColumnState (79 écrans existants) : état par défaut inchangé', () => {
    const { container } = renderTable()
    // Les 3 colonnes par défaut sont toutes visibles (desktop + repli carte mobile — VX43).
    expect(container.querySelectorAll('thead th').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Ville').length).toBeGreaterThan(0)
  })

  it('un initialColumnState fourni (colonne masquée) s\'applique dès le montage', () => {
    renderTable({ initialColumnState: { order: ['nom', 'ville', 'montant'], hidden: { ville: true }, pinned: {}, widths: {} } })
    expect(screen.queryByText('Ville')).not.toBeInTheDocument()
  })

  it('masquer une colonne notifie onColumnStateChange avec le nouvel état', async () => {
    const user = userEvent.setup()
    const onColumnStateChange = vi.fn()
    renderTable({ onColumnStateChange })
    onColumnStateChange.mockClear() // ignore l'appel initial (état par défaut)
    await user.click(screen.getByRole('button', { name: /colonnes/i }))
    await user.click(screen.getByRole('menuitemcheckbox', { name: /ville/i }))
    expect(onColumnStateChange).toHaveBeenCalled()
    const lastState = onColumnStateChange.mock.calls.at(-1)[0]
    expect(lastState.hidden.ville).toBe(true)
  })
})

/* ============================== NTUX17 — DENSITÉ PAR VUE ============================== */

describe('NTUX17 — densityOverride (densité par vue sauvegardée)', () => {
  it('sans densityOverride : la densité GLOBALE (confort) pilote la hauteur de ligne', () => {
    setStoredDensity('comfortable')
    const { container } = renderTable()
    const tr = container.querySelector('[data-dt-table] tbody tr')
    expect(tr.style.height).toBe('40px')
  })

  it('densityOverride="compact" s\'applique MÊME si la préférence globale est confort', () => {
    setStoredDensity('comfortable')
    const { container } = renderTable({ densityOverride: 'compact' })
    const tr = container.querySelector('[data-dt-table] tbody tr')
    expect(tr.style.height).toBe('32px')
  })

  it('densityOverride absent laisse la densité globale « compact » inchangée', () => {
    setStoredDensity('compact')
    const { container } = renderTable()
    const tr = container.querySelector('[data-dt-table] tbody tr')
    expect(tr.style.height).toBe('32px')
  })
})

/* ============================== NTUX19 — GROUPEMENT DE LIGNES ============================== */

describe('NTUX19 — groupBy (grouper par colonne, en-têtes collapsibles + sous-totaux)', () => {
  const GROUPED_DATA = [
    { id: 1, statut: 'Envoyé', montant: 1000 },
    { id: 2, statut: 'Accepté', montant: 2000 },
    { id: 3, statut: 'Envoyé', montant: 500 },
    { id: 4, statut: 'Refusé', montant: 300 },
  ]
  const GROUPED_COLUMNS = [
    { id: 'statut', header: 'Statut' },
    { id: 'montant', header: 'Montant TTC', align: 'right', numeric: true },
  ]

  it('sans groupBy (79 écrans existants) : rendu plat inchangé', () => {
    renderTable({ data: GROUPED_DATA, columns: GROUPED_COLUMNS })
    expect(screen.queryByRole('button', { name: /envoyé/i })).not.toBeInTheDocument()
  })

  it('affiche une section par valeur distincte, avec le COMPTEUR de lignes', () => {
    renderTable({ data: GROUPED_DATA, columns: GROUPED_COLUMNS, groupBy: 'statut' })
    expect(screen.getByRole('button', { name: /envoyé.*2/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /accepté.*1/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /refusé.*1/i })).toBeInTheDocument()
  })

  it('groupSummary calcule un SOUS-TOTAL par groupe (ex. montant total)', () => {
    renderTable({
      data: GROUPED_DATA, columns: GROUPED_COLUMNS, groupBy: 'statut',
      groupSummary: { montant: 'sum' },
    })
    const envoyeHeader = screen.getByRole('button', { name: /envoyé/i })
    // 1000 + 500 = 1500 pour le groupe « Envoyé ».
    expect(within(envoyeHeader).getByText(/1500/)).toBeInTheDocument()
  })

  it('cliquer l\'en-tête d\'un groupe le REPLIE (masque ses lignes) puis le déplie à nouveau', async () => {
    const user = userEvent.setup()
    renderTable({ data: GROUPED_DATA, columns: GROUPED_COLUMNS, groupBy: 'statut' })
    expect(screen.getByText('2000')).toBeInTheDocument() // ligne « Accepté » visible
    await user.click(screen.getByRole('button', { name: /accepté/i }))
    expect(screen.queryByText('2000')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /accepté/i }))
    expect(screen.getByText('2000')).toBeInTheDocument()
  })

  it('groupe TOUTES les lignes filtrées (allRows), pas seulement la page courante', () => {
    const many = Array.from({ length: 30 }, (unused, i) => ({ id: i + 1, statut: i % 2 ? 'A' : 'B', montant: i }))
    renderTable({ data: many, columns: GROUPED_COLUMNS, groupBy: 'statut', pageSize: 10 })
    // 30 lignes réparties en 2 groupes de 15 — jamais limitées à 10 (pageSize).
    expect(screen.getByRole('button', { name: /^a.*15/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^b.*15/i })).toBeInTheDocument()
  })

  it('la pagination classique est masquée en mode groupé', () => {
    const many = Array.from({ length: 30 }, (unused, i) => ({ id: i + 1, statut: 'X', montant: i }))
    renderTable({ data: many, columns: GROUPED_COLUMNS, groupBy: 'statut', pageSize: 10 })
    expect(screen.queryByLabelText('Page précédente')).not.toBeInTheDocument()
  })

  it('valeur de groupement vide/absente regroupe sous « Non renseigné »', () => {
    const data = [{ id: 1, statut: '', montant: 10 }, { id: 2, statut: null, montant: 20 }]
    renderTable({ data, columns: GROUPED_COLUMNS, groupBy: 'statut' })
    expect(screen.getByRole('button', { name: /non renseigné.*2/i })).toBeInTheDocument()
  })
})

/* ============================== NTUX22 — APERÇU AU SURVOL (PEEK) ============================== */

describe('NTUX22 — rowPeek (aperçu au survol, HoverCard sur la 1re colonne desktop)', () => {
  it('sans rowPeek (79 écrans existants) : rendu inchangé, aucun peek au survol', async () => {
    const user = userEvent.setup()
    const { container } = renderTable()
    const table = container.querySelector('[data-dt-table]')
    await user.hover(within(table).getByText('Kasri'))
    expect(screen.queryByText(/résumé/i)).not.toBeInTheDocument()
  })

  it('un survol prolongé (délai par défaut ~400ms) affiche le résumé condensé fourni par rowPeek', async () => {
    const user = userEvent.setup()
    const rowPeek = (row) => <div>Résumé — {row.montant} MAD</div>
    const { container } = renderTable({ rowPeek })
    const table = container.querySelector('[data-dt-table]')
    const cell = within(table).getByText('Kasri').closest('td')
    await user.hover(cell)
    expect(await screen.findByText('Résumé — 1200 MAD', {}, { timeout: 2000 })).toBeInTheDocument()
  }, 10000)

  it('rowPeekDelay personnalisé raccourcit le délai de survol', async () => {
    const user = userEvent.setup()
    const rowPeek = (row) => <div>Peek {row.nom}</div>
    const { container } = renderTable({ rowPeek, rowPeekDelay: 10 })
    const table = container.querySelector('[data-dt-table]')
    const cell = within(table).getByText('Kasri').closest('td')
    await user.hover(cell)
    expect(await screen.findByText('Peek Kasri', {}, { timeout: 1000 })).toBeInTheDocument()
  })
})

/* ============================== ADRG77 — EXPORT CSV SUIVANT LA CASE « EXPORTER » ============================== */

describe('ADRG77 — codeExport : le repli CSV suit la case « Exporter » du module (D-ADRG-4)', () => {
  function renderAvecDroits(permissions, props = {}) {
    const store = configureStore({ reducer: { auth: () => ({ permissions, role_nom: 'Commercial' }) } })
    return render(<Provider store={store}><DataTable data={DATA} columns={COLUMNS} {...props} /></Provider>, { wrapper })
  }

  it('codeExport absent du store : pas de bouton Exporter', () => {
    renderAvecDroits(['stock_voir'], { codeExport: 'stock_export' })
    expect(screen.queryByRole('button', { name: /^exporter$/i })).toBeNull()
  })

  it('code présent dans le store : bouton Exporter visible', () => {
    renderAvecDroits(['stock_voir', 'stock_export'], { codeExport: 'stock_export' })
    expect(screen.getByRole('button', { name: /^exporter$/i })).toBeInTheDocument()
  })

  it('compte hérité (aucun code ERP) : repli, bouton gardé', () => {
    renderAvecDroits([], { codeExport: 'stock_export' })
    expect(screen.getByRole('button', { name: /^exporter$/i })).toBeInTheDocument()
  })

  it('sans prop codeExport : comportement d\'aujourd\'hui (bouton présent, aucun store requis)', () => {
    renderTable()
    expect(screen.getByRole('button', { name: /^exporter$/i })).toBeInTheDocument()
  })
})

describe('recherche et noms lus à voix haute', () => {
  const COLONNES = [{ id: 'nom', header: 'Nom' }, { id: 'lieu', header: 'Lieu', accessor: (r) => `Ville de ${r.ville}` }]
  const chercher = async (mot, attendus, props) => {
    const { container, unmount } = renderTable({ columns: COLONNES, ...props })
    fireEvent.change(screen.getByPlaceholderText('Rechercher…'), { target: { value: mot } })
    await waitFor(() => expect([...container.querySelectorAll('tbody tr')].filter((tr) => /Ville de/.test(tr.textContent))).toHaveLength(attendus))
    unmount()
  }

  it('la recherche lit `accessor` de la colonne quand la ligne n’a pas ce champ, sinon la ligne', async () => {
    await chercher('ville de rabat', 1)
    await chercher('kasri', 1, { columns: [{ id: 'nom', header: 'Nom', accessor: () => 'autre' }, COLONNES[1]] })
    await chercher('fourni', 3, { accessor: () => 'fourni' })
  })

  it('« Exporter » garde son nom quand son libellé est masqué, et le menu dit de quelle ligne il s’agit', () => {
    const actions = { rowActions: () => [{ id: 'a', label: 'Ouvrir', onClick: () => {} }] }
    const { unmount } = renderTable({ ...actions, rowLabel: (r) => r.nom })
    expect(screen.getByRole('button', { name: 'Exporter' })).toHaveAttribute('aria-label', 'Exporter')
    expect(screen.getAllByRole('button', { name: "Plus d'actions sur la ligne : Kasri" }).length).toBeGreaterThan(0)
    unmount()
    renderTable(actions)
    expect(screen.getAllByRole('button', { name: "Plus d'actions sur la ligne" }).length).toBeGreaterThan(0)
  })
})
