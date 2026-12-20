// ENF22 — helpers extraits de SaisiePente.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.

const DEG = 180 / Math.PI

/* Replay 18 — borne haute (EXCLUE) d'une pente de pan : celle de
   `core/calepinage/types.py::INCLINAISON_MAX_DEG` (le moteur) ; chaque côté l'éprouve :
   `test_acal_layout_section::test_borne_de_pente_90_exclu` et `SaisiePente.test.jsx`. */
export const PENTE_MAX_DEG = 90

function nombre(brut) {
  if (brut === null || brut === undefined || brut === '') return null
  const v = Number(brut)
  return Number.isFinite(v) ? v : null
}

/** CAL58 — pente en degrés, telle quelle (aucun arrondi, aucune borne). */
export function penteDepuisDegres(degres) {
  return nombre(degres)
}

/**
 * CAL58 — pente en degrés depuis un POURCENTAGE de pente (hauteur/portée).
 * 100 % = 45°, 57,735 % = 30°. Un pourcentage négatif est converti tel quel
 * (jamais rabattu) ; c'est l'ENREGISTREMENT qui le refuse en clair
 * (`refusPenteHorsBornes`, borne du moteur).
 */
export function penteDepuisPourcentage(pourcentage) {
  const p = nombre(pourcentage)
  if (p === null) return null
  return Math.atan(p / 100) * DEG
}

/**
 * CAL58 — pente en degrés depuis les COTES mesurées : portée (l'horizontale)
 * et hauteur de faîtage (la verticale). Portée nulle ou absente ⇒ `null` :
 * une division par zéro ne produit pas une pente, elle produit un mensonge.
 */
export function penteDepuisCotes(porteeM, hauteurFaitageM) {
  const portee = nombre(porteeM)
  const hauteur = nombre(hauteurFaitageM)
  if (portee === null || hauteur === null || portee === 0) return null
  return Math.atan(hauteur / portee) * DEG
}

const CHAMP_DE_LA_SOURCE = {
  degres: 'champ « Pente (°) »',
  pourcentage: 'champ « Pente (%) »',
  cotes: 'champs « Portée (m) » et « Hauteur de faîtage (m) »',
  telephone: 'mesure au téléphone',
}
const ecrit = (v) => String(Number.isInteger(v) ? v : Number(v.toPrecision(4))).replace('.', ',')

/**
 * Lot 50 (rejeu 18) — le refus EN CLAIR d'une pente hors des bornes du moteur
 * (0° inclus à `PENTE_MAX_DEG` exclu ; en pourcentage : jamais négatif), ou `null`.
 * Même phrase que le serveur (`services/bornes_saisie.py`), le champ en plus.
 * Jamais un rabattement : la saisie reste telle quelle, seul l'envoi est retenu.
 */
export function refusPenteHorsBornes(retenue, saisie, pan) {
  if (!retenue || !Number.isFinite(retenue.degres)) return null
  const champ = CHAMP_DE_LA_SOURCE[retenue.source] ?? CHAMP_DE_LA_SOURCE.degres
  const pourcentage = retenue.source === 'pourcentage' ? nombre(saisie?.pourcentage) : null
  if (pourcentage !== null && pourcentage < 0) {
    return `La pente du pan « ${pan} » (${champ}) ne peut pas être négative : `
      + `${ecrit(pourcentage)} % n’est pas possible.`
  }
  if (retenue.degres >= 0 && retenue.degres < PENTE_MAX_DEG) return null
  return `La pente du pan « ${pan} » (${champ}) doit être comprise entre 0 et ${PENTE_MAX_DEG}° `
    + `(${PENTE_MAX_DEG}° exclu) : ${ecrit(retenue.degres)}° n’est pas possible.`
}

/** CAL58 — la réciproque, pour afficher la pente retenue en pourcentage. */
export function pourcentageDepuisPente(degres) {
  const d = nombre(degres)
  if (d === null) return null
  return Math.tan(d / DEG) * 100
}

/**
 * CAL58 — LA VALEUR RETENUE et SA PROVENANCE, depuis la saisie des trois
 * modes. Le mode ACTIF tranche : deux modes remplis ne se moyennent pas (une
 * moyenne serait un quatrième chiffre que personne n'a mesuré).
 */
export function penteRetenue(mode, saisie = {}) {
  if (mode === 'pourcentage') {
    const degres = penteDepuisPourcentage(saisie.pourcentage)
    return degres === null ? null : { degres, source: 'pourcentage' }
  }
  if (mode === 'cotes') {
    const degres = penteDepuisCotes(saisie.porteeM, saisie.hauteurFaitageM)
    return degres === null ? null : { degres, source: 'cotes' }
  }
  const degres = penteDepuisDegres(saisie.degres)
  return degres === null ? null : { degres, source: 'degres' }
}

/* ACAL252 — la pente est celle d'UN PAN (`zones[i].pitchDeg` + `pitchSource`), jamais une
   clé racine du document. `pitchSource` dit d'où elle vient (schéma `pitchSource`) : le mode
   et SES champs ; `provenance: 'visite'` s'y ajoute quand la valeur vient de la visite. */
export function zonesDuDocument(document) {
  return (Array.isArray(document?.zones) ? document.zones : [])
    .filter((z) => z && z.id !== undefined && z.id !== null)
}

// R26-9 — où se règle l'angle d'une surface de pose : son onglet (étape Toit) et l'id de son champ.
const ANGLE_DE_SURFACE = {
  sol: { onglet: 'terrain', orientation: 'cal-terrain-rowAzimuthDeg', inclinaison: 'cal-terrain-tiltDeg' },
  ombriere: { onglet: 'ombriere', orientation: 'cal-ombriere-flowAzimuthDeg', inclinaison: 'cal-ombriere-tiltDeg' },
}

