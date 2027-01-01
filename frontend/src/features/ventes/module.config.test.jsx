import { Suspense } from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

/* ODY16 — parité route↔nav de `ventes` et sous-groupe `navGroup: 'facturation'`
   (préparé pour ODX18). Ventes L5 (D-VENTES-2) — l'ordre du menu et « Plus ».

   Trois routes restent volontairement sans entrée de nav : `/ventes/devis/nouveau`
   (bouton « Nouveau devis ») et les deux anciennes adresses qui mènent à « À faire ». */
describe('ventes — module.config (menu L5 + parité route↔nav)', () => {
  it('« À faire » ouvre l’app, puis les écrans de tous les jours, puis « Plus »', async () => {
    const { default: config } = await import('./module.config.jsx')
    expect(config.key).toBe('ventes')
    const menu = (plus) => config.nav.items.filter((i) => !!i.plus === plus).map((i) => [i.label, i.to])
    expect(menu(false)).toEqual([
      ['À faire', '/ventes/a-faire'],
      ['Devis', '/ventes/devis'],
      ['Factures', '/ventes/factures'],
      ['Encaissements', '/ventes/paiements'],
      ['Relances et impayés', '/ventes/relances'],
      ['Conception 3D', '/ventes/conception-3d'],
    ])
    expect(menu(true)).toEqual([
      ['Bons de commande', '/ventes/bons-commande'],
      ['Avoirs', '/ventes/avoirs'],
      ['Import relevé bancaire', '/ventes/paiements/import-releve'],
      ['Listes de prix', '/ventes/listes-prix'],
      ['Dossiers réglementaires', '/ventes/dossiers-reglementaires'],
      ["Remises d'encaissement", '/ventes/remises-encaissement'],
    ])
    expect(config.nav.items[0].to).toBe('/ventes/a-faire')
    expect(config.titles.find(([path]) => path === '/ventes/a-faire')?.[1]).toBe('À faire')
  })

  it.each(['/ventes/cockpit', '/ventes/devis/action-requise'])('%s mène à « À faire »', async (ancienne) => {
    const { default: config } = await import('./module.config.jsx')
    const Ancien = config.routes.find((r) => r.path === ancienne).component
    render(
      <MemoryRouter initialEntries={[ancienne]}>
        <Routes>
          <Route path={ancienne} element={<Suspense fallback={null}><Ancien /></Suspense>} />
          <Route path="/ventes/a-faire" element={<p>page à faire</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('page à faire')).toBeInTheDocument()
  })

  it('ODY16 — Factures/Avoirs/Encaissements/Relances portent `navGroup: \'facturation\'` (préparation ODX18)', async () => {
    const { default: config } = await import('./module.config.jsx')
    const FACTURATION_TARGETS = [
      '/ventes/factures', '/ventes/avoirs', '/ventes/paiements', '/ventes/relances',
    ]
    for (const to of FACTURATION_TARGETS) {
      const item = config.nav.items.find((i) => i.to === to)
      expect(item, `item ${to} introuvable`).toBeTruthy()
      expect(item.navGroup).toBe('facturation')
    }
    // Bons de commande n'est PAS de la facturation (chaîne devis→BC, pas
    // devis→facture) : aucun navGroup posé dessus.
    const bc = config.nav.items.find((i) => i.to === '/ventes/bons-commande')
    expect(bc.navGroup).toBeUndefined()
  })

  it('zéro route orpheline hors de l’exception documentée (générateur, atteint depuis un bouton)', async () => {
    const { default: config } = await import('./module.config.jsx')
    const staticRoutes = config.routes.map((r) => r.path)
    const navTargets = config.nav.items.map((i) => i.to)
    const ACTION_EXCEPTIONS = ['/ventes/devis/nouveau', '/ventes/cockpit', '/ventes/devis/action-requise']

    const orphans = staticRoutes.filter(
      (p) => !navTargets.includes(p) && !ACTION_EXCEPTIONS.includes(p),
    )
    expect(orphans).toEqual([])

    // Chaque item de nav DOIT porter `roles` (BottomTabBar/Sidebar font
    // `it.roles.includes(role)` sans garde — un item sans `roles` crashe).
    for (const item of config.nav.items) {
      expect(Array.isArray(item.roles)).toBe(true)
      expect(item.roles.length).toBeGreaterThan(0)
    }
  })
})

// VNT94 — les deux anciennes portes de facturation du devis n'ont plus aucun
// appelant écran (VNT45 / VNT75 / VNT79 : « Facturer la vente ») : le client
// API ne les expose plus (les URLs serveur restent, enveloppes VNT65).
describe('ventes — client API sans fonction de facturation morte (VNT94)', () => {
  it('ventesApi n’expose ni genererFacture ni facturerComplet ; facturerVente reste', async () => {
    const { default: ventesApi } = await import('../../api/ventesApi')
    expect(ventesApi.genererFacture).toBeUndefined()
    expect(ventesApi.facturerComplet).toBeUndefined()
    expect(typeof ventesApi.facturerVente).toBe('function')
    expect(typeof ventesApi.apercuFacturerVente).toBe('function')
  })
})

// T4-X8-014 — un rôle FIN sans aucun droit devis (le Technicien) n'ouvre plus le
// générateur ni les écrans Ventes : ni au menu, ni par l'adresse (la garde de
// route renvoie vers « Accès refusé »). Même règle que le serveur
// (`LectureDuModule`) : un compte légacy garde son palier.
describe('ventes — droits des écrans (T4-X8-014)', () => {
  const TECHNICIEN = ['installation_voir', 'sav_voir', 'stock_voir', 'calepinage_voir', 'visites_voir']
  const FERMES = ['/ventes/a-faire', '/ventes/cockpit', '/ventes/devis/action-requise', '/ventes/devis', '/ventes/devis/nouveau', '/ventes/factures', '/ventes/listes-prix']
  const OUVERTS = ['/ventes/dossiers-reglementaires', '/ventes/remises-encaissement']

  it('le Technicien : routes et menu fermés, sauf dossiers réglementaires et remises', async () => {
    const { default: config } = await import('./module.config.jsx')
    const { estAutoriseEntree } = await import('../../router/moduleGating')
    const route = (p) => config.routes.find((r) => r.path === p)
    for (const p of FERMES) {
      expect(route(p).roles, p).toBeTruthy() // garde de route : roleLoader → /403
      expect(estAutoriseEntree(route(p), 'normal', TECHNICIEN), p).toBe(false)
    }
    for (const p of OUVERTS) expect(estAutoriseEntree({ roles: ['normal'], ...route(p) }, 'normal', TECHNICIEN), p).toBe(true)
    const visibles = config.nav.items.filter((i) => estAutoriseEntree(i, 'normal', TECHNICIEN)).map((i) => i.to)
    expect(visibles).toEqual(OUVERTS)
  })

  it('lecteur des devis sans création : la liste oui, le générateur non ; un légacy garde son palier', async () => {
    const { default: config } = await import('./module.config.jsx')
    const { estAutoriseEntree } = await import('../../router/moduleGating')
    const route = (p) => config.routes.find((r) => r.path === p)
    expect(estAutoriseEntree(route('/ventes/devis'), 'normal', ['ventes_voir'])).toBe(true)
    expect(estAutoriseEntree(route('/ventes/devis/nouveau'), 'normal', ['ventes_voir'])).toBe(false)
    expect(estAutoriseEntree(route('/ventes/devis/nouveau'), 'normal', ['ventes_voir', 'ventes_creer'])).toBe(true)
    for (const p of FERMES) expect(estAutoriseEntree(route(p), 'normal', []), p).toBe(true)
  })
})
