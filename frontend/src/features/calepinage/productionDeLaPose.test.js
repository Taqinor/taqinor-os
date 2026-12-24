import { describe, expect, it } from 'vitest'
import { plansDesPans, productionHorsPose } from './productionDeLaPose'

const chiffrage = (source = 'standard_ville', plan = { inclinaison_deg: 30, azimut_deg: 180 }) => ({
  production_annuelle_kwh: { valeur: 8919, unite: 'kWh/an', source, etat: 'servi' },
  plan_conception: plan,
})
const sud = (inclinaisonDeg) => ({ inclinaisonDeg, azimutDeg: 180 })

describe('P08-1 — la production affichée est-elle celle de cette pose ?', () => {
  it('oui : simulation, calepinage enregistré, ou conception à la même orientation et inclinaison', () => {
    const eo = [{ inclinaisonDeg: 10, azimutDeg: 90, estOuest: true }]
    expect(productionHorsPose({ chiffrage: chiffrage('simulation'), plans: eo })).toBeNull()
    expect(productionHorsPose({ chiffrage: chiffrage('calepinage_enregistre'), plans: eo })).toBeNull()
    expect(productionHorsPose({ chiffrage: chiffrage(), plans: [sud(30)] })).toBeNull()
    expect(productionHorsPose({ chiffrage: chiffrage(), plans: [sud(30.6)] })).toBeNull() // tolérance 1°
    expect(productionHorsPose({ chiffrage: chiffrage(), plans: [] })).toBeNull() // rien de posé
    expect(productionHorsPose({ chiffrage: { production_annuelle_kwh: { valeur: null, etat: 'indisponible' } }, plans: eo })).toBeNull()
  })

  it('non : inclinaison seule différente — la phrase dit les deux poses, sans kWh ni MAD', () => {
    const r = productionHorsPose({ chiffrage: chiffrage(), plans: [sud(10)] })
    expect(r.phrase).toBe('estimation pour une pose plein sud (inclinaison 30°) ; votre pose plein sud 10° n’est pas encore simulée, lancez la simulation (étape Résultats)')
    expect(r.phraseEconomie).toBe('économie non calculée pour votre pose plein sud 10°')
  })

  it('non : pan de toit orienté est, ou une zone Est-Ouest parmi des zones plein sud', () => {
    expect(productionHorsPose({ chiffrage: chiffrage(), plans: [{ inclinaisonDeg: 25, azimutDeg: 90 }] }).pose).toBe('orientée est 25°')
    const zones = [sud(30), { inclinaisonDeg: 10, azimutDeg: 90, estOuest: true }, { inclinaisonDeg: 10, azimutDeg: 270, estOuest: true }]
    expect(productionHorsPose({ chiffrage: chiffrage(), plans: zones }).pose).toBe('Est-Ouest 10°')
  })

  it('plan de la conception non servi : seule l’orientation (plein sud) est jugée', () => {
    expect(productionHorsPose({ chiffrage: chiffrage('standard_ville', null), plans: [sud(10)] })).toBeNull()
    expect(productionHorsPose({ chiffrage: chiffrage('plan_par_defaut', null), plans: [{ inclinaisonDeg: 25, azimutDeg: 90 }] }).phrase)
      .toBe('estimation sur un toit supposé (plan par défaut) ; votre pose orientée est 25° n’est pas encore simulée, lancez la simulation (étape Résultats)')
  })

  it('lit les pans servis par le résultat', () => {
    expect(plansDesPans([{ azimut_deg: 90, inclinaison_deg: 15 }, { azimut_deg: null, inclinaison_deg: 15 }]))
      .toEqual([{ azimutDeg: 90, inclinaisonDeg: 15 }])
    expect(plansDesPans(undefined)).toEqual([])
  })
})