/** R26-9 — le pan NOMMÉ par un refus de simulation (nom servi = `label`, sinon `id`, sinon « Pan n », comme
    `core/calepinage/pans_poses.py`) : surface de pose → `{onglet, surface, champ}` ; pan de toit → `{pan}` ; sinon `null`. */
export function destinationDuPanNomme(document, nom, angle) {
  if (!nom) return null
  const surfaces = Array.isArray(document?.poseSurfaces) ? document.poseSurfaces : []
  const surface = surfaces.find((s, i) => s && String(s.label || s.id || `Surface ${i + 1}`) === nom)
  const regle = surface ? ANGLE_DE_SURFACE[surface.kind ?? 'sol'] : null
  if (surface) {
    return regle && surface.id ? { onglet: regle.onglet, surface: String(surface.id), champ: regle[angle] ?? regle.orientation } : null
  }
  const zones = Array.isArray(document?.zones) ? document.zones : []
  const zone = zones.find((z, i) => z && String(z.label || z.id || `Pan ${i + 1}`) === nom)
  return zone && zone.id !== undefined && zone.id !== null ? { pan: String(zone.id) } : null
}

/** Le pan proposé par défaut : le pan ACTIF de l'atelier, sinon le premier. */
export function panParDefaut(document) {
  const zones = zonesDuDocument(document)
  const actif = zones.find((z) => String(z.id) === String(document?.activeAreaId))
  return String((actif ?? zones[0])?.id ?? '')
}

const texte = (v) => (v === null || v === undefined ? '' : String(v))

/** La saisie (mode + champs) qui reproduit ce que le pan a enregistré. */
export function saisieDuPan(zone) {
  const vide = { degres: '', pourcentage: '', porteeM: '', hauteurFaitageM: '' }
  const source = zone?.pitchSource
  const deg = zone?.pitchDeg
  if (source && typeof source === 'object') {
    const mode = source.mode === 'pourcentage' || source.mode === 'cotes' ? source.mode : 'degres'
    return {
      mode,
      saisie: {
        degres: texte(source.degres ?? (mode === 'degres' ? deg : null)),
        pourcentage: texte(source.pourcentage),
        porteeM: texte(source.porteeM),
        hauteurFaitageM: texte(source.hauteurFaitageM),
      },
    }
  }
  if (typeof deg === 'number' && Number.isFinite(deg)) {
    return { mode: 'degres', saisie: { ...vide, degres: String(deg) } }
  }
  return { mode: 'degres', saisie: vide }
}

/** `pitchSource` à écrire : le mode retenu et ses SEULS champs (valeurs exactes). */
export function sourceDePente(retenue, saisie, deVisite = false) {
  const n = (v) => nombre(v)
  let source
  if (retenue.source === 'pourcentage') {
    source = { mode: 'pourcentage', pourcentage: n(saisie.pourcentage) }
  } else if (retenue.source === 'cotes') {
    source = {
      mode: 'cotes', porteeM: n(saisie.porteeM), hauteurFaitageM: n(saisie.hauteurFaitageM),
    }
  } else {
    source = { mode: 'degres', degres: retenue.degres }
  }
  return deVisite && source.mode === 'degres' ? { ...source, provenance: 'visite' } : source
}

/* ACAL208 — l'orientation d'une visite est un CHOIX de la rose des vents ; son azimut
   boussole est le centre du secteur, sa précision la demi-largeur du secteur (22,5°).
   Proposition affichée, jamais appliquée d'office (D7). */
const ROSE = {
  nord: ['nord', 0], nord_est: ['nord-est', 45], est: ['est', 90], sud_est: ['sud-est', 135],
  sud: ['sud', 180], sud_ouest: ['sud-ouest', 225], ouest: ['ouest', 270],
  nord_ouest: ['nord-ouest', 315],
}

const PRECISION_SECTEUR_DEG = 22.5

/** Les mesures de la visite reprise utiles à l'onglet : pente et orientation (ou `null`). */
export function mesuresDeVisite(etat) {
  const mesures = Array.isArray(etat?.mesures) ? etat.mesures : []
  const trouver = (code) => mesures.find((m) => m?.code === code)?.valeur
  const pente = nombre(trouver('pente_deg'))
  const choix = ROSE[trouver('orientation')]
  return {
    penteDeg: pente,
    orientation: choix
      ? { libelle: choix[0], azimutDeg: choix[1], precisionDeg: PRECISION_SECTEUR_DEG }
      : null,
  }
}

/**
 * ACAL66 — les suggestions de pente IGN EN ATTENTE du document : un pan dont
 * `pitchSuggestion.status` vaut `suggeree`. Lecture PURE du document (la
 * suggestion y est persistée par `POST suggestions-pente/`, ACAL65) : rouvrir
 * l'onglet retrouve la même liste.
 */
export function suggestionsEnAttente(document) {
  const zones = Array.isArray(document?.zones) ? document.zones : []
  return zones
    .filter((z) => z?.pitchSuggestion?.status === 'suggeree')
    .map((z) => ({
      zoneId: String(z.id ?? ''),
      valeurDeg: z.pitchSuggestion.valeurDeg ?? null,
      source: z.pitchSuggestion.source ?? '',
      suggestedAt: z.pitchSuggestion.suggestedAt ?? '',
    }))
}

/** Les libellés lisibles de la source d'une pente (`degres`, `pourcentage`, `cotes`) : UNE table, pour la saisie et l'écart de la visite. */
export const LIBELLE_SOURCE = {
  degres: 'saisie en degrés',
  pourcentage: 'convertie depuis un pourcentage de pente',
  cotes: 'mesurée aux cotes (portée et hauteur de faîtage)',
}
