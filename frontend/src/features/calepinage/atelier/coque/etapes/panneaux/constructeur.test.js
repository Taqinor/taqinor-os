/* ACAL2051 — la lecture de l'avis d'ombrage du constructeur : la perte DU RETRAIT, sa saison et son heure sont publiées par le
   script (`data-ombre-retrait`, `-saison`, `-heure`), lues telles quelles ; absentes, aucune clé (l'alerte garde son texte actuel). */
import { describe, it, expect, afterEach } from 'vitest'
import { lireConstructeur } from './constructeur'

function poserAvis({ bouton = true, data = {} } = {}) {
  document.body.innerHTML = `<div id="rp9-solar-access">${bouton ? 'Proposition : retirer les 2 modules sous le seuil de votre société <button id="rp9-solar-access-apply">Retirer</button>' : ''}</div>`
  Object.assign(document.getElementById('rp9-solar-access').dataset, data)
}

describe('ACAL2051 — lireConstructeur().ombre : la perte du retrait publiée', () => {
  afterEach(() => { document.body.innerHTML = '' })

  it('retrait, saison et heure publiés : lus, nombres entiers', () => {
    poserAvis({ data: { ombreRetrait: '12', ombreSaison: 'hiver', ombreHeure: '9' } })
    const { ombre } = lireConstructeur()
    expect(ombre).toMatchObject({ n: 2, origine: 'societe', perteRetrait: 12, saison: 'hiver', heure: 9 })
  })

  it('heure 0 publiée : lue (jamais prise pour une absence)', () => {
    poserAvis({ data: { ombreRetrait: '3', ombreSaison: 'été', ombreHeure: '0' } })
    expect(lireConstructeur().ombre.heure).toBe(0)
  })

  it('rien de publié : aucune clé de perte, le texte actuel reste', () => {
    poserAvis()
    const { ombre } = lireConstructeur()
    expect(ombre.n).toBe(2)
    expect(ombre).not.toHaveProperty('perteRetrait')
    expect(ombre).not.toHaveProperty('saison')
    expect(ombre).not.toHaveProperty('heure')
  })

  it('perte publiée sans saison : la perte seule, sans saison ni heure inventées', () => {
    poserAvis({ data: { ombreRetrait: '8', ombreHeure: '9' } })
    const { ombre } = lireConstructeur()
    expect(ombre.perteRetrait).toBe(8)
    expect(ombre).not.toHaveProperty('saison')
    expect(ombre).not.toHaveProperty('heure')
  })

  it('rejeu 18 — seuil publié (95, 92.5) : lu tel quel ; absent ou hors 0–100 : aucune clé', () => {
    poserAvis({ data: { ombreSeuil: '95' } })
    expect(lireConstructeur().ombre.seuil).toBe(95)
    poserAvis({ data: { ombreSeuil: '92.5' } })
    expect(lireConstructeur().ombre.seuil).toBe(92.5)
    poserAvis({ data: { ombreSeuil: '150' } })
    expect(lireConstructeur().ombre).not.toHaveProperty('seuil')
    poserAvis()
    expect(lireConstructeur().ombre).not.toHaveProperty('seuil')
  })

  it('sans proposition de retrait (sans seuil) : la perte annuelle d’ACAL1532 reste, sans clé du retrait', () => {
    poserAvis({ bouton: false, data: { ombrePerte: '7', ombreRetrait: '12' } })
    const { ombre } = lireConstructeur()
    expect(ombre).toEqual({ n: 0, origine: null, de: null, perte: 7 })
  })
})
