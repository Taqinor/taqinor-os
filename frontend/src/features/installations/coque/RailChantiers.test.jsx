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

  it('le technicien ne voit ni Matériel ni Approvisionnement ; ses entrées suivent la garde du menu', () => {
    rendre({ role: 'normal', permissions: ['installation_voir'] })
    expect(within(rail()).queryByRole('link', { name: /Matériel/ })).toBeNull()
    ouvrirPlus()
    expect(liensPlus()).not.toContain('/chantiers/approvisionnement')
    expect(liensPlus()).not.toContain('/chantiers/import')
    const vues = vuesRail().filter((h) => !liensPlus().includes(h))
    expect([...vues, ...liensPlus()].sort()).toEqual(autorises(config, 'normal', ['installation_voir']).sort())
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
