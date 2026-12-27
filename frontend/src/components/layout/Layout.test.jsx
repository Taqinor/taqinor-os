import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'

// Neutralise les dépendances réseau / contexte manquant.
vi.mock('./Sidebar', () => ({
  // ACAL1276 — le bouton de repli du vrai menu (`onToggle`) : « ouvrable par le bouton ».
  default: ({ collapsed, onToggle }) => (
    <div className="sidebar" data-collapsed={String(collapsed)}>
      <button type="button" onClick={onToggle}>Basculer le menu</button>
    </div>
  ),
}))
vi.mock('./Header', () => ({
  default: ({ priseEnMain }) => <header className="header">{priseEnMain && <button type="button">? Aide</button>}</header>,
}))
// PEM33 — la prise en main : sans accord sauf dans son propre bloc (échantillon).
vi.mock('../../features/onboarding/priseEnMain/priseEnMainApi', () => ({
  lirePriseEnMain: vi.fn(() => Promise.resolve({ accorde: false })),
  remettrePlusTard: vi.fn(() => Promise.resolve()),
  signalerOuverture: vi.fn(() => Promise.resolve()),
}))
vi.mock('./BottomTabBar', () => ({ default: () => null }))
vi.mock('../../features/ia/CopilotPanel', () => ({ default: () => null }))
// NTIDE9/NTIDE37 — les deux CTA innovation ont quitté la coquille Layout le
// 2026-08-04 (ordre fondateur) : leur porte est le menu profil du Header, plus
// aucun mock à neutraliser ici.
vi.mock('../../ui/OfflineState', () => ({ OfflineBanner: () => null }))
vi.mock('react-router-dom', async (orig) => ({
  ...(await orig()),
  useNavigation: () => ({ state: 'idle' }),
}))
// ADRG122 — seule la lecture de la tournée est observée ; le reste du client
// d'API reste le vrai.
vi.mock('../../api/installationsApi', async (orig) => {
  const reel = (await orig()).default
  return { default: { ...reel, getMaTournee: vi.fn() } }
})

import Layout from './Layout'
import { titleFor } from './routes.meta'
import { I18nProvider, useI18n } from '../../i18n'
import * as LayoutModule from './Layout'
import installationsApi from '../../api/installationsApi'
import { todayLocalIso } from '../../lib/dateLocale'
import { reponseContrat } from '../../test/fixtures/contractSamples'
import { lirePriseEnMain } from '../../features/onboarding/priseEnMain/priseEnMainApi'
import priseEnMain from '../../../../backend/django_core/apps/onboarding/contract_samples/prise_en_main_moi.json'
import { fieldOutbox } from '../../features/installations/offline/fieldOutbox'
import { CHANGEMENT } from '../../features/onboarding/priseEnMain/copieLocale'

// Store minimal (`auth` : droits du compte connecté, compte hérité par défaut).
function makeStore(auth = {}) {
  const session = { isAuthenticated: true, user: { username: 'u' }, ...auth }
  return configureStore({
    reducer: {
      auth: (s = session) => s,
      parametres: (s = { profile: {} }) => s,
      // VX57 — Layout lit désormais s.ia.copilotOpen (mount paresseux du copilote).
      ia: (s = { copilotOpen: false }) => s,
    },
  })
}

function renderLayout(children = <p>content</p>, auth) {
  return render(
    <Provider store={makeStore(auth)}>
      <MemoryRouter>
        <Layout>{children}</Layout>
      </MemoryRouter>
    </Provider>,
  )
}

/* ──────────────────────────────────────────────────────────────────────
   U2 — Régression défilement roue : la chaîne de conteneurs DOM doit
   exposer la structure scroll correcte :
     .layout > .layout-main > main.layout-content

   Les règles CSS clés (height-bounded chain + overflow-y:auto sur .layout-content
   + overflow:hidden sur .layout-main) ne sont pas testables via jsdom (pas de
   layout réel), mais on garantit que la STRUCTURE DOM est celle attendue par le
   modèle scroll — un changement de structure briserait la règle CSS.
   ────────────────────────────────────────────────────────────────────── */
