import { describe, it, expect } from 'vitest'
import config from './module.config.jsx'
import { PAGE_TITLES, titleFor } from '../../components/layout/routes.meta'

/* S7 — chaque entrée de menu a son dessin et chaque écran son titre. */
const nomIcone = (n) => n?.type?.displayName || n?.type?.name || String(n?.type)
const titres = new Set(PAGE_TITLES.map((t) => t[0]))

describe('reporting — menu et titres', () => {
  it('aucune icône partagée entre deux entrées de menu', () => {
    const noms = config.nav.items.map((i) => nomIcone(i.icon))
    const doublons = noms.filter((n, i) => noms.indexOf(n) !== i)
    expect(doublons).toEqual([])
  })

  it('aucune route de menu ni de module sans titre propre', () => {
    const chemins = new Set([
      ...config.nav.items.map((i) => i.to),
      ...config.routes.map((r) => r.path.replace(/\/:.*$/, '')),
    ])
    expect([...chemins].filter((c) => !titres.has(c))).toEqual([])
  })

  it('le partage garde son titre, plus précis que celui des tableaux de bord', () => {
    expect(titleFor('/reporting/dashboards')).toBe('Tableaux de bord')
    expect(titleFor('/reporting/dashboards/partage')).toBe('Partage de dashboards')
  })
})
