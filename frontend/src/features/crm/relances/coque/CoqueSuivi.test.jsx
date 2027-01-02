// Nouveau fichier car : composants neufs (coque du suivi, montés par un lot suivant).
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { cleanup, render, screen, within, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import config from '../../module.config.jsx'
import { estAutoriseEntree } from '../../../../router/moduleGating'
import { mockMatchMedia } from '../../../../test/matchMedia'
import { usePublierPoints } from '../controle/pointsControle'
import CoqueSuivi from './CoqueSuivi'
import Piece from './Piece'

vi.mock('../../../../components/layout/NotificationBell', () => ({
  default: () => <button type="button">Notifications</button>,
}))

function rendre({ cfg = config, role = 'admin', permissions = [], user, chemin = '/crm/relances', ...props } = {}) {
  const store = configureStore({ reducer: { auth: (s = { role, permissions, user }) => s } })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[chemin]}>
        <CoqueSuivi config={cfg} {...props}><Piece aria-label="File">contenu</Piece></CoqueSuivi>
      </MemoryRouter>
    </Provider>,
  )
}

const rail = () => screen.getByRole('navigation', { name: 'Menu du CRM' })
const ouvrirPlus = () => fireEvent.click(within(rail()).getByRole('button', { name: 'Plus' }))
const listePlus = () => screen.getByRole('list', { name: 'Autres écrans' })
const hrefs = (zone) => within(zone).getAllByRole('link').map((a) => a.getAttribute('href'))

afterEach(() => { cleanup(); vi.useRealTimers(); delete window.matchMedia })

const ROLES = [
  ['administrateur sans rôle fin', 'admin', []],
  ['responsable sans rôle fin', 'responsable', []],
  ['compte simple sans rôle fin', 'normal', []],
  ['rôle fin qui lit le CRM', 'normal', ['crm_voir']],
  ['rôle fin qui crée sans lire', 'normal', ['crm_creer']],
  ['rôle fin sans aucun droit CRM', 'normal', ['stock_voir']],
]