describe('Layout — U2 scroll architecture', () => {
  it('rend la chaîne .layout > .layout-main > main.layout-content', () => {
    const { container } = renderLayout()
    const layout = container.querySelector('.layout')
    expect(layout).toBeInTheDocument()

    const layoutMain = layout.querySelector('.layout-main')
    expect(layoutMain).toBeInTheDocument()

    // La zone scrollable est le <main> avec la classe layout-content,
    // DIRECTEMENT enfant de .layout-main (pas d'intermédiaire non-flex).
    const content = layoutMain.querySelector('main.layout-content')
    expect(content).toBeInTheDocument()
  })

  it('.layout-main contient le header AVANT le main.layout-content', () => {
    const { container } = renderLayout()
    const layoutMain = container.querySelector('.layout-main')
    const children = Array.from(layoutMain.children)
    const headerIdx = children.findIndex(el => el.tagName === 'HEADER')
    const contentIdx = children.findIndex(el => el.classList.contains('layout-content'))
    expect(headerIdx).toBeGreaterThanOrEqual(0)
    expect(contentIdx).toBeGreaterThan(headerIdx)
  })

  it('les enfants sont rendus dans main.layout-content', () => {
    const { getByText } = renderLayout(<p>sentinel-u2</p>)
    expect(getByText('sentinel-u2')).toBeInTheDocument()
  })
})

/* ODY33 — UNE seule coquille : plus de kill-switch VITE_APPS_SHELL ni de
   chemin legacy ; Layout monte toujours Sidebar + Header (mode Apps). */
describe('Layout — coquille unique (ODY33)', () => {
  it("n'exporte plus le flag APPS_SHELL_ENABLED", () => {
    expect('APPS_SHELL_ENABLED' in LayoutModule).toBe(false)
  })

  it('monte toujours la Sidebar et le Header de la coquille', () => {
    const { container } = renderLayout(<p>sentinel-ody33</p>)
    expect(container.querySelector('.sidebar')).not.toBeNull()
    expect(container.querySelector('header.header')).not.toBeNull()
  })
})

/* ADRG122 — la coquille de tout écran connecté (dont l'accueil `/apps`) monte
   le pré-chargement matinal de la tournée : il ne part que pour un compte
   auquel le serveur sert `ma-tournee` (lecture du module chantiers). */
describe('Layout — pré-chargement de la tournée selon le droit (ADRG122)', () => {
  const MATIN = new Date(2026, 10, 14, 8, 30)
  // Profils tels que `/auth/me/` les sert (`portee` comprise).
  const COMMERCIAL = {
    user: { username: 'co', portee: 'interne' }, role: 'normal', role_nom: 'Commercial',
    permissions: ['crm_voir', 'crm_creer', 'ventes_voir', 'ventes_creer', 'sav_voir'],
  }
  const TECHNICIEN = {
    user: { username: 'te', portee: 'interne' }, role: 'normal', role_nom: 'Technicien',
    permissions: ['installation_voir', 'installation_gerer', 'intervention_gerer', 'sav_voir'],
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(MATIN)
    window.localStorage.clear()
    installationsApi.getMaTournee.mockReset()
    installationsApi.getMaTournee.mockResolvedValue(reponseContrat('installations', 'ma_tournee_journee'))
  })
  afterEach(() => { vi.useRealTimers() })

  it('Technicien, le matin : la tournée du jour est toujours pré-chargée', async () => {
    renderLayout(<p>accueil</p>, TECHNICIEN)
    await waitFor(() => expect(installationsApi.getMaTournee).toHaveBeenCalledTimes(1))
    expect(installationsApi.getMaTournee)
      .toHaveBeenCalledWith(todayLocalIso(MATIN), { suppressErrorToast: true, sansRepli: true })
  })

  it('Commercial, le matin : `ma-tournee` n’est jamais demandé', async () => {
    const { findByText } = renderLayout(<p>accueil</p>, COMMERCIAL)
    expect(await findByText('accueil')).toBeInTheDocument()
    expect(installationsApi.getMaTournee).not.toHaveBeenCalled()
  })

  it('état posé par la connexion, profil pas encore servi par `/auth/me/` : rien ne part', async () => {
    // `setCredentials` après `/token/` (Login, fenêtre de session expirée) : même pour un Technicien.
    const { findByText } = renderLayout(<p>accueil</p>,
      { user: { username: 'te' }, role: 'normal', role_nom: null, permissions: [] })
    expect(await findByText('accueil')).toBeInTheDocument()
    expect(installationsApi.getMaTournee).not.toHaveBeenCalled()
  })

  it('session fermée : rien ne part, même avec un profil resté en mémoire', async () => {
    const { findByText } = renderLayout(<p>accueil</p>, { ...TECHNICIEN, isAuthenticated: false })
    expect(await findByText('accueil')).toBeInTheDocument()
    expect(installationsApi.getMaTournee).not.toHaveBeenCalled()
  })
})

