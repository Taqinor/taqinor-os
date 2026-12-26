import { describe, expect, it } from 'vitest'
import config from './module.config.jsx'
import { GROUPES_PLUS, ONGLETS, PLUS, VUES, groupesOuverts, ongletCourant, titreDe, vueCourante, vuesOuvertes } from './vues'
import { estAutoriseEntree } from '../../router/moduleGating'

const pour = (role, permissions = []) => (e) => estAutoriseEntree(e, role, permissions)
const chemin = (to) => to.split('?')[0]

describe('Stock L5 — cinq vues et « Plus »', () => {
  it('nomme les cinq vues et les quatre onglets de la maquette', () => {
    expect([...VUES, PLUS].map((v) => v.libelle)).toEqual(["Aujourd'hui", 'Produits', 'Achats', 'Mouvements', 'Inventaire', 'Plus'])
    expect(ONGLETS.map((o) => o.libelle)).toEqual(['Accueil', 'Chercher', 'Chargements', 'Plus'])
  })

  it('rien de supprimé : chaque écran routé est une vue, un onglet, une ligne de « Plus » ou s’ouvre depuis Achats', () => {
    const ranges = new Set([
      ...[...VUES, ...ONGLETS].flatMap((v) => v.chemins),
      ...GROUPES_PLUS.flatMap((g) => g.lignes).filter((l) => l.to).map((l) => chemin(l.to)),
    ])
    // Ouverts depuis un écran, pas depuis le menu : la liste ne peut grandir qu'ici, à la main.
    const depuisUnEcran = new Set(['/stock/receptions-fournisseur', '/stock/recevoir', '/stock/rendre', '/stock/numero', '/stock/mouvements/detail'])
    const perdus = config.routes.map((r) => r.path)
      .filter((p) => !p.includes(':') && !ranges.has(p) && !depuisUnEcran.has(p))
    expect(perdus).toEqual([])
  })

  it('l’ancien menu garde toutes ses entrées, avec leurs rôles', () => {
    expect(config.nav.items.length).toBeGreaterThanOrEqual(27)
    expect(config.nav.items.every((i) => i.roles?.length > 0)).toBe(true)
  })

  it('n’affiche jamais une vue dont l’écran n’est pas routé', () => {
    const vues = vuesOuvertes([...VUES, PLUS], { routes: [{ path: '/stock' }], nav: { items: [] } }, pour('admin'))
    expect(vues.map((v) => v.cle)).toEqual(['produits'])
  })

  it('le compte normal ne voit ni les achats, ni les factures, ni la valeur du stock', () => {
    const vues = vuesOuvertes([...VUES, PLUS], config, pour('normal')).map((v) => v.cle)
    expect(vues).not.toContain('achats')
    const titres = groupesOuverts(config, pour('normal')).map((g) => g.titre)
    expect(titres).not.toContain('Fournisseurs et factures')
    expect(titres).not.toContain('Valeur du stock')
    expect(titres).not.toContain('Réglages')
  })

  it('l’administrateur a tous les groupes de la maquette', () => {
    expect(groupesOuverts(config, pour('admin', ['stock_export'])).map((g) => g.titre)).toEqual(GROUPES_PLUS.map((g) => g.titre))
  })

  it('allume la bonne vue et dit le nom simple de l’écran', () => {
    expect(vueCourante('/stock')).toBe('produits')
    expect(vueCourante('/stock/receptions-fournisseur')).toBe('achats')
    expect(vueCourante('/stock/entrepot/casiers')).toBe('plus')
    expect(ongletCourant('/stock/inventaire')).toBe('accueil')
    expect(ongletCourant('/stock/rendre')).toBe('chargements')
    expect(titreDe('/stock/lots-entrepot')).toBe('Lots et dates')
    expect(titreDe('/stock/fournisseurs/12/360')).toBe('Fournisseur')
  })

  it('aucun sigle dans « Plus »', () => {
    const mots = GROUPES_PLUS.flatMap((g) => [g.titre, ...g.lignes.flatMap((l) => [l.nom, l.mot])]).join(' ')
    expect(mots).not.toMatch(/\b(FEFO|ATP|RFA|3PL|ASN|BCF|OCR|SKU|DSU|ROP)\b/)
  })
})
