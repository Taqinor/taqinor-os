import { describe, it, expect } from 'vitest'
import { libelleTotal } from './libelleTotal'
import { cleBrouillon } from './cleBrouillon'

describe('V-E-11 — libellé du total', () => {
  const l = (quantite, typeLigne) => ({ quantite, typeLigne })
  it('compte les lignes qui entrent dans le total : ni section, ni note, ni quantité 0', () => {
    expect(libelleTotal([l('2', 'produit'), l('1'), l('0'), l('', 'produit'), l('1', 'section'), l('1', 'note')], false, 'sans'))
      .toBe('Total TTC, 2 lignes')
    expect(libelleTotal([l(1)], false, 'sans')).toBe('Total TTC, 1 ligne')
  })
  it('deux options : nomme celle du total, sans compter des lignes qu’elle ne prend pas toutes', () => {
    expect(libelleTotal([l(1)], true, 'avec')).toBe('Total TTC avec batterie')
    expect(libelleTotal([l(1)], true, 'sans')).toBe('Total TTC sans batterie')
  })
})

describe('V-E-12 — clé du brouillon', () => {
  const magasin = (contenu) => ({ getItem: (c) => (contenu[c] ? JSON.stringify(contenu[c]) : null) })
  it('suit la porte d’entrée', () => {
    const vide = magasin({})
    expect(cleBrouillon({ edit: 4, lead: 7 }, 1, vide)).toBe('devis:edit:4')
    expect(cleBrouillon({ lead: 7, client: 2 }, 1, vide)).toBe('devis:lead:7')
    expect(cleBrouillon({ client: 2 }, 1, vide)).toBe('devis:client:2')
    expect(cleBrouillon({}, 1, vide)).toBe('devis:new')
  })
  it('poste partagé : à côté de la saisie d’un autre compte, sur la sienne sinon', () => {
    const autre = magasin({ 'taqinor:draft:devis:new': { auteur: 2 } })
    expect(cleBrouillon({}, 1, autre)).toBe('devis:new:u1')
    expect(cleBrouillon({}, 2, autre)).toBe('devis:new')
    expect(cleBrouillon({}, 1, magasin({ 'taqinor:draft:devis:new:u1': { auteur: 1 } }))).toBe('devis:new:u1')
  })
})