describe('Rail du CRM', () => {
  it.each([[2, 1, '3 points à voir'], [0, 1, '1 point à voir'], [0, 0, null]])('L5S-160 %i retard(s) et %i sans suite : la tuile Contrôle dit %s', (retards, sans, phrase) => {
    const donnees = { exceptions: { en_retard: { total: retards }, sans_prochaine_etape: { total: sans } } }
    const Lecture = () => { usePublierPoints(donnees, true); return null }
    const { unmount } = render(<Lecture />)
    rendre()
    expect(within(rail()).getByRole('link', { name: phrase ? `Contrôle ${phrase}` : 'Contrôle' })).toBeInTheDocument()
    unmount()
  })

  it.each(ROLES)('%s : chaque entrée du menu est sur le rail ou sous « Plus », aucune de trop', (_nom, role, permissions) => {
    rendre({ role, permissions })
    const attendu = config.nav.items.filter((it) => estAutoriseEntree(it, role, permissions)).map((it) => it.to)
    ouvrirPlus()
    const plus = hrefs(listePlus()).filter((h) => h !== '/apps')
    // « Contrôle » n'est pas une entrée du menu : c'est une vue du cockpit, sous le même droit que lui.
    const controle = '/crm/cockpit?vue=controle'
    expect(hrefs(rail()).includes(controle)).toBe(attendu.includes('/crm/cockpit'))
    const tuiles = hrefs(rail()).filter((h) => !plus.includes(h) && h !== '/apps' && h !== controle)
    expect([...tuiles, ...plus].sort()).toEqual([...attendu].sort())
    expect(hrefs(listePlus())).toContain('/apps')
  })

  // L5F-291 — même règle que le menu de l'ERP.
  it('une page d’équipe sans contenu pour ce compte n’est ni sur le rail ni sous « Plus »', () => {
    rendre({ role: 'normal', user: { cockpit_equipe_visible: false, attribution_leads_visible: false } })
    ouvrirPlus()
    const tout = [...hrefs(rail()), ...hrefs(listePlus())]
    expect(tout).not.toContain('/crm/cockpit-equipe')
    expect(tout).not.toContain('/crm/attribution')
    expect(tout).toContain('/crm/leads')
  })

  it('les tuiles portent les icônes de la maquette : liste pour Relances, fiche à lignes pour Leads', () => {
    rendre()
    const icone = (nom) => within(rail()).getByRole('link', { name: nom }).querySelector('svg')
    expect(icone('Relances')).toHaveClass('lucide-list')
    expect(icone('Leads')).toHaveClass('lucide-square-equal')
  })

  it('les icônes du rail, « Plus » compris : 20 px, trait 2,2', () => {
    rendre()
    const icones = [...rail().querySelectorAll('svg')]
    expect(icones).toHaveLength(5)
    for (const svg of icones) {
      expect(svg).toHaveAttribute('width', '20')
      expect(svg).toHaveAttribute('stroke-width', '2.2')
    }
  })

  it('les tuiles, dans l’ordre', () => {
    rendre()
    expect(within(rail()).getAllByRole('link').map((a) => a.textContent))
      .toEqual(['Relances', 'Contrôle', 'Équipe', 'Leads'])
    expect(hrefs(rail())).toEqual(['/crm/cockpit', '/crm/cockpit?vue=controle', '/crm/cockpit-equipe', '/crm/leads'])
  })

  it('sans droit de lecture CRM, les tuiles gardées par la route disparaissent', () => {
    rendre({ role: 'normal', permissions: ['stock_voir'] })
    expect(within(rail()).getAllByRole('link').map((a) => a.textContent)).toEqual(['Équipe'])
  })

  it('une entrée ajoutée au menu apparaît sous « Plus » (aucune liste recopiée)', () => {
    const neuve = { to: '/crm/ecran-neuf', label: 'Écran neuf', roles: ['admin'] }
    rendre({ cfg: { ...config, nav: { ...config.nav, items: [...config.nav.items, neuve] } } })
    ouvrirPlus()
    expect(within(listePlus()).getByRole('link', { name: 'Écran neuf' })).toBeInTheDocument()
  })

  it('la vue courante porte aria-current, et elle seule', () => {
    rendre({ chemin: '/crm/leads/12' })
    const courants = within(rail()).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page')
    expect(courants.map((a) => a.textContent)).toEqual(['Leads'])
  })

  it('L5S-286 : le contrôle en page entière marque sa tuile, pas celle de la file ; la seconde file est sous « Plus »', () => {
    rendre({ chemin: '/crm/cockpit?vue=controle' })
    const courants = within(rail()).getAllByRole('link').filter((a) => a.getAttribute('aria-current') === 'page')
    expect(courants.map((a) => a.textContent)).toEqual(['Contrôle'])
    ouvrirPlus()
    expect(hrefs(listePlus())).toContain('/crm/relances')
  })

  it('une page rangée sous « Plus » y est marquée, et Échap referme la liste', () => {
    rendre({ chemin: '/crm/forecast' })
    expect(within(rail()).getByRole('button', { name: 'Plus' })).toHaveAttribute('data-courant', 'oui')
    ouvrirPlus()
    expect(within(listePlus()).getByRole('link', { name: 'Forecast' })).toHaveAttribute('aria-current', 'page')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('list', { name: 'Autres écrans' })).toBeNull()
  })
})

