import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, cleanup } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import userEvent from '@testing-library/user-event'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { configureStore } from '@reduxjs/toolkit'

const navigateMock = vi.fn()
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig()),
  useNavigate: () => navigateMock,
}))

// TCH123 — le bouton ✓+ lit les tâches liées : le client est mocké, jamais le réseau.
const tachesApiMock = vi.hoisted(() => ({ listerTaches: vi.fn() }))
vi.mock('../../api/tachesApi', async (importOriginal) => ({
  ...(await importOriginal()),
  listerTaches: tachesApiMock.listerTaches,
}))

// Les cloches font des appels API au montage : on les neutralise.
vi.mock('./NotificationBell', () => ({ default: () => null }))
vi.mock('./GlobalSearch', () => ({ default: () => null }))
// ThemeToggle dépend d'un ThemeProvider (hors périmètre de ce test).
vi.mock('../../design/ThemeToggle', () => ({ ThemeToggle: () => null }))
// VX46 — PreferencesPanel dépend lui aussi d'un ThemeProvider (useDensity),
// hors périmètre de ce test (comme ThemeToggle ci-dessus).
vi.mock('../../pages/preferences/PreferencesPanel', () => ({ default: () => null }))
// VX181 — Header appelle désormais useTheme() directement (3 options thème
// du menu utilisateur, seul accès sous md où ThemeToggle est masqué) : même
// hors-périmètre ThemeProvider que ci-dessus, on fournit un repli minimal.
vi.mock('../../design/theme-context', () => ({
  useTheme: () => ({ theme: 'system', setTheme: vi.fn() }),
}))

import { exempleContrat } from '../../test/fixtures/contractSamples'
import priseEnMain from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import contratSuivi from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_suivi.json'
import api from '../../api/axios'
import { oublierSuivis } from '../../features/onboarding/priseEnMain/referentAcces'
import Header from './Header'
import { resetTenantTheme, setTenantTheme } from '../../design/tenantTheme'
import { useLibelleFil } from './libelleFil'
import { etatEntete, mesurerEntete, CHAMP_PLEIN_PX, ECART_MIN_PX } from './placeEntete'

function makeStore() {
  return configureStore({
    reducer: {
      auth: (s = { user: { username: 'reda', email: 'r@x.ma' } }) => s,
    },
  })
}

function renderHeader(path = '/dashboard') {
  return render(
    <Provider store={makeStore()}>
      <MemoryRouter initialEntries={[path]}>
        <Header onMenu={() => {}} />
      </MemoryRouter>
    </Provider>,
  )
}

describe('Header — I136 polissage en-tête', () => {
  beforeEach(() => navigateMock.mockClear())

  it('garde .header-title comme NON-heading (collision e2e avec le h2 de page)', () => {
    const { container } = renderHeader()
    const titleEl = container.querySelector('.header-title')
    expect(titleEl).toBeInTheDocument()
    // Ne doit JAMAIS être role=heading.
    expect(titleEl.getAttribute('role')).not.toBe('heading')
    expect(titleEl.tagName.toLowerCase()).not.toMatch(/^h[1-6]$/)
  })

  it('T6-J6 — écran sans titre déclaré : le nom de la société (marque blanche), jamais un nom écrit en dur', () => {
    setTenantTheme({ nom_affichage: 'ACME' })
    const { container } = renderHeader('/ecran-sans-titre')
    expect(container.querySelector('.header-title')).toHaveTextContent(/^ACME$/)
    act(() => resetTenantTheme())
  })

  // ODY5 — le repère de marque ramène désormais au MENU D'ACCUEIL (`/apps`) :
  // dans le paradigme ERP-Apps, « accueil » = mes apps, et le tableau de bord
  // n'est qu'une app parmi elles.
  it('expose un repère de marque/logo CLIQUABLE qui ramène au Menu d’accueil', async () => {
    renderHeader('/ventes/devis')
    const brand = screen.getByRole('button', { name: /accueil|taqinor/i })
    expect(brand).toBeInTheDocument()
    await userEvent.click(brand)
    expect(navigateMock).toHaveBeenCalledWith('/apps')
  })

  it('affiche l\'affordance ⌘K avec une touche kbd', () => {
    const { container } = renderHeader()
    const kbd = container.querySelector('.header-cmdk-kbd')
    expect(kbd).toBeInTheDocument()
    expect(kbd.tagName.toLowerCase()).toBe('kbd')
  })

  it('le déclencheur ⌘K émet l\'événement de palette de commandes', async () => {
    renderHeader()
    const listener = vi.fn()
    window.addEventListener('taqinor:command-palette', listener)
    await userEvent.click(screen.getByLabelText(/Recherche et commandes/i))
    expect(listener).toHaveBeenCalled()
    window.removeEventListener('taqinor:command-palette', listener)
  })
})

