import { formatNumber } from '../../../lib/format'
import { estIncomplet } from './BandeauProvenanceProduction.helpers'
import { libelleAnneeBasse } from './LigneSurLaDuree.helpers'

/* ACAL1302 — les deux lectures SERVIES sur la durée, pastilles de la tuile de tête (maquette v2, D-ACAL-233). */
const servi = (v) => typeof v === 'number' && Number.isFinite(v)
const enKwh = (v) => `${formatNumber(v, { decimals: 0 })} kWh`

/** Les deux lectures servies sur la durée : `{ basse: { libelle, kwh } | null, derniere: { annees, kwh } | null }`. */
export function lecturesSurLaDuree(production, incertitude = null) {
  const total = production?.total
  const basse = !estIncomplet(total) && servi(total?.p90_kwh)
    ? { libelle: libelleAnneeBasse(incertitude), kwh: enKwh(total.p90_kwh) } : null
  const projection = Array.isArray(production?.projection) ? production.projection : []
  const derniere = projection[projection.length - 1]
  const dernier = !production?.duree_de_vie?.motif_omission && projection.length >= 2 && servi(derniere?.p50_kwh)
    ? { annees: derniere.annee, kwh: enKwh(derniere.p50_kwh) } : null
  return { basse, derniere: dernier }
}