describe('Coque du suivi', () => {
  it('un seul repère main, qui porte les pièces ; la racine porte les jetons du CRM', () => {
    const { container } = rendre()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(within(screen.getByRole('main')).getByRole('region', { name: 'File' })).toHaveClass('cs-piece')
    expect(container.firstChild).toHaveClass('crm-jetons')
  })

  it('le bandeau écrit le titre, la date, l’avancement et l’heure de lecture à l’heure du Maroc', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-28T11:00:00Z'))
    rendre({ faites: 4, total: 21, lueA: '2026-12-28T10:42:00Z' })
    const bandeau = screen.getByRole('banner')
    expect(bandeau).toHaveTextContent('Relances')
    expect(bandeau).toHaveTextContent('lundi 28 décembre')
    expect(bandeau).toHaveTextContent('4 faites sur 21')
    expect(bandeau).toHaveTextContent('À jour, 10 h 42')
  })

  it.each([
    ['2026-12-28T09:42:00Z', 'À jour, 9 h 42'],
    ['2026-12-28T00:05:00Z', 'À jour, 0 h 05'],
  ])('l’heure de lecture %s s’écrit sans zéro initial', (lueA, ecrit) => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-28T11:00:00Z'))
    rendre({ lueA })
    expect(screen.getByRole('banner')).toHaveTextContent(ecrit)
  })

  it('sans nombres servis ni lecture, le bandeau n’invente rien', () => {
    rendre()
    const bandeau = screen.getByRole('banner')
    expect(bandeau).not.toHaveTextContent('sur')
    expect(bandeau).not.toHaveTextContent('À jour')
  })

  it('l’avancement devient un bouton quand l’écran sait montrer ce qui est fait', () => {
    const voir = vi.fn()
    rendre({ faites: 1, total: 2, onVoirFait: voir })
    fireEvent.click(screen.getByRole('button', { name: /1 faite sur 2/ }))
    expect(voir).toHaveBeenCalledTimes(1)
  })

  it('le cadre de l’ERP remplacé, la cloche est à un clic dans le bandeau', async () => {
    rendre()
    expect(await within(screen.getByRole('banner')).findByRole('button', { name: 'Notifications' })).toBeInTheDocument()
  })

  it('au téléphone : ni bandeau, ni rail, ni second repère main', () => {
    mockMatchMedia(true)
    rendre()
    expect(screen.queryByRole('banner')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByRole('main')).toBeNull()
    expect(screen.getByRole('region', { name: 'File' })).toBeInTheDocument()
  })
})

