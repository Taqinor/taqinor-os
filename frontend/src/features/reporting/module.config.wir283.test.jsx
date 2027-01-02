import { describe, it, expect } from 'vitest'
import config from './module.config.jsx'

/* WIR283, puis D11 (fondateur, 01/01/2027) — l'écran de configuration des
   tableaux de bord n'a d'effet sur aucun chiffre : il sort du menu. Sa route
   reste ouverte aux mêmes rôles (un signet ne tombe pas sur une erreur). */
describe('reporting — configuration des tableaux de bord hors du menu', () => {
  it('garde la route et ses rôles, sans entrée de menu', () => {
    const route = config.routes.find((r) => r.path === '/reporting/dashboards')
    expect(route?.roles).toEqual(['responsable', 'admin'])
    expect(config.nav.items.some((i) => i.to === '/reporting/dashboards')).toBe(false)
  })

  it('laisse « Dashboards TV » et le partage dans le menu', () => {
    const menu = config.nav.items.map((i) => i.to)
    expect(menu).toContain('/dashboards-tv')
    expect(menu).toContain('/reporting/dashboards/partage')
  })
})