/* ACAL1276 — iPad portrait 820 px : le menu latéral (260 px) mange la carte de
   l'atelier. Replié par défaut entre 769 et 900 px ; le choix mémorisé de
   l'utilisateur prime toujours ; 1180 px (paysage) et bureau : inchangés. */
describe('ACAL1276 — menu latéral replié par défaut sur tablette portrait', () => {
  const largeurInitiale = window.innerWidth
  const poser = (w) => Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: w })
  beforeEach(() => { window.localStorage.removeItem('taqinor.sidebar.collapsed') })
  afterEach(() => { poser(largeurInitiale); window.localStorage.removeItem('taqinor.sidebar.collapsed') })

  it('820 px, rien de mémorisé : replié', () => {
    poser(820)
    const { container } = renderLayout()
    expect(container.querySelector('.sidebar')).toHaveAttribute('data-collapsed', 'true')
  })

  it('820 px, l’utilisateur l’avait ouvert (« 0 » mémorisé) : respecté, ouvert', () => {
    poser(820)
    window.localStorage.setItem('taqinor.sidebar.collapsed', '0')
    const { container } = renderLayout()
    expect(container.querySelector('.sidebar')).toHaveAttribute('data-collapsed', 'false')
  })

  it('820 px, replié par défaut : le bouton l’ouvre, et ce choix est gardé à la réouverture', () => {
    poser(820)
    const { container, unmount } = renderLayout()
    fireEvent.click(screen.getByRole('button', { name: 'Basculer le menu' }))
    expect(container.querySelector('.sidebar')).toHaveAttribute('data-collapsed', 'false')
    unmount()
    const { container: rouvert } = renderLayout()
    expect(rouvert.querySelector('.sidebar')).toHaveAttribute('data-collapsed', 'false')
  })

  it('1180 px (paysage) et 1440 px (bureau) : ouvert comme aujourd’hui', () => {
    for (const w of [1180, 1440]) {
      poser(w)
      const { container, unmount } = renderLayout()
      expect(container.querySelector('.sidebar')).toHaveAttribute('data-collapsed', 'false')
      unmount()
    }
  })

  it('bornes du palier : 769 et 900 px repliés ; 768 px (mobile) et 901 px ouverts', () => {
    const etats = {}
    for (const w of [768, 769, 900, 901]) {
      poser(w)
      const { container, unmount } = renderLayout()
      etats[w] = container.querySelector('.sidebar').getAttribute('data-collapsed')
      unmount()
    }
    expect(etats).toEqual({ 768: 'false', 769: 'true', 900: 'true', 901: 'false' })
  })

  it('1440 px, « 1 » mémorisé : le choix replié de l’utilisateur est respecté', () => {
    poser(1440)
    window.localStorage.setItem('taqinor.sidebar.collapsed', '1')
    const { container } = renderLayout()
    expect(container.querySelector('.sidebar')).toHaveAttribute('data-collapsed', 'true')
  })
})

/* Lot 58 — focus de navigation (RouteFocus, VX197) monté par la VRAIE coquille.
   Constat CALX387 : sur /calepinage/nouveau, la liste « Rechercher un lead… »
   ouverte se refermait, le focus sur <main>. Cause : l'effet de RouteFocus
   dépendait de `t` ; `t` (I18nProvider) change d'identité quand les
   surcharges de traduction arrivent (ServerLocaleSync → setOverrides, après
   `/auth/me/`), l'effet se rejouait et reposait le focus sur <main> par-dessus
   la saisie. Ici `setOverrides` est appelé comme ServerLocaleSync l'appelle. */
