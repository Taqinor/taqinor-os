import { PERMISSION_GROUPS, nomDuDroit } from './droitsParDomaine'
import { largeurDePortee, niveauDuDomaine, porteeDuRole } from './lectureRole'

/* Ce qui sépare deux listes de droits, en mots. Les droits de portée (« limiter à ses dossiers »)
   ne se comptent pas comme un gain : ils disent quels dossiers se voient. */

const DOMAINES = PERMISSION_GROUPS.filter((g) => g.label !== 'Dossiers visibles')
const porteeDe = (droits) => porteeDuRole(droits)?.[1] ?? 'Tous les dossiers de la société'
const combien = (domaines) => domaines.reduce((n, d) => n + d.droits.length, 0)

/** `{ gagne, perd, nGagne, nPerd, portee, rien }` en passant de `avant` à `apres`. */
export function ecartDeDroits(avant = [], apres = []) {
  const a = new Set(avant)
  const b = new Set(apres)
  const dans = (eu, sans) => DOMAINES
    .map((g) => ({ label: g.label, droits: g.codes.filter((c) => eu.has(c.code) && !sans.has(c.code)).map((c) => c.label) }))
    .filter((g) => g.droits.length > 0)
  const gagne = dans(b, a)
  const perd = dans(a, b)
  const portee = porteeDe(a) === porteeDe(b) ? null : { avant: porteeDe(a), apres: porteeDe(b) }
  const autres = [...a, ...b].some((c) => !nomDuDroit(c) && a.has(c) !== b.has(c)) // applications visibles
  return {
    gagne, perd, nGagne: combien(gagne), nPerd: combien(perd), portee, autres,
    rien: !gagne.length && !perd.length && !portee && !autres,
  }
}

/** Deux rôles côte à côte : les seuls domaines qui diffèrent, et le nombre de droits identiques. */
export function comparerRoles(gauche, droite) {
  const a = new Set(gauche.permissions ?? [])
  const b = new Set(droite.permissions ?? [])
  const lignes = []
  let identiques = 0
  for (const g of DOMAINES) {
    const seuls = (x, y) => g.codes.filter((c) => x.has(c.code) && !y.has(c.code)).map((c) => c.label)
    const enPlus = [seuls(a, b), seuls(b, a)]
    identiques += g.codes.filter((c) => a.has(c.code) && b.has(c.code)).length
    if (enPlus[0].length + enPlus[1].length === 0) continue
    lignes.push({
      label: g.label,
      cotes: [a, b].map((droits, i) => ({ mot: niveauDuDomaine(g, droits).mot, seuls: enPlus[i] })),
    })
  }
  const portees = [porteeDe(a), porteeDe(b)]
  // `plusLarge` : le côté qui voit le plus de dossiers, quand ils diffèrent.
  return {
    lignes, identiques, portees: portees[0] === portees[1] ? null : portees,
    plusLarge: largeurDePortee(a) > largeurDePortee(b) ? 0 : 1,
  }
}

/** Les droits tenus qui en demandent un autre, absent : `Map(code → [codes])` (TR-52). */
export function droitsManquants(permissions, demandes) {
  const droits = new Set(permissions)
  const manques = new Map()
  for (const code of permissions) {
    const absents = (demandes?.[code] ?? []).filter((c) => !droits.has(c))
    if (absents.length) manques.set(code, absents)
  }
  return manques
}
