// ODY2 — Tests du Menu d'accueil plein écran.
//   • Grille = apps installées ∩ rôle EXACTEMENT (le hook ODY1 est la seule
//     source ; on mocke le registre, pas le hook, pour tester le vrai câblage).
//   • Type-ahead : la frappe filtre, Entrée ouvre la première, ↓ entre dans la
//     grille, Échap efface.
//   • Favoris : MÊME clé localStorage que VX9/VX10, jamais une seconde.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, within, waitFor, act } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'

// Registre mocké — même patron que useInstalledApps.test.jsx (vi.mock hoisté).
vi.mock('../../router/moduleRoutes', () => ({
  moduleNavSections: [],
  moduleConfigs: [
    {
      key: 'crm',
      order: 10,
      nav: {
        label: 'CRM',
        accent: 'azur',
        items: [{ to: '/crm', label: 'Clients', icon: null, roles: ['normal', 'responsable', 'admin'] }],
      },
    },
    {
      key: 'ventes',
      order: 20,
      nav: {
        label: 'Ventes',
        accent: 'brass',
        items: [{ to: '/ventes/devis', label: 'Devis', icon: null, roles: ['normal', 'responsable', 'admin'] }],
      },
    },
    {
      key: 'rh',
      order: 30,
      nav: {
        label: 'Ressources humaines',
        items: [{ to: '/rh', label: 'Employés', icon: null, roles: ['admin'] }],
      },
    },
  ],
}))

// ODY12 — le préchargement au survol/focus est observé, pas exécuté (un vrai
// import() de chunk n'a aucun sens sous jsdom).
const prefetchMock = vi.fn()
vi.mock('../../router/prefetchMap', () => ({
  prefetchRoute: (...args) => prefetchMock(...args),
  PREFETCH_MAP: {},
  shouldSkipPrefetch: () => false,
  _resetPrefetchCacheForTests: () => {},
}))

// ODY10 — l'appel fédéré des badges est doublé : la grille ne doit JAMAIS
// dépendre de lui (elle se peint d'abord).
const { badgesMock } = vi.hoisted(() => ({ badgesMock: vi.fn(() => Promise.resolve({ data: { badges: [] } })) }))
const { aTraiterMock } = vi.hoisted(() => ({ aTraiterMock: vi.fn() }))
vi.mock('../../api/reportingApi', () => ({ default: { kpiBadges: badgesMock, aTraiter: aTraiterMock } }))

// AVIS62 — la journée du technicien (carte « Reprendre la visite »).
const { maJourneeMock } = vi.hoisted(() => ({ maJourneeMock: vi.fn() }))
vi.mock('../../api/visitesApi', () => ({ default: { getMaJournee: maJourneeMock } }))

// E12 — sources réseau mises en panne une à une (bloc en fin de fichier).
const { mobileMock, lireBadgeMock, lireAujourdhuiMock, priseMock, ficheMock } = vi.hoisted(() => ({
  mobileMock: vi.fn(() => false),
  lireBadgeMock: vi.fn(),
  lireAujourdhuiMock: vi.fn(),
  priseMock: vi.fn(),
  ficheMock: vi.fn(),
}))
vi.mock('../../ui/ResponsiveDialog', async () => ({
  ...(await vi.importActual('../../ui/ResponsiveDialog')),
  useIsMobile: () => mobileMock(),
}))
vi.mock('../../api/tachesApi', async () => ({
  ...(await vi.importActual('../../api/tachesApi')),
  lireBadge: lireBadgeMock,
  lireAujourdhui: lireAujourdhuiMock,
}))
vi.mock('../../features/onboarding/priseEnMain/priseEnMainApi', async () => ({
  ...(await vi.importActual('../../features/onboarding/priseEnMain/priseEnMainApi')),
  lirePriseEnMain: priseMock,
  lireFicheExemple: ficheMock,
  signalerOuverture: vi.fn(() => Promise.resolve()),
}))

const navigateMock = vi.fn()
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom')
  return { ...actual, useNavigate: () => navigateMock }
})

import { moduleConfigs } from '../../router/moduleRoutes'
import HomeMenu from './HomeMenu'
import { filtrerApps, grouperApps, normalise } from '../../lib/apps/appSearch'
import {
  PINNED_KEY, RECENT_KEY, ORDER_KEY, applyOrder, resumeKey, resumeTarget, LAST_APP_KEY,
} from '../../lib/apps/appPrefs'
import { APP_RESUME_KEY, APP_RESUME_ALWAYS, APP_RESUME_NEVER } from '../preferences/prefs'
import { _resetATraiterCache } from '../../lib/apps/useAppBadges'
import contratPriseEnMain from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'

// L5 — réponse « rien n’attend », la forme EXACTE du contrat de `a-traiter`.
const servir = (lignes = [], nonCharge = []) => Promise.resolve({
  data: { lignes, non_charge: nonCharge },
})
const ligne = (cle, n, extra = {}) => ({
  cle, n, en_retard: 0, precision: null, lien: `/liste/${cle}`, ...extra,
})
beforeEach(() => {
  _resetATraiterCache()
  aTraiterMock.mockReset()
  aTraiterMock.mockImplementation(() => servir())
})

function renderHome({
  role = 'admin', permissions = [], modulesDesactives = [], user = null,
} = {}) {
  const store = configureStore({
    reducer: { auth: (s = { role, permissions, modulesDesactives, user }) => s },
  })
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <HomeMenu />
      </MemoryRouter>
    </Provider>,
  )
}

const tuiles = () => screen.getAllByRole('listitem').map((n) => n.textContent)
// Bouton d'OUVERTURE d'une cellule (l'étoile est son frère, pas son enfant).
const ouvreur = (cellule) => within(cellule).getAllByRole('button')[0]
const celluleDe = (label) => screen.getAllByRole('listitem').find((n) => n.textContent.includes(label))

