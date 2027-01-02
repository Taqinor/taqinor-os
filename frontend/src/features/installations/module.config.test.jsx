import { describe, it, expect } from 'vitest'

/* ODY18 — Passe Chantiers/Installations + Interventions (Groupe ODY,
   checklist commune : « module.config COMPLET — zéro route orpheline vs
   router/index.jsx »). `router/index.jsx` n'a PLUS aucune route chantiers/
   interventions/production en dur (migrées ARC54) : la vérification porte
   donc sur la parité route ↔ nav DE CE FICHIER, comme
   `crm/module.config.test.jsx`/`reporting/module.config.test.jsx` le font
   pour leur propre module. */
describe('installations — module.config (ODY18)', () => {
  it('déclare des métadonnées d\'app (icône/description) miroir du manifest backend', async () => {
    const { default: config } = await import('./module.config.jsx')
    expect(config.key).toBe('installations')
    expect(config.icon).toBeTruthy()
    // Miroir exact de apps/installations/apps.py::module_manifest.description.
    expect(config.description).toBe('Installations et interventions terrain.')
  })

  it('zéro route orpheline : chaque route est en nav OU couverte par MonitoringNav (WR6)', async () => {
    const { default: config } = await import('./module.config.jsx')
    // WR6 (pages/monitoring/MonitoringNav.jsx) : la Sidebar ne porte QU'UNE
    // entrée « Production » (`/production`) ; les 8 écrans de la suite O&M
    // (parc/analytique/garanties/CO₂/nettoyages/rapports/portail-client, plus
    // Abonnements qui a EN PLUS sa propre entrée de nav) restent atteignables
    // via le bandeau de navigation EN PAGE de `/production` — délibéré,
    // « Additif : aucune entrée de Sidebar n'est modifiée » (commentaire WR6
    // d'origine). Ce ne sont donc PAS des orphelines au sens de la Sidebar
    // globale, seulement d'un second niveau de nav propre à l'app (≤ 2
    // niveaux : Sidebar → bandeau `/production`).
    const COUVERTES_PAR_MONITORING_NAV = new Set([
      '/production/parc',
      '/production/analytique',
      '/production/garanties',
      '/production/co2',
      '/production/nettoyages',
      '/production/rapports',
      '/production/portail-client',
      // ACHT1350 — écran de détail ouvert par le bouton « Continuer le chantier »
      // de /ma-journee (paramètre :id) : jamais une entrée de menu.
      '/ma-journee/sur-le-toit/:id',
      // fix-tel S2 — « Fin de journée » plein écran, ouverte depuis /ma-journee.
      '/ma-journee/fin-de-journee/:id',
    ])
    const navPaths = new Set(config.nav.items.map((i) => i.to))
    const orphelines = config.routes
      .map((r) => r.path)
      .filter((p) => !navPaths.has(p) && !COUVERTES_PAR_MONITORING_NAV.has(p))
    expect(orphelines).toEqual([])
  })

  it('l’outillage ouvert par son adresse suit la même lecture que son entrée de menu', async () => {
    const { default: config } = await import('./module.config.jsx')
    const entree = config.nav.items.find((i) => i.to === '/outillage')
    const { roles, perm, permRepliPalier } = config.routes.find((r) => r.path === '/outillage')
    expect({ roles, perm, permRepliPalier })
      .toEqual({ roles: entree.roles, perm: entree.perm, permRepliPalier: entree.permRepliPalier })
    expect(perm).toBe('installation_voir')
  })

  it('ACHT1311 — « Aujourd\'hui » : route /chantiers/aujourdhui ET son entrée de nav', async () => {
    const { default: config } = await import('./module.config.jsx')
    const route = config.routes.find((r) => r.path === '/chantiers/aujourdhui')
    const entree = config.nav.items.find((i) => i.to === '/chantiers/aujourdhui')
    expect(route?.component).toBeTruthy()
    expect(entree?.label).toBe("Aujourd'hui")
    expect(entree.perm).toBe(route.perm)
  })

  it('Matériel : route et entrée ont la même garde ; technicien et commercial y entrent, pas un profil sans vente ni chantier', async () => {
    const { default: config } = await import('./module.config.jsx')
    const { estAutoriseEntree } = await import('../../router/moduleGating')
    const route = config.routes.find((r) => r.path === '/chantiers/materiel')
    const entree = config.nav.items.find((i) => i.to === '/chantiers/materiel')
    for (const cle of ['roles', 'perm', 'permRepliPalier']) {
      expect(entree[cle]).toEqual(route[cle])
    }
    expect(estAutoriseEntree(route, 'technicien', ['installation_voir', 'intervention_gerer'])).toBe(true)
    expect(estAutoriseEntree(route, 'normal', ['crm_voir', 'ventes_voir'])).toBe(true)
    expect(estAutoriseEntree(route, 'normal', ['crm_voir'])).toBe(false)
    // L'approvisionnement (prix, commandes) reste aux responsables.
    const appro = config.routes.find((r) => r.path === '/chantiers/approvisionnement')
    expect(estAutoriseEntree(appro, 'technicien', ['installation_voir'])).toBe(false)
  })

  it('nav ≤ 2 niveaux : les items sont une liste plate (aucun sous-menu imbriqué)', async () => {
    const { default: config } = await import('./module.config.jsx')
    for (const item of config.nav.items) {
      expect(item.items).toBeUndefined()
      expect(item.children).toBeUndefined()
    }
  })
})
