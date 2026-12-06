// ENF22 — helpers extraits de SunDiagram.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.
import { WINTER_SOLSTICE_DAY as JOUR_SOLSTICE_HIVER } from '@rooflib/roofPro2'

/** Jours de repère de l'année (équinoxe, solstice d'été) — l'hiver vient du moteur. */
const JOUR_EQUINOXE = 80

const JOUR_SOLSTICE_ETE = 172

export const COURBES_REPERE = [
  { jour: JOUR_SOLSTICE_ETE, label: 'Solstice d’été', couleur: '#e0b25c' },
  { jour: JOUR_EQUINOXE, label: 'Équinoxe', couleur: '#8f9bb8' },
  { jour: JOUR_SOLSTICE_HIVER, label: 'Solstice d’hiver', couleur: '#5c7ce0' },
]

/* ============================================================================
   Lot 22 (restes-b 5) — LE REPÈRE ET LA PLACE DES ÉTIQUETTES DU DIAGRAMME.
   ----------------------------------------------------------------------------
   Les lettres cardinales (N, E, S, O), les graduations en degrés et les noms des
   obstructions proches sont des textes posés sur un même cadre : un nom d'obstruction
   centré sur son marqueur retombait sur le nom d'une voisine proche, sur une
   graduation (marqueur près de 0°), sur une lettre cardinale, ou sortait du cadre
   (marqueur à 90° de hauteur ou aux bords). Le repère et les positions sont ici,
   en fonctions pures, pour que l'écran et le test lisent LES MÊMES positions.
   ========================================================================== */

export const LARGEUR = 640
export const HAUTEUR = 260
export const MARGE_G = 40
export const MARGE_B = 24
export const MARGE_H = 14 // le libellé « 90° » (police 12, ligne de base à yDe(90) + 4) ne sort plus du cadre
export const POLICE = 12 // ACAL1444 — unités du viewBox = px rendus dès que la largeur est mesurée
export const GRADUATIONS = [0, 30, 60, 90]
export const AZIMUTS_CARDINAUX = [0, 90, 180, 270, 360]
export const LETTRES_CARDINALES = ['N', 'E', 'S', 'O', 'N']

/** ACAL1444 — le repère à la taille RENDUE : un viewBox fixe de 640 réduit à ≈ 270 px
 *  rendait les libellés à 5-6 px et le diagramme à 109 px de haut. */
export function repere(largeur, hauteur) {
  const hautUtile = hauteur - MARGE_B - 10 - MARGE_H // le bas (yDe(0)) ne bouge pas
  const xDe = (azimuthDeg) => MARGE_G + (azimuthDeg / 360) * (largeur - MARGE_G - 10)
  const yDe = (elevationDeg) => MARGE_H + hautUtile - (Math.max(0, Math.min(90, elevationDeg)) / 90) * hautUtile
  return { largeur, hauteur, xDe, yDe }
}

/** Le repère tel que l'écran le calcule pour une largeur rendue (`null` : le viewBox d'origine). */
export function repereRendu(rendue) {
  return rendue ? repere(rendue, Math.max(220, Math.round((rendue * HAUTEUR) / LARGEUR))) : repere(LARGEUR, HAUTEUR)
}

/* Positions des textes fixes : une seule source pour le rendu et pour la détection des chevauchements. */
export const yLettreCardinale = (hauteur) => hauteur - 6
export const xGraduation = MARGE_G - 4
export const yGraduation = (yDe, g) => yDe(g) + 4

/* Largeur d'un caractère en police sans empattement à 12 px : estimation prudente (la vraie mesure dépend de la police). */
const LARGEUR_CARACTERE = 0.62 * POLICE

/** La boîte d'un texte : `x`, `y` = ligne de base ; `ancre` = `start`, `middle` ou `end` (textAnchor). */
export function boiteDeTexte(x, y, texte, ancre = 'middle') {
  const l = String(texte).length * LARGEUR_CARACTERE
  const x0 = ancre === 'end' ? x - l : ancre === 'start' ? x : x - l / 2
  return { x0, x1: x0 + l, y0: y - 0.8 * POLICE, y1: y + 0.25 * POLICE }
}

export const seChevauchent = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** Les textes fixes du diagramme (lettres cardinales, graduations), avec leur boîte. */
export function etiquettesFixes({ hauteur, xDe, yDe }) {
  return [
    ...AZIMUTS_CARDINAUX.map((az, i) => {
      const x = xDe(az); const y = yLettreCardinale(hauteur)
      return { texte: LETTRES_CARDINALES[i], boite: boiteDeTexte(x, y, LETTRES_CARDINALES[i], 'middle') }
    }),
    ...GRADUATIONS.map((g) => {
      const texte = `${g}°`
      return { texte, boite: boiteDeTexte(xGraduation, yGraduation(yDe, g), texte, 'end') }
    }),
  ]
}

const MARGE_CADRE = 2 // un nom ne touche jamais le bord du cadre

/**
 * La place du nom de chaque obstruction. Rend, dans l'ordre des obstructions reçues,
 * `{ x, y, ancre, boite }` quand le nom a une place libre, `null` quand il n'en a pas
 * (alors le marqueur reste, son nom se lit dans l'infobulle) ou quand l'obstruction n'a pas de nom.
 *
 * La place d'origine (au-dessus du marqueur, centré) est gardée tant qu'elle est libre. Sinon,
 * dans l'ordre : au-dessus recentré dans le cadre, sous le marqueur, à droite, à gauche. Les
 * obstructions les plus hautes sont servies d'abord : une obstruction haute porte une ombre plus
 * longue, son nom est le plus utile ; c'est le nom de la plus basse qui s'efface en cas de conflit.
 */
export function placerNomsObstructions(obstructions, { largeur, hauteur, xDe, yDe }) {
  const occupees = etiquettesFixes({ hauteur, xDe, yDe }).map((e) => e.boite)
  const places = obstructions.map(() => null)
  const ordre = obstructions
    .map((o, i) => i)
    .filter((i) => obstructions[i]?.label)
    .sort((a, b) => (obstructions[b].elevationDeg - obstructions[a].elevationDeg) || (a - b))
  const dedans = (b) => b.x0 >= MARGE_CADRE && b.x1 <= largeur - MARGE_CADRE && b.y0 >= MARGE_CADRE && b.y1 <= hauteur - MARGE_CADRE
  for (const i of ordre) {
    const o = obstructions[i]
    const cx = xDe(o.azimuthDeg)
    const cy = yDe(o.elevationDeg)
    const l = String(o.label).length * LARGEUR_CARACTERE
    const recentre = Math.min(Math.max(cx, l / 2 + MARGE_CADRE), largeur - l / 2 - MARGE_CADRE)
    const candidates = [
      { x: cx, y: cy - 7, ancre: 'middle' },
      { x: recentre, y: cy - 7, ancre: 'middle' },
      { x: cx, y: cy + 7 + 0.8 * POLICE, ancre: 'middle' },
      { x: recentre, y: cy + 7 + 0.8 * POLICE, ancre: 'middle' },
      { x: cx + 8, y: cy + 4, ancre: 'start' },
      { x: cx - 8, y: cy + 4, ancre: 'end' },
    ]
    for (const c of candidates) {
      const boite = boiteDeTexte(c.x, c.y, o.label, c.ancre)
      if (dedans(boite) && !occupees.some((b) => seChevauchent(boite, b))) {
        places[i] = { ...c, boite }
        occupees.push(boite)
        break
      }
    }
  }
  return places
}