describe('Feuille du suivi', () => {
  const feuille = () => readFileSync(resolve(process.cwd(), 'src/styles/lead/46-suivi.css'), 'utf8')

  it('la coque fixe la taille de base du texte à 14 px par le jeton', () => {
    expect(feuille()).toMatch(/\.cs-coque \{[^}]*font-size: var\(--t-14\);/)
  })

  it('les filtres tiennent sur une ligne ; au téléphone la rangée défile et les pastilles se serrent', () => {
    const css = feuille()
    expect(css).toMatch(/\.cs-filtres \{[^}]*flex-wrap: nowrap;/)
    const telephone = css.slice(css.indexOf('@media (max-width: 767px)'))
    expect(telephone).toMatch(/\.cs-filtres \{[^}]*overflow-x: auto;/)
    expect(telephone).toMatch(/\.cs-filtre \{[^}]*padding: 0 14px;/)
  })

  // L5S-281 — un `.sr-only` (absolu) sorti de la zone qui défile allongeait le document : 389 px de vide
  // sous la coque à 1440 × 900 (mesuré). Chaque zone qui défile est le repère de ses enfants absolus.
  it('L5S-281 chaque zone qui défile dans la coque retient ses enfants absolus (aucune bande vide dessous)', () => {
    const css = feuille().replace(/\/\*[\s\S]*?\*\//g, '')
    const regles = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [m[1].trim(), m[2]])
    const defilent = regles.filter(([sel, corps]) => /\.cs-(corps|colonne|file__cadre)\b/.test(sel)
      && !sel.includes('@') && /overflow(-y)?:\s*auto/.test(corps))
    expect(defilent.map(([sel]) => sel)).toEqual([
      ".cs-coque[data-cadre='plein'] .cs-corps",
      ".cs-suivi[data-disposition='large'] .cs-file__cadre",
      '.cs-colonne',
    ])
    for (const [sel, corps] of defilent) expect(`${sel} { ${corps} }`).toMatch(/position:\s*relative/)
  })

  // L5S-286 — maquette : en disposition étroite, la tête de la ligne marquée reste bleu nuit une fois ouverte.
  it('L5S-286 étroite : la tête bleu nuit de la ligne marquée ne dépend pas de « ouverte »', () => {
    const css = feuille().replace(/\/\*[\s\S]*?\*\//g, '')
    const tete = /\.cs-suivi\[data-disposition='etroite'\] \.cs-file__cadre li\[data-marquee\]([^{]*)> \.cs-ligne__rang \{([^}]*)\}/.exec(css)
    expect(tete).not.toBeNull()
    expect(tete[1]).not.toContain('data-ouverte')
    expect(tete[2]).toContain('var(--panneau-nuit)')
    expect(css).not.toMatch(/li\[data-marquee\]:not\(\[data-ouverte\]\)/)
  })

  it('L5S-286 « Pas joint : le suivi continue… » se lit sous la ligne marquée, jamais sous chaque appel', () => {
    const css = feuille().replace(/\/\*[\s\S]*?\*\//g, '')
    const montrees = [...css.matchAll(/([^{}]*\.cs-ligne__effet) \{[^}]*display: block/g)].map((m) => m[1].trim())
    expect(montrees).toEqual([".cs-suivi[data-disposition='etroite'] li[data-marquee] > .cs-ligne__effet"])
    expect(css).toMatch(/\.cs-ligne__effet \{ display: none;/)
  })

  // L5S-286 — maquette : étroite, Contrôle et Équipe côte à côte au-dessus de la file.
  it('L5S-286 étroite : les deux pièces repliées tiennent côte à côte, deux colonnes égales au téléphone', () => {
    const css = feuille()
    expect(css).toMatch(/\.cs-etages \{ grid-template-columns: auto minmax\(0, 1fr\); \}/)
    expect(css).toMatch(/@media \(max-width: 767px\) \{ \.cs-etages \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); \} \}/)
  })

  // L5S-294 — mesuré au banc : première ligne à 414 px en 390 × 844 (420 permis), 319 et 309 px à 1279
  // (320 permis). Ces trois règles tiennent la mesure ; en retirer une la fait dépasser.
  it('L5S-294 étroite : la tête de la file est resserrée, les périodes tiennent sur une rangée au téléphone', () => {
    const css = feuille().replace(/\/\*[\s\S]*?\*\//g, '')
    expect(css).toMatch(/\.cs-suivi\[data-disposition='etroite'\] \{ gap: 8px; \}/)
    expect(css).toMatch(/\.cs-suivi\[data-disposition='etroite'\] \.cs-file__cadre \{ padding-top: 4px; \}/)
    expect(css).toMatch(/\.cs-suivi\[data-disposition='etroite'\] \[data-testid='cockpit-file'\] > \[class\*='shadow-card'\] > :first-child \{ padding-block: 0 4px; \}/)
    expect(css).toMatch(/\.cs-suivi-onglets \[role='tablist'\] \{ display: grid; grid-template-columns: repeat\(4, auto\);/)
  })

  // L5S-283 — mesuré au banc par script sur les trois écrans à 1440, 1279 et 390 : seul texte actif sous 4,5,
  // le badge rouge translucide posé sur le papier de la ligne ouverte (4,37). Sur la surface blanche : 5,7.
  it('L5S-283 ligne ouverte : le badge rouge se pose sur la surface, jamais en translucide sur le papier', () => {
    expect(feuille()).toMatch(/\.cs-ligne\[data-ouverte\] \.cs-ligne__dessous \[class\*='bg-destructive\/'\]\[class\*='text-destructive'\] \{ border-color: currentColor; background-color: var\(--surface\); \}/)
  })

  it('aucune couleur écrite : seulement des variables', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/lead/46-suivi.css'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      // Seule exception : le bloc sombre (L5S-288) mélange des JETONS entre eux ; une valeur y reste refusée.
      .replace(/(:root\.dark[^{}]*\{)([^{}]*)\}/g, (_, tete, corps) => `${tete}${corps.replace(/\bcolor-mix\(in srgb,/g, '(')}}`)
    const declarations = [...css.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]).join(';')
      .replace(/var\(--[a-z0-9-]+\)/g, '')
    expect(declarations).not.toMatch(/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|color-mix)\(|\b(white|black|red|green|orange|gr[ae]y)\b(?!-)/i)
  })
})