describe('Lot 58 — focus de navigation : une fois par route, jamais sur une saisie', () => {
  const NOUVEAU = '/calepinage/nouveau'

  function Sonde({ modale = false }) {
    const naviguer = useNavigate()
    const { setOverrides } = useI18n()
    return (
      <>
        <button type="button" onClick={() => naviguer(NOUVEAU)}>Aller au calepinage</button>
        <button type="button" onClick={() => setOverrides({ fr: { 'sonde.lot58': 'chargé' } })}>
          Traductions chargées
        </button>
        <input role="combobox" aria-expanded="true" aria-label="Rechercher un lead…" />
        <textarea aria-label="Note" />
        <select aria-label="Choix"><option>a</option></select>
        <div contentEditable suppressContentEditableWarning tabIndex={0} aria-label="Éditeur">x</div>
        {modale && <div role="dialog" aria-modal="true" aria-label="Fenêtre modale" />}
        <div role="dialog" aria-label="Fenêtre"><button type="button">Dans la fenêtre</button></div>
        <div role="menu" aria-label="Menu"><button type="button" role="menuitem">Entrée de menu</button></div>
      </>
    )
  }

  function monter({ modale } = {}) {
    const vue = render(
      <Provider store={makeStore()}>
        <I18nProvider chargerSurcharges={false}>
          <MemoryRouter initialEntries={['/crm']}>
            <Layout><Sonde modale={modale} /></Layout>
          </MemoryRouter>
        </I18nProvider>
      </Provider>,
    )
    const main = document.getElementById('contenu')
    return { ...vue, main, focusMain: vi.spyOn(main, 'focus') }
  }
  const annonce = () => screen.getByText('Aller au contenu').nextElementSibling
  const naviguer = () => act(() => { fireEvent.click(screen.getByRole('button', { name: 'Aller au calepinage' })) })
  const chargerTraductions = () => act(() => { fireEvent.click(screen.getByRole('button', { name: 'Traductions chargées' })) })

  beforeEach(() => { window.localStorage.clear() })
  afterEach(() => { document.activeElement?.blur?.(); window.localStorage.clear() })

  it('(a) `t` qui change d’identité après la navigation : aucun second focus, la saisie en cours garde le focus', () => {
    const { main, focusMain } = monter()
    naviguer()
    expect(focusMain).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(main)
    // Les traductions arrivent (nouvelle identité de `t`) : pas de second focus.
    chargerTraductions()
    expect(focusMain).toHaveBeenCalledTimes(1)
    // L'utilisateur ouvre la liste et tape, puis les traductions changent encore.
    const champ = screen.getByRole('combobox', { name: 'Rechercher un lead…' })
    champ.focus()
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Traductions chargées' })) })
    expect(focusMain).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(champ)
  })

  it.each([
    ['un champ dont la liste est ouverte', () => screen.getByRole('combobox', { name: 'Rechercher un lead…' })],
    ['une zone de texte', () => screen.getByRole('textbox', { name: 'Note' })],
    ['une liste déroulante', () => screen.getByRole('combobox', { name: 'Choix' })],
    ['un éditeur contenteditable', () => screen.getByLabelText('Éditeur')],
    ['une fenêtre ouverte', () => screen.getByRole('button', { name: 'Dans la fenêtre' })],
    ['un menu ouvert', () => screen.getByRole('menuitem', { name: 'Entrée de menu' })],
  ])('(b) focus utilisateur dans %s au moment de la navigation : il y reste, l’écran est quand même annoncé', (_nom, cible) => {
    const { focusMain } = monter()
    const el = cible()
    el.focus()
    expect(document.activeElement).toBe(el)
    naviguer()
    expect(document.activeElement).toBe(el)
    expect(focusMain).not.toHaveBeenCalled()
    expect(annonce()).toHaveTextContent(titleFor(NOUVEAU))
  })

  it('(b) fenêtre modale ouverte sans focus dans un champ : le focus ne part pas derrière elle', () => {
    const { focusMain } = monter({ modale: true })
    expect(screen.getByRole('dialog', { name: 'Fenêtre modale' })).toHaveAttribute('aria-modal', 'true')
    naviguer()
    expect(focusMain).not.toHaveBeenCalled()
    expect(annonce()).toHaveTextContent(titleFor(NOUVEAU))
  })

  it('(c) navigation sans focus utilisateur : focus sur <main> et nom de l’écran annoncé', () => {
    const { main, focusMain } = monter()
    expect(focusMain).not.toHaveBeenCalled() // premier montage : jamais
    expect(annonce()).toHaveAttribute('aria-live', 'polite')
    expect(document.activeElement).toBe(document.body)
    naviguer()
    expect(document.activeElement).toBe(main)
    expect(focusMain).toHaveBeenCalledTimes(1)
    expect(annonce()).toHaveTextContent(titleFor(NOUVEAU))
    expect(titleFor(NOUVEAU)).not.toBe('')
  })
})

