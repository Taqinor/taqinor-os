/* ============================================================================
   R105-5 — CE QUE LE BROUILLON CONTIENT, EN UNE LIGNE.
   ----------------------------------------------------------------------------
   Le bandeau de reprise ne donnait qu'une date : impossible de savoir si le brouillon valait d'être repris. Il dit
   maintenant le nombre de panneaux posés (lu dans le document du brouillon, même règle que
   `roofPro11/documentPose.ts` : `geometry.panels` d'un pan, sinon son `count` ; `engine.modules` d'une surface de pose)
   et l'étape où il a été écrit (rangée avec le brouillon ; absente d'un brouillon plus ancien : elle n'est pas
   inventée). Logique PURE, testée par `brouillon.test.mjs`.
   ========================================================================== */

/** Les étapes de l'atelier (clé → libellé) quand l'appelant ne donne pas les siennes (`parcoursGuide.js::ETAPES`). */
const ETAPES_PAR_DEFAUT = [
  { cle: 'toit', libelle: 'Toit' }, { cle: 'panneaux', libelle: 'Panneaux' }, { cle: 'electrique', libelle: 'Électrique' },
  { cle: 'resultats', libelle: 'Résultats' }, { cle: 'documents', libelle: 'Documents' },
]

const objets = (v) => (Array.isArray(v) ? v.filter((e) => e && typeof e === 'object') : [])
const entierPositif = (n) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.round(n) : 0)

/** Le nombre de panneaux posés que porte un document de conception. */
export function compterPanneaux(layout) {
  if (!layout || typeof layout !== 'object') return 0
  const desPans = objets(layout.zones).reduce((n, z) => {
    const g = z.geometry
    return n + (Array.isArray(g?.panels) ? g.panels.length : entierPositif(g?.count))
  }, 0)
  return desPans + objets(layout.poseSurfaces).reduce((n, s) => n + entierPositif(s.engine?.modules), 0)
}

/** `{panneaux, etape, texte}` : ce que le bandeau et la confirmation d'effacement disent du brouillon (`texte` vide sans document). */
export function resumerBrouillon(brouillon, etapes = ETAPES_PAR_DEFAUT) {
  if (!brouillon || !brouillon.layout || typeof brouillon.layout !== 'object') return { panneaux: 0, etape: '', texte: '' }
  const panneaux = compterPanneaux(brouillon.layout)
  const etape = etapes.find((e) => e.cle === brouillon.etape) ?? null
  let pose = 'aucun panneau posé'
  if (panneaux === 1) pose = '1 panneau posé'
  else if (panneaux > 1) pose = `${panneaux} panneaux posés`
  return { panneaux, etape: etape?.cle ?? '', texte: etape ? `${pose} · étape ${etape.libelle}` : pose }
}
