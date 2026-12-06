import { formatNumber, formatPercent } from '../../../lib/format'

/* ACAL443 — formats « non calculée » / « non publié » partagés (jamais 0). */

/** Une grandeur absente du serveur s'écrit « non calculée », jamais « — » nu ni 0. */
export function nonCalculee(valeur, rendu) {
  return valeur === null || valeur === undefined ? 'non calculée' : rendu(valeur)
}

/** ACAL52 — grandeur d'un résultat INCOMPLET : « — non publié », motif en infobulle. */
export function nonPublie(motif) {
  return <span title={motif || undefined} data-testid="acal52-non-publie">— non publié</span>
}

const QUANTILES = [['p75_kwh', 'P75'], ['p90_kwh', 'P90'], ['p95_kwh', 'P95']]

/** R58 obs. 6 — les quantiles ABSENTS d'un total, groupés par motif servi
 *  (`<cle>_motif`) : `[{ noms: ['P75', 'P90'], motif }]`. Rien sans motif servi. */
export function motifsDesQuantilesAbsents(total) {
  const groupes = new Map()
  for (const [cle, nom] of QUANTILES) {
    const motif = total?.[`${cle}_motif`]
    if ((total?.[cle] === null || total?.[cle] === undefined) && motif) {
      groupes.set(motif, [...(groupes.get(motif) || []), nom])
    }
  }
  return [...groupes].map(([motif, noms]) => ({ noms, motif }))
}

export const kwh = (v) => nonCalculee(v, (x) => `${formatNumber(x, { decimals: 0 })} kWh`)
export const pourcentagePerf = (v) => nonCalculee(v, (x) => formatPercent(x * 100, { decimals: 1 }))
export const kwhParKwc = (v) => nonCalculee(v, (x) => `${formatNumber(x, { decimals: 1 })} kWh/kWc`)