describe('ODY2 — HomeMenu (fonctions pures)', () => {
  const APPS = [
    { key: 'crm', label: 'CRM', to: '/crm', description: 'Clients et leads' },
    { key: 'ventes', label: 'Ventes', to: '/ventes/devis', description: '' },
    { key: 'rh', label: 'Ressources humaines', to: '/rh', description: '' },
  ]

  it('normalise ignore casse et accents', () => {
    expect(normalise('Ressources Humaines')).toBe('ressources humaines')
    expect(normalise('Éclairé')).toBe('eclaire')
  })

  it('filtrerApps : requête vide = liste inchangée', () => {
    expect(filtrerApps(APPS, '')).toHaveLength(3)
  })

  it('filtrerApps : filtre sur libellé, clé et description', () => {
    expect(filtrerApps(APPS, 'vent').map((a) => a.key)).toEqual(['ventes'])
    expect(filtrerApps(APPS, 'rh').map((a) => a.key)).toEqual(['rh'])
    expect(filtrerApps(APPS, 'leads').map((a) => a.key)).toEqual(['crm'])
    // insensible aux accents : « humaines » sans accent trouve quand même.
    expect(filtrerApps(APPS, 'humaines').map((a) => a.key)).toEqual(['rh'])
  })

  it('grouperApps : Favoris puis Récents puis le reste, sans doublon', () => {
    const sections = grouperApps(APPS, { pinned: ['ventes'], recent: ['rh', 'ventes'] })
    expect(sections.map((s) => s.id)).toEqual(['favoris', 'recents', 'toutes'])
    expect(sections[0].apps.map((a) => a.key)).toEqual(['ventes'])
    // `ventes` est déjà en favori : il n'est PAS répété dans Récents.
    expect(sections[1].apps.map((a) => a.key)).toEqual(['rh'])
    expect(sections[2].apps.map((a) => a.key)).toEqual(['crm'])
  })

  it('grouperApps : en recherche, une seule section « Résultats »', () => {
    const sections = grouperApps(APPS, { query: 'vent', pinned: ['ventes'] })
    expect(sections).toHaveLength(1)
    expect(sections[0].id).toBe('resultats')
    expect(sections[0].apps.map((a) => a.key)).toEqual(['ventes'])
  })

  // ODY13 — l'ordre personnel : jamais une app perdue parce qu'elle manque à
  // un ordre enregistré il y a six mois.
  it('applyOrder : réordonne, et met les apps inconnues de l’ordre à la fin', () => {
    expect(applyOrder(APPS, ['rh', 'crm']).map((a) => a.key)).toEqual(['rh', 'crm', 'ventes'])
    expect(applyOrder(APPS, []).map((a) => a.key)).toEqual(['crm', 'ventes', 'rh'])
    expect(applyOrder(APPS, ['inconnue']).map((a) => a.key)).toEqual(['crm', 'ventes', 'rh'])
  })
})

