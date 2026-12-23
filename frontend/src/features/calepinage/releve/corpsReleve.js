/* ============================================================================
   LE CORPS DU RELEVÉ TERRAIN — partagé par le panneau de l'atelier
   (`atelier/PanneauReleve.jsx`, CALX25) et l'écran téléphone « Relevé de visite »
   (`releve/ReleveVisite.jsx`). Extrait de PanneauReleve SANS changement de
   comportement : les deux écrans envoient le MÊME document à la MÊME porte
   (`POST calepinages/<pk>/releve/`, `PATCH …/releve/<id>/`).
   ========================================================================== */

export const COTE_VIDE = () => ({ nom: '', valeur: '' })
export const CHAINE_VIDE = () => ({ nom: '', totalMesure: '', toleranceM: '', cotes: [COTE_VIDE(), COTE_VIDE()] })

/* Lot 69 — les obstacles du toit : la liste fermée du serveur (`services/releve_obstacles.py`) et ses bornes en mètres.
   À l'écran, les cotes sont le TEXTE tapé (virgule acceptée) ; elles ne deviennent des nombres qu'à l'envoi. */
export const TYPES_OBSTACLE = [['cheminee', 'Cheminée'], ['lanterneau', 'Lanterneau'], ['antenne', 'Antenne'],
  ['climatiseur', 'Climatiseur'], ['autre', 'Autre']]
export const OBSTACLES_MAX = 30
/** [champ, nom, obligatoire, strictement > 0, maximum]. */
const COTES_OBSTACLE = [
  ['largeur_m', 'largeur', true, true, 50], ['longueur_m', 'longueur', true, true, 50],
  ['hauteur_m', 'hauteur', false, true, 20],
  ['distance_gauche_m', 'distance au bord gauche', false, false, 200],
  ['distance_bas_m', 'distance au bord bas', false, false, 200],
]
export const OBSTACLE_VIDE = () => ({
  type: '', largeur_m: '', longueur_m: '', hauteur_m: '', distance_gauche_m: '', distance_bas_m: '', note: '',
})
const texteSaisi = (v) => String(v ?? '').trim().replace(',', '.')

function validerObstacles(obstacles, erreurs) {
  obstacles.forEach((obstacle, i) => {
    const nom = `Obstacle ${i + 1}`
    if (!obstacle.type) erreurs[`obstacles[${i}].type`] = `${nom} : choisissez le type.`
    COTES_OBSTACLE.forEach(([champ, libelle, obligatoire, strict, maxi]) => {
      const texte = texteSaisi(obstacle[champ])
      const v = Number(texte)
      let motif = null
      if (texte === '') motif = obligatoire ? 'à mesurer' : null
      else if (!Number.isFinite(v)) motif = 'tapez un nombre, par exemple 0,6'
      else if (strict ? v <= 0 : v < 0) motif = strict ? 'doit dépasser 0' : 'ne peut pas être négative'
      else if (v > maxi) motif = `${maxi} m au plus`
      if (motif) erreurs[`obstacles[${i}].${champ}`] = `${nom}, ${libelle} : ${motif}.`
    })
  })
}

const documentDesObstacles = (obstacles) => obstacles.map((o) => ({
  type: o.type,
  ...Object.fromEntries(COTES_OBSTACLE.map(([champ]) => [champ, nombreOuNull(texteSaisi(o[champ]))])),
  note: String(o.note ?? '').trim(),
}))

/** La liste servie → le texte des champs (virgule française) ; `undefined` sans obstacle servi. */
function obstaclesSaisissables(servis) {
  if (!Array.isArray(servis) || servis.length === 0) return undefined
  return servis.map((o) => ({
    type: o.type ?? '',
    ...Object.fromEntries(COTES_OBSTACLE.map(([champ]) => [champ, String(o[champ] ?? '').replace('.', ',')])),
    note: o.note ?? '',
  }))
}

