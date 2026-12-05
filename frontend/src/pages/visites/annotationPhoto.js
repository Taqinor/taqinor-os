// AVIS44 — géométrie et palette de l'annotation des photos de visite
// (`PhotoAnnotation.jsx`), partagées avec ses tests. Le dessin serveur du
// compte rendu (`apps/visites/annotation.py`) emploie les mêmes fractions :
// coordonnées en 0..1 de l'image, épaisseurs en fractions de sa largeur.
import { ArrowUpRight, Circle, PenLine, Type } from 'lucide-react'

// Palette FERMÉE, alignée sur `annotation.COULEURS` (serveur) : chaque couleur
// est NOMMÉE à l'écran, jamais un carré muet.
export const COULEURS_ANNOTATION = [
  { code: 'rouge', libelle: 'Rouge', valeur: '#E11D48' },
  { code: 'jaune', libelle: 'Jaune', valeur: '#FACC15' },
  { code: 'blanc', libelle: 'Blanc', valeur: '#FFFFFF' },
  { code: 'noir', libelle: 'Noir', valeur: '#111111' },
  { code: 'bleu', libelle: 'Bleu', valeur: '#2563EB' },
]

export const OUTILS_ANNOTATION = [
  { code: 'fleche', libelle: 'Flèche', Icone: ArrowUpRight },
  { code: 'cercle', libelle: 'Cercle', Icone: Circle },
  { code: 'trait', libelle: 'Trait', Icone: PenLine },
  { code: 'texte', libelle: 'Texte', Icone: Type },
]

// Mêmes fractions que `annotation.py` (EPAISSEUR, TAILLE_TEXTE, POINTE_FLECHE).
export const EPAISSEUR = 0.008
export const TAILLE_TEXTE = 0.045
export const POINTE_FLECHE = 0.04
export const MAX_TEXTE = 120
export const MAX_POINTS_TRAIT = 400

export const couleurDe = (code) => (
  COULEURS_ANNOTATION.find((c) => c.code === code) ?? COULEURS_ANNOTATION[0]
).valeur

const borne = (v) => Math.min(1, Math.max(0, v))
const arrondi = (v) => Math.round(v * 10000) / 10000

// Point d'un évènement pointeur, en fractions de la boîte `rect` de l'image.
export function pointNormalise(clientX, clientY, rect) {
  if (!rect || !rect.width || !rect.height) return [0, 0]
  return [
    arrondi(borne((clientX - rect.left) / rect.width)),
    arrondi(borne((clientY - rect.top) / rect.height)),
  ]
}

// Une forme en cours devient une forme à garder, ou `null` si elle est vide
// (un toucher sans glisser) — le serveur l'ignorerait de toute façon.
export function formeTerminee(forme) {
  if (!forme) return null
  const pts = forme.points ?? []
  if (forme.type === 'texte') {
    const texte = (forme.texte ?? '').trim()
    return texte && pts.length ? { ...forme, points: [pts[0]], texte } : null
  }
  if (pts.length < 2) return null
  if (forme.type === 'trait') {
    return { ...forme, points: pts.slice(0, MAX_POINTS_TRAIT) }
  }
  const [a, b] = [pts[0], pts[pts.length - 1]]
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01) return null
  return { ...forme, points: [a, b] }
}

// Les deux branches de la pointe (en pixels), comme `annotation._pointe`.
export function pointeFleche([x0, y0], [x1, y1], longueur) {
  const angle = Math.atan2(y1 - y0, x1 - x0)
  return [-1, 1].map((sens) => [
    x1 - longueur * Math.cos(angle + (sens * Math.PI) / 6),
    y1 - longueur * Math.sin(angle + (sens * Math.PI) / 6),
  ])
}
