// Nouveau fichier car : composant neuf
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, within, fireEvent, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import config from '../module.config.jsx'
import { estAutoriseEntree } from '../../../router/moduleGating'
import { exempleContrat, registrePermissions } from '../../../test/fixtures/contractSamples'
import RailChantiers from './RailChantiers'
import CoqueChantiers from './CoqueChantiers'
import VueEtatChantiers from '../../../pages/installations/views/VueEtatChantiers'
import { ActionEnteteModule, AJourModule, DansEnteteModule, ChampRechercheModule } from './EnteteModule'
import { mockMatchMedia } from '../../../test/matchMedia'
import installationsApi from '../../../api/installationsApi'
import { useGesteDansPlus, ContexteCoque, oublierBadgeMateriel } from './contexteCoque'

// ACHT1525 — la coque lit elle-même la clé du badge « Matériel » (une seule source).
vi.mock('../../../api/installationsApi', () => ({ default: { getChantiersMateriel: vi.fn() } }))
// La barre du téléphone prend ses entrées dans le menu de l'application ouverte.
vi.mock('../../../lib/apps/ActiveAppContext', () => ({
  HOME_MENU_PATH: '/apps',
  useActiveApp: () => ({ label: 'Chantiers', items: [
    { to: '/ma-journee', label: 'Ma journée' }, { to: '/chantiers', label: 'Chantiers' },
    { to: '/chantiers/materiel', label: 'Matériel' }] }),
}))
const servirMateriel = (variante) => installationsApi.getChantiersMateriel
  .mockResolvedValue({ data: exempleContrat('installations', 'chantiers_materiel', variante) })

beforeEach(() => {
  oublierBadgeMateriel()
  installationsApi.getChantiersMateriel.mockReset()
  installationsApi.getChantiersMateriel.mockResolvedValue({ data: {} })
})

/* ACHT1101 — le rail garde cinq vues et « Plus » garde TOUTES les autres
   entrées du menu du module, droits respectés. Les attentes sont recalculées
   depuis module.config (jamais une liste recopiée) : une entrée ajoutée au
   menu doit apparaître dans « Plus » sans toucher au rail. */

function rendre({ cfg = config, role = 'admin', permissions = [], chemin = '/chantiers', badge } = {}) {
  const store = configureStore({ reducer: { auth: (s = { role, permissions }) => s } })
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[chemin]}>
        <RailChantiers config={cfg} badgeMateriel={badge} />
      </MemoryRouter>
    </Provider>,
  )
}

const rail = () => screen.getByRole('navigation', { name: 'Vues du module' })
const ouvrirPlus = () => fireEvent.click(within(rail()).getByRole('button', { name: 'Plus' }))
const liensPlus = () => within(screen.getByRole('list', { name: 'Autres écrans du module' }))
  .getAllByRole('link').map((a) => a.getAttribute('href'))
const vuesRail = () => within(rail()).getAllByRole('link').map((a) => a.getAttribute('href'))
const autorises = (cfg, role, permissions) => cfg.nav.items
  .filter((it) => estAutoriseEntree(it, role, permissions)).map((it) => it.to)

const GESTE = { label: 'Tableau complet' }
function EcranAvecGeste({ agir, actif = true }) {
  useGesteDansPlus(GESTE, actif, agir)
  return <p>écran</p>
}

