// L5F-255 — découpe les quatre groupes d'urgence pour l'écran : ordre des
// lignes, titres et nombre de lignes montées. La règle de rangement vit dans
// groupesUrgence.js ; ici on ne fait que la lire.
import { grouperParUrgence } from './groupesUrgence'

// Tris sous lesquels le tableau se range par urgence (sans colonne triée) : le
// pied annonce alors « la plus urgente d’abord ».
export const TRIS_PAR_URGENCE = ['urgence']

// « Voir les N autres … » : la fin de la phrase, au singulier puis au pluriel.
const SUITES = {
  retard: ['en retard', 'en retard'],
  jour: ["d'aujourd'hui", "d'aujourd'hui"],
  rien: ['sans rien de prévu', 'sans rien de prévu'],
  plus: ['prévu plus tard', 'prévus plus tard'],
  autres: ['hors « À traiter »', 'hors « À traiter »'],
}

export function libelleSuite(cle, nombre) {
  const [un, plusieurs] = SUITES[cle]
  return nombre > 1 ? `Voir les ${nombre} autres ${plusieurs}` : `Voir 1 autre ${un}`
}

/** Les sections non vides, dans l'ordre de l'écran ; null si aucun lead n'est
    « À traiter » (archivés, signés…) : le tableau reste alors sans titre. */
export function sectionsUrgence(leads) {
  const { groupes, horsATraiter, total } = grouperParUrgence(leads)
  if (!total) return null
  const sections = groupes.filter((g) => g.nombre)
  // Froid, Signé, perdus et archivés : jamais dans une vue d'urgence, qui les
  // a déjà écartés ; visibles seulement dans une liste qui les montre.
  if (horsATraiter.length) {
    sections.push({
      cle: 'autres',
      titre: `Hors « À traiter » · ${horsATraiter.length}`,
      nombre: horsATraiter.length,
      leads: horsATraiter,
    })
  }
  return sections
}

/** Les `limite` premiers leads, puis ceux qu'on vient de créer s'ils tombent au-delà. */
export const avecLesCrees = (leads, limite, crees = []) => {
  const auDela = crees.length ? leads.slice(limite).filter((l) => crees.includes(l.id)) : []
  return [...leads.slice(0, limite), ...auDela]
}

/** Répartit le plafond de lignes sur les sections, dans l'ordre : les titres ne
    comptent pas. `ajouts` = lignes demandées en plus, section par section. */
export function monterSections(sections, limite, ajouts, crees) {
  let reste = limite
  return sections.map((s) => {
    const base = Math.min(s.leads.length, reste)
    reste -= base
    const montees = Math.min(s.leads.length, base + (ajouts[s.cle] ?? 0))
    const rendus = avecLesCrees(s.leads, montees, crees)
    return { ...s, rendus, caches: s.leads.length - rendus.length }
  })
}