describe('ODY2 — HomeMenu (rendu)', () => {
  beforeEach(() => {
    window.localStorage.clear()
    navigateMock.mockClear()
    prefetchMock.mockClear()
    badgesMock.mockClear()
  })

  it('L5 H2 — un seul appel `a-traiter`, jamais `kpi-federes`, et la grille est peinte avant', async () => {
    renderHome({ permissions: ['taches_voir'] })
    // La grille est là AVANT toute réponse (aucun await ci-dessus).
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0)
    await waitFor(() => expect(aTraiterMock).toHaveBeenCalledTimes(1))
    expect(badgesMock).not.toHaveBeenCalled()
    expect(lireBadgeMock).not.toHaveBeenCalled()
  })

  it('L5 H2 — le chiffre d’une tuile est dit avec son mot, sur SON app', async () => {
    aTraiterMock.mockImplementation(() => servir([
      ligne('relances_retard', 7), ligne('relances_jour', 4),
    ]))
    renderHome()
    await waitFor(() => expect(celluleDe('CRM')).toHaveTextContent('7 en retard'))
    // Rien d’autre : ni les relances du jour, ni un chiffre sur une autre app.
    expect(celluleDe('CRM')).not.toHaveTextContent('4')
    expect(ouvreur(celluleDe('Ventes')).textContent).toBe('Ventes')
  })

  it('ODY12 — le survol d’une tuile précharge le chunk de son cockpit', () => {
    renderHome()
    fireEvent.mouseEnter(ouvreur(celluleDe('CRM')))
    expect(prefetchMock).toHaveBeenCalledWith('/crm')
  })

  it('ODY12 — le focus clavier précharge aussi (pas seulement la souris)', () => {
    renderHome()
    fireEvent.focus(ouvreur(celluleDe('Ventes')))
    expect(prefetchMock).toHaveBeenCalledWith('/ventes/devis')
  })

  it('la grille = les apps installées ∩ rôle (source ODY1, pas un 2e registre)', () => {
    renderHome({ role: 'normal' })
    // `rh` exige le rôle admin → absente pour un rôle « normal ».
    expect(tuiles().join('|')).toContain('CRM')
    expect(tuiles().join('|')).toContain('Ventes')
    expect(tuiles().join('|')).not.toContain('Ressources humaines')
  })

  it('une app désactivée pour la société disparaît de la grille (ODX6)', () => {
    renderHome({ modulesDesactives: ['ventes'] })
    expect(tuiles().join('|')).not.toContain('Ventes')
    expect(tuiles().join('|')).toContain('CRM')
  })

  it('type-ahead : taper filtre la grille', () => {
    renderHome()
    const input = screen.getByRole('searchbox', { name: /Rechercher une application/ })
    fireEvent.change(input, { target: { value: 'vent' } })
    expect(tuiles()).toHaveLength(1)
    expect(tuiles()[0]).toContain('Ventes')
    expect(screen.getByText('Résultats')).toBeInTheDocument()
  })

  it('type-ahead : Entrée ouvre la première app filtrée', () => {
    renderHome()
    const input = screen.getByRole('searchbox', { name: /Rechercher une application/ })
    fireEvent.change(input, { target: { value: 'vent' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(navigateMock).toHaveBeenCalledWith('/ventes/devis')
  })

  it('type-ahead : Échap efface la requête', () => {
    renderHome()
    const input = screen.getByRole('searchbox', { name: /Rechercher une application/ })
    fireEvent.change(input, { target: { value: 'vent' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(input.value).toBe('')
    expect(tuiles().length).toBeGreaterThan(1)
  })

  it('recherche sans résultat : message dédié, aucune tuile', () => {
    renderHome()
    fireEvent.change(
      screen.getByRole('searchbox', { name: /Rechercher une application/ }),
      { target: { value: 'zzzz' } },
    )
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getByText(/Aucune application ne correspond/)).toBeInTheDocument()
  })

  it('flèche bas depuis le champ donne le focus à la première tuile', () => {
    renderHome()
    const input = screen.getByRole('searchbox', { name: /Rechercher une application/ })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(ouvreur(screen.getAllByRole('listitem')[0]))
  })

  it('flèche droite déplace le focus à la tuile suivante', () => {
    renderHome()
    const cellules = screen.getAllByRole('listitem')
    fireEvent.keyDown(ouvreur(cellules[0]), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(ouvreur(cellules[1]))
  })

  it('clic sur une tuile navigue vers le cockpit et alimente les récents', () => {
    renderHome()
    fireEvent.click(ouvreur(celluleDe('CRM')))
    expect(navigateMock).toHaveBeenCalledWith('/crm')
    expect(JSON.parse(window.localStorage.getItem(RECENT_KEY))).toEqual(['crm'])
  })

  it('tuile, étoile et poignée sont des boutons FRÈRES (aucun contrôle imbriqué)', () => {
    renderHome()
    const cellule = celluleDe('CRM')
    const boutons = within(cellule).getAllByRole('button')
    // ODY13 — trois contrôles : ouvrir, favori, déplacer.
    expect(boutons).toHaveLength(3)
    boutons.forEach((a) => boutons.forEach((b) => {
      if (a !== b) expect(a.contains(b)).toBe(false)
    }))
  })

  it('ODY13 — chaque cellule porte une poignée de déplacement nommée', () => {
    renderHome()
    expect(screen.getByRole('button', { name: 'Déplacer CRM' })).toBeInTheDocument()
  })

  it('ODY13 — en recherche, plus de poignée : on ne réordonne pas une vue filtrée', () => {
    renderHome()
    fireEvent.change(
      screen.getByRole('searchbox', { name: /Rechercher une application/ }),
      { target: { value: 'vent' } },
    )
    expect(screen.queryByRole('button', { name: /^Déplacer/ })).not.toBeInTheDocument()
  })

  it('ODY13 — un ordre personnel enregistré gouverne la grille', () => {
    window.localStorage.setItem(ORDER_KEY, JSON.stringify(['ventes', 'crm']))
    renderHome()
    const labels = screen.getAllByRole('listitem').map((n) => n.textContent)
    expect(labels[0]).toContain('Ventes')
    expect(labels[1]).toContain('CRM')
  })

  it('ODY13 — une app absente de l’ordre enregistré reste visible, à la fin', () => {
    window.localStorage.setItem(ORDER_KEY, JSON.stringify(['ventes']))
    renderHome()
    const labels = screen.getAllByRole('listitem').map((n) => n.textContent)
    expect(labels[0]).toContain('Ventes')
    expect(labels.join('|')).toContain('CRM')
  })

  it('favoris : l’étoile écrit LA clé partagée VX9/VX10, jamais une seconde', () => {
    renderHome()
    const crm = celluleDe('CRM')
    fireEvent.click(within(crm).getByRole('button', { name: /Ajouter CRM aux favoris/ }))
    expect(JSON.parse(window.localStorage.getItem(PINNED_KEY))).toEqual(['crm'])
    expect(PINNED_KEY).toBe('taqinor.sidebar.pinned')
    // Le clic sur l'étoile n'ouvre PAS l'app (stopPropagation).
    expect(navigateMock).not.toHaveBeenCalled()
    // Et la section « Favoris » apparaît en tête.
    expect(screen.getByText('Favoris')).toBeInTheDocument()
  })

  // ODY14 — le premier matin : état vide illustré + onboarding.
  it('aucune app visible : état vide dédié, pas de grille', () => {
    renderHome({ role: 'inconnu' })
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(screen.getByText('Aucune app activée')).toBeInTheDocument()
  })

  it('ODY14 — état vide ADMIN : CTA vers Applications', () => {
    // Rôle admin mais toutes les apps désactivées pour la société.
    renderHome({ role: 'admin', modulesDesactives: ['crm', 'ventes', 'rh'] })
    expect(screen.getByText('Aucune app activée')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ouvrir Applications' }))
      .toHaveAttribute('href', '/parametres?onglet=applications')
  })

  it('ODY14 — état vide NON-ADMIN : aucun CTA, renvoi vers l’administrateur', () => {
    renderHome({ role: 'normal', modulesDesactives: ['crm', 'ventes', 'rh'] })
    expect(screen.queryByRole('link', { name: 'Ouvrir Applications' })).not.toBeInTheDocument()
    expect(screen.getByText(/Demandez à votre administrateur/)).toBeInTheDocument()
  })

  it('PEM49 — compte aux drapeaux vierges : aucun bandeau de prise en main', () => {
    renderHome()
    expect(screen.queryByTestId('onboarding-banner')).toBeNull()
  })

  it('ODY14 — la grille normale ne rend AUCUN état vide (pas de flash)', () => {
    renderHome()
    expect(screen.queryByText('Aucune app activée')).not.toBeInTheDocument()
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0)
  })
})

// ── ODY29 — l'état de chaque app survit à la sortie (Odoo le perd) ──────────
describe('ODY29 — reprise par app', () => {
  const REPRISE_CRM = '/crm/leads/42'
  const reprendreCrm = () => screen.queryByRole('button', { name: /Reprendre CRM où vous en étiez/ })

  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    navigateMock.mockClear()
    badgesMock.mockClear()
  })

  describe('le store de reprise (fonction pure)', () => {
    it('resumeTarget : rien en mémoire → aucune reprise', () => {
      expect(resumeTarget('crm', null, '/crm')).toBe('')
    })

    it('resumeTarget : mémoire identique au cockpit → aucune reprise (faux choix)', () => {
      window.sessionStorage.setItem(resumeKey('crm', null), '/crm')
      expect(resumeTarget('crm', null, '/crm')).toBe('')
    })

    it('resumeTarget : mémoire différente du cockpit → c’est elle la reprise', () => {
      window.sessionStorage.setItem(resumeKey('crm', null), REPRISE_CRM)
      expect(resumeTarget('crm', null, '/crm')).toBe(REPRISE_CRM)
    })

    it('la clé porte l’utilisateur : deux comptes ne se reprennent jamais', () => {
      expect(resumeKey('crm', 7)).not.toBe(resumeKey('crm', 8))
      window.sessionStorage.setItem(resumeKey('crm', 7), REPRISE_CRM)
      expect(resumeTarget('crm', 8, '/crm')).toBe('')
    })

    it('une valeur qui n’est pas un chemin absolu est ignorée', () => {
      window.sessionStorage.setItem(resumeKey('crm', null), 'https://ailleurs.example')
      expect(resumeTarget('crm', null, '/crm')).toBe('')
    })
  })

  it('par défaut : « Reprendre » est PROPOSÉ, la tuile mène toujours au cockpit', () => {
    window.sessionStorage.setItem(resumeKey('crm', null), REPRISE_CRM)
    renderHome()
    expect(reprendreCrm()).toBeInTheDocument()
    // La tuile, elle, n'a pas changé de destination.
    fireEvent.click(ouvreur(celluleDe('CRM')))
    expect(navigateMock).toHaveBeenCalledWith('/crm')
  })

  it('cliquer « Reprendre » ouvre la route mémorisée, pas le cockpit', () => {
    window.sessionStorage.setItem(resumeKey('crm', null), REPRISE_CRM)
    renderHome()
    fireEvent.click(reprendreCrm())
    expect(navigateMock).toHaveBeenCalledWith(REPRISE_CRM)
  })

  it('aucune mémoire pour une app : aucune pastille sur sa tuile', () => {
    window.sessionStorage.setItem(resumeKey('crm', null), REPRISE_CRM)
    renderHome()
    expect(within(celluleDe('Ventes'))
      .queryByRole('button', { name: /Reprendre/ })).toBeNull()
  })

  it('préférence « toujours reprendre » : la tuile y mène, plus de pastille', () => {
    window.localStorage.setItem(APP_RESUME_KEY, APP_RESUME_ALWAYS)
    window.sessionStorage.setItem(resumeKey('crm', null), REPRISE_CRM)
    renderHome()
    expect(reprendreCrm()).toBeNull()
    fireEvent.click(ouvreur(celluleDe('CRM')))
    expect(navigateMock).toHaveBeenCalledWith(REPRISE_CRM)
  })

  it('préférence « toujours le cockpit » : rien n’est proposé, rien ne change', () => {
    window.localStorage.setItem(APP_RESUME_KEY, APP_RESUME_NEVER)
    window.sessionStorage.setItem(resumeKey('crm', null), REPRISE_CRM)
    renderHome()
    expect(reprendreCrm()).toBeNull()
    fireEvent.click(ouvreur(celluleDe('CRM')))
    expect(navigateMock).toHaveBeenCalledWith('/crm')
  })

  it('la reprise d’un AUTRE utilisateur n’est jamais proposée', () => {
    window.sessionStorage.setItem(resumeKey('crm', 7), REPRISE_CRM)
    renderHome({ user: { id: 8 } })
    expect(reprendreCrm()).toBeNull()
  })

  it('« Reprendre » alimente les récents comme une ouverture normale', () => {
    window.sessionStorage.setItem(resumeKey('crm', null), REPRISE_CRM)
    renderHome()
    fireEvent.click(reprendreCrm())
    expect(JSON.parse(window.localStorage.getItem(RECENT_KEY))).toEqual(['crm'])
  })
})

// ── Poste partagé — les listes suivent le compte, pas le navigateur ─────────
describe('Poste partagé — favoris, récents et ordre propres à chaque compte', () => {
  const amal = { user: { id: 7, username: 'amal' } }
  const brahim = { user: { id: 8, username: 'brahim' } }
  const titres = () => screen.queryAllByRole('heading', { level: 3 }).map((n) => n.textContent)
  const ordreAffiche = () => screen.getAllByRole('listitem').map((n) => n.getAttribute('data-app'))

  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('le compte suivant ne voit rien du précédent, qui retrouve tout en revenant', () => {
    renderHome(amal).unmount()
    window.localStorage.setItem(PINNED_KEY, '["rh"]')
    window.localStorage.setItem(RECENT_KEY, '["ventes"]')
    window.localStorage.setItem(ORDER_KEY, '["rh","ventes","crm"]')
    window.sessionStorage.setItem(LAST_APP_KEY, 'ventes')

    const vueBrahim = renderHome(brahim)
    expect(titres()).not.toContain('Favoris')
    expect(titres()).not.toContain('Récents')
    expect(ordreAffiche()).toEqual(['crm', 'ventes', 'rh'])
    expect(window.sessionStorage.getItem(LAST_APP_KEY)).toBeNull()
    vueBrahim.unmount()

    renderHome(amal)
    expect(titres()).toEqual(['Favoris', 'Récents', 'Toutes les applications'])
    expect(ordreAffiche()).toEqual(['rh', 'ventes', 'crm'])
  })

  it('première fois sans propriétaire : le compte présent garde les listes', () => {
    window.localStorage.setItem(PINNED_KEY, '["rh"]')
    renderHome(amal)
    expect(titres()).toContain('Favoris')
  })

  it('les surfaces déjà montées (barre latérale, lanceur) sont prévenues', async () => {
    renderHome(amal).unmount()
    const prevenu = vi.fn()
    window.addEventListener('taqinor:pinned-changed', prevenu)
    window.addEventListener('taqinor:apps-order-changed', prevenu)
    renderHome(brahim)
    await waitFor(() => expect(prevenu).toHaveBeenCalledTimes(2))
    window.removeEventListener('taqinor:pinned-changed', prevenu)
    window.removeEventListener('taqinor:apps-order-changed', prevenu)
  })

  it('même compte : aucune écriture', () => {
    window.localStorage.setItem(PINNED_KEY, '["rh"]')
    renderHome(amal).unmount()
    const ecrire = vi.spyOn(Storage.prototype, 'setItem')
    const retirer = vi.spyOn(Storage.prototype, 'removeItem')
    renderHome(amal)
    expect(ecrire).not.toHaveBeenCalled()
    expect(retirer).not.toHaveBeenCalled()
    ecrire.mockRestore()
    retirer.mockRestore()
  })
})

// ── ODY32 — le focus fait l'aller-retour ────────────────────────────────────
describe('ODY32 — retour de focus sur la tuile d’origine', () => {
  const champ = () => screen.getByRole('searchbox', { name: /Rechercher une application/ })

  beforeEach(() => {
    window.localStorage.clear()
    window.sessionStorage.clear()
    navigateMock.mockClear()
    badgesMock.mockClear()
  })

  it('ressortir d’une app rend le focus à SA tuile, pas au champ', () => {
    window.sessionStorage.setItem(LAST_APP_KEY, 'ventes')
    renderHome()
    expect(document.activeElement).toBe(ouvreur(celluleDe('Ventes')))
  })

  it('sans app quittée, le focus va au champ : la page EST le type-ahead', () => {
    renderHome()
    expect(document.activeElement).toBe(champ())
  })

  it('une app quittée qui n’est plus visible ne vole pas le focus', () => {
    // Module désactivé entre-temps (ODX6) : sa tuile n'existe plus, on retombe
    // proprement sur le champ au lieu de chercher un nœud absent.
    window.sessionStorage.setItem(LAST_APP_KEY, 'ventes')
    renderHome({ modulesDesactives: ['ventes'] })
    expect(document.activeElement).toBe(champ())
  })
})

// AVIS62 — « Reprendre la visite — <client> » dès le menu d'accueil (K6).
describe('AVIS62 — HomeMenu : reprendre la visite commencée', () => {
  const visitesApp = {
    key: 'visites',
    order: 40,
    nav: {
      label: 'Visites',
      items: [{ to: '/visites', label: 'Ma journée', icon: null, roles: ['normal', 'responsable', 'admin'] }],
    },
  }

  beforeEach(() => {
    maJourneeMock.mockReset()
    navigateMock.mockReset()
  })
  afterEach(() => {
    const i = moduleConfigs.indexOf(visitesApp)
    if (i >= 0) moduleConfigs.splice(i, 1)
  })

  it('visite arrivée non terminée : carte qui ouvre /visites/62 en un toucher', async () => {
    moduleConfigs.push(visitesApp)
    maJourneeMock.mockResolvedValue({ data: { visites: [
      { id: 61, lead_nom: 'Autre', statut: 'planifiee', en_route_le: null, arrivee_le: null },
      { id: 62, lead_nom: 'Tazi', statut: 'en_cours', en_route_le: '2026-12-05T09:00:00Z', arrivee_le: '2026-12-05T09:20:00Z' },
    ] } })
    renderHome()
    const carte = await screen.findByRole('button', { name: /Reprendre la visite — Tazi/ })
    expect(carte.className).toMatch(/min-h-14/)
    fireEvent.click(carte)
    expect(navigateMock).toHaveBeenCalledWith('/visites/62')
  })

  it('finale L5 (K6) — visite du jour pas encore partie : « En route — … » dès l’accueil ; une visite en retard n’y est pas', async () => {
    moduleConfigs.push(visitesApp)
    maJourneeMock.mockResolvedValue({ data: { date: '2026-12-05', visites: [
      { id: 60, lead_nom: 'Ancien', statut: 'brouillon', date_prevue: '2026-11-29', en_route_le: null, arrivee_le: null },
      { id: 61, lead_nom: 'Benali', statut: 'brouillon', date_prevue: '2026-12-05', heure_debut: '10:00', en_route_le: null, arrivee_le: null },
    ] } })
    renderHome()
    const bouton = await screen.findByRole('button', { name: 'En route — Benali · 10:00' })
    expect(bouton.className).toMatch(/min-h-14/)
    expect(screen.queryByRole('button', { name: /Ancien/ })).not.toBeInTheDocument()
  })

  // AVIS330 — le badge de la tuile Visites compte SES visites du jour ; la
  // pastille « Reprendre » ne coexiste pas avec la carte de reprise.
  it('L5 H2 — la tuile Visites reprend le chiffre de `a-traiter`, pas le compte de la journée', async () => {
    moduleConfigs.push(visitesApp)
    aTraiterMock.mockImplementation(() => servir([ligne('visites', 1)]))
    maJourneeMock.mockResolvedValue({ data: { visites: [
      { id: 1, statut: 'brouillon' }, { id: 2, statut: 'en_cours' }, { id: 3, statut: 'brouillon' },
    ] } })
    renderHome()
    await waitFor(() => expect(ouvreur(celluleDe('Visites'))).toHaveTextContent('1 visite'))
    expect(ouvreur(celluleDe('Visites'))).not.toHaveTextContent('3')
  })

  it('AVIS330 — carte de reprise affichée : aucune pastille « Reprendre » sur la tuile Visites', async () => {
    moduleConfigs.push(visitesApp)
    window.sessionStorage.setItem(resumeKey('visites', null), '/visites/62')
    maJourneeMock.mockResolvedValue({ data: { visites: [
      { id: 62, lead_nom: 'Tazi', statut: 'en_cours', en_route_le: 'x', arrivee_le: 'y' },
    ] } })
    renderHome()
    await screen.findByRole('button', { name: /Reprendre la visite — Tazi/ })
    expect(document.querySelector('[data-app="visites"] .home-menu-tile-resume')).toBeNull()
  })

  it('sans visite commencée : aucune carte', async () => {
    moduleConfigs.push(visitesApp)
    maJourneeMock.mockResolvedValue({ data: { visites: [
      { id: 61, lead_nom: 'Autre', statut: 'planifiee', en_route_le: null, arrivee_le: null },
    ] } })
    renderHome()
    await waitFor(() => expect(maJourneeMock).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /Reprendre la visite/ })).toBeNull()
  })

  it('sans l\'app Visites : aucun appel', () => {
    renderHome()
    expect(maJourneeMock).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Reprendre la visite/ })).toBeNull()
  })

  it('échec de lecture : le menu reste intact', async () => {
    moduleConfigs.push(visitesApp)
    maJourneeMock.mockRejectedValue(new Error('boom'))
    renderHome()
    await waitFor(() => expect(maJourneeMock).toHaveBeenCalled())
    expect(screen.queryByRole('button', { name: /Reprendre la visite/ })).toBeNull()
    expect(screen.getByTestId('home-menu')).toBeTruthy()
  })
})