describe('ACHT1101 — RailChantiers', () => {
  it('Plus garde toutes les entrées de nav absentes du rail, rôles respectés', () => {
    rendre()
    ouvrirPlus()
    const vues = vuesRail().filter((h) => !liensPlus().includes(h))
    expect(vues).toEqual(['/chantiers/aujourdhui', '/chantiers', '/planification', '/chantiers/materiel', '/parc'])
    expect(liensPlus()).toContain('/chantiers/approvisionnement')
    expect([...vues, ...liensPlus()].sort()).toEqual(autorises(config, 'admin', []).sort())
    expect(liensPlus()).toHaveLength(config.nav.items.length - vues.length)
  })

  it('une entrée ajoutée au menu apparaît dans Plus (aucune liste recopiée)', () => {
    const ajout = { to: '/chantiers/nouvel-ecran', label: 'Nouvel écran du module', roles: ['normal', 'responsable', 'admin'] }
    rendre({ cfg: { ...config, nav: { ...config.nav, items: [...config.nav.items, ajout] } } })
    ouvrirPlus()
    expect(screen.getByRole('link', { name: 'Nouvel écran du module' })).toHaveAttribute('href', ajout.to)
  })

  it('le technicien voit Matériel (sa liste à charger), jamais Approvisionnement ; ses entrées suivent la garde du menu', () => {
    rendre({ role: 'normal', permissions: ['installation_voir'] })
    expect(within(rail()).getByRole('link', { name: /Matériel/ })).toHaveAttribute('href', '/chantiers/materiel')
    ouvrirPlus()
    expect(liensPlus()).not.toContain('/chantiers/approvisionnement')
    expect(liensPlus()).not.toContain('/chantiers/import')
    const vues = vuesRail().filter((h) => !liensPlus().includes(h))
    expect([...vues, ...liensPlus()].sort()).toEqual(autorises(config, 'normal', ['installation_voir']).sort())
  })

  it('commercial ou technicien : Chantiers reste au rail ; chaque vue suit la garde de SA route, jamais plus large', () => {
    const vuesDuRail = ['/chantiers/aujourdhui', '/chantiers', '/planification', '/chantiers/materiel', '/parc']
    const ouvrables = (role, permissions) => vuesDuRail.filter((to) => {
      const route = config.routes.find((r) => r.path === to)
      return route && (!route.roles || estAutoriseEntree(route, role, permissions))
    })
    for (const [role, permissions] of [['commercial', ['crm_voir']], ['technicien', ['installation_voir']], ['normal', ['crm_voir']]]) {
      const { unmount } = rendre({ role, permissions })
      const vues = vuesRail()
      expect(vues).toContain('/chantiers')
      expect(vues).toEqual(ouvrables(role, permissions))
      // Matériel suit la lecture du module : le technicien l'ouvre (réponse réduite), le commercial sans elle non.
      if (permissions.includes('installation_voir')) expect(vues).toContain('/chantiers/materiel')
      else expect(vues).not.toContain('/chantiers/materiel')
      unmount()
    }
  })

  it("Aujourd'hui apparaît en tête une fois son écran routé, et reste caché tant qu'il ne l'est pas", () => {
    const { unmount } = rendre()
    expect(vuesRail()[0]).toBe('/chantiers/aujourdhui')
    unmount()
    // Sans route NI entrée de menu : la vue n'existe pas, le rail ne l'invente pas.
    const sansRoute = {
      ...config,
      routes: config.routes.filter((r) => r.path !== '/chantiers/aujourdhui'),
      nav: { ...config.nav, items: config.nav.items.filter((i) => i.to !== '/chantiers/aujourdhui') },
    }
    rendre({ cfg: sansRoute })
    expect(within(rail()).queryByRole('link', { name: /Aujourd'hui/ })).toBeNull()
  })

  it('Chantiers est la vue courante sur /chantiers et sur une fiche ; une entrée de Plus ne l’active pas', () => {
    const { unmount } = rendre({ chemin: '/chantiers' })
    expect(within(rail()).getByRole('link', { name: 'Chantiers' })).toHaveAttribute('aria-current', 'page')
    unmount()
    const r2 = rendre({ chemin: '/chantiers/12' })
    expect(within(rail()).getByRole('link', { name: 'Chantiers' })).toHaveAttribute('aria-current', 'page')
    r2.unmount()
    rendre({ chemin: '/chantiers/demandes-achat' })
    expect(within(rail()).getByRole('link', { name: 'Chantiers' })).not.toHaveAttribute('aria-current')
    ouvrirPlus()
    expect(screen.getByRole('link', { name: "Demandes d'achat" })).toHaveAttribute('aria-current', 'page')
  })

  it('Plus se referme à Échap ; il dit son état (aria-expanded)', () => {
    rendre()
    const bouton = within(rail()).getByRole('button', { name: 'Plus' })
    expect(bouton).toHaveAttribute('aria-expanded', 'false')
    ouvrirPlus()
    expect(bouton).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('list', { name: 'Autres écrans du module' })).toBeNull()
  })

  it('le badge Matériel vient du contrat de synthèse ; sans donnée, aucun chiffre', () => {
    const { badge_materiel: badge } = exempleContrat('installations', 'chantiers_synthese')
    const { unmount } = rendre({ badge })
    const materiel = within(rail()).getByRole('link', { name: /Matériel/ })
    expect(materiel).toHaveTextContent(`${badge} chantiers avec un manque`)
    unmount()
    rendre()
    expect(within(rail()).getByRole('link', { name: /Matériel/ }).textContent).toBe('Matériel')
  })
})

/* L5 coque-cadre — sur une vue du rail (`plein: 'bureau'`), la coque remplit la
   fenêtre : en-tête du module, sortie vers les applications dans « Plus ». Sur
   téléphone : aucun en-tête, le cadre de l'ERP reste. */
describe('L5 coque-cadre — CoqueChantiers plein cadre', () => {
  function rendreCoque(chemin, ecran = <p>écran</p>) {
    const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={[chemin]}>
          <CoqueChantiers config={config}>{ecran}</CoqueChantiers>
        </MemoryRouter>
      </Provider>,
    )
  }
  const vuesPleines = config.routes.filter((r) => r.plein === 'bureau').map((r) => r.path)

  it('ACHT1950 · un écran range son geste dans « Plus » ; il en sort avec lui', () => {
    mockMatchMedia(false)
    const agir = vi.fn()
    const { unmount } = rendreCoque('/chantiers', <EcranAvecGeste agir={agir} />)
    ouvrirPlus()
    fireEvent.click(screen.getByRole('button', { name: 'Tableau complet' }))
    expect(agir).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('list', { name: 'Autres écrans du module' })).toBeNull()
    unmount()
    rendreCoque('/chantiers', <EcranAvecGeste agir={agir} actif={false} />)
    ouvrirPlus()
    expect(screen.queryByRole('button', { name: 'Tableau complet' })).toBeNull()
  })

  it('ACHT1523 · vues du rail et pages de « Plus » : toutes en plein cadre, une seule navigation', () => {
    // Seules exceptions : les écrans du technicien à paramètre (`plein: true`, téléphone).
    const autres = config.routes.filter((r) => r.plein !== 'bureau')
    expect(autres.map((r) => [r.path, r.plein])).toEqual([
      ['/ma-journee/sur-le-toit/:id', true], ['/ma-journee/fin-de-journee/:id', true],
    ])
    config.nav.items.forEach((it) => expect(vuesPleines).toContain(it.to))
  })

  it('ACHT1523 · chaque route plein cadre est déclarée à la fumée des écrans', () => {
    const helpers = readFileSync(resolve(process.cwd(), 'e2e/helpers.js'), 'utf8')
    const bloc = helpers.slice(helpers.indexOf('export const ECRANS_PLEIN_ECRAN'))
    expect(vuesPleines.filter((chemin) => !bloc.includes(`\n  '${chemin}': {`))).toEqual([])
  })

  it.each(['/chantiers/demandes-achat', '/interventions', '/production/parc'])('ACHT1523 · %s : en-tête, rail et main au bureau ; coquille de l’app au téléphone', (chemin) => {
    mockMatchMedia(false)
    const { container, unmount } = rendreCoque(chemin)
    expect(container.querySelector('.ch-coque')).toHaveAttribute('data-cadre', 'plein')
    expect(screen.getByTestId('ch-entete-module')).toBeInTheDocument()
    expect(screen.getAllByRole('main')).toHaveLength(1)
    unmount()
    mockMatchMedia(true)
    rendreCoque(chemin)
    expect(screen.queryByTestId('ch-entete-module')).toBeNull()
    expect(screen.queryByRole('main')).toBeNull()
    mockMatchMedia(false)
  })

  it('P42-02 · Commercial sur /chantiers : en-tête et rail montés ; le rail n’offre que ce qu’il peut ouvrir', () => {
    mockMatchMedia(false)
    const permissions = Object.fromEntries(registrePermissions().registres_roles.CANONICAL_SYSTEM_ROLES).Commercial
    const store = configureStore({ reducer: { auth: (s = { role: 'normal', role_nom: 'Commercial', permissions }) => s } })
    const { container } = render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/chantiers']}>
          <CoqueChantiers config={config}><VueEtatChantiers items={[]} /></CoqueChantiers>
        </MemoryRouter>
      </Provider>,
    )
    expect(container.querySelector('.ch-coque')).toHaveAttribute('data-cadre', 'plein')
    expect(screen.getByTestId('ch-entete-module')).toHaveTextContent('Chantiers')
    expect(screen.getByRole('heading', { name: /Chantiers/ }).querySelector('.sr-only')).toHaveTextContent('Chantiers')
    expect(vuesRail()).toEqual(['/chantiers', '/chantiers/materiel', '/parc'])
    ouvrirPlus()
    for (const ferme of ['/interventions', '/ma-journee', '/chantiers/demandes-achat', '/chantiers/approvisionnement']) {
      expect(liensPlus()).not.toContain(ferme)
    }
  })

  it('vue du rail sur bureau : en-tête du module, date en toutes lettres ; la sortie vers les applications est dans « Plus »', () => {
    mockMatchMedia(false)
    const { container } = rendreCoque('/planification')
    expect(container.querySelector('.ch-coque')).toHaveAttribute('data-cadre', 'plein')
    const entete = container.querySelector('.ch-entete')
    expect(entete).toHaveTextContent('Planning')
    expect(entete.querySelector('.ch-entete__date').textContent).toMatch(/^[A-Z][a-z]+ (1er|\d{1,2}) [a-zéû]+$/)
    // ACHT1525 — la maquette n'a aucune icône de grille dans l'en-tête ; la sortie reste dite en toutes lettres.
    expect(within(entete).queryAllByRole('link')).toHaveLength(0)
    expect(entete.querySelector('.ch-entete__reserve')).not.toBeNull()
    ouvrirPlus()
    expect(screen.getAllByRole('link', { name: 'Toutes les applications' })).toHaveLength(1)
    expect(liensPlus()[0]).toBe('/apps')
  })

  it('plein cadre : l’écran porte le repère main (sans <main> de l’ERP) ; ailleurs aucun main en plus', () => {
    mockMatchMedia(false)
    const { unmount } = rendreCoque('/chantiers')
    expect(screen.getAllByRole('main')).toHaveLength(1)
    unmount()
    rendreCoque('/ma-journee/sur-le-toit/4')
    expect(screen.queryByRole('main')).toBeNull()
  })

  it('écran du technicien ou téléphone : pas d’en-tête de module', () => {
    mockMatchMedia(false)
    const { container, unmount } = rendreCoque('/ma-journee/sur-le-toit/4')
    expect(container.querySelector('.ch-entete')).toBeNull()
    unmount()
    mockMatchMedia(true)
    const r2 = rendreCoque('/chantiers')
    expect(r2.container.querySelector('.ch-entete')).toBeNull()
    expect(r2.container.querySelector('.ch-coque')).not.toHaveAttribute('data-cadre')
    mockMatchMedia(false)
  })

  it('rejeu lot 2 R8 · Fin de journée au téléphone : la coque est la racine rendue, sans cadre bureau, l’écran dedans', () => {
    // La route est `plein: true` (WithAtelier, sans cadre de l'ERP) : la coque
    // est donc l'enfant direct de #root (flex ligne) — c'est elle qui doit
    // prendre toute la largeur (61-coque.css). La largeur elle-même ne se
    // mesure pas sous jsdom : le rendu prouve seulement qui est ce parent.
    expect(config.routes.find((r) => r.path === '/ma-journee/fin-de-journee/:id')?.plein).toBe(true)
    mockMatchMedia(true)
    const { container } = rendreCoque('/ma-journee/fin-de-journee/4', <div className="chantiers-v2 ch-fin">fin</div>)
    const coque = container.firstElementChild
    expect(coque).toHaveClass('chantiers-v2', 'ch-coque')
    expect(coque).not.toHaveAttribute('data-cadre')
    expect(coque.querySelector('.ch-coque__ecran > .ch-fin')).not.toBeNull()
    mockMatchMedia(false)
  })

  it('la recherche de l’écran passe dans l’en-tête en plein cadre, et nulle part ailleurs', () => {
    mockMatchMedia(false)
    const vu = []
    const ecran = (
      <DansEnteteModule>
        <ChampRechercheModule libelle="Rechercher un chantier" valeur="" onChange={(v) => vu.push(v)} />
      </DansEnteteModule>
    )
    const { container, unmount } = rendreCoque('/chantiers', ecran)
    const champ = within(container.querySelector('.ch-entete')).getByRole('searchbox', { name: 'Rechercher un chantier' })
    fireEvent.change(champ, { target: { value: 'Agadir' } })
    expect(vu).toEqual(['Agadir'])
    unmount()
    rendreCoque('/ma-journee/sur-le-toit/4', ecran)
    expect(screen.queryByRole('searchbox', { name: 'Rechercher un chantier' })).toBeNull()
  })

  it('en-tête commun : « Tout est à jour » avec sa coche, geste de l’écran à droite', () => {
    mockMatchMedia(false)
    const { container } = rendreCoque('/planification', (<>
      <ActionEnteteModule><button type="button">Autres vues</button></ActionEnteteModule>
      <DansEnteteModule>
        <AJourModule lueA={Date.UTC(2026, 11, 25, 8, 41)} />
      </DansEnteteModule>
    </>))
    const entete = container.querySelector('.ch-entete')
    const ajour = entete.querySelector('.ch-entete__ajour')
    expect(ajour).toHaveTextContent('Tout est à jour · 08:41')
    expect(ajour.querySelector('svg')).toHaveAttribute('width', '16')
    // Le geste propre à l'écran ne pousse pas la recherche : il est dans la place de droite.
    const action = within(entete).getByRole('button', { name: 'Autres vues' })
    expect(action.closest('.ch-entete__reserve')).not.toBeNull()
    expect(action.closest('.ch-entete__outils')).toBeNull()
  })

  it('heure pas encore connue : la place est tenue, rien n’est écrit', () => {
    mockMatchMedia(false)
    const { container } = rendreCoque('/chantiers', <DansEnteteModule><AJourModule lueA={null} /></DansEnteteModule>)
    expect(container.querySelector('.ch-entete__ajour')).toBeEmptyDOMElement()
  })

  it('un seul fond sous tout le module ; la coque suit la hauteur de son contenu (feuille de la coque)', () => {
    // jsdom ne mesure aucun pixel : la règle est lue à la source.
    const css = readFileSync(resolve(process.cwd(), 'src/styles/chantiers/61-coque.css'), 'utf8')
    const plein = css.slice(css.indexOf(".chantiers-v2.ch-coque[data-cadre='plein'] {"))
    expect(plein.slice(0, plein.indexOf('}'))).toMatch(/align-self: flex-start;[\s\S]*min-height: 100vh;/)
    expect(css).toMatch(/\.chantiers-v2\.ch-coque \{ background: var\(--ch-fond\); \}/)
    expect(css).toMatch(/\.chantiers-v2\.ch-coque:not\(\[data-cadre='plein'\]\) \{ box-shadow: 0 0 0 100vmax var\(--ch-fond\); \}/)
    expect(css).not.toMatch(/(body|\.layout-content):has\([^{]*\{ background/)
    expect(css).toMatch(/\.ch-coque \.lp-view-area \{ background: transparent; \}/)
  })

  it('ACHT1525 · pastille « Ctrl K » : le raccourci pose le curseur dans la recherche, puis laisse passer la recherche de l’ERP', () => {
    mockMatchMedia(false)
    const { container } = rendreCoque('/chantiers', (
      <DansEnteteModule>
        <ChampRechercheModule libelle="Rechercher un chantier" valeur="" onChange={() => {}} />
      </DansEnteteModule>
    ))
    const etiquette = container.querySelector('.ch-entete .ch-entete__champ')
    expect(etiquette.querySelector('kbd.ch-entete__touche')).toHaveTextContent(/^Ctrl K$/)
    const champ = within(etiquette).getByRole('searchbox', { name: 'Rechercher un chantier' })
    expect(champ).toHaveAttribute('aria-keyshortcuts', 'Control+K')
    expect(champ).not.toHaveFocus()
    // Première frappe : le champ prend le curseur, la recherche de l'ERP ne reçoit rien.
    const recuParLErp = vi.fn()
    window.addEventListener('keydown', recuParLErp)
    expect(fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true })).toBe(false)
    expect(champ).toHaveFocus()
    expect(recuParLErp).not.toHaveBeenCalled()
    // Seconde frappe, curseur déjà dans le champ : laissée à la recherche de tout l'ERP.
    expect(fireEvent.keyDown(champ, { key: 'k', ctrlKey: true })).toBe(true)
    expect(recuParLErp).toHaveBeenCalledTimes(1)
    // Une autre touche n'est jamais retenue.
    champ.blur()
    expect(fireEvent.keyDown(document.body, { key: 'k' })).toBe(true)
    expect(champ).not.toHaveFocus()
    window.removeEventListener('keydown', recuParLErp)
  })

  describe('ACHT1525 · badge « Matériel » : une seule source sur tous les écrans', () => {
    const badgeDe = (container) => container.querySelector('.ch-rail__badge')
    const manques = exempleContrat('installations', 'chantiers_materiel').manques_a_commander.chantiers

    it('« Tous les chantiers » (qui ne passait aucun chiffre) affiche le badge lu dans chantiers/materiel/', async () => {
      mockMatchMedia(false)
      expect(manques).toBeGreaterThan(0)
      servirMateriel()
      const { container } = rendreCoque('/chantiers')
      await waitFor(() => expect(badgeDe(container)).not.toBeNull())
      expect(badgeDe(container)).toHaveTextContent(new RegExp(`^${manques} chantiers? avec un manque$`))
      expect(installationsApi.getChantiersMateriel).toHaveBeenCalledTimes(1)
    })

    it('Aujourd’hui : le chiffre de sa synthèse ne remplace plus la source commune ; deux écrans, une lecture', async () => {
      mockMatchMedia(false)
      servirMateriel()
      const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })
      const { container, unmount } = render(
        <Provider store={store}>
          <MemoryRouter initialEntries={['/chantiers/aujourdhui']}>
            <CoqueChantiers config={config} badgeMateriel={manques + 7}><p>écran</p></CoqueChantiers>
          </MemoryRouter>
        </Provider>,
      )
      await waitFor(() => expect(badgeDe(container)).not.toBeNull())
      expect(badgeDe(container).firstChild.textContent).toBe(String(manques))
      unmount()
      // Écran suivant dans la minute : même chiffre tout de suite, aucune nouvelle lecture.
      const suivant = rendreCoque('/planification')
      expect(badgeDe(suivant.container).firstChild.textContent).toBe(String(manques))
      expect(installationsApi.getChantiersMateriel).toHaveBeenCalledTimes(1)
    })

    it('Matériel : l’écran vient de lire la même clé, la coque ne la relit pas', () => {
      mockMatchMedia(false)
      const store = configureStore({ reducer: { auth: (s = { role: 'admin', permissions: [] }) => s } })
      const { container } = render(
        <Provider store={store}>
          <MemoryRouter initialEntries={['/chantiers/materiel']}>
            <CoqueChantiers config={config} badgeMateriel={3}><p>écran</p></CoqueChantiers>
          </MemoryRouter>
        </Provider>,
      )
      expect(badgeDe(container).firstChild.textContent).toBe('3')
      expect(installationsApi.getChantiersMateriel).not.toHaveBeenCalled()
    })

    it('clé non servie (réponse réduite) ou lecture refusée : aucun badge, jamais un chiffre inventé', async () => {
      mockMatchMedia(false)
      servirMateriel('exemple_technicien')
      const un = rendreCoque('/chantiers')
      await waitFor(() => expect(installationsApi.getChantiersMateriel).toHaveBeenCalledTimes(1))
      expect(badgeDe(un.container)).toBeNull()
      un.unmount()
      oublierBadgeMateriel()
      installationsApi.getChantiersMateriel.mockRejectedValue({ response: { status: 403 } })
      const deux = rendreCoque('/chantiers')
      await waitFor(() => expect(installationsApi.getChantiersMateriel).toHaveBeenCalledTimes(2))
      expect(badgeDe(deux.container)).toBeNull()
    })

    it('téléphone (rail masqué) : la clé n’est pas lue', () => {
      mockMatchMedia(true)
      rendreCoque('/chantiers')
      expect(installationsApi.getChantiersMateriel).not.toHaveBeenCalled()
      mockMatchMedia(false)
    })
  })
})

