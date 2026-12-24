import { describe, expect, it } from 'vitest'
import { separerRaison } from './raisonValeur'

describe('T109-1 — la case garde le mot court, la raison entière se lit à part', () => {
  const motif = 'Données insuffisantes pour dimensionner le devis : renseignez la facture du lead.'
  it('sépare « non calculée : motif » et « refusée — motif »', () => {
    expect(separerRaison('Production · hors ombres proches', `non calculée : ${motif}`))
      .toEqual({ court: 'non calculée', raison: `Production non calculée : ${motif}` })
    expect(separerRaison('Surface du toit', 'refusée — le tracé dépasse 10 hectares'))
      .toEqual({ court: 'refusée', raison: 'Surface du toit refusée — le tracé dépasse 10 hectares' })
  })
  it('laisse une valeur chiffrée, ou sans motif, telle quelle', () => {
    for (const valeur of ['17,16 kWc', 'non calculée', null, undefined, 24]) expect(separerRaison('Production', valeur)).toBeNull()
  })
})