describe('E12 — une source en panne ne vide jamais l’accueil', () => {
  const visitesApp = {
    key: 'visites',
    order: 40,
    nav: {
      label: 'Visites',
      items: [{ to: '/visites', label: 'Ma journée', icon: null, roles: ['normal', 'responsable', 'admin'] }],
    },
  }
  const panne = () => Promise.reject(Object.assign(new Error('panne'), { response: { status: 500 } }))

  beforeEach(() => {
    window.localStorage.clear()
    navigateMock.mockReset()
    badgesMock.mockClear()
    maJourneeMock.mockReset()
    maJourneeMock.mockResolvedValue({ data: { visites: [] } })
    mobileMock.mockReturnValue(false)
    lireBadgeMock.mockReset()
    lireBadgeMock.mockResolvedValue({ data: { n: 0, a_trier: 0 } })
    lireAujourdhuiMock.mockReset()
    priseMock.mockReset()
    ficheMock.mockReset()
  })
  afterEach(() => {
    mobileMock.mockReturnValue(false)
    const i = moduleConfigs.indexOf(visitesApp)
    if (i >= 0) moduleConfigs.splice(i, 1)
  })

  // La panne est arrivée ET a été traitée ; la grille est là et sa tuile ouvre.
  const grilleIntacte = async (appel) => {
    await waitFor(() => expect(appel).toHaveBeenCalled())
    await act(() => new Promise((r) => { setTimeout(r, 20) }))
    expect(tuiles().join('|')).toContain('CRM')
    expect(tuiles().join('|')).toContain('Ventes')
    fireEvent.click(ouvreur(celluleDe('CRM')))
    expect(navigateMock).toHaveBeenCalledWith('/crm')
  }

  const nonCharge = 'Visites du jour : non chargé'
  const visiteDuJour = { data: { date: '2026-12-05', visites: [
    { id: 9, lead_nom: 'Alami', statut: 'en_cours', arrivee_le: 'x' },
  ] } }

  it('E6 — compte sans droit de lecture (403) : pas une panne, rien n’est dit', async () => {
    moduleConfigs.push(visitesApp)
    maJourneeMock.mockRejectedValueOnce({ response: { status: 403 } })
    renderHome()
    await grilleIntacte(maJourneeMock)
    expect(screen.queryByText(nonCharge)).toBeNull()
  })

  it('E6 — lecture en panne : c’est dit, « Réessayer » relit, la grille reste', async () => {
    moduleConfigs.push(visitesApp)
    maJourneeMock.mockImplementationOnce(panne).mockResolvedValue(visiteDuJour)
    renderHome()
    expect(await screen.findByText(nonCharge)).toBeInTheDocument()
    expect(tuiles().join('|')).toContain('CRM')
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('button', { name: /Reprendre la visite — Alami/ })).toBeInTheDocument()
    expect(screen.queryByText(nonCharge)).toBeNull()
    expect(maJourneeMock).toHaveBeenCalledTimes(2)
  })

  it('E6 — aucune visite : ni panne ni attente annoncées', async () => {
    moduleConfigs.push(visitesApp)
    renderHome()
    await waitFor(() => expect(maJourneeMock).toHaveBeenCalled())
    await act(() => new Promise((r) => { setTimeout(r, 1100) }))
    expect(screen.queryByText(/Visites du jour :/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull()
  })

  it('E6 — lecture lente : rien la première seconde, puis « chargement… »', async () => {
    vi.useFakeTimers()
    try {
      moduleConfigs.push(visitesApp)
      maJourneeMock.mockReturnValue(new Promise(() => {}))
      renderHome()
      await act(() => vi.advanceTimersByTimeAsync(999))
      expect(screen.queryByText(/Visites du jour :/)).toBeNull()
      await act(() => vi.advanceTimersByTimeAsync(1))
      expect(screen.getByText('Visites du jour : chargement…')).toBeInTheDocument()
      expect(screen.queryByText(nonCharge)).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('chiffres des tuiles en erreur', async () => {
    aTraiterMock.mockImplementation(panne)
    renderHome()
    await grilleIntacte(aTraiterMock)
  })

  it('journée des visites en erreur', async () => {
    moduleConfigs.push(visitesApp)
    maJourneeMock.mockImplementation(panne)
    renderHome()
    await grilleIntacte(maJourneeMock)
  })

  it('téléphone : carte « Ma prise en main » en erreur', async () => {
    mobileMock.mockReturnValue(true)
    priseMock.mockImplementation(panne)
    renderHome({ role: 'normal' })
    await grilleIntacte(priseMock)
  })

  it('téléphone : la fiche d’exemple de la carte en erreur', async () => {
    mobileMock.mockReturnValue(true)
    priseMock.mockResolvedValue(contratPriseEnMain.exemple)
    ficheMock.mockImplementation(panne)
    renderHome({ role: 'normal' })
    await grilleIntacte(ficheMock)
    expect(screen.getByRole('complementary', { name: 'Ma prise en main' })).toBeInTheDocument()
  })
})

describe('L5 H1 — la bande « À traiter »', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    mobileMock.mockReturnValue(false)
    maJourneeMock.mockReset()
    maJourneeMock.mockResolvedValue({ data: { visites: [] } })
  })
  const bande = () => screen.getByTestId('bande-a-traiter')

  it('le chiffre de l’équipe se dit : bande et tuile CRM', async () => {
    aTraiterMock.mockImplementation(() => servir([
      ligne('relances_retard', 7, { en_retard: 7, equipe: true }),
      ligne('relances_jour', 1, { equipe: true }),
    ]))
    renderHome()
    await screen.findByTestId('bande-a-traiter')
    expect(bande()).toHaveTextContent('7relances de l’équipe en retard')
    expect(bande()).toHaveTextContent('1relance de l’équipe aujourd’hui')
    expect(celluleDe('CRM')).toHaveTextContent('7 en retard (équipe)')
  })

  it('une ligne par famille, accordée, précision telle quelle, au-dessus de la grille', async () => {
    aTraiterMock.mockImplementation(() => servir([
      ligne('approbations', 6, { en_retard: 2, precision: 'La plus ancienne : 5 jours' }),
      ligne('relances_retard', 1, { en_retard: 1 }),
      ligne('relances_jour', 2),
      ligne('visites', 1),
      ligne('taches', 2),
    ]))
    renderHome()
    await screen.findByTestId('bande-a-traiter')
    expect(bande()).toHaveTextContent('6à approuver, dont 2 en retardLa plus ancienne : 5 jours')
    expect(bande()).toHaveTextContent('1relance en retard')
    expect(bande()).toHaveTextContent('2relances aujourd’hui')
    expect(bande()).toHaveTextContent('1visite aujourd’hui')
    expect(bande()).toHaveTextContent('2tâches pour aujourd’hui')
    expect(within(bande()).getByRole('link', { name: /relance en retard/ }))
      .toHaveAttribute('href', '/liste/relances_retard')
    expect(bande().compareDocumentPosition(screen.getAllByRole('listitem')[0])
      & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('un seul bouton plein, sur la première ligne', async () => {
    aTraiterMock.mockImplementation(() => servir([ligne('approbations', 1), ligne('taches', 1)]))
    renderHome()
    expect(await screen.findByRole('link', { name: 'Décider' }))
      .toHaveAttribute('href', '/liste/approbations')
    expect(within(bande()).queryByRole('link', { name: 'Commencer' })).toBeNull()
  })

  it('visite commencée : sa carte reste en tête et garde seule le bouton plein', async () => {
    maJourneeMock.mockResolvedValue({ data: { visites: [
      { id: 62, statut: 'brouillon', arrivee_le: '2026-12-05T09:00:00Z', lead_nom: 'Villa Test' },
    ] } })
    moduleConfigs.push({ key: 'visites', nav: { label: 'Visites', items: [{ to: '/visites', roles: ['admin'] }] } })
    aTraiterMock.mockImplementation(() => servir([ligne('approbations', 1)]))
    try {
      renderHome()
      const carte = await screen.findByRole('button', { name: /Reprendre la visite —/ })
      await screen.findByTestId('bande-a-traiter')
      expect(carte.compareDocumentPosition(bande()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(screen.queryByRole('link', { name: 'Décider' })).toBeNull()
    } finally {
      moduleConfigs.pop()
    }
  })

  it('téléphone : 4 lignes au plus, « Voir tout (5) » donne le reste', async () => {
    mobileMock.mockReturnValue(true)
    aTraiterMock.mockImplementation(() => servir([
      ligne('approbations', 1), ligne('relances_retard', 1), ligne('relances_jour', 1),
      ligne('visites', 1), ligne('taches', 3),
    ]))
    renderHome()
    await screen.findByTestId('bande-a-traiter')
    expect(bande()).not.toHaveTextContent('tâches pour')
    fireEvent.click(screen.getByRole('button', { name: 'Voir tout (5)' }))
    expect(bande()).toHaveTextContent('3tâches pour aujourd’hui')
  })

  it('rien n’attend : une phrase', async () => {
    renderHome()
    expect(await screen.findByText('Rien ne vous attend.')).toBeInTheDocument()
  })

  it('rien la première seconde d’attente', () => {
    vi.useFakeTimers()
    try {
      aTraiterMock.mockReturnValue(new Promise(() => {}))
      renderHome()
      expect(screen.queryByTestId('bande-a-traiter')).toBeNull()
      act(() => { vi.advanceTimersByTime(1100) })
      expect(bande()).toHaveTextContent('À traiter : chargement…')
    } finally {
      vi.useRealTimers()
    }
  })

  it('route absente (404) : « non chargé », « Réessayer » relit, la grille reste', async () => {
    aTraiterMock.mockImplementationOnce(() => Promise.reject({ response: { status: 404 } }))
      .mockImplementation(() => servir([ligne('taches', 1)]))
    renderHome()
    expect(await screen.findByText('À traiter : non chargé')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').length).toBe(3)
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByText('tâche pour aujourd’hui')).toBeInTheDocument()
  })

  it('une famille en panne : elle est nommée, les autres restent', async () => {
    aTraiterMock.mockImplementation(() => servir([ligne('taches', 1)], ['visites']))
    renderHome()
    expect(await screen.findByText('Visites : non chargé')).toBeInTheDocument()
    expect(bande()).toHaveTextContent('Le reste est à jour')
    expect(bande()).toHaveTextContent('tâche pour aujourd’hui')
  })

  it('les visites en panne des deux côtés ne sont dites qu’une fois, un seul « Réessayer »', async () => {
    moduleConfigs.push({ key: 'visites', nav: { label: 'Visites', items: [{ to: '/visites', roles: ['admin'] }] } })
    maJourneeMock.mockRejectedValue(new Error('boom'))
    aTraiterMock.mockImplementation(() => servir([], ['visites']))
    try {
      renderHome()
      await screen.findByText('Visites : non chargé')
      await waitFor(() => expect(screen.getAllByRole('button', { name: 'Réessayer' })).toHaveLength(1))
      expect(screen.queryByText('Visites du jour : non chargé')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }))
      await waitFor(() => expect(maJourneeMock).toHaveBeenCalledTimes(2))
    } finally {
      moduleConfigs.pop()
    }
  })
})

describe('L5 H9 — la tuile « Approbations »', () => {
  const analyse = {
    key: 'reporting',
    order: 70,
    nav: {
      label: 'ANALYSE',
      items: [{ to: '/reporting', label: 'Rapports', icon: null, roles: ['normal', 'responsable', 'admin'] }],
    },
  }
  const noms = () => screen.getAllByRole('listitem').map((n) => n.getAttribute('data-app'))
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    navigateMock.mockReset()
    mobileMock.mockReturnValue(false)
    maJourneeMock.mockReset()
    maJourneeMock.mockResolvedValue({ data: { visites: [] } })
  })
  afterEach(() => {
    const i = moduleConfigs.indexOf(analyse)
    if (i >= 0) moduleConfigs.splice(i, 1)
  })

  it('en dernière place, les autres tuiles et ANALYSE inchangées, son chiffre en mots', async () => {
    renderHome()
    const avant = noms()
    document.body.innerHTML = ''
    moduleConfigs.push(analyse)
    aTraiterMock.mockImplementation(() => servir([ligne('approbations', 6)]))
    renderHome()
    expect(noms()).toEqual([...avant, 'reporting', 'approbations'])
    await waitFor(() => expect(celluleDe('APPROBATIONS')).toHaveTextContent('6 à approuver'))
    fireEvent.click(ouvreur(celluleDe('APPROBATIONS')))
    expect(navigateMock).toHaveBeenCalledWith('/approbations')
  })

  it('pas d’accès à la boîte (ANALYSE absente pour ce compte) : aucune tuile en plus', () => {
    moduleConfigs.push(analyse)
    renderHome({ modulesDesactives: ['reporting'] })
    expect(noms()).not.toContain('approbations')
    expect(noms()).not.toContain('reporting')
  })
})

describe('L5 E10 — l’interrupteur de la bande', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    mobileMock.mockReturnValue(false)
    maJourneeMock.mockReset()
    maJourneeMock.mockResolvedValue({ data: { visites: [] } })
    aTraiterMock.mockImplementation(() => servir([ligne('relances_retard', 7)]))
  })
  const compte = (id) => ({ id, username: `u${id}` })

  it('« Masquer » rend l’accueil sans bande, pour ce compte, et il se remet depuis l’accueil', async () => {
    const vue = renderHome({ user: compte(1) })
    fireEvent.click(await screen.findByRole('button', { name: 'Masquer' }))
    expect(screen.queryByTestId('bande-a-traiter')).toBeNull()
    // Les chiffres des tuiles restent.
    expect(celluleDe('CRM')).toHaveTextContent('7 en retard')
    vue.unmount()
    renderHome({ user: compte(1) })
    await waitFor(() => expect(celluleDe('CRM')).toHaveTextContent('7 en retard'))
    expect(screen.queryByTestId('bande-a-traiter')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Afficher « À traiter »' }))
    expect(screen.getByTestId('bande-a-traiter')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Afficher « À traiter »' })).toBeNull()
  })

  it('poste partagé : le compte suivant garde sa bande', async () => {
    const vue = renderHome({ user: compte(1) })
    fireEvent.click(await screen.findByRole('button', { name: 'Masquer' }))
    vue.unmount()
    renderHome({ user: compte(2) })
    expect(await screen.findByTestId('bande-a-traiter')).toBeInTheDocument()
  })

  it('bande masquée : la panne des visites est de nouveau dite par l’accueil', async () => {
    moduleConfigs.push({ key: 'visites', nav: { label: 'Visites', items: [{ to: '/visites', roles: ['admin'] }] } })
    maJourneeMock.mockRejectedValue(new Error('boom'))
    aTraiterMock.mockImplementation(() => servir([], ['visites']))
    try {
      renderHome({ user: compte(1) })
      fireEvent.click(await screen.findByRole('button', { name: 'Masquer' }))
      expect(await screen.findByText('Visites du jour : non chargé')).toBeInTheDocument()
    } finally {
      moduleConfigs.pop()
    }
  })
})
