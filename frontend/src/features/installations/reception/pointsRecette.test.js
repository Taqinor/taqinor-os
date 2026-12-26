import { describe, it, expect } from 'vitest'
import { exempleContrat } from '../../../test/fixtures/contractSamples'
import { bilanConstats, constatNettoye, constatsClient } from './pointsRecette'

/* « Ce que nous avons vérifié ensemble » : les deux constats faits avec le client, lus du contrat de la fiche. */
describe('étanchéité et production visible par le client', () => {
  const { record } = exempleContrat('installations', 'recette_ci')
  const fiche = { ...record, visuel_structure_ok: true, continuite_terre_ok: true, performance_ok: true }
  const nettoye = constatNettoye({ chantier_nettoye: exempleContrat('installations', 'chantier_reception').chantier_nettoye })
  const constats = (plus) => [...constatsClient({ ...fiche, ...plus }), nettoye]
  const lire = (plus) => constats(plus).filter((p) => ['etancheite', 'production_client'].includes(p.cle)).map((p) => [p.etat, p.mot])

  it('chacun suit sa donnée : vérifié, refusé, ou à renseigner', () => {
    expect(lire({})).toEqual([['oui', 'Vue sous le toit, rien qui goutte'], ['oui', "Sur l'application de son téléphone"]])
    expect(bilanConstats(constats({}))).toMatchObject({ compte: '6 constats sur 6', complet: true })
    expect(lire({ etancheite_toit_ok: false, production_vue_client_ok: null })).toEqual([['non', 'Non conforme'], ['vide', 'À renseigner']])
  })

  it('non remplis : à renseigner avant la signature, jamais un manque sur une réception déjà signée', () => {
    const vides = { etancheite_toit_ok: null, production_vue_client_ok: null }
    expect(bilanConstats(constats(vides))).toMatchObject({ compte: '4 constats sur 6, 2 à renseigner', complet: false })
    expect(bilanConstats(constats(vides), true)).toMatchObject({ compte: '4 constats sur 4', aRenseigner: 0, complet: true })
    // Un refus, ou un autre constat vide, reste compté après la signature.
    expect(bilanConstats(constats({ ...vides, etancheite_toit_ok: false }), true).complet).toBe(false)
    expect(bilanConstats(constats({ ...vides, visuel_structure_ok: null }), true).aRenseigner).toBe(1)
  })
})