export function nombreOuNull(brut) {
  if (brut === '' || brut === null || brut === undefined) return null
  const v = Number(brut)
  return Number.isFinite(v) ? v : null
}

/** Les postes du document envoyé au serveur — `null` = cote MANQUANTE. */
export function documentDesChaines(chaines) {
  return chaines.map((chaine) => ({
    nom: chaine.nom || undefined,
    total_mesure: nombreOuNull(chaine.totalMesure),
    tolerance_m: nombreOuNull(chaine.toleranceM),
    cotes: chaine.cotes.map((c) => ({ nom: c.nom, valeur: nombreOuNull(c.valeur) })),
  }))
}

/**
 * Le refus AVANT tout envoi : plus d'une cote manquante par chaîne (le noyau
 * ne peut en déduire qu'une), ou un azimut sans sa précision déclarée. Un
 * poste vide et non problématique n'est JAMAIS refusé — seule une chaîne
 * réellement inconsistante l'est, et l'erreur nomme les cotes manquantes.
 */
export function validerAvantEnvoi(chaines, azimutDeg, precisionDeg, obstacles = []) {
  const erreurs = {}
  chaines.forEach((chaine, i) => {
    const manquantes = chaine.cotes.filter((c) => c.valeur === '' || c.valeur === null)
    if (manquantes.length > 1) {
      const noms = manquantes.map((c, rang) => c.nom || `cote ${rang + 1}`).join(', ')
      erreurs[`chaines[${i}]`] = `Chaîne « ${chaine.nom || `chaîne ${i + 1}`} » : `
        + `${manquantes.length} cotes sont manquantes (${noms}) — le solveur ne `
        + 'peut en déduire qu’une seule par fermeture. Mesurez-en au moins une, '
        + 'ou saisissez le total mesuré pour n’en laisser qu’une manquante.'
    }
  })
  if (azimutDeg !== '' && azimutDeg !== null && (precisionDeg === '' || precisionDeg === null)) {
    erreurs.precision_azimut_deg = 'Un azimut relevé à la boussole doit '
      + 'porter sa précision déclarée (± degrés) : sans elle, il se lirait '
      + 'comme une mesure exacte.'
  }
  validerObstacles(obstacles, erreurs)
  return erreurs
}

/** Le relevé servi → l'état des champs du formulaire (aller-retour). */
export function champsDuReleve(releve) {
  const chaines = Array.isArray(releve?.chaines) && releve.chaines.length > 0
    ? releve.chaines.map((c) => ({
      nom: c.nom ?? '',
      totalMesure: c.total_mesure ?? '',
      toleranceM: c.tolerance_m ?? '',
      cotes: (c.cotes || []).map((k) => ({ nom: k.nom ?? '', valeur: k.valeur ?? '' })),
    }))
    : [CHAINE_VIDE()]
  return {
    releveLe: releve?.releve_le ?? '',
    notes: releve?.notes ?? '',
    azimutDeg: releve?.azimut ? String(releve.azimut.deg) : '',
    precisionDeg: releve?.azimut && releve.azimut.precision_deg != null
      ? String(releve.azimut.precision_deg) : '',
    chaines,
    photoIds: (releve?.photos || []).map((p) => p.id),
    obstacles: obstaclesSaisissables(releve?.obstacles),
  }
}

/** LE corps envoyé par les deux écrans (création comme correction). Sans `obstacles`, la clé est ABSENTE : une
 * correction laisse alors la liste du serveur telle quelle ; `[]` la vide. */
export function corpsDuReleve({ releveLe, chaines, azimutDeg, precisionDeg, notes, photoIds, obstacles }) {
  return {
    releve_le: releveLe || null,
    chaines: documentDesChaines(chaines),
    azimut_boussole_deg: nombreOuNull(azimutDeg),
    precision_azimut_deg: nombreOuNull(precisionDeg),
    notes,
    photo_ids: photoIds,
    ...(obstacles ? { obstacles: documentDesObstacles(obstacles) } : {}),
  }
}
