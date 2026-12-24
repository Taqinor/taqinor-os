import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Breadcrumbs from './Breadcrumbs'

function renderCrumbs(props) {
  return render(
    <MemoryRouter>
      <Breadcrumbs {...props} />
    </MemoryRouter>,
  )
}

describe('Breadcrumbs — I137 accessible + tronqué', () => {
  it('rend un nav[aria-label] (point de repère accessible)', () => {
    const { container } = renderCrumbs({ pathname: '/ventes/devis' })
    const nav = container.querySelector('nav.breadcrumbs')
    expect(nav).toBeInTheDocument()
    expect(nav).toHaveAttribute('aria-label')
  })

  it('le dernier segment (page courante) porte aria-current="page" et n’est pas un lien', () => {
    renderCrumbs({ pathname: '/ventes/devis' })
    const current = screen.getByText('Devis')
    expect(current).toHaveAttribute('aria-current', 'page')
    expect(current.tagName.toLowerCase()).not.toBe('a')
  })

  it('tronque au MILIEU les chemins longs : « … » + tooltip listant les segments masqués', () => {
    const crumbs = [
      { label: 'Niveau A', to: '/a' },
      { label: 'Niveau B', to: '/a/b' },
      { label: 'Niveau C', to: '/a/b/c' },
      { label: 'Niveau D', to: '/a/b/c/d' },
      { label: 'Page courante', to: '/a/b/c/d/e', current: true },
    ]
    const { container } = renderCrumbs({ crumbs })
    // Un débordement « … » apparaît.
    const overflow = container.querySelector('.breadcrumb-overflow')
    expect(overflow).toBeInTheDocument()
    expect(overflow.textContent).toContain('…')
    // Tooltip (title) = libellés masqués complets.
    expect(overflow.getAttribute('title')).toMatch(/Niveau B/)
    expect(overflow.getAttribute('title')).toMatch(/Niveau C/)
    // Le premier, l'avant-dernier et le courant restent visibles.
    expect(screen.getByText('Niveau A')).toBeInTheDocument()
    expect(screen.getByText('Niveau D')).toBeInTheDocument()
    expect(screen.getByText('Page courante')).toHaveAttribute('aria-current', 'page')
    // Les segments masqués ne sont PAS dans le DOM visible.
    expect(screen.queryByText('Niveau B')).not.toBeInTheDocument()
    expect(screen.queryByText('Niveau C')).not.toBeInTheDocument()
  })

  it('ne tronque PAS quand il y a peu de segments', () => {
    const { container } = renderCrumbs({ pathname: '/ventes/devis' })
    expect(container.querySelector('.breadcrumb-overflow')).not.toBeInTheDocument()
  })

  it('un libellé long porte un title (info-bulle plein libellé)', () => {
    const longLabel = 'Un libellé de page particulièrement long qui doit être tronqué visuellement'
    const crumbs = [{ label: longLabel, to: '/x', current: true }]
    renderCrumbs({ crumbs })
    expect(screen.getByText(longLabel)).toHaveAttribute('title', longLabel)
  })

  it('la page courante n’est jamais coupée (pas de plafond de largeur) ; un parent long garde son title', () => {
    const parent = 'Un parent particulièrement long'
    const courante = 'Calepinage de la toiture nord'
    renderCrumbs({ crumbs: [{ label: parent, to: '/x' }, { label: courante, current: true }] })
    expect(screen.getByText(courante)).toHaveStyle({ maxWidth: 'none' })
    expect(screen.getByText(courante)).toHaveAttribute('title', courante)
    expect(screen.getByText(parent).style.maxWidth).toBe('')
    expect(screen.getByText(parent)).toHaveAttribute('title', parent)
  })
})

describe('VX11 — 1er segment cliquable vers le cockpit du module', () => {
  it('« Visites » (module coquille, repli to:null) reste un texte non cliquable', () => {
    // SOLMVP40 a sorti `rh` du MVP solaire (frontend/parked/README.md) : ce
    // cas utilisait `/rh/employes/42` pour illustrer une section SANS cockpit
    // unique (`sectionLabels` déclare un libellé texte, jamais `{label, to}`,
    // donc `to: null` par construction — voir NORMALIZED_MODULE_SECTION_LABELS
    // dans routes.meta.js). `visites` (features/visites/module.config.jsx,
    // `sectionLabels: { visites: 'Visites' }`) est un module GARDÉ qui suit la
    // même déclaration texte-seule, avec une vraie sous-page titrée
    // différemment (« Visites — Toutes les visites »).
    renderCrumbs({ pathname: '/visites/toutes' })
    const visites = screen.getByText('Visites')
    expect(visites.tagName.toLowerCase()).not.toBe('a')
  })

  it('« Stock » (cockpit connu) est un lien cliquable vers /stock quand on est sur une sous-page', () => {
    renderCrumbs({ pathname: '/stock/mouvements' })
    const stock = screen.getByText('Stock')
    expect(stock.tagName.toLowerCase()).toBe('a')
    expect(stock).toHaveAttribute('href', '/stock')
  })

  it('sur le cockpit lui-même, le 1er segment n’est PAS un lien vers soi-même', () => {
    renderCrumbs({ pathname: '/stock' })
    // Une seule miette : le titre courant seul (label section == label page).
    const current = screen.getByText('Stock')
    expect(current).toHaveAttribute('aria-current', 'page')
  })

  it('persiste taqinor.lastModule à chaque navigation', () => {
    window.localStorage.removeItem('taqinor.lastModule')
    renderCrumbs({ pathname: '/visites/toutes' })
    expect(window.localStorage.getItem('taqinor.lastModule')).toBe('visites')
  })
})

describe('AVIS338 — fil d\'Ariane sans doublon avec le titre', () => {
  it('le dernier maillon égal au titre de la page n\'est pas répété', () => {
    renderCrumbs({ pathname: '/visites/toutes', title: 'Visites — Toutes les visites' })
    expect(screen.queryByText('Visites — Toutes les visites')).not.toBeInTheDocument()
    expect(screen.getByText('Visites')).toBeInTheDocument()
  })

  it('sans titre fourni, le dernier maillon reste (comportement inchangé)', () => {
    renderCrumbs({ pathname: '/ventes/devis' })
    expect(screen.getByText('Devis')).toHaveAttribute('aria-current', 'page')
  })

  it('/carte est titrée « Carte » (plus « ERP Agentique »)', async () => {
    const { titleFor } = await import('./routes.meta')
    expect(titleFor('/carte')).toBe('Carte')
    renderCrumbs({ pathname: '/carte' })
    expect(screen.getByText('Carte')).toBeInTheDocument()
    expect(screen.queryByText('ERP Agentique')).not.toBeInTheDocument()
  })

  it('T6-J6 — chaque écran des Chantiers dit son titre ; sans titre déclaré, le produit est TAQINOR', async () => {
    const { titleFor } = await import('./routes.meta')
    const { default: config } = await import('../../features/installations/module.config')
    for (const { path } of config.routes) expect(titleFor(path), path).not.toBe('TAQINOR')
    expect(titleFor('/planification')).toBe('Planification')
    expect(titleFor('/interventions')).toBe('Interventions')
    expect(titleFor('/chantiers/demandes-achat')).toBe("Demandes d'achat")
    expect(titleFor('/ecran-sans-titre')).toBe('TAQINOR')
  })
})