describe('CoqueChantiers — barre du bas au téléphone', () => {
  beforeEach(() => mockMatchMedia(true))
  afterEach(() => { cleanup(); mockMatchMedia(false) })
  const monter = (chemin, ecran = 'écran') => render(
    <Provider store={configureStore({ reducer: {
      auth: () => ({ role: 'normal', permissions: ['installation_voir'] }) } })}>
      <MemoryRouter initialEntries={[chemin]}><CoqueChantiers config={config}>{ecran}</CoqueChantiers></MemoryRouter>
    </Provider>)
  const barre = () => screen.queryByRole('navigation', { name: 'Navigation du téléphone' })

  it('T4-J8 — la place de la barre est tenue dès le premier rendu', () => {
    monter('/chantiers')
    expect(document.querySelector('body > .ch-barre-ecran .ch-barre')).not.toBeNull()
  })

  it('« Mes chantiers » : la barre, onglet allumé', async () => {
    monter('/chantiers')
    await waitFor(() => expect(barre()).toBeInTheDocument(), { timeout: 20000 })
    expect(screen.getByRole('link', { name: 'Mes chantiers' })).toHaveClass('is-actif')
  }, 30000)

  it('ACHT1950 — le geste rangé par l’écran est aussi dans « Plus » au téléphone', async () => {
    const agir = vi.fn()
    monter('/chantiers', <EcranAvecGeste agir={agir} />)
    await waitFor(() => expect(barre()).toBeInTheDocument())
    fireEvent.click(within(barre()).getByRole('button', { name: 'Plus' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tableau complet' }))
    expect(agir).toHaveBeenCalledTimes(1)
  })

  it('« Matériel » : la barre, « Plus » allumé', async () => {
    monter('/chantiers/materiel')
    await waitFor(() => expect(barre()).toBeInTheDocument())
    expect(within(barre()).getByRole('button', { name: 'Plus' })).toHaveClass('is-actif')
  })

  it('T5-J4 — chaque écran du module dans la coque la porte, « Plus » allumé hors de « Mes chantiers »', async () => {
    const chemins = config.routes.filter((r) => r.plein === 'bureau' && r.path !== '/ma-journee').map((r) => r.path)
    expect(chemins).toEqual(expect.arrayContaining(['/interventions', '/planification', '/parc']))
    for (const chemin of chemins) {
      monter(chemin)
      expect(document.querySelector('body > .ch-barre-ecran .ch-barre'), chemin).not.toBeNull()
      cleanup()
    }
  })

  it('« Ma journée » (elle porte la sienne) et le bureau : rien de plus', async () => {
    monter('/ma-journee')
    expect(barre()).not.toBeInTheDocument()
    cleanup()
    mockMatchMedia(false)
    monter('/chantiers')
    expect(barre()).not.toBeInTheDocument()
  })

  it('T6-J6 — le titre a la place : seuls le menu, l’emblème et le fil, offerts par la barre, se taisent', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/styles/chantiers/61-coque.css'), 'utf8')
    expect(css).toContain('body:has(> .ch-barre-ecran) :is(.header-menu-btn, .header-brand, .breadcrumbs) { display: none; }')
    expect(css).toMatch(/body:has\(> \.ch-barre-ecran\) \.header-title \{[^}]*line-clamp: 2; white-space: normal;/)
  })
})

// Tour 5 (C5-7) — dans le cadre du module, un nombre ne reste jamais seul.
describe('VueEtatChantiers · titre du Commercial', () => {
  it.each([[0, '0 chantier'], [1, '1 chantier'], [2, '2 chantiers']])('%i : « %s »', (n, texte) => {
    const items = Array.from({ length: n }, (_, i) => ({ id: i + 1, reference: `CH-${i}`, client_nom: 'X', statut_display: 'Signé' }))
    render(<ContexteCoque.Provider value={{ plein: true }}><VueEtatChantiers items={items} onOpen={vi.fn()} /></ContexteCoque.Provider>)
    expect(screen.getByText(texte)).not.toHaveClass('sr-only')
  })
})