/* PEM33 — l'accueil s'ouvre seul une fois ; jamais les deux aides ensemble. */
describe('Layout — prise en main (PEM33)', () => {
  // Accordé, rien de fait encore : la réponse d'une première connexion.
  const NEUF = {
    ...priseEnMain.exemple,
    paliers: priseEnMain.exemple.paliers.map((p) => ({
      ...p, gestes: p.gestes.map((g) => ({ ...g, etat: 'a_faire', fait_le: null })),
    })),
  }
  const Ou = () => <output>{useLocation().pathname}</output>
  const ouvrir = async (chemin, user, modulesDesactives = []) => {
    const rendu = render(
      <Provider store={makeStore({ user, modulesDesactives })}>
        <MemoryRouter initialEntries={[chemin]}>
          <Layout><Ou /></Layout>
        </MemoryRouter>
      </Provider>,
    )
    await act(() => new Promise((r) => setTimeout(r, 0)))
    return { ...rendu, ou: () => rendu.container.querySelector('output').textContent }
  }

  beforeEach(() => {
    window.localStorage.clear()
    vi.mocked(lirePriseEnMain).mockClear()
    vi.mocked(lirePriseEnMain).mockResolvedValue(NEUF)
  })
  afterEach(() => vi.mocked(lirePriseEnMain).mockResolvedValue({ accorde: false }))

  it('première connexion : une seule fois, jamais sur un lien direct', async () => {
    const direct = await ouvrir('/crm/leads', { id: 41 })
    expect(direct.ou()).toBe('/crm/leads')
    direct.unmount()
    const premier = await ouvrir('/apps', { id: 41 })
    expect(premier.ou()).toBe('/prise-en-main')
    premier.unmount()
    expect((await ouvrir('/apps', { id: 41 })).ou()).toBe('/apps')
  })

  it('un compte portail n’est jamais lu ni redirigé', async () => {
    const portail = await ouvrir('/apps', { id: 42, portee: 'portail_client' })
    expect(portail.ou()).toBe('/apps')
    expect(lirePriseEnMain).not.toHaveBeenCalled()
  })

  it('déjà commencé : pas d’accueil', async () => {
    vi.mocked(lirePriseEnMain).mockResolvedValue(priseEnMain.exemple)
    expect((await ouvrir('/apps', { id: 43 })).ou()).toBe('/apps')
  })

  it.each([
    ['prise en main accordée', priseEnMain.exemple, 44],
    ['sans accord', priseEnMain.exemple_non_accorde, 45],
  ])('compte aux drapeaux vierges, %s : ni bulles ni visite guidée', async (_cas, reponse, id) => {
    vi.mocked(lirePriseEnMain).mockResolvedValue(reponse)
    await ouvrir('/crm/leads', { id })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('fonction éteinte : ni « ? Aide », ni redirection, ni appel réseau, et aucun ancien guide', async () => {
    const eteinte = await ouvrir('/apps', { id: 46 }, ['prise_en_main'])
    expect(eteinte.ou()).toBe('/apps')
    expect(screen.queryByRole('button', { name: '? Aide' })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(lirePriseEnMain).not.toHaveBeenCalled()
    eteinte.unmount()

    await ouvrir('/apps', { id: 46 })
    expect(screen.getByRole('button', { name: '? Aide' })).toBeInTheDocument()
  })

  it('Z18 — la file hors ligne part : « ? Aide » relit le serveur, une seule fois', async () => {
    const attendre = () => act(() => new Promise((r) => setTimeout(r, 30)))
    const file = vi.spyOn(fieldOutbox, 'pending').mockResolvedValue([{ id: 'op-1' }])
    await ouvrir('/crm/leads', { id: 47 })
    await attendre()
    expect(lirePriseEnMain).toHaveBeenCalledTimes(1)
    file.mockResolvedValue([]) // la saisie gardée est partie
    act(() => { window.dispatchEvent(new Event(CHANGEMENT)) })
    await attendre()
    await attendre()
    expect(lirePriseEnMain).toHaveBeenCalledTimes(2)
    file.mockRestore()
  })
})

describe('Layout — A4-18, tiroir fermé au téléphone', () => {
  it('seul le tiroir ouvert porte une ombre : fermé, elle grisait le bord gauche de l’écran', () => {
    const css = readFileSync('src/styles/deploy/12-progression-mobile.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const regle = (selecteur) => css.match(new RegExp(`\\n\\s*${selecteur} \\{([^}]*)\\}`))?.[1] ?? ''
    expect(regle('\\.sidebar')).toContain('translateX(-105%)')
    expect(regle('\\.sidebar')).not.toContain('box-shadow')
    expect(regle('\\.layout\\.drawer-open \\.sidebar')).toContain('box-shadow')
  })
})
