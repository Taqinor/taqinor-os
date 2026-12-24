/* P08-1 — UNE réponse à « la production affichée est-elle celle de CETTE pose ? », et la phrase dite quand elle ne l'est
   pas. Tous les écrans qui montrent le chiffre de la conception l'appellent. Aucun calcul de production ici. */

/** Écart toléré, en degrés, entre le plan de la conception et celui de la pose (arrondis de tracé). */
export const TOLERANCE_PLAN_DEG = 1

/** Pose par défaut d'une conception dont le plan n'est pas servi (C&I, plan par défaut) : 20° plein sud. Sources :
    `PVGIS_ANGLE_DEG` (`apps/parametres/pvgis_profils.py`), `AZIMUT_SUD_DEG` (`apps/calepinage/services/plan_par_defaut.py`). */
const PLAN_PAR_DEFAUT = { azimutDeg: 180, inclinaisonDeg: 20 }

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

/**
 * `null` quand le chiffre servi est celui de la pose (ou qu'il n'y a rien à montrer) ; sinon `{ pose, phrase,
 * phraseEconomie }`. `plans` : un `{ azimutDeg (boussole, 180 = sud), inclinaisonDeg, estOuest? }` par pan posé.
 * Plan de la conception : `chiffrage.plan_conception` ; non servi, seule la pose de `PLAN_PAR_DEFAUT` est la sienne.
 */
export function productionHorsPose({ chiffrage, plans }) {
  const prod = chiffrage?.production_annuelle_kwh
  if (prod?.etat !== 'servi' || !SOURCES_DE_CONCEPTION[prod.source]) return null
  const azimut = nombre(chiffrage.plan_conception?.azimut_deg) ?? PLAN_PAR_DEFAUT.azimutDeg
  const inclinaisonServie = nombre(chiffrage.plan_conception?.inclinaison_deg) // non servie : jamais dite dans la phrase
  const inclinaison = inclinaisonServie ?? PLAN_PAR_DEFAUT.inclinaisonDeg
  const autre = (plans ?? []).find((p) => ecartAzimut(p.azimutDeg, azimut) > TOLERANCE_PLAN_DEG
    || Math.abs(p.inclinaisonDeg - inclinaison) > TOLERANCE_PLAN_DEG)
  if (!autre) return null
  const pose = nomDeLaPose(autre)
  const hypothese = prod.source === 'plan_par_defaut' ? 'sur un toit supposé (plan par défaut)'
    : `pour une pose plein sud${inclinaisonServie === null ? '' : ` (inclinaison ${Math.round(inclinaisonServie)}°)`}`
  return {
    pose,
    phrase: `estimation ${hypothese} ; votre pose ${pose} n’est pas encore simulée, lancez la simulation (étape Résultats)`,
    phraseEconomie: `économie non calculée pour votre pose ${pose}`,
  }
}