describe('Header — menu du compte', () => {
  it('TR-19 — « Changer mon mot de passe » ouvre la page', async () => {
    navigateMock.mockClear()
    renderHeader()
    await userEvent.click(screen.getByRole('button', { name: /Menu utilisateur/ }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Changer mon mot de passe' }))
    expect(navigateMock).toHaveBeenCalledWith('/mot-de-passe')
  })
})

/* ── ODY5 — identité d'app + sortie canonique ──────────────────────────── */
describe('Header — ODY5 : la topbar dit dans quelle app on est, et comment en sortir', () => {
  beforeEach(() => navigateMock.mockClear())

  it('affiche la pastille de l’app active, et elle CHANGE avec la route', () => {
    const ventes = renderHeader('/ventes/devis')
    expect(ventes.container.querySelector('.header-app-pill-name').textContent).toBe('VENTES')
    ventes.unmount()

    const dash = renderHeader('/dashboard')
    expect(dash.container.querySelector('.header-app-pill-name').textContent).toBe('TABLEAU DE BORD')
  })

  it('hors de toute app (Menu d’accueil), aucune pastille d’app n’est affichée', () => {
    const { container } = renderHeader('/apps')
    expect(container.querySelector('.header-app-pill')).toBeNull()
  })

  it('le bouton ⊞ est LA sortie canonique : il ramène au Menu d’accueil', async () => {
    renderHeader('/ventes/devis')
    await userEvent.click(screen.getByRole('button', { name: 'Toutes les apps' }))
    expect(navigateMock).toHaveBeenCalledWith('/apps')
  })

  it('il n’existe QU’UNE sortie ⊞ dans l’en-tête (jamais deux affordances concurrentes)', () => {
    renderHeader('/ventes/devis')
    expect(screen.getAllByRole('button', { name: 'Toutes les apps' })).toHaveLength(1)
  })

  it('le fil d’Ariane reste une hiérarchie app › page (1er segment cliquable vers le cockpit)', () => {
    const { container } = renderHeader('/ventes/factures')
    const link = container.querySelector('.breadcrumbs a')
    expect(link).toBeInTheDocument()
    // ODY5 — pointe vers le cockpit de l'APP active (VX11), pas vers un
    // segment d'URL intermédiaire inexistant.
    expect(link).toHaveAttribute('href', '/ventes/cockpit')
  })

  it('ODY5 — un titre de sous-route n’est plus masqué par le préfixe générique (/crm/cockpit ≠ « Clients »)', () => {
    const { container } = renderHeader('/crm/forecast')
    expect(container.querySelector('.header-title').textContent).not.toBe('Clients')
  })

  // T4-X1-016 — un écran qui édite un objet précis (« Réviser » → DEV-…) nomme cet objet
  // dans le fil d'Ariane au lieu du titre générique de la route (« Nouveau devis solaire »).
  it('T4-X1-016 — le fil d’Ariane nomme l’objet que l’écran édite, puis redevient générique', () => {
    function Ecran() {
      useLibelleFil('Édition — DEV-202611-0142')
      return null
    }
    const { container, rerender } = render(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/ventes/devis/nouveau?edit=142']}>
          <Header onMenu={() => {}} />
          <Ecran />
        </MemoryRouter>
      </Provider>,
    )
    expect(container.querySelector('.breadcrumb-current').textContent).toBe('Édition — DEV-202611-0142')
    rerender(
      <Provider store={makeStore()}>
        <MemoryRouter initialEntries={['/ventes/devis/nouveau?edit=142']}>
          <Header onMenu={() => {}} />
        </MemoryRouter>
      </Provider>,
    )
    // AVIS338 — redevenu égal au titre de la page : le maillon n'est plus répété.
    expect(container.querySelector('.breadcrumb-current')).toBeNull()
    expect(container.querySelector('.header-title').textContent).toBe('Nouveau devis solaire')
  })
})

/* ── U3 — Mobile header layout ─────────────────────────────────────────
   Garantit que le header est une RANGÉE PLATE sans chevauchement :
   header > header-left | header-right (frères directs, pas imbriqués).
   Ces tests couvrent la structure DOM — les règles CSS de z-index /
   safe-area ne sont pas vérifiables en jsdom (pas de layout réel),
   mais une régression de structure DOM suffit à casser le rendu mobile.
   ─────────────────────────────────────────────────────────────────── */
describe('Header — U3 layout mobile : rangée plate sans chevauchement', () => {
  beforeEach(() => navigateMock.mockClear())

  it('le <header> contient exactement .header-left et .header-right comme enfants directs de la rangée', () => {
    const { container } = renderHeader()
    const header = container.querySelector('header.header')
    expect(header).toBeInTheDocument()

    // Les deux groupes sont des enfants DIRECTS du <header>.
    const left  = header.querySelector(':scope > .header-left')
    const right = header.querySelector(':scope > .header-right')
    expect(left).toBeInTheDocument()
    expect(right).toBeInTheDocument()
  })

  it('le bouton hamburger (menu) est dans .header-left', () => {
    const { container } = renderHeader()
    const left = container.querySelector('.header-left')
    const menuBtn = left.querySelector('.header-menu-btn')
    expect(menuBtn).toBeInTheDocument()
    expect(menuBtn).toHaveAttribute('aria-label', 'Ouvrir le menu')
  })

  it('.header-heading (titre + fil d\'Ariane) est dans .header-left et NON dupliqué', () => {
    const { container } = renderHeader('/ventes')
    const headings = container.querySelectorAll('.header-heading')
    expect(headings.length).toBe(1)
    // Doit être dans .header-left, pas dans .header-right.
    const left = container.querySelector('.header-left')
    expect(left.contains(headings[0])).toBe(true)
  })

  it('.header-title est présent, non vide et dans .header-heading', () => {
    const { container } = renderHeader('/dashboard')
    const titleEl = container.querySelector('.header-title')
    expect(titleEl).toBeInTheDocument()
    // Le titre ne doit pas être vide (titleFor retourne au moins '')
    // et doit être DANS .header-heading (pas flottant hors du groupe).
    const heading = container.querySelector('.header-heading')
    expect(heading).toContainElement(titleEl)
  })

  it('le <header> est un <header> sémantique (balise landmark) avec un seul niveau', () => {
    const { container } = renderHeader()
    // Aucun <header> imbriqué (cela créerait deux landmarks header).
    const headers = container.querySelectorAll('header')
    expect(headers.length).toBe(1)
  })
})

/* ── TCH123 — pastille ✓+ des tâches liées à la fiche ─────────────────── */
describe('Header — TCH123 : ✓+ visible avec taches_voir seulement', () => {
  const item = exempleContrat('taches', 'item')
  const rendreAvec = (permissions, chemin, modulesDesactives = []) => {
    const etat = { user: { username: 'reda', email: 'r@x.ma' }, permissions, modulesDesactives }
    const store = configureStore({ reducer: { auth: (s = etat) => s } })
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={[chemin]}>
          <Header onMenu={() => {}} />
        </MemoryRouter>
      </Provider>,
    )
  }
  beforeEach(() => {
    tachesApiMock.listerTaches.mockReset()
    tachesApiMock.listerTaches.mockResolvedValue({ data: { count: 1, next: null, results: [{ ...item, id: 20 }] } })
  })

  it('avec taches_voir, sur la fiche d\'un lead : la pastille ✓+ et le compte des tâches ouvertes liées', async () => {
    rendreAvec(['taches_voir'], '/crm/leads/5')
    expect(await screen.findByRole('button', { name: /Tâches liées à cette fiche/ })).toBeInTheDocument()
    expect(tachesApiMock.listerTaches).toHaveBeenCalledWith({ cible: 'crm.lead', cible_id: 5, ouvertes: 1 })
  })

  it('sans taches_voir : aucune pastille, aucune requête Tâches, le reste de l\'en-tête est là', async () => {
    const { container } = rendreAvec([], '/crm/leads/5')
    expect(screen.getByRole('button', { name: 'Toutes les apps' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('button', { name: /Tâches liées à cette fiche/ })).toBeNull()
    expect(tachesApiMock.listerTaches).not.toHaveBeenCalled()
    expect(container.querySelector('.tch-ici')).toBeNull()
  })

  it('F4 revue #15 — avec taches_voir mais le module Tâches éteint pour la société : aucune pastille, aucune requête Tâches', async () => {
    const { container } = rendreAvec(['taches_voir'], '/crm/leads/5', ['taches'])
    expect(screen.getByRole('button', { name: 'Toutes les apps' })).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 50))
    expect(screen.queryByRole('button', { name: /Tâches liées à cette fiche/ })).toBeNull()
    expect(tachesApiMock.listerTaches).not.toHaveBeenCalled()
    expect(container.querySelector('.tch-ici')).toBeNull()
  })
})

/* ── AVIS338 — lisibilité de la coque (pastille ambre, avatar) ──────────── */
describe('Header — AVIS338', () => {
  it('Badge warning utilise --warning-text (jamais text-warning, 2,3:1 en clair)', async () => {
    const { badgeVariants } = await import('../../ui/Badge')
    const cls = badgeVariants({ tone: 'warning' })
    expect(cls).toMatch(/text-warning-text/)
    expect(cls).not.toMatch(/(^|\s)text-warning(\s|$)/)
  })

  it('la lettre de l\'avatar n\'est plus blanche sur or (1,89:1)', () => {
    const { container } = renderHeader()
    const fallback = container.querySelector('.header-user-avatar-rt span')
    expect(fallback).toBeInTheDocument()
    expect(fallback.className).toMatch(/text-primary-foreground/)
    expect(fallback.className).not.toMatch(/text-white/)
  })
})

/* ── Lot 66 (fidélité) — l'en-tête commun ne superpose jamais rien ────────────
   1280 × 720, compte « demo_admin » : la cloche chevauchait l'icône de langue, le titre touchait le champ de recherche dont
   le texte était coupé (« Rechercher (l »). Une décision (placeEntete.js::etatEntete) sur les largeurs naturelles, publiée
   sur `.header[data-entete]`, et la VRAIE feuille 02-coquille.css qui l'applique (règles sans média). jsdom ne dispose
   rien : les boîtes sont posées à la main ; les pixels se mesurent sur la pile. */
describe('Lot 66 — en-tête commun : rien ne se recouvre, le champ se replie derrière sa loupe', () => {
  const M = { ecart: 12, gauche: 162, titre: 91, droite: 693, cmdk: 81, loupe: 40 }
  const base = 162 + 91 + 12 + 693

  it('etatEntete : le champ entier s’il tient, sinon la loupe, sinon compact ; jamais de va-et-vient au pixel', () => {
    expect(etatEntete({ ...M, interieur: base + CHAMP_PLEIN_PX })).toBe('champ')
    expect(etatEntete({ ...M, interieur: base + CHAMP_PLEIN_PX - 1 })).toBe('icone')
    expect(etatEntete({ ...M, interieur: base - 81 + 40 })).toBe('icone')
    expect(etatEntete({ ...M, interieur: base - 81 + 40 - 1 })).toBe('compact')
    expect(etatEntete({ ...M, interieur: base + CHAMP_PLEIN_PX + 4 }, 'icone')).toBe('icone')
    expect(etatEntete({ ...M, interieur: base + CHAMP_PLEIN_PX + 40 }, 'icone')).toBe('champ')
    // La feuille ne pose aucun écart : la décision en garde ECART_MIN_PX quand même entre le titre et la droite.
    const sansEcart = { ...M, ecart: 0 }
    expect(etatEntete({ ...sansEcart, interieur: 162 + 91 + ECART_MIN_PX + 693 + CHAMP_PLEIN_PX })).toBe('champ')
    expect(etatEntete({ ...sansEcart, interieur: 162 + 91 + ECART_MIN_PX + 693 + CHAMP_PLEIN_PX - 1 })).toBe('icone')
  })

  const poser = (el, w) => { el.getBoundingClientRect = () => ({ left: 0, top: 0, right: w, bottom: 36, width: w, height: w ? 36 : 0, x: 0, y: 0 }) }
  function monterEntete(largeurEntete) {
    const r = renderHeader('/calepinage')
    const header = r.container.querySelector('header.header')
    poser(header, largeurEntete)
    for (const el of header.querySelectorAll('.header-left > :not(.header-heading)')) poser(el, el.classList.contains('header-menu-btn') ? 0 : 120)
    Object.defineProperty(header.querySelector('.header-title'), 'scrollWidth', { configurable: true, value: 91 })
    for (const grappe of header.querySelectorAll('.header-right > *')) {
      poser(grappe, 100)
      for (const el of grappe.children) poser(el, el.classList.contains('header-cmdk') ? 73 : el.classList.contains('header-usermenu-trigger') ? 432 : 33)
    }
    act(() => { window.dispatchEvent(new Event('resize')) })
    return header
  }

  it('la coque publie l’état : champ quand l’en-tête est large, loupe puis compact à mesure qu’il se resserre', () => {
    const vus = []
    for (const w of [3000, 1600, 1300, 1100, 1000, 900, 800, 600, 400]) {
      const header = monterEntete(w)
      vus.push(header.getAttribute('data-entete'))
      cleanup()
    }
    expect(vus[0]).toBe('champ')
    expect(vus).toContain('icone')
    expect(vus[vus.length - 1]).toBe('compact')
    const rang = { champ: 0, icone: 1, compact: 2 }
    for (let i = 1; i < vus.length; i += 1) expect(rang[vus[i]]).toBeGreaterThanOrEqual(rang[vus[i - 1]])
  })

  // Sur la pile (1024 px, /crm/leads → /ventes/devis) l'en-tête basculait compact ↔ loupe à chaque mesure : la pastille,
  // réutilisée d'une app à l'autre, gardait la largeur de « CRM » quand l'état compact taisait « VENTES ».
  it('un nom tu par l’état compact compte pour SON texte, même jamais vu ou changé depuis la dernière mesure', () => {
    const avant = globalThis.OffscreenCanvas
    // 10 px par lettre dans la police calculée : la mesure de secours des noms tus.
    globalThis.OffscreenCanvas = class { getContext() { return { font: '', measureText: (t) => ({ width: 10 * t.length }) } } }
    try {
      document.body.innerHTML = '<header class="header"><div class="header-left"><button class="header-app-pill" style="column-gap: 6px">'
        + '<span class="header-app-pill-icon"></span><span class="header-app-pill-name">CRM</span></button>'
        + '<div class="header-heading"><div class="header-title">Leads</div></div></div><div class="header-right"></div></header>'
      const header = document.querySelector('header')
      const pastille = header.querySelector('.header-app-pill')
      const nom = header.querySelector('.header-app-pill-name')
      poser(header, 1000)
      const memoire = new WeakMap()
      // Vu en entier : « CRM » fait 27 px, la pastille 72.
      poser(pastille, 72); poser(nom, 27)
      const plein = mesurerEntete(header, memoire).gauche
      // L'état compact le tait : la pastille rétrécit, le nom compte toujours (27 px, de mémoire).
      poser(pastille, 39); poser(nom, 0)
      expect(mesurerEntete(header, memoire).gauche).toBeGreaterThanOrEqual(plein)
      // Même pastille, autre app, nom toujours tu : « VENTES » compte pour ses 60 px, pas pour les 27 de « CRM ».
      nom.textContent = 'VENTES'
      expect(mesurerEntete(header, memoire).gauche).toBeGreaterThanOrEqual(39 + 60)
      // Nom jamais vu (nouvelle pastille, mémoire vide) : jamais 0.
      expect(mesurerEntete(header, new WeakMap()).gauche).toBeGreaterThanOrEqual(39 + 60)
    } finally { globalThis.OffscreenCanvas = avant; document.body.innerHTML = '' }
  })

  it('au téléphone et à la tablette (≤ 900 px), rien n’est publié : les règles à média existantes gardent la main', () => {
    const avant = window.matchMedia
    window.matchMedia = vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }))
    try {
      expect(monterEntete(600).hasAttribute('data-entete')).toBe(false)
    } finally { window.matchMedia = avant; cleanup() }
  })

  describe('la vraie feuille 02-coquille.css applique l’état (règles sans média)', () => {
    const styles = []
    afterEach(() => { styles.splice(0).forEach((s) => s.remove()); cleanup() })
    function monter(etat, { deplie = false } = {}) {
      for (const f of ['deploy/02-coquille.css', 'deploy/16-p67-composants.css']) {
        const s = document.createElement('style')
        s.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/${f}`, 'utf8')
        document.head.appendChild(s)
        styles.push(s)
      }
      const r = render(<header className="header" data-entete={etat}>
        <div className="header-left"><button type="button" className="header-brand" />
          <button type="button" className="header-app-pill"><span className="header-app-pill-name">CALEPINAGE</span></button>
          <div className="header-heading"><div className="header-title">Calepinages</div></div></div>
        <div className="header-right">
          <div className="header-cluster header-cluster-search">
            <div className={`gs-wrap${deplie ? ' gs-wrap-expanded' : ''}`}><button type="button" className="gs-mobile-toggle" />
              <input className="gs-input gs-input-themed" /></div>
            <button type="button" className="header-cmdk"><kbd className="header-cmdk-kbd">⌘K</kbd></button>
            <button type="button" className="nb-btn">apps</button></div>
          <div className="header-cluster header-cluster-comm"><button type="button" className="nb-btn">cloche</button></div>
          <div className="header-user header-cluster header-cluster-account"><button type="button" className="nb-btn header-lang-btn">FR</button>
            <button type="button" className="header-usermenu-trigger"><span className="header-user-name">demo_admin</span></button></div>
        </div></header>)
      const q = (s) => r.container.querySelector(s)
      return { q, cs: (s) => getComputedStyle(q(s)) }
    }
    const px = (v) => (String(v).endsWith('rem') ? parseFloat(v) * 16 : parseFloat(v))

    it('les grappes et leurs boutons ne rétrécissent jamais sous leur contenu ; un écart d’au moins 8 px sépare titre et droite', () => {
      const { cs } = monter('champ')
      expect(px(cs('.header').columnGap)).toBeGreaterThanOrEqual(ECART_MIN_PX)
      for (const s of ['.header-cluster-comm', '.header-cluster-account', '.header-cluster-comm > .nb-btn',
        '.header-cluster-search > .header-cmdk', '.header-lang-btn', '.header-usermenu-trigger', '.header-app-pill']) {
        expect(cs(s).flexShrink, s).toBe('0')
      }
      expect(cs('.header-right').minWidth).toBe('auto')
      expect(cs('.header-title').textOverflow).toBe('ellipsis')
      expect(cs('.header-title').whiteSpace).toBe('nowrap')
      expect(cs('.header-title').overflow).toBe('hidden')
    })

    it('champ : le champ est là, la loupe non ; icône : seule la loupe reste (ni champ ni ⌘K)', () => {
      const champ = monter('champ')
      expect(champ.cs('.gs-input').display).not.toBe('none')
      expect(champ.cs('.gs-mobile-toggle').display).toBe('none')
      expect(champ.cs('.header-cmdk').display).not.toBe('none')
      cleanup()
      const icone = monter('icone')
      expect(icone.cs('.gs-input').display).toBe('none')
      expect(icone.cs('.gs-mobile-toggle').display).toBe('flex')
      expect(icone.cs('.header-cmdk').display).toBe('none')
      expect(icone.cs('.header-user-name').display).not.toBe('none')
    })

    it('loupe touchée : le champ se déplie par-dessus l’en-tête, sur la surface du thème', () => {
      const { cs } = monter('icone', { deplie: true })
      expect(cs('.gs-input').display).toBe('block')
      expect(cs('.gs-mobile-toggle').display).toBe('none')
      expect(cs('.gs-wrap').position).toBe('absolute')
      expect(cs('.gs-wrap').backgroundColor).toBe('var(--card)')
    })

    it('compact : le nom du compte, le nom de l’app et la touche ⌘K se taisent ; la loupe reste', () => {
      const { cs } = monter('compact')
      expect(cs('.header-user-name').display).toBe('none')
      expect(cs('.header-app-pill-name').display).toBe('none')
      expect(cs('.gs-input').display).toBe('none')
      expect(cs('.gs-mobile-toggle').display).toBe('flex')
    })
  })
})

describe('Header — « ? Aide » (PEM33)', () => {
  const monter = (moi) => render(
    <Provider store={makeStore()}>
      <MemoryRouter initialEntries={['/crm/relances']}>
        <Header onMenu={() => {}} priseEnMain={moi} />
      </MemoryRouter>
    </Provider>,
  )

  // A2-14 — l’en-tête nomme l’écran où l’on est, pas le préfixe « /crm » (« Clients »).
  it('« Suivi des relances » a son titre d’en-tête', () => {
    const { container } = monter(null)
    expect(container.querySelector('.header-title').textContent).toBe('Suivi des relances')
  })

  it('« ? Aide » absent sans accord', () => {
    monter(null)
    expect(screen.queryByRole('button', { name: '? Aide' })).toBeNull()
  })

  it('accordé : « ? Aide » ouvre et ferme le panneau', async () => {
    monter(priseEnMain.exemple)
    const bouton = screen.getByRole('button', { name: '? Aide' })
    expect(bouton.className).toContain('min-h-11')
    await userEvent.click(bouton)
    expect(await screen.findByRole('complementary', { name: 'Aide' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('complementary', { name: 'Aide' })).toBeNull()
  })

  // PEM42 — le référent qui prend lui-même en main a les deux ; fonction éteinte : ni l'un ni l'autre.
  it.each([[[], 1], [['prise_en_main'], 0]])('« Accompagner » à côté de « ? Aide » (éteintes : %j)', async (modulesDesactives, lectures) => {
    oublierSuivis()
    const suivi = contratSuivi.exemple
    const lecture = vi.spyOn(api, 'get').mockImplementation((url) => (url.endsWith('/prise-en-main/suivi/')
      ? Promise.resolve({ data: suivi }) : Promise.reject({ response: { status: 404 } })))
    const auth = { user: { id: suivi.employes[0].referent.id, username: 'hamza', accompagne: true }, modulesDesactives }
    try {
      render(<Provider store={configureStore({ reducer: { auth: (s = auth) => s } })}>
        <MemoryRouter><Header onMenu={() => {}} priseEnMain={lectures ? priseEnMain.exemple : null} /></MemoryRouter></Provider>)
      if (lectures) expect(await screen.findByRole('link', { name: 'Accompagner Anas' })).toBeInTheDocument()
      await act(() => new Promise((r) => setTimeout(r, 50)))
      expect(screen.queryAllByRole('link', { name: /^Accompagner/ })).toHaveLength(lectures)
      expect(screen.queryAllByRole('button', { name: '? Aide' })).toHaveLength(lectures)
      // La feuille du téléphone les repère par ces attributs (constat C-12).
      if (lectures) expect(screen.getByRole('link', { name: 'Accompagner Anas' })).toHaveAttribute('data-acces-referent')
      if (lectures) expect(screen.getByRole('button', { name: '? Aide' })).toHaveAttribute('data-aide-bouton')
      if (lectures) expect(screen.getByRole('button', { name: '? Aide' }).querySelector('.header-aide-mot')).toHaveTextContent('Aide')
      expect(lecture.mock.calls.filter(([url]) => url === '/onboarding/prise-en-main/suivi/')).toHaveLength(lectures)
    } finally { lecture.mockRestore(); oublierSuivis() }
  })
})

/* PEM42 (constat C-12) — au téléphone, l'entrée du référent écrasait le titre de page (2 px mesurés à 390 px). La feuille
   est analysée par le moteur CSS (jsdom), ses règles du bloc téléphone sont APPLIQUÉES au DOM, et on lit le style calculé. */
describe('en-tête du téléphone : l’entrée du référent laisse sa place au titre', () => {
  // Les règles du bloc `max-width: 767px` qui parlent de l'entrée du référent (jsdom n'évalue pas les media queries).
  function reglesTelephone() {
    const entiere = document.createElement('style')
    entiere.textContent = readFileSync(`${globalThis.process.cwd()}/src/styles/deploy/12-progression-mobile.css`, 'utf8')
    document.head.appendChild(entiere)
    const bloc = [...entiere.sheet.cssRules].find((r) => r.media?.mediaText.includes('max-width: 767px')
      && r.cssText.includes('data-acces-referent'))
    entiere.remove()
    return [...(bloc?.cssRules ?? [])].map((r) => r.cssText).filter((t) => t.includes('[data-')).join('\n')
  }

  it('les règles sont bornées au téléphone, là où le tiroir écrit l’entrée', () => {
    expect(reglesTelephone()).toContain('data-acces-referent')
  })

  it.each([
    // C-12 — même sans « ? Aide », l'icône écrasait « Mes applications » (108 px pour 125 à 390 px).
    ['référent seul', true, false, { '.header-brand': 'none', '.header-lang-code': 'none', '[data-acces-referent]': 'none' }],
    ['référent et « ? Aide »', true, true, { '.header-brand': 'none', '[data-acces-referent]': 'none', '[data-aide-bouton]': 'inline-block' }],
    // Z5-3 — « ? Aide » sans personne à accompagner : le titre tombait à 0 px (390 px).
    ['« ? Aide » seul', false, true, { '.header-brand': 'none', '.header-lang-code': 'none', '[data-aide-bouton]': 'inline-block' }],
  ])('%s', (_nom, referent, aide, attendu) => {
    const style = document.createElement('style')
    style.textContent = reglesTelephone()
    document.head.appendChild(style)
    try {
      const { container } = render(<header className="header"><span className="header-brand" />
        <span className="header-lang-code">FR</span>{referent && <a data-acces-referent href="/x">A</a>}
        {aide && <button type="button" data-aide-bouton>?{' '}<span className="header-aide-mot">Aide</span></button>}</header>)
      for (const [s, display] of Object.entries(attendu)) {
        expect(getComputedStyle(container.querySelector(s)).display, s).toBe(display)
      }
      // Replié en « ? » : le mot est retiré de l'écran, pas du nom du bouton.
      if (aide) {
        expect(getComputedStyle(container.querySelector('.header-aide-mot')).position).toBe('absolute')
        expect(screen.getByRole('button', { name: '? Aide' })).toBeInTheDocument()
      }
    } finally { style.remove(); cleanup() }
  })
})

describe('Header — menu du compte', () => {
  beforeEach(() => navigateMock.mockClear())

  it('TP-01 — « Mon compte » est proposé à tout compte et ouvre /mon-compte', async () => {
    const user = userEvent.setup()
    renderHeader()
    await user.click(screen.getByRole('button', { name: /Menu utilisateur/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Mon compte' }))
    expect(navigateMock).toHaveBeenCalledWith('/mon-compte')
  })
})

describe('Header — entrées refusées du menu du compte (TP-03)', () => {
  const ouvrir = async (auth) => {
    const user = userEvent.setup()
    render(
      <Provider store={configureStore({ reducer: {
        auth: (s = { user: { username: 'reda' }, permissions: [], ...auth }) => s,
      } })}>
        <MemoryRouter><Header onMenu={() => {}} /></MemoryRouter>
      </Provider>,
    )
    await user.click(screen.getByRole('button', { name: /Menu utilisateur/ }))
    await screen.findByRole('menuitem', { name: 'Mon compte' })
  }
  const entree = (nom) => screen.queryByRole('menuitem', { name: nom })

  it.each(['Commercial', 'Technicien'])('%s ne voit ni Paramètres ni Utilisateurs', async (nom) => {
    await ouvrir({ role: 'normal', role_nom: nom })
    expect(entree('Paramètres')).toBeNull()
    expect(entree('Utilisateurs')).toBeNull()
  })

  it.each(['responsable', 'admin'])('le palier %s garde les deux entrées', async (role) => {
    await ouvrir({ role })
    expect(entree('Paramètres')).not.toBeNull()
    expect(entree('Utilisateurs')).not.toBeNull()
  })
})
