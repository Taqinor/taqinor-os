// Nouveau fichier car : composant neuf
import { describe, it, expect } from 'vitest'
import { render, screen, within, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import { MemoryRouter } from 'react-router-dom'
import config from '../module.config.jsx'
import { estAutoriseEntree } from '../../../router/moduleGating'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import RailChantiers from './RailChantiers'
import CoqueChantiers from './CoqueChantiers'
import { DansEnteteModule, ChampRechercheModule } from './EnteteModule'
import { mockMatchMedia } from '../../../test/matchMedia'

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
   fenêtre : en-tête du module, sortie vers les applications à un geste. Ailleurs
   (entrée de « Plus ») et sur téléphone : aucun en-tête, le cadre de l'ERP reste. */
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

  it('les cinq vues du rail et Demandes d’achat sont déclarées plein cadre, et elles seules', () => {
    expect(vuesPleines.sort()).toEqual(['/chantiers', '/chantiers/aujourdhui', '/chantiers/demandes-achat', '/chantiers/materiel', '/parc', '/planification'])
  })

  it('rejeu 3 NEUF-3 · Demandes d’achat sur bureau : une seule navigation (rail), en-tête du module titré', () => {
    mockMatchMedia(false)
    const { container } = rendreCoque('/chantiers/demandes-achat')
    expect(container.querySelector('.ch-coque')).toHaveAttribute('data-cadre', 'plein')
    expect(container.querySelector('.ch-entete__titre')).toHaveTextContent("Demandes d'achat")
    expect(screen.getAllByRole('main')).toHaveLength(1)
  })

  it('vue du rail sur bureau : en-tête du module, date en toutes lettres, lien vers les applications', () => {
    mockMatchMedia(false)
    const { container } = rendreCoque('/planification')
    expect(container.querySelector('.ch-coque')).toHaveAttribute('data-cadre', 'plein')
    const entete = container.querySelector('.ch-entete')
    expect(entete).toHaveTextContent('Planning')
    expect(entete.querySelector('.ch-entete__date').textContent).toMatch(/^[A-Z][a-z]+ (1er|\d{1,2}) [a-zéû]+$/)
    expect(within(entete).getByRole('link', { name: 'Toutes les applications' })).toHaveAttribute('href', '/apps')
  })

  it('plein cadre : l’écran porte le repère main (sans <main> de l’ERP) ; ailleurs aucun main en plus', () => {
    mockMatchMedia(false)
    const { unmount } = rendreCoque('/chantiers')
    expect(screen.getAllByRole('main')).toHaveLength(1)
    unmount()
    rendreCoque('/chantiers/approvisionnement')
    expect(screen.queryByRole('main')).toBeNull()
  })

  it('entrée de Plus ou téléphone : pas d’en-tête de module', () => {
    mockMatchMedia(false)
    const { container, unmount } = rendreCoque('/chantiers/approvisionnement')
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
    rendreCoque('/chantiers/approvisionnement', ecran)
    expect(screen.queryByRole('searchbox', { name: 'Rechercher un chantier' })).toBeNull()
  })
})
