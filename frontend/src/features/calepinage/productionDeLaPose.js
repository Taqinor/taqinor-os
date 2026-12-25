/* P08-1 — UNE réponse à « la production affichée est-elle celle de CETTE pose ? », et la phrase dite quand elle ne l'est
   pas. Tous les écrans qui montrent le chiffre de la conception l'appellent. Aucun calcul de production ici. */

/** Écart toléré, en degrés, entre le plan de la conception et celui de la pose (arrondis de tracé). */
export const TOLERANCE_PLAN_DEG = 1

/** Les sources servies qui ne lisent pas la pose dessinée ; « simulation » et « calepinage_enregistre » la lisent. */
const SOURCES_DE_CONCEPTION = { standard_ville: true, plan_par_defaut: true }
const ORIENTATIONS = ['nord', 'nord-est', 'est', 'sud-est', 'plein sud', 'sud-ouest', 'ouest', 'nord-ouest']

const nombre = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const ecartAzimut = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

/** Les plans des pans servis par `GET resultat/` (`pose.pans`). */
export const plansDesPans = (pans) => (Array.isArray(pans) ? pans : [])
  .map((p) => ({ azimutDeg: nombre(p?.azimut_deg), inclinaisonDeg: nombre(p?.inclinaison_deg) }))
  .filter((p) => p.azimutDeg !== null && p.inclinaisonDeg !== null)

function nomDeLaPose({ azimutDeg, inclinaisonDeg, estOuest }) {
  const degres = `${Math.round(inclinaisonDeg)}°`
  if (estOuest) return `Est-Ouest ${degres}`
  const i = Math.round((((azimutDeg % 360) + 360) % 360) / 45) % 8
  const mot = ecartAzimut(azimutDeg, 180) <= TOLERANCE_PLAN_DEG ? 'plein sud'
    : `orientée ${i === 4 ? `à ${Math.round(azimutDeg)}°` : ORIENTATIONS[i]}`
  return `${mot} ${degres}`
}

/** Les plans de `chiffrage.plan_conception` (un objet, ou la liste de plusieurs pans). */
const plansServis = (plan) => [].concat(plan ?? [])
  .map((p) => ({ azimutDeg: nombre(p?.azimut_deg), inclinaisonDeg: nombre(p?.inclinaison_deg) }))
  .filter((p) => p.azimutDeg !== null && p.inclinaisonDeg !== null)

const memePlan = (a, b) => ecartAzimut(a.azimutDeg, b.azimutDeg) <= TOLERANCE_PLAN_DEG
  && Math.abs(a.inclinaisonDeg - b.inclinaisonDeg) <= TOLERANCE_PLAN_DEG

/** Ce que la conception a calculé, dit ; sans plan servi, rien n'est supposé. */
function hypotheseDite(source, servis) {
  if (source === 'plan_par_defaut') return 'sur un toit supposé (plan par défaut)'
  if (!servis.length) return 'sans plan de pose connu'
  const [seul] = servis
  if (servis.length === 1 && ecartAzimut(seul.azimutDeg, 180) <= TOLERANCE_PLAN_DEG) {
    return `pour une pose plein sud (inclinaison ${Math.round(seul.inclinaisonDeg)}°)`
  }
  return `pour une pose ${servis.map(nomDeLaPose).join(' et ')}`
}

/**
 * `null` quand le chiffre servi est celui de la pose (ou qu'il n'y a rien à montrer) ; sinon `{ pose, phrase,
 * phraseEconomie }`. `plans` : un `{ azimutDeg (boussole, 180 = sud), inclinaisonDeg, estOuest? }` par pan posé.
 * Plan de la conception : `chiffrage.plan_conception`, celui que le calcul a lu ; non servi, aucune pose n'est la sienne.
 */
export function productionHorsPose({ chiffrage, plans }) {
  const prod = chiffrage?.production_annuelle_kwh
  if (prod?.etat !== 'servi' || !SOURCES_DE_CONCEPTION[prod.source]) return null
  const poses = plans ?? []
  if (!poses.length) return null
  const servis = plansServis(chiffrage.plan_conception)
  const autre = poses.find((p) => !servis.some((s) => memePlan(p, s)))
    ?? (servis.every((s) => poses.some((p) => memePlan(p, s))) ? null : poses[0])
  if (!autre) return null
  const pose = nomDeLaPose(autre)
  return {
    pose,
    phrase: `estimation ${hypotheseDite(prod.source, servis)} ; votre pose ${pose} n’est pas encore simulée, lancez la simulation (étape Résultats)`,
    phraseEconomie: `économie non calculée pour votre pose ${pose}`,
  }
}

/** Lot 69 (reprise) — le `chiffrage` servi par `design-context`, avec la pose pour laquelle il a été calculé
 *  (`poses_du_document` : une par pan posé du document ENREGISTRÉ servi au même moment). L'atelier compare ces poses à celles
 *  de l'écran : après un clic sur une autre ligne, le bloc repoussé n'est plus pris pour celui de la nouvelle pose. Sans
 *  pose lisible, le bloc part tel quel. */
export function chiffrageDuContexte(contexte) {
  const chiffrage = contexte?.chiffrage ?? null
  const poses = (contexte?.geometrie?.roof_layout?.zones ?? [])
    .filter((z) => z?.geometry?.count > 0 && !z.existant)
    .map(({ id, geometry: g }) => ({ id, family: g.family, tiltDeg: g.tiltDeg, azimuthDeg: g.azimuthDeg }))
    .filter((p) => p.family && nombre(p.tiltDeg) !== null && nombre(p.azimuthDeg) !== null)
  return chiffrage && poses.length ? { ...chiffrage, poses_du_document: poses } : chiffrage
}
